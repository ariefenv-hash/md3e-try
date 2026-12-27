/**
 * liquidGlassKernel —— 高真实感液态玻璃光学折射内核
 * ============================================================================
 * 综合参考并升级自 MIT 开源实现（leefanv/liqui-design + aggarwal-h/liquikit）：
 *  1. 真实 Snell 定律曲面高度剖面 LUT（squircle / convex / rim），n=1.5；
 *  2. 正确的「向心采样」位移编码（128 - nx * mag * 127），彻底修复此前向外采样
 *     导致的边缘钳位涂抹与 feMerge(SourceGraphic) 覆盖折射的致命缺陷；
 *  3. 容器级 smin 平滑并集位移场（GlassField + containerField.ts）；
 *  4. 可选 R/G/B 三通道色散棱镜（dispersion > 0）；
 *  5. userSpaceOnUse 严格 1:1 坐标映射 + 64 行分块烘焙防大图 OOM + LRU 缓存；
 *  6. 跨引擎检测（Chromium 原生 backdrop-filter: url(#id)；Safari/Firefox 回落到
 *     BackdropContext 副本折射，保证任何内核都有真实边缘折射）。
 *  7. P4 零伪高光：不再烘焙法线高光 PNG 双图，也不叠加 inset 亮边。
 */
import { M3_SPRING_EXPRESSIVE_FAST, stepSpring } from '../aosp/spring';
import { buildNeckPlan, fieldFingerprint, fieldGradient, smoothstep } from './containerField';
import type { GlassTier } from './dessertTheme';

export type GlassProfile = 'squircle' | 'convex' | 'rim';
export type GlassFinish = 'classic' | 'prism';

/** 容器成员形状（物理像素坐标系，由 GlassFieldScope 注册） */
export interface FieldShape {
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
}

/** §34 克制颈部配置：只在接近时局部加细颈，不改成员自身 SDF */
export interface RestrainedNeck {
  /** 边缘间隙 ≤ window 才开始出现颈部（CSS px） */
  window: number;
  /** 颈半径绝对上限（CSS px），即对外扩的硬预算 */
  radius: number;
  /** 颈与成员相接处的局部 C1 平滑半径，须远小于 radius */
  joinK: number;
}

/** 容器级共享平滑并集场配置 */
export interface GlassField {
  members: FieldShape[];
  spacing: number;
  union: boolean;
  /** 设置后启用克制通道（硬并集 + 局部细颈），不再做全局 smin */
  restrained?: RestrainedNeck;
}

export interface GlassGeometry {
  /** 边缘折射带宽度（CSS px） */
  bezel: number;
  /** 折射位移峰值（CSS px，直接驱动 feDisplacementMap scale） */
  refraction: number;
  /** 表面雾霜 0..1 */
  frost: number;
  /** 圆角（CSS px） */
  radius: number;
  /** 曲面剖面 */
  profile?: GlassProfile;
  /** 边角形制：超椭圆 squircle 或圆角 round */
  corner?: 'squircle' | 'round';
  /** 色散强度（0 关闭，>0 开启 RGB 三通道棱镜色散） */
  dispersion?: number;
  /** 光照风味 */
  finish?: GlassFinish;
  /** 外观缓存键因子 */
  appearanceKey?: string;
  /** 折射 scale 倍率 */
  refractionScale?: number;
  /** 雾霜倍率 */
  frostScale?: number;
  /** 可选容器级平滑并集场 */
  field?: GlassField;
}

export interface GlassComponentSpec extends GlassGeometry {
  name: string;
  tier: GlassTier;
}

export const GLASS_TIERS: Record<GlassTier, GlassGeometry> = {
  control: { bezel: 12, refraction: 18, frost: 0.14, radius: 999, profile: 'convex', dispersion: 0.08 },
  card: { bezel: 20, refraction: 28, frost: 0.24, radius: 28, profile: 'squircle', dispersion: 0.10 },
  panel: { bezel: 24, refraction: 32, frost: 0.34, radius: 28, profile: 'squircle', dispersion: 0.06 },
  ambient: { bezel: 28, refraction: 36, frost: 0.42, radius: 0, profile: 'squircle', dispersion: 0 },
};

/* ---------------------------------------------------------------------------
 * ① 跨浏览器支持探测（Chromium 支持 backdrop-filter: url(#id)）
 * ------------------------------------------------------------------------- */
export const supportsBackdropRefraction: boolean = (() => {
  if (typeof window === 'undefined' || typeof CSS === 'undefined') return false;
  if (!CSS.supports('backdrop-filter', 'blur(1px)')) return false;
  const ua = navigator.userAgent;
  if (/firefox\/(\d+)/i.test(ua)) return false;
  const isSafari = /^((?!chrome|chromium|edg|android).)*safari/i.test(ua);
  if (isSafari) return false;
  return true;
})();

/* ---------------------------------------------------------------------------
 * ② Snell 定律曲面高度剖面 LUT（squircle / convex / rim）
 * ------------------------------------------------------------------------- */
const LUT_SIZE = 128;
interface SurfaceLUTs {
  mag: Float32Array;
}
const lutCache = new Map<GlassProfile, SurfaceLUTs>();

function surfaceLUTs(profile: GlassProfile): SurfaceLUTs {
  const cached = lutCache.get(profile);
  if (cached) return cached;

  const mag = new Float32Array(LUT_SIZE);
  const n = 1.5; // 光学玻璃折射率
  const T = 0.62; // 板厚 / bezel 宽比
  const h =
    profile === 'squircle'
      ? (t: number) => Math.pow(1 - Math.pow(1 - t, 4), 0.25)
      : profile === 'convex'
        ? (t: number) => Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)))
        : (t: number) => 1 - (1 - t) * (1 - t);

  const eps = 1 / 1024;
  let max = 0;
  for (let i = 0; i < LUT_SIZE; i++) {
    const t = Math.max(i / (LUT_SIZE - 1), eps);
    const hi = Math.min(t + eps, 1);
    const lo = Math.max(t - eps, 0);
    const slope = ((h(hi) - h(lo)) / (hi - lo)) * T;
    if (profile === 'rim') {
      mag[i] = (1 - t) * (1 - t);
      max = Math.max(max, mag[i]);
    } else {
      const thetaI = Math.atan(Math.abs(slope));
      const sinT = Math.min(0.999, Math.sin(thetaI) / n);
      const delta = thetaI - Math.asin(sinT);
      mag[i] = h(t) * T * Math.tan(delta);
      max = Math.max(max, mag[i]);
    }
  }
  if (max > 0) {
    for (let i = 0; i < LUT_SIZE; i++) mag[i] /= max;
  }
  const res = { mag };
  lutCache.set(profile, res);
  return res;
}

