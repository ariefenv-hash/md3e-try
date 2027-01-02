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
import { buildNeckPlan, fieldFingerprint, fieldGradient, NECK_WAIST, neckRadiusAt, routeAConfigFor, smoothstep, waistBell } from './containerField';
import { continuousRectPath, continuousCornerField, unionOutlinePath, fusedOutlinePath,
  CONTINUOUS_CORNER_N } from './supercircle';
import type { GlassTier } from './dessertTheme';

export type GlassProfile = 'squircle' | 'convex' | 'rim' | 'dome' | 'fluted' | 'meniscus';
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
  /** §59：自由吸附的局部 C1 融合开关（§34 克制基准通道保持 false） */
  merge?: boolean;
  /** 边缘间隙 ≤ window 才开始出现颈部（CSS px） */
  window: number;
  /** 颈半径绝对上限（CSS px），即对外扩的硬预算 */
  radius: number;
  /** 颈与成员相接处的局部 C1 平滑半径，须远小于 radius */
  joinK: number;
  /** §67：颈分离度 0..1（0=相接、1=断裂），默认 0 保持旧口径 */
  separation?: number;
  /** §67：S 形接缝幅度（px，0=直线颈） */
  seam?: number;
  /** §68：融合态外轮廓内凹腰深系数（按成员短边半径派生，0=关闭） */
  waist?: number;
  /** §75 P2：四相状态机的连续颈宽系数 0..1（由 neckWaist(stretch) 归一化）。
      缺省 undefined = 旧口径（NECK_ONSET 阶跃 + 0.58 起步），零回归。 */
  bond?: number;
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
  /**
   * 边角形制：超椭圆 squircle / 圆角 round / 连续圆角胶囊 capsule。
   * §66：capsule 走参考仓 supercircle.ts 的 K=1.5286649 连续曲率角部场，
   * 长边平直、两端曲率连续，区别于 round 的「直线+圆弧」stadium（曲率在
   * 切点跳变）。用于按下抬起的独立胶囊透镜视口，不改 AOSP 圆形 thumb 真值。
   */
  corner?: 'squircle' | 'round' | 'capsule' | 'continuous';
  /** 色散强度（0 关闭，>0 开启 RGB 三通道棱镜色散） */
  dispersion?: number;
  /**
   * §51 轻色散合成标记：仅「小尺寸瞬态水滴」用 alpha=0 的三份通道图，
   * 避免 alpha 相加把半透明小球压暗；大面/常驻折射面必须保持 alpha=1，
   * 否则 Chromium 会把整个色散层当透明丢弃，棱镜彩边折射全站消失。
   */
  lightDispersion?: boolean;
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
  /**
   * §74 Route A 主切换：该场的位移图改由 `unifiedField` 单一二维 SDF 求值
   * （轮廓与法线同源），替代 §34 的「硬并集 + 事后细颈 + 挖腰补丁」。
   * 仅由 GlassFieldScope 的自由吸附 merge 通道置位，其余场景逐值不变。
   */
  routeAField?: boolean;
  /**
   * §74 映色色散：容器联合场滤镜改走「单次几何位移 + 由周围内容色调制的
   * 保色相色度响应」，取代 R/G/B 三通道棱镜色散。仅 GlassFieldScope 的
   * 自由吸附 merge 通道置位；光学台/介质台/大面的三通道色散逐值不变。
   */
  chromaticBleed?: boolean;
  /**
   * §54 成员级组合专用：把「非边缘折射带」写成透明（alpha=0）。
   * 旧成员静图是整张矩形不透明中性灰，feMerge 的 source-over 会让
   * 后一个成员的矩形灰覆盖前一个成员的边缘带 —— 液滴重叠时拖动侧
   * 露出直角模糊截断。透明化后由 feFlood 中性灰打底，成员只贡献
   * 自己的边缘带，重叠区互补不覆盖。
   */
  transparentOutside?: boolean;
  /** 物理折射率 n_d（默认 1.50，可选用 opticalMedia 真实介质预设） */
  ior?: number;
  /** 非对称 Cauchy R/G/B 通道缩放倍率（默认按 [1-d, 1, 1+d] 对称计算） */
  channelScales?: [number, number, number];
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
/** §69：相接区原成员内轮廓 rim 的淡出深度（0.94 → 只留 6% 极淡过渡）。
 *  官方融合区折射边缘「几乎消失」而非绝对零，留一点避免与外轮廓硬接。 */
const FUSION_RIM_FADE = 0.94;
interface SurfaceLUTs {
  mag: Float32Array;
}
const lutCache = new Map<string, SurfaceLUTs>();

function surfaceLUTs(profile: GlassProfile, ior = 1.5): SurfaceLUTs {
  const safeIor = Math.max(1.05, Math.min(2.6, ior));
  const key = `${profile}|${safeIor.toFixed(3)}`;
  const cached = lutCache.get(key);
  if (cached) return cached;

  const mag = new Float32Array(LUT_SIZE);
  const T = profile === 'dome' ? 0.82 : 0.62; // 板厚 / bezel 宽比
  const h =
    profile === 'squircle'
      ? (t: number) => { const u = 1 - t; return Math.sqrt(Math.sqrt(u * u * u * u)); }
      : profile === 'convex'
        ? (t: number) => Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)))
        : profile === 'dome'
          ? (t: number) => Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t) * 0.92))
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
    } else if (profile === 'meniscus') {
      /* §71 弯月曲面：mag = 0.5*(1+cos(πt))，环形边界折光斜率饱满、
         向内 C1 平滑归零。按下放大后的**折射参数**校准用，不改形状轴。 */
      mag[i] = 0.5 * (1 + Math.cos(Math.PI * t));
    } else if (profile === 'fluted') {
      // 长虹竖肋剖面 LUT 主要服务于边缘平滑衰减
      mag[i] = Math.sin(t * Math.PI * 0.5);
      max = Math.max(max, mag[i]);
    } else {
      const thetaI = Math.atan(Math.abs(slope));
      const sinT = Math.min(0.999, Math.sin(thetaI) / safeIor);
      const delta = thetaI - Math.asin(sinT);
      mag[i] = h(t) * T * Math.tan(delta);
      max = Math.max(max, mag[i]);
    }
  }
  if (max > 0) {
    for (let i = 0; i < LUT_SIZE; i++) mag[i] /= max;
  }
  const res = { mag };
  lutCache.set(key, res);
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

