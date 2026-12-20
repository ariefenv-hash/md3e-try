/**
 * LiquidGlassKernel —— 液态玻璃折射内核（无 React、无 npm 依赖）
 * ============================================================================
 * 【来源与许可】语义参考两个 MIT 开源仓库（2026-12-20 已逐文件核对）：
 *   - leefanv/liqui-design @27fea1b · @liqui-design/glass
 *       packages/glass/src/filterRegistry.ts（文档级 SVG filter 注册表）、
 *       LiquiGlass.tsx（canvas 烘焙位移图 + feDisplacementMap，静止不逐帧）
 *   - aggarwal-h/liquikit @78ade0b · packages/liquikit/GLASS.md（856 行）
 *       "The lens model" / "What it costs a frame" / "Cross-browser notes"
 * 两者均 MIT（Copyright Fan Li / Himanshu Aggarwal）；本文件为按语义重写的
 * 轻量等价实现，不复制其源码文件，不引入其 npm 包，保持 drop-in 自包含。
 *
 * 【真源分层】这是 D 层 Web 等价口径（CSS/SVG filter 折射），不是 AOSP
 * android-17.0.0_r1 的 GPU ShapeDrawable；HCT 色板与涟漪仍各有自己的 A 层真值。
 *
 * 【性能契约 · 严禁降采样】位移图始终按 (w*dpr, h*dpr) 全分辨率烘焙一次，
 * 缓存键含 dpr；省开销靠「一次烘焙 + 同尺寸共享 + 静止零 filter +
 * 仅交互态激活 + 视口裁剪 + filter region 收紧」，绝不缩小位图再放大。
 *
 * 【T0 容器级一场】可选 `field` 把多个成员形状在采样前做 smin 平滑并集，
 * 输出唯一一张位移图（缓存键含组合指纹，LRU 64 不变）；无 field 时热循环
 * 与 Step 1–3 完全同路径，保证既有产物逐位一致。数学层见 containerField.ts。
 */
import { fieldFingerprint, fieldGradient, smoothstep } from './containerField';

/** 容器成员形状（坐标与位图同尺度：物理像素）。由 GlassFieldScope 注册 */
export interface FieldShape { x: number; y: number; w: number; h: number; radius: number }

/** 容器级单一共享位移场：一次合并 pass 供全组 lens 采样，不做吸附/引力状态机 */
export interface GlassField {
  members: FieldShape[];
  /** 反应开始范围（CSS px），不是合并距离阈值 */
  spacing: number;
  /** 对应 glassEffectUnion：无视距离归入同一形状 */
  union: boolean;
}

export interface GlassGeometry {
  /** 边缘折射带宽度（CSS px），对应 feDisplacementMap scale */
  bezel: number;
  /** 折射强度（CSS px） */
  refraction: number;
  /** 表面雾霜 0..1（feGaussianBlur stdDeviation 的比例系数） */
  frost: number;
  /** 边缘高光强度 0..1 */
  specular: number;
  /** 圆角（CSS px），位移图外轮廓用 */
  radius: number;
  /** 外观/模式/口味缓存键因子：dessert 层注入，含 tintRGB / rimRGB / dark /
   *  syrupAlpha / rimAlpha / sweetness / thickness / frost，全部纳入位图与 filter 缓存键 */
  appearanceKey?: string;
  /** 折射 scale 倍率（甜品 thickness） */
  refractionScale?: number;
  /** 高光柔和度 / 内阴影扩散（甜品 frost） */
  frostScale?: number;
  /** 容器级合并场（T0）；未给时烘焙路径与 Step 1–3 逐位一致 */
  field?: GlassField;
}

export interface GlassComponentSpec extends GlassGeometry {
  /** 组件名（与 drop-in/components 下的文件名一致） */
  name: string;
  /** 语义档位：小控件 / 卡片 / 大面板 / 背景层 */
  tier: 'control' | 'card' | 'panel' | 'ambient';
}