/* ---------------------------------------------------------------------------
 * ③ 有符号距离场 SDF（超椭圆 squircle 与圆角 round）
 * ------------------------------------------------------------------------- */
interface SurfaceField {
  sd: number;
  nx: number;
  ny: number;
}

function surfaceField(
  px: number,
  py: number,
  bx: number,
  by: number,
  r: number,
  round: boolean,
  out: SurfaceField,
): void {
  const qx = Math.abs(px) - bx;
  const qy = Math.abs(py) - by;
  if (round && qx > 0 && qy > 0) {
    const len = Math.hypot(qx, qy) || 1;
    out.sd = len - r;
    out.nx = (Math.sign(px) * qx) / len;
    out.ny = (Math.sign(py) * qy) / len;
  } else if (qx > 0 && qy > 0) {
    const x3 = qx * qx * qx;
    const y3 = qy * qy * qy;
    const q = Math.pow(qx * x3 + qy * y3, 0.25);
    const len = Math.hypot(x3, y3) || 1;
    out.sd = ((q - r) * q * q * q) / len;
    out.nx = (Math.sign(px) * x3) / len;
    out.ny = (Math.sign(py) * y3) / len;
  } else {
    const ox = Math.max(qx, 0);
    const oy = Math.max(qy, 0);
    out.sd = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
    if (qx > qy) {
      out.nx = Math.sign(px);
      out.ny = 0;
    } else {
      out.nx = 0;
      out.ny = Math.sign(py);
    }
  }
}

/* ---------------------------------------------------------------------------
 * ④ 位移图烘焙（64 行分块 + LRU 缓存；支持单形状与 smin 容器合并场）
 * ------------------------------------------------------------------------- */
export interface BakedMap {
  url: string;
  maskUrl?: string;
  width: number;
  height: number;
  cssWidth: number;
  cssHeight: number;
  dpr: number;
  effectiveRadius: number;
}

export const MAP_CACHE_LIMIT = 64;
const mapCache = new Map<string, BakedMap>();

export type BakeQuality = 'interactive' | 'final';
const interactiveMap = new Map<string, BakedMap>();

function mapKey(w: number, h: number, dpr: number, g: GlassGeometry, quality: BakeQuality): string {
  return [
    w,
    h,
    dpr,
    quality === 'interactive' ? 'i' : 'f',
    g.bezel,
    g.radius,
    g.profile ?? 'squircle',
    g.corner ?? 'squircle',
    g.finish ?? 'classic',
    // §35：外观/材质因子全部纳入缓存键（参考仓 fieldKey 口径），
    // 避免换口味、明暗、雾霜或色散后复用旧位图；LRU 64 上限不变。
    g.appearanceKey ?? '',
    g.dispersion ?? 0,
    g.refractionScale ?? 1,
    g.frostScale ?? 1,
    fieldFingerprint(g.field),
  ].join('|');
}

function touchMap(key: string, value: BakedMap): void {
  mapCache.delete(key);
  mapCache.set(key, value);
  while (mapCache.size > MAP_CACHE_LIMIT) {
    const oldest = mapCache.keys().next().value;
    if (oldest === undefined) break;
    mapCache.delete(oldest);
  }
}