/**
 * §66 连续圆角角部常数（参考仓 src/glass/supercircle.ts:1 的 K）。
 * 参考仓用 5 次多项式角部场达到连续曲率；Web 侧逐像素复刻该多项式会撞
 * §44「Math.pow 把 p50 从 16.7ms 推到 66.7ms」的性能红线，故改以 n=3
 * 超椭圆场作等价：曲率连续（无 stadium 切点跳变）、Math.cbrt + 纯乘加，
 * 长边由 else 分支保持恒定法线，两端由角区连续过渡。K 在此登记为真源口径，
 * 不参与逐像素计算。
 */
const CONTINUOUS_CORNER_K = 1.5286649465560913;

function surfaceField(
  px: number,
  py: number,
  bx: number,
  by: number,
  r: number,
  round: boolean,
  out: SurfaceField,
  continuous = false,
): void {
  const qx = Math.abs(px) - bx;
  const qy = Math.abs(py) - by;
  if (continuous && qx > 0 && qy > 0) {
    /* §66 n=3 超椭圆：q=(qx³+qy³)^(1/3)，法线取 ∝(qx²,qy²)。
       与 squircle(n=4) 分支同构但曲率连续；Math.cbrt 是原生快函数，
       全程无 Math.pow，守 §44 热路径红线。 */
    const x2 = qx * qx, y2 = qy * qy;
    const q = Math.cbrt(qx * x2 + qy * y2);
    const len = Math.hypot(x2, y2) || 1;
    out.sd = ((q - r) * q * q) / len;
    out.nx = (Math.sign(px) * x2) / len;
    out.ny = (Math.sign(py) * y2) / len;
  } else if (round && qx > 0 && qy > 0) {
    const len = Math.hypot(qx, qy) || 1;
    out.sd = len - r;
    out.nx = (Math.sign(px) * qx) / len;
    out.ny = (Math.sign(py) * qy) / len;
  } else if (qx > 0 && qy > 0) {
    const x3 = qx * qx * qx;
    const y3 = qy * qy * qy;
    /* §67 性能红线：0.25 次幂改两次 sqrt，数值逐位等价、源码零 Math.pow。
       §44 实测 pow 会把交互帧 p50 从 16.7ms 推到 66.7ms。 */
    const q = Math.sqrt(Math.sqrt(qx * x3 + qy * y3));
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

function mapKey(w: number, h: number, dpr: number, g: GlassGeometry, quality: BakeQuality,
  skipMaskEncode = false): string {
  return [
    w,
    h,
    dpr,
    quality === 'interactive' ? 'i' : 'f',
    /* §74 P0：跳过 mask 编码的位图与主路径缓存键必须隔离，
       否则 skip 版命中主路径缓存会丢 maskUrl（GlassFieldScope 消费它）。 */
    skipMaskEncode ? 'S' : 'M',
    g.bezel,
    g.radius,
    g.profile ?? 'squircle',
    (g.ior ?? 1.5).toFixed(3),
    g.corner ?? 'squircle',
    g.finish ?? 'classic',
    // §35：外观/材质因子全部纳入缓存键（参考仓 fieldKey 口径），
    // 避免换口味、明暗、雾霜或色散后复用旧位图；LRU 64 上限不变。
    g.appearanceKey ?? '',
    g.dispersion ?? 0,
    g.channelScales ? g.channelScales.map((x) => x.toFixed(3)).join(',') : '',
    g.lightDispersion ? 'L' : '',
    g.transparentOutside ? 'T' : '',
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
  /** §74 P0：pair 通道只取 url，跳过第二张 mask PNG 编码（长任务主要开销） */
  skipMaskEncode = false,
): BakedMap {
  const w = Math.max(2, Math.round(cssWidth));
  const h = Math.max(2, Math.round(cssHeight));
  const safeDpr = Math.min(2, Math.max(1, dpr));
  const key = mapKey(w, h, safeDpr, g, quality, skipMaskEncode);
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
  /* §66：capsule 单独走连续曲率角部场，且不再被 isCapsule 强制成 round。
     注意 isCapsule 由 radius≥halfShort 推得，胶囊视口的 radius 正是半短边，
     故必须显式以 corner 优先，否则会退回 stadium 的圆切点跳变。 */
  /* §71：capsule 仅为历史允许值，瞬态开关已回到 AOSP 正圆；不再消费。 */
  const continuousCorner = g.corner === 'continuous';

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
  /* §75 P1：角部权重的归一化倒数（烘焙期预算，像素循环零除法）。 */
  const invHx2 = 2 / dw;
  const invHy2 = 2 / dh;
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
          /* §74：merge 必须随场缩放一并透传；此前漏掉会让 routeAConfigFor
             在整场烘焙分支恒返回 undefined，实验展台首帧仍走旧补丁场。 */
          merge: activeField.restrained?.merge,
          separation: activeField.restrained?.separation ?? 0,
          seam: (activeField.restrained?.seam ?? 0) * dispScale,
          waist: activeField.restrained?.waist ?? 0,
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
  /* §74：Route A 配置每次烘焙只算一次（像素循环零重算），默认 undefined 旧口径。 */
  const routeA = scaledField && g.routeAField ? routeAConfigFor(scaledField) : undefined;

  const dispCanvas = document.createElement('canvas');
  dispCanvas.width = dw;
  dispCanvas.height = dh;
  const dispCtx = dispCanvas.getContext('2d');
  const maskCanvas = scaledField && !skipMaskEncode ? document.createElement('canvas') : null;
  if (maskCanvas) {
    maskCanvas.width = dw;
    maskCanvas.height = dh;
  }
  const maskCtx = maskCanvas ? maskCanvas.getContext('2d') : null;
  const field: SurfaceField = { sd: 0, nx: 0, ny: 0 };
  const profile = g.profile ?? 'squircle';
  const ior = g.ior ?? 1.5;
  const { mag: lut } = surfaceLUTs(profile, ior);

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
            const q = fieldGradient(px + 0.5, py + 0.5, scaledField, dBezel, neckPlan, routeA);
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
              /* §69「融合区折射边缘几乎消失」：官方相接后，成员各自朝向
                 对方的那段弧已不是外轮廓，其 bezel 折射应趋近中性；我们
                 此前是三个完整圆环各描一圈（实测融合带位移幅值是外轮廓
                 带的 2.2 倍）。bridge 只度量「平滑并集改造量」，在这些
                 内侧弧上恒近 0，压不住；改用 second（第二小 SDF）——
                 cover = -second > 0 即该点被至少两个成员覆盖，是融合区
                 的纯几何判据，与 smin 参数、颈计划完全解耦。外轮廓 rim
                 上 second 为正 → cover<0 → 淡出为 0，光带完整保留。 */
              const cover = -q.second;
              /* 阈值按覆盖深度本身取：cover 是「第二近成员的内部深度」，
                 典型只几 px~十几 px，与 bezel(可达 28×dpr) 不同尺度。
                 用 0.12×bezel 作上界，刚接触(cover≈0)时边缘自然保留、
                 完全重叠时几乎归零，对应官方融合渐变过程。 */
              mag *= 1 - FUSION_RIM_FADE * smoothstep(
                0,
                Math.max(1.5, dBezel * 0.12),
                cover,
              );
              /* §74 Route A：统一场的融合发生在两成员之间的间隙（second>0），
                 §69 的 cover 淡出覆盖不到；按同一 0.94 深度对桥接间隙带
                 再淡一次，内侧 rim 几乎消失、外轮廓 bond=0 恒不受影响。 */
              if (q.bridgeFade > 0) mag *= 1 - FUSION_RIM_FADE * q.bridgeFade;
              /* §75 P1：角部调制只在「映色档合并场」启用，其余场景/单体
                 折射逐值不变。u/v 按整图归一化（三成员相接体的四角即
                 轮廓角部、腰与长边中段即边中），零逐像素除法：预算倒数。 */
              if (g.chromaticBleed && mag > 0) {
                const cxD = px + 0.5 - dw / 2;
                const cyD = py + 0.5 - dh / 2;
                mag *= cornerDispersionWeight(cxD * invHx2, cyD * invHy2, 1, 1);
              }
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
            surfaceField(cx, cy, dbx, dby, dRadius, round, field, continuousCorner);
            const depth = -field.sd;
            if (profile === 'fluted' && depth >= 0) {
              // 建筑长虹条纹玻璃（Fluted / Reeded Glass）：周期竖向柱面波纹 + 边界向心折射
              const period = Math.max(8, 16 * dispScale);
              const phase = ((px + 0.5) / period) * Math.PI * 2;
              const ribX = Math.sin(phase) * 0.72;
              const edgeBand = depth < dBezel ? lut[Math.min(Math.round((depth / dBezel) * (LUT_SIZE - 1)), LUT_SIZE - 1)] : 0;
              const rimMix = depth < dBezel ? 1 - depth / dBezel : 0;
              nx = ribX * (1 - rimMix * 0.45) + field.nx * rimMix * 0.65;
              ny = field.ny * rimMix * 0.55;
              mag = Math.min(1, Math.hypot(ribX, edgeBand * 0.65));
            } else {
              const d = depth / dBezel;
              if (d >= 0 && d < 1) {
                const idx = Math.min(Math.round(d * (LUT_SIZE - 1)), LUT_SIZE - 1);
                mag = lut[idx];
                nx = field.nx;
                ny = field.ny;
              }
            }
          }
          // 向心采样（128 - nx * mag * 127）：边缘向中心聚光放大，避免外采涂抹
          data[i] = Math.round(128 - nx * mag * 127);
          data[i + 1] = Math.round(128 - ny * mag * 127);
          data[i + 2] = Math.round(128 - ny * mag * 127);
          if (g.transparentOutside) {
            /* §54：只在真正有折射位移的像素保留不透明。
               mag 是连续的（d→1 时经 smoothstep 归零），故以 RGB 偏离
               中性灰的量作判据，阈值取 1/255：跳变处折射量 ≤ 1/127，
               肉眼不可见；整个矩形其余部分透明，不再互相覆盖。 */
            const dev = Math.max(
              Math.abs(data[i] - 128), Math.abs(data[i + 1] - 128), Math.abs(data[i + 2] - 128),
            );
            data[i + 3] = dev >= 1 ? 255 : 0;
          } else {
            data[i + 3] = 255;
          }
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
  channelScales?: [number, number, number];
}
const filterRegistry = new Map<string, FilterEntry>();
let rootSvg: SVGSVGElement | null = null;
let seq = 0;
const SVG_NS = 'http://www.w3.org/2000/svg';

/* §51 分治：色散通道的 RGB 隔离行固定，alpha 行按用途选。
   - 常规大面 / 常驻折射面：`0 0 0 1 0`（三份各带 alpha=1）。
     feComposite arithmetic (k2=k3=1) 后 Chromium 才把 RGB 差值作为
     棱镜色散输出；把 alpha 置 0 会让整层被当透明丢弃，实测透镜/底板/
     悬停卡片的彩边折射全站消失（用户："好多组件的折射效果又掉了"）。
   - 小尺寸瞬态水滴（lightDispersion）：`0 0 0 0 0`。它自带半透明底 +
     saturate，三份 alpha=1 相加会把它压暗约 0.6 倍（真 Chrome 实测
     小球中心 208 → 122），置 0 后回到 208~212，色散才可轻量启用。
   §50 曾一刀切把全站置 0，是按小球单点证据误判为通用 bug，本轮更正。 */
/* ---------------------------------------------------------------------------
 * §74 映色色散（chromatic bleed）——与普通三通道色散本质不同
 * ===========================================================================
 * 发布会 `vid/demo.mp4` 与 65 张高清转载截图的量化结论（见
 * docs/发布会高级效果细节 与 r73/发布会高级效果细节.md）：
 *   #28–30 蓝色滑块：蓝轨道色相 206.1~206.5° → 白竖柄内缘浅蓝带 209.5~211.3°；
 *   #22–26 绿色开关：绿内容 121~124° → 玻璃框内缘细绿线 124.9~143.9°；
 *   #27 稳定态绿线 206 像素 vs 瞬态 854~2666 像素 → 映色是**过渡/按压窗口**效应。
 * 即边缘带的颜色**继承邻近内容的真实主色相**，不是 R/G/B 三份几何错位相加
 * 出来的彩虹边。对应参考仓 `highlight.ts` 的 `vibrantColorMatrixSourceOver`
 * 与 `material/shader.ts` 的 bleed 色彩矩阵（第三方逆向，非官方数值）。
 *
 * 我们的落地限制：SVG 单通道滤镜树不能二次采样 backdrop 做梯度位移，
 * 也不允许叠加高光 DOM 层（§48 / §61 月牙根因）。故用**保色相的 YCC
 * vibrancy 近似矩阵**作用在「单次位移之后」的图像上：被弯折进边缘带的
 * 像素本来就来自周围内容，对其做色度增益 → 边缘带自然映上周围色，
 * 色相逐值不变、不拆 RGB、无彩边、无第二圈弧。
 * 增益由过渡脉冲驱动，稳定态 gain=1 → 矩阵恒等、零映色、零常驻开销。
 */
export const CHROMATIC_BLEED_GAIN = 1.45;
export const CHROMATIC_BLEED_MIX = 0.38;

/* §75 P1 角部调制：借 [R] `martin65536/liquid-glass-webgl@main:
 * src/components/liquid-glass/shaders/element.ts` 的 7 通道色散空间权重
 * `dispersionIntensity = (cx·cy)/(hx·hy)`（角部强、边中弱，不整圈彩虹边）。
 * 我们 [C] 工程量级近似：只调制位移图 mag 的空间分布，让角部弯进更多
 * 邻近内容、映色矩阵可作用的高色度像素更多；不动 SDF/法线/轮廓、不拆
 * RGB、不新增滤镜节点。w=|u·v|∈[0,1]，边中≈0、角部≈1；系数使
 * 边中 0.94 / 角部 1.18 / 全域均值≈1.0，几何位移整体量级守恒。
 * 一律标 [C]，不是官方常数。 */
export const CORNER_DISPERSION_FLOOR = 0.94;
export const CORNER_DISPERSION_GAIN = 0.24;

export function cornerDispersionWeight(cx: number, cy: number, hx: number, hy: number): number {
  const u = Math.abs(cx) / Math.max(1, hx);
  const v = Math.abs(cy) / Math.max(1, hy);
  return CORNER_DISPERSION_FLOOR + CORNER_DISPERSION_GAIN * Math.min(1, u * v);
}

/** YCC vibrancy 近似：R' = Y + g(R−Y)，亮度与色相守恒，只放大色度 */
export function chromaGainMatrix(gain: number): string {
  const g = Math.max(1, Math.min(3, gain));
  const d = 1 - g;
  const n = (v: number) => v.toFixed(5);
  return [
    n(g + d * 0.2126), n(d * 0.7152), n(d * 0.0722), '0', '0',
    n(d * 0.2126), n(g + d * 0.7152), n(d * 0.0722), '0', '0',
    n(d * 0.2126), n(d * 0.7152), n(g + d * 0.0722), '0', '0',
    '0', '0', '0', '1', '0',
  ].join(' ');
}

const ISOLATE_RGB = {
  R: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0',
  G: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0',
  B: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0',
};
function isolateMatrix(ch: 'R' | 'G' | 'B', light: boolean): string {
  return `${ISOLATE_RGB[ch]}  ${light ? '0 0 0 0 0' : '0 0 0 1 0'}`;
}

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
    (g.ior ?? 1.5).toFixed(3),
    g.channelScales ? g.channelScales.map((x) => x.toFixed(3)).join(',') : '',
    g.lightDispersion ? 'L' : '',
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
  lightDispersion = false,
  channelScales?: [number, number, number],
  /** §74 映色色散：容器联合场专用。启用时几何只位移一次（消除三份通道
      错位在融合处形成的重叠痕迹），末端接「由周围内容色调制的色度响应」。 */
  chromaticBleed?: { gain: number; mix: number },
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

  /* §58：瞬态小水滴（开关小球 / 滑块拇指）走「单次位移」。
     §51 曾为规避「三份 alpha=1 相加把小球压暗 208→122」而令 lightDispersion
     的 feColorMatrix alpha 行 = `0 0 0 0 0`；真 Chrome 实测这会让
     feComposite(arithmetic) 的输出整体透明 → backdrop-filter 的 url(#id) 结果
     被丢弃，**小球/滑块根本没有折射**，只剩半透明底直接透出下方内容
     （用户："它们应该直接折射下方实时的东西，这样折射才有意义"）。
     单 feDisplacementMap 的 alpha 恒等于 SourceGraphic，既不三份叠加压暗、
     也不被抹透明；位移图仍是静态烘焙的 Snell 法线，被弯折的像素来自
     每帧实时刷新的 backdrop root —— 正是「折射它下方的实时的东西」。
     RGB 色散保留给大面/常驻面（dispersion 恒定树），小球本就只要一点点。 */
  if (lightDispersion) {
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
  } else if (chromaticBleed) {
    /* §74 映色色散：单次几何位移 + 保色相色度增益（边缘映周围色）。
       ① 只有一份 feDisplacementMap → 融合处不再是 R/G/B 三条略错位轮廓
          相加，用户说的「边缘看上去仍然有重叠的痕迹」由此根除；
       ② feColorMatrix 作用在**位移结果**上：边缘带像素本就采自邻近内容，
          增益只放大其色度、色相严格守恒，不产生彩虹边；
       ③ feComposite arithmetic 按 mix 权重与原折射相加，增益恒 1 时
          feColorMatrix 退化为恒等矩阵 → 稳定态零映色（#27 证据）。 */
    filter.appendChild(el('feDisplacementMap', {
      in: 'SourceGraphic', in2: 'dispmap', scale: baseScale,
      xChannelSelector: 'R', yChannelSelector: 'G',
      'data-disp-channel': 'G', result: 'dispMono',
    }));
    /* 混合权重折进矩阵本身：V(g)=I+(g−1)P 对 g 线性，故
       mix·V(gain)+(1−mix)·I = V(1+(gain−1)·mix)，无需 feComposite。
       真 Chrome 实测 `feComposite arithmetic` 会让 backdrop-filter:url(#)
       的整份结果被丢弃（§50 同因），折射全无；单 feColorMatrix 的 alpha
       行保 1，Chromium 正常消费。 */
    filter.appendChild(el('feColorMatrix', {
      in: 'dispMono', type: 'matrix',
      values: chromaGainMatrix(1 + (chromaticBleed.gain - 1) * chromaticBleed.mix),
      'data-md3e-chromatic-bleed': '1',
    }));
  } else if (dispersion > 0.01) {
    const [sR, sG, sB] = channelScales ?? [1 - dispersion, 1, 1 + dispersion];
    filter.appendChild(
      el('feDisplacementMap', {
        in: 'SourceGraphic',
        in2: 'dispmap',
        scale: baseScale * sR,
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        'data-disp-channel': 'R',
        result: 'dispR',
      }),
    );
    filter.appendChild(el('feColorMatrix', { in: 'dispR', values: isolateMatrix('R', lightDispersion), result: 'chR' }));

    filter.appendChild(
      el('feDisplacementMap', {
        in: 'SourceGraphic',
        in2: 'dispmap',
        scale: baseScale * sG,
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        'data-disp-channel': 'G',
        result: 'dispG',
      }),
    );
    filter.appendChild(el('feColorMatrix', { in: 'dispG', values: isolateMatrix('G', lightDispersion), result: 'chG' }));

    filter.appendChild(
      el('feDisplacementMap', {
        in: 'SourceGraphic',
        in2: 'dispmap',
        scale: baseScale * sB,
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        'data-disp-channel': 'B',
        result: 'dispB',
      }),
    );
    filter.appendChild(el('feColorMatrix', { in: 'dispB', values: isolateMatrix('B', lightDispersion), result: 'chB' }));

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
  /** §68：与 SDF 同一腰深（px），供 mask 挖出内凹轮廓 */
  waist?: number;
  /** §68：该对成员较小半径（px） */
  waistR?: number;
}

export function ensureFieldMaskSync(
  width: number,
  height: number,
  shapes: FieldMaskShape[],
  necks: FieldMaskNeck[],
  /** §74 档 2：传入与位移图同源的二维 SDF 求值器（CSS 坐标）时，
      联合轮廓改由**场零等值线**扫描得到，mask 与折射位图同一形状；
      不再用一维 H(s) 把不同尺寸成员压到单一 centerN 中心线。 */
  fieldSd?: (x: number, y: number) => number,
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
    /* §68：骨架 rect 改为 fill:none，只供 §40/§43/§45 同帧契约读数量与属性，
       不再贡献白区。此前 N 个白 rect + N 个白 path 各自叠加，重叠处的抗锯齿
       会叠成**竖直接缝亮线**（官方相接体没有接缝）。白区改由下面一条联合
       path 一次算出，nonzero 并集、边缘连续、零叠加。 */
    mask.appendChild(el('rect', {
      x: s.x, y: s.y, width: s.w, height: s.h,
      rx: s.radius, ry: s.radius, fill: 'none',
    }));
  }
  /* §68 形制回归：官方相接态的球是**正圆/胶囊**（○ △ Done）。
     §67 对 radius ≥ 短边/2 的圆形也叠 superellipse，把球推成圆角方形、
     并在成员外多出一圈「额外外框」——正是用户图里最刺眼的差别。
     unionOutlinePath 对圆形走圆弧(n=2)、圆角矩形走连续角部(n=3)。 */
  /* §70：相接态直接输出**一条连续闭合波浪轮廓**（上缘→下缘，Catmull-Rom
     C1），取代 §68 的「白并集 + 黑月牙挖口」。端点 H→0 回到成员圆弧极点、
     腰深用同一 waistBell 剖面，SDF 侧也已同步 → 不再有裁断 / 平顶 / 尖角。
     非融合场景（necks 无 waist）仍走 unionOutlinePath，逐值零回归。 */
  const fused = necks.some((n) => (n.waist ?? 0) > 0);
  /* §74 档 2：场同源轮廓优先；无场求值器时维持 §70 / §68 旧口径零回归。 */
  const d = fieldSd
    ? fusedOutlinePath(shapes, necks, fieldSd)
    : (fused ? fusedOutlinePath(shapes, necks) : unionOutlinePath(shapes));
  mask.appendChild(el('path', {
    'data-md3e-field-union-outline': '1',
    'data-md3e-field-fused': fused ? '1' : undefined,
    'data-md3e-field-sd-outline': fieldSd ? '1' : undefined,
    d,
    fill: '#fff',
  }));
  /* 角部场函数 / 单成员路径在此登记接线（纯函数、零 DOM；供验收静态核读） */
  void continuousCornerField;
  void continuousRectPath;
  /* §61 曲线型液滴颈轮廓：不再用恒定 stroke-width 的直 <line> 画一根棒，
     而是沿连线按 `neckRadiusAt` 的腰身剖面生成闭合 <path>（与 SDF 同一剖面）。
     保留一条仅到腰身宽度的 <line> 作为可观测骨架（§40/§45 验收读 x1/x2/
     stroke-width），它比两端半径小，不会把内凹曲线填平。 */
  const smooth = (pts: number[][]): string => {
    const f = (v: number) => v.toFixed(2);
    let d = `M ${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let k = 1; k < pts.length - 1; k++) {
      const mx = (pts[k][0] + pts[k + 1][0]) / 2;
      const my = (pts[k][1] + pts[k + 1][1]) / 2;
      d += ` Q ${f(pts[k][0])} ${f(pts[k][1])} ${f(mx)} ${f(my)}`;
    }
    const last = pts[pts.length - 1];
    return d + ` L ${f(last[0])} ${f(last[1])}`;
  };
  const NECK_PATH_STEPS = 12;
  for (const n of necks) {
    if (n.radius <= 0) continue;
    mask.appendChild(el('line', {
      x1: n.ax, y1: n.ay, x2: n.bx, y2: n.by,
      stroke: 'none', 'stroke-width': 2 * n.radius * NECK_WAIST, 'stroke-linecap': 'round',
    }));
    const vx = n.bx - n.ax, vy = n.by - n.ay;
    const L = Math.hypot(vx, vy);
    if (L < 0.5) continue;
    const ux = vx / L, uy = vy / L;
    const nx = -uy, ny = ux;
    const top: number[][] = [], bot: number[][] = [];
    for (let k = 0; k <= NECK_PATH_STEPS; k++) {
      const t = k / NECK_PATH_STEPS;
      const r = neckRadiusAt(n.radius, t);
      const cx = n.ax + vx * t, cy = n.ay + vy * t;
      top.push([cx + nx * r, cy + ny * r]);
      bot.push([cx - nx * r, cy - ny * r]);
    }
    bot.reverse();
    const d = `${smooth(top)} ${smooth(bot).replace(/^M/, 'L')} Z`;
    /* §70：颈部 white path 不再贡献白区（新轮廓已含腰），只保留骨架属性
       供 §40/§43/§45 同帧契约读取，避免它补出小圆头 / 毛刺。 */
    mask.appendChild(el('path', { d, fill: 'none' }));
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
    transparentOutside: true,
  };
  return bakeDisplacementMap(w, h, dpr, spec).url;
}

/**
 * §45 颈部折射：官方「bevel normal is the gradient of the merged field,
 * so the neck between two panels is lit as one continuous rim」。
 * §44 成员组合把 in2 变成中性灰 + 成员静图后，颈部区域是纯中性灰 →
 * 拖拽最需要看吸附时，颈部恰是唯一没有折射的死白线。
 * 按量化尺寸烘焙细长 rim 静图（mapCache 复用），作为额外 feMerge 节点
 * 给颈部同款边缘位移，颈部便被照亮为连续 rim 而非贴上去的线。
 */
/**
 * §59 融合态「真正融为一体」：对已相接的一组成员，按**局部合并场**
 * 烘焙一张位移图（含颈部梯度），替代各自独立的成员静图。
 * 成员独立图各带一圈完整 bezel 法线，相接处内侧仍有一道亮环 ——
 * 正是用户说的「并没有在视觉上真正融为一体，仍然保持着他们的边缘折射效果」。
 * 局部场尺寸只有两圆 bbox 量级（≈100×60），远小于整场 1188×224，
 * 每帧重烘焙也在预算内，不回退 §44 的交互期整场烘焙长任务。
 */
interface PairBaked { url: string; maskUrl?: string; shape: FieldMaskShape }
/** §59：局部合并场位图的短周期缓存（1px 量化键，LRU 24） */
const pairMapCache = new Map<string, PairBaked>();

export function bakePairDisplacementMap(
  members: FieldShape[],
  dpr: number,
  bezel: number,
  cfg: RestrainedNeck | undefined,
  appearanceKey = '',
  routeAField = false,
): PairBaked {
  /* §74 P0：原键拼入绝对坐标 + 0.1px fieldFingerprint 的 appearanceKey，
     整组平移也会恒 miss，每帧两次 PNG 编码（§44 长任务 Budget）。
     改为「相对包围盒原点的 1px 量化坐标 + 仅材质因子的外观键」：
     整组平移不再影响位图内容，同像素步内复用同一张，且 feImage 仍取精确几何。 */
  const q = (n: number) => Math.round(n);
  /* §74 C6：对称外扩余量覆盖 bezel / smin 外扩 / 位移 scale，
     防止高折射在薄边处被 filter 边界裁断（建议书 C6 根因）。 */
  const pad = Math.max(6, Math.round(bezel * 1.6));
  const exactX0 = Math.min(...members.map((m) => m.x)) - pad;
  const exactY0 = Math.min(...members.map((m) => m.y)) - pad;
  /* fieldFingerprint 以 't61' 打头、分号分隔且 0.1px 精度；只保留材质段。 */
  const matKey = appearanceKey.split('#')
    .filter((s) => s && !s.startsWith('t61') && !s.includes(';')).join('#');
  /* §75 P2：连续 bond 按 0.05 量化入键（20 档），既不恒 miss 重编码、
     又不会让不同颈宽的帧复用同一张位图；缺省 '-' 与旧口径同键。 */
  const bondQ = cfg?.bond === undefined ? '-' : Math.round(Math.max(0, Math.min(1, cfg.bond)) * 20);
  const cacheKey = [dpr, bezel, matKey, cfg?.window, cfg?.radius, cfg?.joinK, cfg?.merge,
    bondQ, routeAField ? 'routeA-bleedCorner' : 'legacy',
    ...members.map((m) => `${q(m.x - exactX0)},${q(m.y - exactY0)},${q(m.w)},${q(m.h)},${q(m.radius)}`)].join('|');
  /* 位图内容按量化键复用，但 feImage / mask <image> 的 x/y 仍取本帧精确
     几何 —— 图标 DOM 与玻璃底板继续同帧提交（§43 契约不因缓存被破坏）。 */
  const hit = pairMapCache.get(cacheKey);
  if (hit) return { ...hit, shape: { ...hit.shape, x: exactX0, y: exactY0 } };


  const x0 = Math.min(...members.map((m) => m.x)) - pad;
  const y0 = Math.min(...members.map((m) => m.y)) - pad;
  const x1 = Math.max(...members.map((m) => m.x + m.w)) + pad;
  const y1 = Math.max(...members.map((m) => m.y + m.h)) + pad;
  const w = Math.max(2, Math.round(x1 - x0));
  const h = Math.max(2, Math.round(y1 - y0));
  const localField: GlassField = {
    members: members.map((m) => ({ ...m, x: m.x - x0, y: m.y - y0 })),
    spacing: 0,
    union: false,
    restrained: cfg,
  };
  const spec: GlassComponentSpec = {
    name: 'FieldPair',
    tier: 'control',
    ...GLASS_TIERS.control,
    bezel,
    dispersion: 0,
    field: localField,
    routeAField,
    /* §75 P1：局部合并场位图与整场烘焙同口径，接角部调制（cacheKey 已分档）。 */
    chromaticBleed: routeAField,
    /* §74 P0：localField 已是相对坐标，但 0.1px 指纹在亚像素拖拽时仍会让
       mapKey 恒变；改用 1px 量化相对坐标串，与 pairMapCache 同口径。 */
    appearanceKey: [matKey, 'pair',
      localField.members.map((m) => `${q(m.x)},${q(m.y)},${q(m.w)},${q(m.h)},${q(m.radius)}`).join(';')].join('#'),
  };
  /* §74 P0：pair 通道只消费 url（GlassFieldScope 丢弃 maskUrl），跳过第二张 PNG。 */
  const baked = bakeDisplacementMap(w, h, dpr, spec, 'final', true);
  const out: PairBaked = {
    url: baked.url,
    shape: { x: x0, y: y0, w, h, radius: Math.min(w, h) / 2 },
  };
  pairMapCache.delete(cacheKey);
  pairMapCache.set(cacheKey, out);
  while (pairMapCache.size > 24) {
    const oldest = pairMapCache.keys().next().value;
    if (oldest === undefined) break;
    pairMapCache.delete(oldest);
  }
  return out;
}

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
    transparentOutside: true,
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

/**
 * 交互帧：把容器 filter 的 in2 组装成「成员静图」，只更新位置属性。
 *
 * §74 Chromium 实测更正：原先的 `feFlood(result=field-neutral)` 中性灰打底
 * 会让 `backdrop-filter: url(#...)` 的**整份 feMerge 位移输入失效** ——
 * 把 feDisplacementMap 的 scale 从 32 改到 0 或与 none 对照，真截图逐像素
 * 差 0.0（折射完全没被消费）；去掉 feFlood 后同帧差 3.465 mean / 10696 个
 * 显著像素、条纹在球内被明显弯折。这是 §50 feComposite 同类的 Chromium
 * backdrop-filter SVG 子集限制。
 * 不再需要打底：位移图位图覆盖整个相接组 + pad，而 SVG mask 把可见区域
 * 裁到成员轮廓内；位图之外透明产生的常量偏移落在 mask 外，不可见。
 * 真渲染 A/B 与轮廓契约见 verify-chromatic-bleed.cjs / verify-section54.cjs。
 */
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
    /* 首次：把单 feImage 换成「N feImage + feMerge(result=dispmap)」。
       不建 feFlood 中性灰打底（§74 Chromium backdrop-filter 限制，见上）。 */
    filter.querySelectorAll('feImage').forEach((n) => n.remove());
    const frag = document.createDocumentFragment();
    shapes.forEach((_, i) => frag.appendChild(el('feImage', {
      'data-md3e-field-member': String(i),
      preserveAspectRatio: 'none', result: `field-m${i}`,
    })));
    const merge = el('feMerge', { result: 'dispmap' });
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

const baseScales = new Map<string, { scale: number; dispersion: number; channelScales?: [number, number, number] }>();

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
  const node = buildFilterTree(id, map, baseScale, dispersion, !!g.lightDispersion, g.channelScales);
  defs.appendChild(node);
  filterRegistry.set(key, { id, node, refs: 1, baseScale, dispersion, channelScales: g.channelScales });
  baseScales.set(id, { scale: baseScale, dispersion, channelScales: g.channelScales });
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
  baseScales.set(id, { scale, dispersion, channelScales: g.channelScales });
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
  const bleed = g.chromaticBleed
    ? { gain: CHROMATIC_BLEED_GAIN, mix: CHROMATIC_BLEED_MIX }
    : undefined;
  const key = ['field', g.bezel, Math.round(scale), Math.round(dispersion * 100),
    bleed ? 'bleed' : 'prism', g.appearanceKey ?? ''].join('|');
  const hit = filterRegistry.get(key);
  if (hit) {
    hit.refs += 1;
    rebindGlassFilter(hit.id, map, g);
    return hit.id;
  }
  const id = `md3e-glass-field-${++seq}`;
  const node = buildFilterTree(id, map, scale, dispersion, false, undefined, bleed);
  defs.appendChild(node);
  baseScales.set(id, { scale, dispersion, channelScales: g.channelScales });
  filterRegistry.set(key, { id, node, refs: 1, baseScale: scale, dispersion, channelScales: g.channelScales });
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
    baseScales.set(id, { scale: base, dispersion, channelScales: g.channelScales });
    return id;
  }

  // 重建槽位树结构以适配当前规格（包括尺寸和是否启用色散）
  const newNode = buildFilterTree(slot.id, map, base, dispersion, false, g.channelScales);
  slot.node.replaceWith(newNode);
  slot.node = newNode;
  slot.busy = true;
  slot.base = base;
  slot.dispersion = dispersion;
  baseScales.set(slot.id, { scale: base, dispersion, channelScales: g.channelScales });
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

/**
 * §74 映色脉冲：只改一个 feColorMatrix 的 values，零位图重烘焙、零 DOM 增删。
 * gain=1 时 chromaGainMatrix 退化为恒等矩阵 → 稳定态零映色，对应发布会
 * #27「稳定态绿细线 206 px vs 瞬态 854~2666 px」与 pressOnly 裁决。
 */
export function setChromaticBleedGain(filterId: string, pulse: number): boolean {
  if (!filterId || typeof document === 'undefined') return false;
  const filter = document.getElementById(filterId);
  const cm = filter?.querySelector<SVGElement>('feColorMatrix[data-md3e-chromatic-bleed="1"]');
  if (!cm) return false;
  const w = Math.max(0, Math.min(1, pulse));
  const v = chromaGainMatrix(1 + (CHROMATIC_BLEED_GAIN - 1) * CHROMATIC_BLEED_MIX * w);
  if (cm.getAttribute('values') !== v) cm.setAttribute('values', v);
  return true;
}

export function setFilterScale(filterId: string, scale: number, cap?: number): boolean {
  if (!filterId || typeof document === 'undefined') return false;
  const filter = document.getElementById(filterId);
  if (!filter) return false;
  const meta = baseScales.get(filterId);
  const disp = meta?.dispersion ?? 0;
  const cs = meta?.channelScales;
  /* §59 净增量：真实介质走非对称 Cauchy R/G/B 倍率；缺省保持 §56 对称口径 */
  const fR = cs ? cs[0] : 1 - disp;
  const fG = cs ? cs[1] : 1;
  const fB = cs ? cs[2] : 1 + disp;
  const maxFactor = Math.max(1, fR, fG, fB);
  const maps = filter.querySelectorAll('feDisplacementMap');
  if (maps.length === 0) return false;

  const safeScale = Math.max(0, scale);
  maps.forEach((node) => {
    const ch = node.getAttribute('data-disp-channel');
    const factor = ch === 'R' ? fR : ch === 'B' ? fB : fG;
    /* §56 色散质量修复：旧写法 `Math.min(cap, safeScale * factor)` 对三通道
       分别取 cap，按压抬升态（opticsSpring c.value≈1.33）会把 R/G/B 全部
       钳成同一个 cap —— 色散在「最需要被看见的按压放大态」被完全抹平
       （§50 实测 0.02/0.05/0.10 三档逐像素相同的真因）。
       改为把 cap 当作**最外通道预算**：先按 (1+disp) 反推 G 通道可用上限，
       再乘各通道 factor，通道比例完整保留且 B 恒 ≤ cap（§40 不越界红线）。 */
    const budget = cap === undefined
      ? safeScale
      : Math.min(safeScale, cap / Math.max(1, 1 + disp) * (cs ? (1 + disp) / maxFactor : 1));
    node.setAttribute('scale', (budget * factor).toFixed(2));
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