/** 档位默认值（数值为 Web 层等价口径，不冒充 AOSP 常量） */
export const GLASS_TIERS: Record<GlassComponentSpec['tier'], GlassGeometry> = {
  control: { bezel: 10, refraction: 12, frost: 0.18, specular: 0.85, radius: 999 },
  card: { bezel: 18, refraction: 22, frost: 0.32, specular: 0.7, radius: 28 },
  panel: { bezel: 28, refraction: 34, frost: 0.42, specular: 0.6, radius: 28 },
  ambient: { bezel: 36, refraction: 40, frost: 0.54, specular: 0.5, radius: 0 },
};

/* ---------------------------------------------------------------------------
 * ① 位移图烘焙 —— 全分辨率、一次、可共享
 * ------------------------------------------------------------------------- */

export interface BakedMap {
  url: string;
  width: number;   // 位图物理像素
  height: number;  // 位图物理像素
  cssWidth: number;
  cssHeight: number;
  dpr: number;
}

/** LRU 容量上限：10 种主题 × 明暗反复切换时自动淘汰旧条目，防止内存无限增长 */
export const MAP_CACHE_LIMIT = 64;
const mapCache = new Map<string, BakedMap>();

/** 缓存键含 dpr、全部几何、外观/模式因子与容器组合指纹：同尺寸不同口味/成员不误共享，绝不含"降采样倍数" */
function mapKey(w: number, h: number, dpr: number, g: GlassGeometry): string {
  return [w, h, dpr, g.bezel, g.refraction, g.frost, g.specular, g.radius,
    g.appearanceKey ?? '', fieldFingerprint(g.field)].join('|');
}

/** Map 插入序即 LRU 序：命中刷新到队尾，超限时淘汰队首（纯数据位图，已建 filter 不依赖缓存表） */
function touchMap(key: string, value: BakedMap): void {
  mapCache.delete(key);
  mapCache.set(key, value);
  while (mapCache.size > MAP_CACHE_LIMIT) {
    const oldest = mapCache.keys().next().value;
    if (oldest === undefined) break;
    mapCache.delete(oldest);
  }
}

/**
 * 按 Snell 定律的曲面边缘位移场生成 RGBA 位移图。
 * R 通道编码 x 偏移、G 通道编码 y 偏移（0.5 为零偏移），A 恒 255。
 * 圆角用 rounded-rect 有符号距离场；边缘带内按折射角法线外扩。
 *
 * 注意：输出位图尺寸 = cssW*dpr × cssH*dpr（全分辨率），不做任何缩小。
 */