export function bakeDisplacementMap(
  cssWidth: number,
  cssHeight: number,
  dpr: number,
  g: GlassGeometry,
  quality: BakeQuality = 'final',
): BakedMap {
  const w = Math.max(2, Math.round(cssWidth));
  const h = Math.max(2, Math.round(cssHeight));
  const safeDpr = Math.min(2, Math.max(1, dpr));
  const key = mapKey(w, h, safeDpr, g, quality);
  if (quality === 'interactive') {
    const ih = interactiveMap.get(key);
    if (ih) return ih;
  } else {
    const hit = mapCache.get(key);
    if (hit) {
      touchMap(key, hit);
      return hit;
    }
  }

  const bakeStart = typeof performance !== 'undefined' ? performance.now() : 0;
  const halfShort = Math.min(w, h) / 2;
  const isCapsule = g.radius >= halfShort - 0.5;
  const effectiveRadius = isCapsule ? halfShort : Math.min(g.radius, halfShort);
  const round = isCapsule || g.corner === 'round';

  // §41：彻底移除旧 `w*h > 160_000 → 0.5` 的面积阈值降采样。
  // 旧路线把 1180×224 的吸附场压成 590×112，再由 feImage 的
  // preserveAspectRatio=none 拉伸回 CSS 尺寸，边缘折射位移与颈部遮罩都糊一档。
  // 现在基准恒为 CSS px 1:1（dispScale=1），交互期与静止期同分辨率（零停手精度跳变）。
  // 小面积高价值面（透镜 / 小球，≤50k px²）额外按 dpr 超采样，
  // 因为它们的烘焙成本可忽略；大面积场/卡片不随 dpr 放大——
  // 实测 dpr=2 全场 1:1 会把静止 p50 推到 133ms、拖拽 233ms（4fps），
  // 那是拿可用性换肉眼几乎无差的一档锐度，不划算。
  // feImage 仍声明 map.cssWidth/cssHeight（SVG userSpace = CSS px），无重建性放大。
  const activeField = g.field && g.field.members.length > 0 ? g.field : undefined;
  const dispScale = w * h <= 50_000 ? safeDpr : 1;
  const dw = Math.max(2, Math.round(w * dispScale));
  const dh = Math.max(2, Math.round(h * dispScale));
  const dBezel = Math.max(1, g.bezel * dispScale);
  const dRadius = effectiveRadius * dispScale;
  const dbx = dw / 2 - dRadius;
  const dby = dh / 2 - dRadius;

  // 若启用容器合并场，把成员坐标从 CSS px 缩放到位移图尺度
  const scaledField: GlassField | undefined = activeField
    ? {
        spacing: activeField.spacing * dispScale,
        union: activeField.union,
        // §35：所有容器场统一给克制颈部预算（缺省用 GlassFieldScope 默认值），
        // 旧路线「plan=undefined → 全局 smin」在生产链中彻底消失。
        restrained: {
          window: (activeField.restrained?.window ?? 12) * dispScale,
          radius: (activeField.restrained?.radius ?? 2.5) * dispScale,
          joinK: (activeField.restrained?.joinK ?? 0) * dispScale,
        },
        members: activeField.members.map((m) => ({
          x: m.x * dispScale,
          y: m.y * dispScale,
          w: m.w * dispScale,
          h: m.h * dispScale,
          radius: m.radius * dispScale,
        })),
      }
    : undefined;

  // §34/§35 颈部几何预算：每次烘焙只算一次，像素循环复用（零逐像素重算）。
  // §35：恒生成 plan，不再存在「undefined → 全局 smin」的旧路线。
  const neckPlan = scaledField ? buildNeckPlan(scaledField) : undefined;

  const dispCanvas = document.createElement('canvas');
  dispCanvas.width = dw;
  dispCanvas.height = dh;
  const dispCtx = dispCanvas.getContext('2d');
  const maskCanvas = scaledField ? document.createElement('canvas') : null;
  if (maskCanvas) {
    maskCanvas.width = dw;
    maskCanvas.height = dh;
  }
  const maskCtx = maskCanvas ? maskCanvas.getContext('2d') : null;
  const field: SurfaceField = { sd: 0, nx: 0, ny: 0 };
  const { mag: lut } = surfaceLUTs(g.profile ?? 'squircle');

  if (dispCtx) {
    const TILE_ROWS = 64;
    for (let y0 = 0; y0 < dh; y0 += TILE_ROWS) {
      const rows = Math.min(TILE_ROWS, dh - y0);
      const img = dispCtx.createImageData(dw, rows);
      const data = img.data;
      const maskImg = maskCtx ? maskCtx.createImageData(dw, rows) : null;
      const mData = maskImg ? maskImg.data : null;
      for (let py = y0; py < y0 + rows; py++) {
        for (let px = 0; px < dw; px++) {
          let nx = 0;
          let ny = 0;
          let mag = 0;
          const i = ((py - y0) * dw + px) * 4;
          if (scaledField) {
            const q = fieldGradient(px + 0.5, py + 0.5, scaledField, dBezel, neckPlan);
            const depth = -q.dist;
            const d = depth / dBezel;
            if (d >= 0 && d < 1) {
              const idx = Math.min(Math.round(d * (LUT_SIZE - 1)), LUT_SIZE - 1);
              // C1 平滑淡出：避免合并场与平坦内部相接处出现硬环
              mag = lut[idx] * smoothstep(1.0, 0.72, d);
              // 吸附融合区淡出：消除成员内轮廓接缝，由合并场遮罩提供完整融合边界
              const bridge = Math.max(0, q.raw - q.dist);
              mag *= 1 - smoothstep(
                Math.max(0.2, dBezel * 0.03),
                Math.max(2.0, dBezel * 0.42),
                bridge,
              );
              nx = q.nx;
              ny = q.ny;
            }
            if (mData) {
              // 抗锯齿合并场轮廓遮罩：使共享位移场在间隙处呈现真实液态颈部
              const cov = Math.max(0, Math.min(1, 0.5 - q.dist));
              mData[i] = 255;
              mData[i + 1] = 255;
              mData[i + 2] = 255;
              mData[i + 3] = Math.round(cov * 255);
            }
          } else {
            const cx = px + 0.5 - dw / 2;
            const cy = py + 0.5 - dh / 2;
            surfaceField(cx, cy, dbx, dby, dRadius, round, field);
            const depth = -field.sd;
            const d = depth / dBezel;
            if (d >= 0 && d < 1) {
              const idx = Math.min(Math.round(d * (LUT_SIZE - 1)), LUT_SIZE - 1);
              mag = lut[idx];
              nx = field.nx;
              ny = field.ny;
            }
          }
          // 向心采样（128 - nx * mag * 127）：边缘向中心聚光放大，避免外采涂抹
          data[i] = Math.round(128 - nx * mag * 127);
          data[i + 1] = Math.round(128 - ny * mag * 127);
          data[i + 2] = Math.round(128 - ny * mag * 127);
          data[i + 3] = 255;
        }
      }
      dispCtx.putImageData(img, 0, y0);
      if (maskCtx && maskImg) maskCtx.putImageData(maskImg, 0, y0);
    }
  }

  const baked: BakedMap = {
    url: dispCanvas.toDataURL('image/png'),
    maskUrl: maskCanvas ? maskCanvas.toDataURL('image/png') : undefined,
    width: dw,
    height: dh,
    cssWidth: w,
    cssHeight: h,
    dpr: safeDpr,
    effectiveRadius,
  };
  pushBakeTiming(typeof performance !== 'undefined' ? performance.now() - bakeStart : 0);
  if (quality === 'interactive') {
    interactiveMap.clear();
    interactiveMap.set(key, baked);
  } else {
    touchMap(key, baked);
  }
  return baked;
}

export function bakedMapCount(): number {
  return mapCache.size;
}

const bakeTimings: number[] = [];
export function getBakeTimings(): number[] {
  return [...bakeTimings];
}
function pushBakeTiming(ms: number): void {
  bakeTimings.push(ms);
  if (bakeTimings.length > 128) bakeTimings.shift();
}
export function clearBakedMaps(): void {
  mapCache.clear();
  interactiveMap.clear();
}

/* ---------------------------------------------------------------------------
 * ⑤ 文档级 SVG filter 注册表（userSpaceOnUse + RGB 色散 + 色调保护）
 * ------------------------------------------------------------------------- */
interface FilterEntry {
  id: string;
  node: SVGElement;
  refs: number;
  baseScale: number;
  dispersion: number;
}
const filterRegistry = new Map<string, FilterEntry>();
let rootSvg: SVGSVGElement | null = null;
let seq = 0;
const SVG_NS = 'http://www.w3.org/2000/svg';

const ISOLATE = {
  R: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',
  G: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0',
  B: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0',
};

function registryRoot(): SVGSVGElement | null {
  if (typeof document === 'undefined') return null;
  if (rootSvg && rootSvg.isConnected) return rootSvg;
  const existing = document.getElementById('md3e-liquid-glass-registry');
  if (existing) {
    rootSvg = existing as unknown as SVGSVGElement;
    return rootSvg;
  }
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

function el(name: string, attrs: Record<string, string | number>): SVGElement {
  const node = document.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

function filterKey(g: GlassGeometry, map: BakedMap): string {
  const baseScale = Math.round(g.refraction * (g.refractionScale ?? 1));
  const disp = Math.round((g.dispersion ?? 0) * 100) / 100;
  return [
    g.bezel,
    baseScale,
    disp,
    g.profile ?? 'squircle',
    g.corner ?? 'squircle',
    map.cssWidth,
    map.cssHeight,
  ].join('|');
}

function buildFilterTree(
  id: string,
  map: BakedMap,
  baseScale: number,
  dispersion: number,
): SVGElement {
  const filter = el('filter', {
    id,
    x: 0,
    y: 0,
    width: map.cssWidth,
    height: map.cssHeight,
    filterUnits: 'userSpaceOnUse',
    'color-interpolation-filters': 'sRGB',
  });

  const image = el('feImage', {
    x: 0,
    y: 0,
    width: map.cssWidth,
    height: map.cssHeight,
    preserveAspectRatio: 'none',
    result: 'dispmap',
  });
  image.setAttribute('href', map.url);
  filter.appendChild(image);

  if (dispersion > 0.01) {
    filter.appendChild(
      el('feDisplacementMap', {
        in: 'SourceGraphic',
        in2: 'dispmap',
        scale: baseScale * (1 - dispersion),
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        'data-disp-channel': 'R',
        result: 'dispR',
      }),
    );
    filter.appendChild(el('feColorMatrix', { in: 'dispR', values: ISOLATE.R, result: 'chR' }));

    filter.appendChild(
      el('feDisplacementMap', {
        in: 'SourceGraphic',
        in2: 'dispmap',
        scale: baseScale,
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        'data-disp-channel': 'G',
        result: 'dispG',
      }),
    );
    filter.appendChild(el('feColorMatrix', { in: 'dispG', values: ISOLATE.G, result: 'chG' }));

    filter.appendChild(
      el('feDisplacementMap', {
        in: 'SourceGraphic',
        in2: 'dispmap',
        scale: baseScale * (1 + dispersion),
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        'data-disp-channel': 'B',
        result: 'dispB',
      }),
    );
    filter.appendChild(el('feColorMatrix', { in: 'dispB', values: ISOLATE.B, result: 'chB' }));

    filter.appendChild(
      el('feComposite', {
        in: 'chR',
        in2: 'chG',
        operator: 'arithmetic',
        k2: 1,
        k3: 1,
        result: 'chRG',
      }),
    );
    filter.appendChild(
      el('feComposite', {
        in: 'chRG',
        in2: 'chB',
        operator: 'arithmetic',
        k2: 1,
        k3: 1,
      }),
    );
  } else {
    filter.appendChild(
      el('feDisplacementMap', {
        in: 'SourceGraphic',
        in2: 'dispmap',
        scale: baseScale,
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        'data-disp-channel': 'G',
      }),
    );
  }

  return filter;
}

/* ---------------------------------------------------------------------------
 * §40 同步场遮罩：拖拽期用 SVG <mask> DOM 直接表达成员轮廓 + 颈部，
 * 取代 `mask-image: url(data:image/png;...)` 的异步位图解码。
 * 位图解码会滞后 1~N 帧，造成「图标先动、玻璃底板后动」的分层速度差；
 * SVG 节点属性在同一 rAF 内命令式写入，与图标 DOM 同帧合成，整体无速度差。
 * 位移图（feImage）仍按帧更新，其解码只影响内部像素弯折，不影响轮廓。
 * ------------------------------------------------------------------------- */
export const FIELD_SYNC_MASK_ID = 'md3e-glass-field-sync-mask';

export interface FieldMaskShape {
  x: number; y: number; w: number; h: number; radius: number;
}
export interface FieldMaskNeck {
  ax: number; ay: number; bx: number; by: number; radius: number;
}

export function ensureFieldMaskSync(
  width: number,
  height: number,
  shapes: FieldMaskShape[],
  necks: FieldMaskNeck[],
): string {
  const defs = registryRoot()?.querySelector('defs');
  if (!defs || !shapes.length) return '';
  let mask = defs.querySelector<SVGElement>(`#${FIELD_SYNC_MASK_ID}`);
  if (!mask) {
    mask = el('mask', {
      id: FIELD_SYNC_MASK_ID,
      maskUnits: 'userSpaceOnUse',
      maskContentUnits: 'userSpaceOnUse',
      x: 0, y: 0, width, height,
      'color-interpolation': 'sRGB',
    });
    defs.appendChild(mask);
  }
  mask.setAttribute('width', String(width));
  mask.setAttribute('height', String(height));
  while (mask.firstChild) mask.removeChild(mask.firstChild);
  for (const s of shapes) {
    mask.appendChild(el('rect', {
      x: s.x, y: s.y, width: s.w, height: s.h,
      rx: s.radius, ry: s.radius, fill: '#fff',
    }));
  }
  for (const n of necks) {
    if (n.radius <= 0) continue;
    mask.appendChild(el('line', {
      x1: n.ax, y1: n.ay, x2: n.bx, y2: n.by,
      stroke: '#fff', 'stroke-width': 2 * n.radius, 'stroke-linecap': 'round',
    }));
  }
  return FIELD_SYNC_MASK_ID;
}

/* ---------------------------------------------------------------------------
 * §44 成员级位移图组合 —— 去掉交互期整场重烘焙
 * ---------------------------------------------------------------------------
 * 旧路径每帧 `bakeDisplacementMap(1188×224)`：26 万像素逐点 fieldGradient
 * + 两次 canvas.toDataURL(PNG)，实测真 Chrome 长任务 150~520ms、rAF p50 50~166ms，
 * 正是用户说的「卡一下」和「很掉帧」。
 *
 * 圆形/圆角矩形的边缘折射位移场是平移不变的，只依赖尺寸与 profile/bezel。
 * 故按尺寸预烘焙一张静态成员位移图（mapCache 复用、解码一次），
 * filter 内用「feFlood 中性灰 + N 个 feImage(固定 href、只改 x/y/w/h) + feMerge」
 * 组合出 in2=dispmap；下游 feDisplacementMap 完全不动。
 * 每帧只有十几次 setAttribute，无像素循环、无 PNG 编码、无 href 换链。
 * Chrome 153 最小实验证实：改 feImage 的 x 即可同步移动折射，且 backdrop-filter 生效。
 * 静止期由 restoreFieldBitmap 还原整场烘焙位图，保持 §34/§39 像素口径。
 * ------------------------------------------------------------------------- */
export function bakeMemberDisplacementMap(
  w: number,
  h: number,
  dpr: number,
  radius: number,
  profile: GlassProfile,
  bezel: number,
): string {
  const spec: GlassComponentSpec = {
    name: 'FieldMember',
    tier: 'control',
    ...GLASS_TIERS.control,
    radius,
    profile,
    bezel,
    dispersion: 0,
  };
  return bakeDisplacementMap(w, h, dpr, spec).url;
}

/**
 * §47 轮廓光图（Specular map）—— 回读参考实现后的架构修正
 * --------------------------------------------------------------------------
 * liquid-glass-svg 的做法：折射剖面「只跟离边缘多远有关」，采样成一维 LUT
 * 后**沿整个边框复用**；方向性的高光不进折射通道，而是由独立的
 * specular map 承载（"A second image holds the rim light … composited over
 * the refracted backdrop"）。optics spec 亦要求 clip / border / hit shape
 * 共用同一轮廓，且「nothing outside the edge is ever sampled」。
 *
 * 我们旧版把整圈入射光环塞进 **backdrop**（§46 的 inset 兄弟层），于是它
 * 与半透明小球底、只在左侧的轨道胶囊叠在一起再被 feDisplacementMap 搬动：
 * 不同方位搬到的内容不同 → 轮廓外一圈亮度沿方位不均（命令行实测外侧环带
 * CV 0.060）。修法是把轮廓光改成**滤镜链最后一跳的固定位图**：
 * 强度只由「离轮廓的距离」这一条 LUT 决定，与 backdrop 内容完全解耦，
 * 因此整圈严格均匀；真实折射仍由 feDisplacementMap 独立完成。
 */
const specularCache = new Map<string, string>();
export function bakeSpecularMap(w: number, h: number, dpr: number, strength = 0.62): string {
  const key = `${w}x${h}@${dpr}|${strength.toFixed(2)}`;
  const hit = specularCache.get(key);
  if (hit) return hit;
  const W = Math.max(2, Math.round(w)), H = Math.max(2, Math.round(h));
  const scale = Math.min(2, Math.max(1, dpr));
  const c = document.createElement('canvas');
  c.width = W * scale; c.height = H * scale;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(c.width, c.height);
  const a = img.data, R = Math.min(c.width, c.height) / 2;
  const cx = c.width / 2, cy = c.height / 2;
  const s = (v: number) => { const q = Math.max(0, Math.min(1, v)); return q * q * (3 - 2 * q); };
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const i = (y * c.width + x) * 4;
      const q = (R - Math.hypot(x + 0.5 - cx, y + 0.5 - cy)) / R; // 0=轮廓 1=中心
      // 一维 LUT：细亮带，双侧 smoothstep 羽化（边缘 0 厚 → 跨界连续）
      const m = s(q / 0.045) * (1 - s((q - 0.045) / 0.14));
      a[i] = 255; a[i + 1] = 255; a[i + 2] = 255;
      a[i + 3] = Math.round(m * 255 * strength);
    }
  }
  ctx.putImageData(img, 0, 0);
  const url = c.toDataURL('image/png');
  if (specularCache.size > 32) specularCache.delete(specularCache.keys().next().value!);
  specularCache.set(key, url);
  return url;
}