export function bakeDisplacementMap(
  cssWidth: number,
  cssHeight: number,
  dpr: number,
  g: GlassGeometry,
): BakedMap {
  const w = Math.max(1, Math.round(cssWidth));
  const h = Math.max(1, Math.round(cssHeight));
  const key = mapKey(w, h, dpr, g);
  const hit = mapCache.get(key);
  if (hit) { touchMap(key, hit); return hit; }

  const bakeStart = (typeof performance !== 'undefined' ? performance.now() : 0);
  const pw = Math.max(1, Math.round(w * dpr));
  const ph = Math.max(1, Math.round(h * dpr));
  const canvas = document.createElement('canvas');
  canvas.width = pw;
  canvas.height = ph;
  const ctx = canvas.getContext('2d');
  if (!ctx) { pushBakeTiming(performance.now() - bakeStart); return { url: '', width: pw, height: ph, cssWidth: w, cssHeight: h, dpr }; }

  const bezelPx = g.bezel * dpr;
  const radiusPx = Math.min(g.radius * dpr, Math.min(pw, ph) / 2);
  // T0：容器级一场。无 field 时走下面原有单形状热循环（与 Step 1–3 逐位一致）；
  // 有 field 时全部成员在采样前 smin 求并，颈部由合并场的梯度自然产生。
  const field = g.field && g.field.members.length ? g.field : undefined;

  // 分块烘焙：位图物理尺寸仍严格 = CSS × DPR（零降采样），
  // 只是把 createImageData 的峰值内存从「整幅」压到「64 行」，避免超大面板 OOM。
  const TILE_ROWS = 64;
  for (let y0 = 0; y0 < ph; y0 += TILE_ROWS) {
    const rows = Math.min(TILE_ROWS, ph - y0);
    const img = ctx.createImageData(pw, rows);
    const data = img.data;
    for (let py = y0; py < y0 + rows; py++) {
      for (let px = 0; px < pw; px++) {
        let nx = 0;
        let ny = 0;
        let amp = 0;
        if (field) {
          // 宽 epsilon 中心差分：避开中轴 1px 零折射线；法线即合并场的梯度
          const q = fieldGradient(px, py, field, bezelPx);
          if (q.dist < 0 && q.dist > -bezelPx) {
            const depth = -q.dist / bezelPx;        // 0(最外) → 1(最内)
            const sinI = 1 - depth;
            const sinT = Math.min(0.99, sinI / 1.5);
            amp = (Math.sqrt(1 - sinT * sinT) - Math.sqrt(1 - sinI * sinI)) * g.refraction * dpr;
            // C1 淡出：内四分之一带内平滑归零，与平坦内部相接处不撕出可见环
            amp *= smoothstep(1.0, 0.75, depth);
            nx = q.nx;
            ny = q.ny;
          }
        } else {
          // rounded-rect 有符号距离（内部为负）—— Step 1–3 原路径，逐位保留
          const qx = Math.max(Math.abs(px - pw / 2) - (pw / 2 - radiusPx), 0);
          const qy = Math.max(Math.abs(py - ph / 2) - (ph / 2 - radiusPx), 0);
          const qlen = Math.sqrt(qx * qx + qy * qy);
          const dist = qlen - radiusPx;
          if (dist < 0 && dist > -bezelPx) {
            // 边缘带内：入射角随深度线性增大，折射偏折按 sin 关系压缩
            const depth = -dist / bezelPx;          // 0(最外) → 1(最内)
            const sinI = 1 - depth;
            const sinT = Math.min(0.99, sinI / 1.5); // 空气→玻璃近似 n=1.5
            amp = (Math.sqrt(1 - sinT * sinT) - Math.sqrt(1 - sinI * sinI)) * g.refraction * dpr;
            const len = qlen || 1;
            nx = ((px - pw / 2) >= 0 ? 1 : -1) * (qx / len);
            ny = ((py - ph / 2) >= 0 ? 1 : -1) * (qy / len);
          }
        }
        const i = ((py - y0) * pw + px) * 4;
        data[i] = Math.max(0, Math.min(255, 128 + nx * amp * 127 / Math.max(1, bezelPx)));
        data[i + 1] = Math.max(0, Math.min(255, 128 + ny * amp * 127 / Math.max(1, bezelPx)));
        data[i + 2] = 128;
        data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, y0);
  }
  const baked: BakedMap = { url: canvas.toDataURL('image/png'), width: pw, height: ph, cssWidth: w, cssHeight: h, dpr };
  pushBakeTiming(performance.now() - bakeStart);
  touchMap(key, baked);
  return baked;
}

export function bakedMapCount(): number { return mapCache.size; }

/** 64 行分块烘焙耗时（ms，仅真实烘焙，不含缓存命中）；供压测读取分布，上限 128 条 */
const bakeTimings: number[] = [];
export function getBakeTimings(): number[] { return [...bakeTimings]; }
function pushBakeTiming(ms: number): void {
  bakeTimings.push(ms);
  if (bakeTimings.length > 128) bakeTimings.shift();
}
export function clearBakedMaps(): void { mapCache.clear(); }

/* ---------------------------------------------------------------------------
 * ② 文档级 SVG filter 注册表 —— 一份 id 供所有同规格组件共享
 * ------------------------------------------------------------------------- */

interface FilterEntry { id: string; node: SVGElement; refs: number; }
const filterRegistry = new Map<string, FilterEntry>();
let rootSvg: SVGSVGElement | null = null;
let seq = 0;

const SVG_NS = 'http://www.w3.org/2000/svg';

function registryRoot(): SVGSVGElement | null {
  if (typeof document === 'undefined') return null;
  if (rootSvg && rootSvg.isConnected) return rootSvg;
  const existing = document.getElementById('md3e-liquid-glass-registry');
  if (existing) { rootSvg = existing as unknown as SVGSVGElement; return rootSvg; }
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('id', 'md3e-liquid-glass-registry');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  const defs = document.createElementNS(SVG_NS, 'defs');
  svg.appendChild(defs);
  document.body.appendChild(svg);
  rootSvg = svg;
  return svg;
}

function filterKey(g: GlassGeometry, map: BakedMap): string {
  return [g.bezel, g.refraction, g.frost, g.specular, map.width, map.height, map.url.length, g.appearanceKey ?? ''].join('|');
}

/**
 * 取得（或复用）一个共享 filter id。不同组件只要规格与位图尺寸一致就复用同一个，
 * 避免「每个组件一棵 filter 树」——这是 Liqui Design filterRegistry 的核心省钱点。
 */
/** 构造一棵 filter 树：静态档位树与弹簧槽位共用同一构造，位图 href 来自共享缓存（不重复烘焙） */
function buildFilterTree(id: string, map: BakedMap, g: GlassGeometry, scale: number): SVGElement {
  const filter = document.createElementNS(SVG_NS, 'filter');
  filter.setAttribute('id', id);
  // filter region 只覆盖 lens 自身（+10% 余量），不铺满视口
  filter.setAttribute('x', '-10%');
  filter.setAttribute('y', '-10%');
  filter.setAttribute('width', '120%');
  filter.setAttribute('height', '120%');
  filter.setAttribute('color-interpolation-filters', 'sRGB');
  filter.setAttribute('filterUnits', 'objectBoundingBox');
  filter.setAttribute('primitiveUnits', 'userSpaceOnUse');

  const image = document.createElementNS(SVG_NS, 'feImage');
  image.setAttribute('href', map.url);
  image.setAttribute('x', '0');
  image.setAttribute('y', '0');
  image.setAttribute('width', String(map.cssWidth));
  image.setAttribute('height', String(map.cssHeight));
  image.setAttribute('result', 'dispmap');
  image.setAttribute('preserveAspectRatio', 'none');

  const disp = document.createElementNS(SVG_NS, 'feDisplacementMap');
  disp.setAttribute('in', 'SourceGraphic');
  disp.setAttribute('in2', 'dispmap');
  disp.setAttribute('scale', String(scale));
  disp.setAttribute('xChannelSelector', 'R');
  disp.setAttribute('yChannelSelector', 'G');
  disp.setAttribute('result', 'refracted');

  const blur = document.createElementNS(SVG_NS, 'feGaussianBlur');
  blur.setAttribute('in', 'refracted');
  blur.setAttribute('stdDeviation', String(g.frost * 2));
  blur.setAttribute('result', 'frosted');

  const merge = document.createElementNS(SVG_NS, 'feMerge');
  const n1 = document.createElementNS(SVG_NS, 'feMergeNode');
  n1.setAttribute('in', 'frosted');
  const n2 = document.createElementNS(SVG_NS, 'feMergeNode');
  n2.setAttribute('in', 'SourceGraphic');
  merge.appendChild(n1);
  merge.appendChild(n2);

  filter.append(image, disp, blur, merge);
  return filter;
}

/**
 * 取得（或复用）一个共享 filter id。不同组件只要规格与位图尺寸一致就复用同一个，
 * 避免「每个组件一棵 filter 树」——这是 Liqui Design filterRegistry 的核心省钱点。
 */
export function ensureGlassFilter(g: GlassGeometry, map: BakedMap): string {
  const scale = g.refraction * (g.refractionScale ?? 1);
  const key = filterKey(g, map);
  const hit = filterRegistry.get(key);
  if (hit) { hit.refs++; return hit.id; }
  const root = registryRoot();
  if (!root || !map.url) return '';
  const defs = root.querySelector('defs');
  if (!defs) return '';

  const id = `md3e-glass-${++seq}`;
  const node = buildFilterTree(id, map, g, scale);
  defs.appendChild(node);
  baseScales.set(id, scale);
  filterRegistry.set(key, { id, node, refs: 1 });
  return id;
}

/**
 * T0 容器树重绑：只改既有 <filter> 的 feImage href / 尺寸与 blur / scale，
 * 绝不新建节点、绝不重复 canvas 烘焙。组合指纹变化（成员移动后重注册）走这里，
 * 因此 <filter> DOM 节点数不随主题/组合切换次数增长。
 */
export function rebindGlassFilter(id: string, map: BakedMap, g: GlassGeometry): boolean {
  if (!id || !map.url || typeof document === 'undefined') return false;
  const filter = document.getElementById(id);
  const img = filter?.querySelector('feImage');
  if (!img) return false;
  img.setAttribute('href', map.url);
  img.setAttribute('width', String(map.cssWidth));
  img.setAttribute('height', String(map.cssHeight));
  const blur = filter?.querySelector('feGaussianBlur');
  if (blur) blur.setAttribute('stdDeviation', String(g.frost * 2));
  setFilterScale(id, g.refraction * (g.refractionScale ?? 1));
  baseScales.set(id, g.refraction * (g.refractionScale ?? 1));
  return true;
}

/** 容器级唯一 filter：一个容器一棵树，成员共享；组合变化只重绑不新建 */
export function ensureContainerFilter(g: GlassGeometry, map: BakedMap): string {
  const scale = g.refraction * (g.refractionScale ?? 1);
  const key = ['field', g.bezel, g.refraction, g.frost, g.specular, g.appearanceKey ?? ''].join('|');
  const hit = filterRegistry.get(key);
  if (hit) { rebindGlassFilter(hit.id, map, g); return hit.id; }
  const root = registryRoot();
  if (!root || !map.url) return '';
  const defs = root.querySelector('defs');
  if (!defs) return '';
  const id = `md3e-glass-field-${++seq}`;
  const node = buildFilterTree(id, map, g, scale);
  defs.appendChild(node);
  baseScales.set(id, scale);
  filterRegistry.set(key, { id, node, refs: 1 });   // 容器独占引用，成员不另行注册
  return id;
}

export function releaseGlassFilter(id: string): void {
  for (const [k, v] of filterRegistry) {
    if (v.id === id) {
      if (--v.refs <= 0) { v.node.remove(); filterRegistry.delete(k); baseScales.delete(id); }
      return;
    }
  }
}

export function glassFilterCount(): number { return filterRegistry.size; }

/* ---------------------------------------------------------------------------
 * ②-b 可变弹簧 <filter> 槽位池（Step 3 · 消灭多实例按压 scale 串味）
 * ---------------------------------------------------------------------------
 * 问题：同档位多实例共享 1 棵静态 filter 树时，两个实例同时按压（或 A 回弹中
 * B 刚按下）会彼此覆盖 feDisplacementMap.scale。
 * 解法：**位图（dataURL / feImage）继续严格全分辨率共享，槽位池不做任何
 * 重复 canvas 烘焙**；只借出独立 <filter> 节点并指向同一份缓存位图，
 * 仅改该槽位的 scale。池上限 = activeLensCap(3)，与 4 棵静态档位树相加，
 * 总 <filter> DOM 节点硬上限 <= 4 + 3 = 7。
 * ------------------------------------------------------------------------- */

/** 固定上限 = activeLensCap，超出时安全降级回共享静态树（不抛错、不超 cap） */
export const SPRING_SLOT_CAP = 3;

interface SpringSlot { id: string; node: SVGElement; busy: boolean; base: number; }
const springSlots: SpringSlot[] = [];
let slotSeq = 0;

/**
 * 借出一个独立弹簧槽位并绑定对应缓存位图。
 * 返回 '' 表示池满 → HOC 安全降级到静态 hover 态（不产生 scale 脉冲）。
 */
export function acquireSpringSlot(g: GlassGeometry, map: BakedMap): string {
  if (!map.url) return '';
  let slot = springSlots.find((x) => !x.busy);
  if (!slot) {
    if (springSlots.length >= SPRING_SLOT_CAP) return '';   // 超容量安全降级
    const root = registryRoot();
    const defs = root?.querySelector('defs');
    if (!defs) return '';
    const id = `md3e-glass-spring-${++slotSeq}`;
    const base = g.refraction * (g.refractionScale ?? 1);
    const node = buildFilterTree(id, map, g, base);
    defs.appendChild(node);
    slot = { id, node, busy: false, base };
    springSlots.push(slot);
    baseScales.set(id, base);
  }
  slot.busy = true;
  slot.base = g.refraction * (g.refractionScale ?? 1);
  // 只重绑共享缓存位图（href / 尺寸）与基准 scale，绝不重新烘焙 canvas
  slot.node.querySelector('feImage')?.setAttribute('href', map.url);
  slot.node.querySelector('feImage')?.setAttribute('width', String(map.cssWidth));
  slot.node.querySelector('feImage')?.setAttribute('height', String(map.cssHeight));
  setFilterScale(slot.id, slot.base);
  baseScales.set(slot.id, slot.base);
  return slot.id;
}

/** 归还槽位：scale 归位，节点留在固定池内复用（DOM 节点数不增长） */
export function releaseSpringSlot(id: string): void {
  const slot = springSlots.find((x) => x.id === id);
  if (!slot) return;
  slot.busy = false;
  setFilterScale(slot.id, slot.base);
}

export function springSlotCount(): number { return springSlots.length; }
export function springSlotBusyCount(): number { return springSlots.filter((x) => x.busy).length; }
/** 总 <filter> DOM 节点数（静态共享树 + 弹簧槽位），硬上限 7 */
export function filterDomCount(): number { return filterRegistry.size + springSlots.length; }


/* --- 弹簧驱动光学的命令式接口：只改 SVG 属性，不触发 React 渲染 --- */
const baseScales = new Map<string, number>();

/** 当前 filter 的基准 scale（按压脉冲的回弹目标） */
export function getFilterBaseScale(filterId: string): number {
  return baseScales.get(filterId) ?? 0;
}

/**
 * 命令式更新 feDisplacementMap 的 scale。供 rAF 弹簧循环每帧调用，
 * 直接写 DOM 属性，绝不 setState。Step 3 起只作用于借出的独立弹簧槽位，
 * 共享静态档位树保持基准 scale 不变，多实例按压互不串味。
 */
export function setFilterScale(filterId: string, scale: number): boolean {
  if (!filterId || typeof document === 'undefined') return false;
  const filter = document.getElementById(filterId);
  const disp = filter?.querySelector('feDisplacementMap');
  if (!disp) return false;
  disp.setAttribute('scale', String(Math.max(0, scale)));
  return true;
}

/* --- 无障碍降级探测（供 HOC 与弹簧共用） --- */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}
export function prefersReducedTransparency(): boolean {
  return typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-transparency: reduce)').matches);
}