/** 把轮廓光图作为滤镜链最后一跳叠加在折射结果之上（幂等、可重绑尺寸） */
export function attachSpecularMap(filterId: string, url: string, w: number, h: number): boolean {
  const filter = filterId ? document.getElementById(filterId) : null;
  if (!filter || !url) return false;
  filter.querySelectorAll('[data-md3e-specular]').forEach((n) => n.remove());
  const disp = filter.querySelector('feDisplacementMap');
  if (!disp) return false;
  disp.setAttribute('result', 'md3e-refracted');
  const img = el('feImage', {
    'data-md3e-specular': 'map', x: '0', y: '0',
    width: String(w), height: String(h), preserveAspectRatio: 'none',
    href: url, result: 'md3e-specular',
  });
  const over = el('feComposite', {
    'data-md3e-specular': 'over', in: 'md3e-specular',
    in2: 'md3e-refracted', operator: 'over',
  });
  filter.appendChild(img);
  filter.appendChild(over);
  return true;
}

/**
 * §45 颈部折射：官方「bevel normal is the gradient of the merged field,
 * so the neck between two panels is lit as one continuous rim」。
 * §44 成员组合把 in2 变成中性灰 + 成员静图后，颈部区域是纯中性灰 →
 * 拖拽最需要看吸附时，颈部恰是唯一没有折射的死白线。
 * 按量化尺寸烘焙细长 rim 静图（mapCache 复用），作为额外 feMerge 节点
 * 给颈部同款边缘位移，颈部便被照亮为连续 rim 而非贴上去的线。
 */
export function bakeNeckDisplacementMap(len: number, thick: number, dpr: number): string {
  const w = Math.max(6, Math.round(len));
  const h = Math.max(3, Math.round(thick));
  const spec: GlassComponentSpec = {
    name: 'FieldNeck',
    tier: 'control',
    ...GLASS_TIERS.control,
    profile: 'rim',
    corner: 'round',
    radius: h / 2,
    bezel: Math.max(2, h / 2),
    dispersion: 0,
  };
  return bakeDisplacementMap(w, h, dpr, spec).url;
}

/** 交互帧：给颈部挂上同场折射（仅近水平颈部，斜颈回退到 mask 轮廓） */
export function rebindFieldNecks(
  filterId: string,
  necks: FieldMaskNeck[],
  dpr: number,
): number {
  const filter = filterId ? document.getElementById(filterId) : null;
  const merge = filter?.querySelector('feMerge[result="dispmap"]');
  if (!filter || !merge) return 0;
  const horiz = necks.filter((n) => n.radius > 0.3 && Math.abs(n.by - n.ay) <= 2).slice(0, 4);
  let nodes = [...filter.querySelectorAll<SVGElement>('feImage[data-md3e-field-neck]')];
  while (nodes.length > horiz.length) {
    const n = nodes.pop()!;
    merge.querySelector(`feMergeNode[in="${n.getAttribute('result')}"]`)?.remove();
    n.remove();
  }
  for (let i = nodes.length; i < horiz.length; i++) {
    const n = el('feImage', {
      'data-md3e-field-neck': String(i), preserveAspectRatio: 'none', result: `field-n${i}`,
    });
    filter.insertBefore(n, merge);
    merge.appendChild(el('feMergeNode', { in: `field-n${i}` }));
    nodes.push(n);
  }
  horiz.forEach((k, i) => {
    const n = nodes[i];
    const x = Math.min(k.ax, k.bx), w = Math.abs(k.bx - k.ax);
    const h = 2 * k.radius;
    const url = bakeNeckDisplacementMap(w, h, dpr);
    if (n.getAttribute('href') !== url) n.setAttribute('href', url);
    n.setAttribute('x', String(x));
    n.setAttribute('y', String((k.ay + k.by) / 2 - h / 2));
    n.setAttribute('width', String(w));
    n.setAttribute('height', String(h));
  });
  return horiz.length;
}

/** 交互帧：把容器 filter 的 in2 组装成「中性灰 + 成员静图」，只更新位置属性 */
export function rebindFieldMembers(
  filterId: string,
  width: number,
  height: number,
  shapes: FieldMaskShape[],
  urlFor: (s: FieldMaskShape) => string,
): boolean {
  const filter = filterId ? document.getElementById(filterId) : null;
  if (!filter || !shapes.length) return false;
  filter.setAttribute('width', String(width));
  filter.setAttribute('height', String(height));

  if (filter.getAttribute('data-md3e-field-members') !== '1') {
    /* 首次：把单 feImage 换成「flood + N feImage + feMerge(result=dispmap)」 */
    filter.querySelectorAll('feImage').forEach((n) => n.remove());
    const frag = document.createDocumentFragment();
    frag.appendChild(el('feFlood', {
      'flood-color': 'rgb(128,128,128)', result: 'field-neutral',
    }));
    shapes.forEach((_, i) => frag.appendChild(el('feImage', {
      'data-md3e-field-member': String(i),
      preserveAspectRatio: 'none', result: `field-m${i}`,
    })));
    const merge = el('feMerge', { result: 'dispmap' });
    merge.appendChild(el('feMergeNode', { in: 'field-neutral' }));
    shapes.forEach((_, i) => merge.appendChild(el('feMergeNode', { in: `field-m${i}` })));
    frag.appendChild(merge);
    filter.insertBefore(frag, filter.firstChild);
    filter.querySelectorAll('feDisplacementMap').forEach((n) => n.setAttribute('in2', 'dispmap'));
    filter.setAttribute('data-md3e-field-members', '1');
  }

  let nodes = [...filter.querySelectorAll<SVGElement>('feImage[data-md3e-field-member]')];
  const merge = filter.querySelector('feMerge[result="dispmap"]');
  if (nodes.length !== shapes.length && merge) {
    // 成员数变化（切换场景）时补齐/裁剪 feImage 与 feMergeNode
    while (nodes.length > shapes.length) {
      nodes[nodes.length - 1].remove();
      merge.querySelector(`feMergeNode[in="field-m${nodes.length - 1}"]`)?.remove();
      nodes.pop();
    }
    for (let i = nodes.length; i < shapes.length; i++) {
      const node = el('feImage', {
        'data-md3e-field-member': String(i), preserveAspectRatio: 'none', result: `field-m${i}`,
      });
      filter.insertBefore(node, merge);
      merge.appendChild(el('feMergeNode', { in: `field-m${i}` }));
      nodes.push(node);
    }
  }
  shapes.forEach((s, i) => {
    const node = nodes[i];
    if (!node) return;
    const url = urlFor(s);
    if (url && node.getAttribute('href') !== url) node.setAttribute('href', url);
    node.setAttribute('x', String(s.x));
    node.setAttribute('y', String(s.y));
    node.setAttribute('width', String(s.w));
    node.setAttribute('height', String(s.h));
  });
  return true;
}

/** 静止期：还原单 feImage + 整场烘焙位图（§34 遮罩像素验收与静态折射口径） */
export function restoreFieldBitmap(filterId: string, map: BakedMap, g: GlassGeometry): boolean {
  const filter = filterId ? document.getElementById(filterId) : null;
  if (!filter || !map.url) return false;
  if (filter.getAttribute('data-md3e-field-members') === '1') {
    filter.querySelectorAll('feImage[data-md3e-field-member],feImage[data-md3e-field-neck]').forEach((n) => n.remove());
    filter.querySelector('feFlood[result="field-neutral"]')?.remove();
    filter.querySelector('feMerge[result="dispmap"]')?.remove();
    const img = el('feImage', {
      x: 0, y: 0, width: map.cssWidth, height: map.cssHeight,
      preserveAspectRatio: 'none', result: 'dispmap',
    });
    img.setAttribute('href', map.url);
    filter.insertBefore(img, filter.firstChild);
    filter.querySelectorAll('feDisplacementMap').forEach((n) => n.setAttribute('in2', 'dispmap'));
    filter.removeAttribute('data-md3e-field-members');
  }
  return rebindGlassFilter(filterId, map, g);
}

const baseScales = new Map<string, { scale: number; dispersion: number }>();

export function ensureGlassFilter(g: GlassGeometry, map: BakedMap): string {
  const root = registryRoot();
  const defs = root?.querySelector('defs');
  if (!defs || !map.url) return '';
  const key = filterKey(g, map);
  const hit = filterRegistry.get(key);
  if (hit) {
    hit.refs += 1;
    return hit.id;
  }

  const id = `md3e-glass-${++seq}`;
  const baseScale = g.refraction * (g.refractionScale ?? 1);
  const dispersion = g.dispersion ?? 0;
  const node = buildFilterTree(id, map, baseScale, dispersion);
  defs.appendChild(node);
  filterRegistry.set(key, { id, node, refs: 1, baseScale, dispersion });
  baseScales.set(id, { scale: baseScale, dispersion });
  return id;
}

/**
 * 容器级 filter 原位重绑：只更新既有 <filter> 的 feImage href/尺寸 与 scale，
 * 避免成员移动或 spacing 滑动时反复增删 <filter> DOM 节点。
 */
export function rebindGlassFilter(id: string, map: BakedMap, g: GlassGeometry): boolean {
  if (!id || !map.url || typeof document === 'undefined') return false;
  const filter = document.getElementById(id);
  if (!filter) return false;
  filter.setAttribute('width', String(map.cssWidth));
  filter.setAttribute('height', String(map.cssHeight));
  const img = filter.querySelector('feImage');
  if (!img) return false;
  img.setAttribute('href', map.url);
  img.setAttribute('width', String(map.cssWidth));
  img.setAttribute('height', String(map.cssHeight));
  const scale = g.refraction * (g.refractionScale ?? 1);
  const dispersion = g.dispersion ?? 0;
  baseScales.set(id, { scale, dispersion });
  setFilterScale(id, scale);
  return true;
}