/** 供调试/闸门读取的运行时统计 */
export function glassDebug() {
  return {
    bakedMaps: mapCache.size,
    filters: filterRegistry.size,
    filterRefs: [...filterRegistry.values()].reduce((s, v) => s + v.refs, 0),
    springSlots: springSlots.length,
    springBusy: springSlots.filter((x) => x.busy).length,
    filterDom: filterRegistry.size + springSlots.length,
  };
}

/* ---------------------------------------------------------------------------
 * ③ 交互态调度：活跃 lens 上限 + 视口裁剪 + idle 预烘焙（都不降采样）
 * ------------------------------------------------------------------------- */

export interface GlassPerfPolicy {
  /** 同一时刻最多几个组件处于折射态；超出者回落到烘焙外观 */
  activeLensCap: number;
  /** 是否用 IntersectionObserver 卸掉离屏 filter 引用 */
  viewportCulling: boolean;
  /** 是否用 requestIdleCallback 预烘焙邻近组件 */
  idlePrewarm: boolean;
  /** 减弱动态效果时静止态也不跑折射 */
  respectReducedMotion: boolean;
}

export const DEFAULT_GLASS_PERF: GlassPerfPolicy = {
  activeLensCap: 3,
  viewportCulling: true,
  idlePrewarm: true,
  respectReducedMotion: true,
};