/** 容器级唯一 filter：一个容器一棵树，成员共享；组合变化走 rebindGlassFilter */
export function ensureContainerFilter(g: GlassGeometry, map: BakedMap): string {
  const root = registryRoot();
  const defs = root?.querySelector('defs');
  if (!defs || !map.url) return '';
  const scale = g.refraction * (g.refractionScale ?? 1);
  const dispersion = g.dispersion ?? 0;
  const key = ['field', g.bezel, Math.round(scale), Math.round(dispersion * 100), g.appearanceKey ?? ''].join('|');
  const hit = filterRegistry.get(key);
  if (hit) {
    hit.refs += 1;
    rebindGlassFilter(hit.id, map, g);
    return hit.id;
  }
  const id = `md3e-glass-field-${++seq}`;
  const node = buildFilterTree(id, map, scale, dispersion);
  defs.appendChild(node);
  baseScales.set(id, { scale, dispersion });
  filterRegistry.set(key, { id, node, refs: 1, baseScale: scale, dispersion });
  return id;
}

export function releaseGlassFilter(id: string): void {
  for (const [k, entry] of filterRegistry.entries()) {
    if (entry.id !== id) continue;
    entry.refs -= 1;
    if (entry.refs <= 0) {
      entry.node.remove();
      filterRegistry.delete(k);
      baseScales.delete(id);
    }
    break;
  }
}

/* ---------------------------------------------------------------------------
 * ⑥ 独立弹簧槽位池（避免多实例共享 filter 串味）
 * ------------------------------------------------------------------------- */
export const SPRING_SLOT_CAP = 4;
interface SpringSlot {
  id: string;
  node: SVGElement;
  busy: boolean;
  base: number;
  dispersion: number;
}
const springSlots: SpringSlot[] = [];
let slotSeq = 0;

export function acquireSpringSlot(g: GlassGeometry, map: BakedMap): string {
  const root = registryRoot();
  const defs = root?.querySelector('defs');
  if (!defs || !map.url) return '';

  const base = g.refraction * (g.refractionScale ?? 1);
  const dispersion = g.dispersion ?? 0;
  let slot = springSlots.find((s) => !s.busy);

  if (!slot) {
    if (springSlots.length >= SPRING_SLOT_CAP) return '';
    const id = `md3e-glass-spring-${++slotSeq}`;
    const node = buildFilterTree(id, map, base, dispersion);
    defs.appendChild(node);
    slot = { id, node, busy: true, base, dispersion };
    springSlots.push(slot);
    baseScales.set(id, { scale: base, dispersion });
    return id;
  }

  // 重建槽位树结构以适配当前规格（包括尺寸和是否启用色散）
  const newNode = buildFilterTree(slot.id, map, base, dispersion);
  slot.node.replaceWith(newNode);
  slot.node = newNode;
  slot.busy = true;
  slot.base = base;
  slot.dispersion = dispersion;
  baseScales.set(slot.id, { scale: base, dispersion });
  return slot.id;
}

export function releaseSpringSlot(id: string): void {
  const slot = springSlots.find((x) => x.id === id);
  if (!slot) return;
  slot.busy = false;
  setFilterScale(slot.id, slot.base);
}

export function getFilterBaseScale(filterId: string): number {
  return baseScales.get(filterId)?.scale ?? 0;
}

export function setFilterScale(filterId: string, scale: number): boolean {
  if (!filterId || typeof document === 'undefined') return false;
  const filter = document.getElementById(filterId);
  if (!filter) return false;
  const disp = baseScales.get(filterId)?.dispersion ?? 0;
  const maps = filter.querySelectorAll('feDisplacementMap');
  if (maps.length === 0) return false;

  const safeScale = Math.max(0, scale);
  maps.forEach((node) => {
    const ch = node.getAttribute('data-disp-channel');
    const factor =
      ch === 'R' ? 1 - disp : ch === 'B' ? 1 + disp : 1;
    node.setAttribute('scale', (safeScale * factor).toFixed(2));
  });
  return true;
}

/* ---------------------------------------------------------------------------
 * ⑦ 无障碍与性能调度
 * ------------------------------------------------------------------------- */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

export function prefersReducedTransparency(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-transparency: reduce)').matches)
  );
}

export interface GlassPerfPolicy {
  activeLensCap: number;
  viewportCulling: boolean;
  idlePrewarm: boolean;
  respectReducedMotion: boolean;
}

export const DEFAULT_GLASS_PERF: GlassPerfPolicy = {
  activeLensCap: 16,
  viewportCulling: true,
  idlePrewarm: true,
  respectReducedMotion: true,
};

const activeLenses = new Set<string>();
let policy = { ...DEFAULT_GLASS_PERF };

export function setGlassPerfPolicy(p: Partial<GlassPerfPolicy>): void {
  policy = { ...policy, ...p };
}

export function getGlassPerfPolicy(): GlassPerfPolicy {
  return { ...policy };
}

export function acquireLens(token: string): boolean {
  if (activeLenses.has(token)) return true;
  if (activeLenses.size >= policy.activeLensCap) return false;
  activeLenses.add(token);
  return true;
}

export function releaseLens(token: string): void {
  activeLenses.delete(token);
}

export function activeLensCount(): number {
  return activeLenses.size;
}

export function schedulePrewarm(job: () => void): void {
  if (typeof window === 'undefined') return;
  if (!policy.idlePrewarm) {
    job();
    return;
  }
  const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
  if (w.requestIdleCallback) w.requestIdleCallback(() => job());
  else window.setTimeout(job, 0);
}

export function glassDebug() {
  return {
    bakedMaps: mapCache.size,
    filters: filterRegistry.size,
    springSlots: springSlots.length,
    springBusy: springSlots.filter((x) => x.busy).length,
    activeLenses: activeLenses.size,
  };
}

export type GlassCSSVars = Record<string, string | number | undefined>;

export interface GlassSurfaceStyle {
  host: GlassCSSVars;
  layer: { rest: GlassCSSVars; active: GlassCSSVars };
  filterId: string;
}

export interface GlassSurfaceLook {
  mode: 'matte' | 'liquid' | 'dessert';
  syrup?: string;
  frost?: number;
}

export function glassSurfaceStyle(
  spec: GlassComponentSpec,
  filterId: string,
  look: GlassSurfaceLook = { mode: 'liquid' },
  effectiveRadius?: number,
  restingFilterId?: string,
): GlassSurfaceStyle {
  const rad = effectiveRadius ?? spec.radius;
  const borderRadius = spec.tier === 'ambient' ? '0px' : rad >= 900 ? '9999px' : `${rad}px`;
  const blurPx = (spec.frost * 5 * (look.frost ?? 1)).toFixed(2);

  const host: GlassCSSVars = {
    '--md3e-glass-bezel': `${spec.bezel}px`,
    '--md3e-glass-frost': String(spec.frost),
    '--md3e-glass-radius': borderRadius,
    position: 'relative',
    borderRadius,
    isolation: 'isolate',
  };

  const rest: GlassCSSVars = {
    position: 'absolute',
    inset: '0',
    pointerEvents: 'none',
    borderRadius,
    backgroundColor:
      look.mode === 'matte'
        ? 'transparent'
        : look.mode === 'dessert' && look.syrup
          ? look.syrup
          : `rgba(255,255,255,${(spec.frost * 0.14).toFixed(3)})`,
    transition: 'background-color 180ms ease',
  };
  /* §39：光学舞台 `refraction="always"` 面的静止常驻边缘折射。
     与 active 共用已烘焙位移图（同一个 filterId，零新增 filter def），
     仅强度略收敛；不占用 acquireLens 的交互名额（activeLensCap=3）。
     控件（Switch/Slider/ Button）由 controlBridge 管理，不受此影响。 */
  if (restingFilterId && look.mode !== 'matte' && supportsBackdropRefraction) {
    const preBlur = Number(blurPx) > 0.05 ? `blur(${blurPx}px) saturate(1.24) ` : 'saturate(1.18) ';
    rest.backdropFilter = `${preBlur}url(#${restingFilterId})`;
    rest.WebkitBackdropFilter = rest.backdropFilter;
  }

  const active: GlassCSSVars = {};
  if (filterId && look.mode !== 'matte' && supportsBackdropRefraction) {
    const preBlur = Number(blurPx) > 0.05 ? `blur(${blurPx}px) saturate(1.28) ` : 'saturate(1.22) ';
    active.backdropFilter = `${preBlur}url(#${filterId})`;
    active.WebkitBackdropFilter = active.backdropFilter;
  } else if (look.mode !== 'matte') {
    active.backdropFilter = `blur(${Math.max(4, Number(blurPx) * 2).toFixed(1)}px) saturate(1.28)`;
    active.WebkitBackdropFilter = active.backdropFilter;
  }

  return { host, layer: { rest, active }, filterId };
}

/* ---------------------------------------------------------------------------
 * ⑧ 速度形变桥（MotionWarpBridge）—— 拖拽速度驱动果冻弹性缩放
 * ------------------------------------------------------------------------- */
const WARP_BRIDGE_LIMITS = Object.freeze({
  speedRef: 1.6,
  stretch: 0.14,
  skewDeg: 3.5,
});

interface WarpItem {
  s: { value: number; velocity: number; target: number };
  raf: number;
  last: number;
  pressed: boolean;
  px: number;
  py: number;
  pt: number;
  vx: number;
  vy: number;
}

export interface MotionWarpBridge {
  sample(el: HTMLElement, x: number, y: number, t: number): void;
  settle(el: HTMLElement): void;
  destroy(): void;
}

export function createMotionWarpBridge(): MotionWarpBridge {
  const items = new Map<HTMLElement, WarpItem>();
  const vars = ['--md3e-warp-sx', '--md3e-warp-sy', '--md3e-warp-skew'];
  const clear = (el: HTMLElement) => {
    vars.forEach((v) => el.style.removeProperty(v));
    el.removeAttribute('data-md3e-warping');
  };

  const stop = (el: HTMLElement, it: WarpItem) => {
    it.pressed = false;
    if (it.raf) cancelAnimationFrame(it.raf);
    it.raf = 0;
    it.last = 0;
    it.s.value = 1;
    it.s.velocity = 0;
    it.s.target = 1;
    clear(el);
  };

  const loop = (el: HTMLElement, it: WarpItem, now: number) => {
    const dt = it.last ? (now - it.last) / 1000 : 1 / 60;
    it.last = now;
    const running = stepSpring(it.s, dt, M3_SPRING_EXPRESSIVE_FAST);
    const k = it.s.value - 1;
    const speed = Math.min(1, Math.hypot(it.vx, it.vy) / WARP_BRIDGE_LIMITS.speedRef);
    const dir = speed > 0.001 ? (Math.abs(it.vx) >= Math.abs(it.vy) ? 0 : 1) : -1;
    const sx =
      dir === 0
        ? 1 + Math.abs(k) * WARP_BRIDGE_LIMITS.stretch * speed * 4.5
        : 1 - Math.abs(k) * WARP_BRIDGE_LIMITS.stretch * speed * 2.2;
    const sy =
      dir === 1
        ? 1 + Math.abs(k) * WARP_BRIDGE_LIMITS.stretch * speed * 4.5
        : 1 - Math.abs(k) * WARP_BRIDGE_LIMITS.stretch * speed * 2.2;
    const skew = k * WARP_BRIDGE_LIMITS.skewDeg * (it.vx >= 0 ? 1 : -1);
    el.setAttribute('data-md3e-warping', '1');
    el.style.setProperty(vars[0], sx.toFixed(4));
    el.style.setProperty(vars[1], sy.toFixed(4));
    el.style.setProperty(vars[2], `${skew.toFixed(3)}deg`);
    const done = !running && !it.pressed && Math.abs(it.s.value - 1) < 0.001;
    if (done) {
      it.raf = 0;
      it.last = 0;
      clear(el);
      return;
    }
    it.raf = requestAnimationFrame((t) => loop(el, it, t));
  };

  const kick = (el: HTMLElement, it: WarpItem) => {
    if (!it.raf) {
      it.last = 0;
      it.raf = requestAnimationFrame((t) => loop(el, it, t));
    }
  };

  return {
    sample(el, x, y, t) {
      if (prefersReducedMotion()) return;
      let it = items.get(el);
      if (!it) {
        it = {
          s: { value: 1, velocity: 0, target: 1 },
          raf: 0,
          last: 0,
          pressed: false,
          px: 0,
          py: 0,
          pt: 0,
          vx: 0,
          vy: 0,
        };
        items.set(el, it);
      }
      if (it.pt) {
        const dt = Math.max(1, t - it.pt);
        it.vx = (x - it.px) / dt;
        it.vy = (y - it.py) / dt;
        it.s.target =
          1 + Math.min(0.12, (Math.hypot(it.vx, it.vy) / WARP_BRIDGE_LIMITS.speedRef) * 0.12);
      }
      it.px = x;
      it.py = y;
      it.pt = t;
      it.pressed = true;
      kick(el, it);
    },
    settle(el) {
      const it = items.get(el);
      if (!it) return;
      it.pressed = false;
      it.pt = 0;
      it.vx = 0;
      it.vy = 0;
      it.s.target = 1;
      if (it.raf) return;
      clear(el);
    },
    destroy() {
      for (const [el, it] of items) stop(el, it);
      items.clear();
    },
  };
}