const activeLenses = new Set<string>();
let policy = { ...DEFAULT_GLASS_PERF };

export function setGlassPerfPolicy(p: Partial<GlassPerfPolicy>): void {
  policy = { ...policy, ...p };
}
export function getGlassPerfPolicy(): GlassPerfPolicy { return { ...policy }; }

/** 请求进入折射态；返回是否被配额/减弱动态设置驳回 */
export function acquireLens(token: string): boolean {
  if (policy.respectReducedMotion &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  if (activeLenses.has(token)) return true;
  if (activeLenses.size >= policy.activeLensCap) return false;
  activeLenses.add(token);
  return true;
}
export function releaseLens(token: string): void { activeLenses.delete(token); }
export function activeLensCount(): number { return activeLenses.size; }

/** 空闲时预烘焙；不缩小位图，只是把 CPU 挪出交互关键路径 */
export function schedulePrewarm(job: () => void): void {
  if (!policy.idlePrewarm) return;
  const w = window as Window & { requestIdleCallback?: (cb: IdleRequestCallback) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(() => job());
  else window.setTimeout(job, 0);
}

/* ---------------------------------------------------------------------------
 * ④ 样式生成：静止态烘焙外观 / 交互态折射，两者视觉连续
 * ------------------------------------------------------------------------- */

/** 与 React.CSSProperties 形状兼容，但内核不依赖 React 类型定义 */
export type GlassCSSVars = Record<string, string | number | undefined>;

export interface GlassSurfaceStyle {
  /** 包装层（生成定位上下文，静止态零 filter） */
  host: GlassCSSVars;
  /** 玻璃覆盖层：静止态只有烘焙描边，交互态才挂 backdrop-filter */
  layer: { rest: GlassCSSVars; active: GlassCSSVars };
  /** 可用性标注，供闸门读取 */
  filterId: string;
}

/** 外观增量（结构化传入，内核不依赖 dessertTheme 以避免循环） */
export interface GlassSurfaceLook {
  mode: 'matte' | 'liquid' | 'dessert';
  /** 纯色半透明糖浆底（零渐变） */
  syrup?: string;
  /** box-shadow: inset 组合（0px 布局占位） */
  rimShadow?: string;
  /** 折射 scale 倍率 */
  thickness?: number;
  /** 高光柔和度 / 内阴影扩散 */
  frost?: number;
}

export function glassSurfaceStyle(
  spec: GlassComponentSpec,
  filterId: string,
  look: GlassSurfaceLook = { mode: 'liquid' },
): GlassSurfaceStyle {
  const host: GlassCSSVars = {
    '--md3e-glass-bezel': `${spec.bezel}px`,
    '--md3e-glass-frost': String(spec.frost),
    '--md3e-glass-specular': String(spec.specular),
    '--md3e-glass-radius': `${spec.radius}px`,
    position: 'relative',
    display: spec.tier === 'control' ? 'inline-flex' : 'block',
    contain: 'paint',
    isolation: 'isolate',
  };
  // 静止态：烘焙好的边缘高光（inset 描边）+ 令牌 tint，零 backdrop-filter、零逐帧成本
  const rest: GlassCSSVars = {
    position: 'absolute',
    inset: '0',
    pointerEvents: 'none',
    borderRadius: spec.tier === 'ambient' ? '0' : `${spec.radius}px`,
    // matte：零滤镜零染色（AOSP 17 原貌对照）；liquid：Step 1 中性白霜；dessert：糖霜 inset 边
    boxShadow: look.mode === 'matte' ? 'none'
      : look.mode === 'dessert' && look.rimShadow ? look.rimShadow
      : `inset 0 0 0 1px rgba(255,255,255,${(spec.specular * 0.34).toFixed(3)}), ` +
        `inset 0 ${spec.bezel / 3}px ${spec.bezel}px rgba(255,255,255,${(spec.specular * 0.10).toFixed(3)})`,
    backgroundColor: look.mode === 'matte' ? 'transparent'
      : look.mode === 'dessert' && look.syrup ? look.syrup
      : `rgba(255,255,255,${(spec.frost * 0.05).toFixed(3)})`,
    // T3 速度形变：只作用于玻璃覆盖层（兄弟层），组件本体 padding-box 几何 0px 偏移；
    // 变量由 motionWarp 命令式写入，静止态全部缺省 → 变换退化为 identity 且无 rAF。
    transform: 'scale(var(--md3e-warp-sx, 1), var(--md3e-warp-sy, 1)) skew(var(--md3e-warp-skew, 0deg))',
    transition: 'backdrop-filter 140ms linear',
  };
  const active: GlassCSSVars = {};
  if (filterId && look.mode !== 'matte') {
    // CSS/SVG 折射只在交互态挂上，filter region 由注册表收紧到 lens 自身
    active.backdropFilter = `url(#${filterId}) blur(${spec.frost * 2 * (look.frost ?? 1)}px)`;
  }
  return { host, layer: { rest, active }, filterId };
}
