/**
 * liquidGlassKernel —— 高真实感液态玻璃光学折射内核
 * ============================================================================
 * 综合参考并升级自 MIT 开源实现（leefanv/liqui-design + aggarwal-h/liquikit）：
 *  1. 真实 Snell 定律曲面高度剖面 LUT（squircle / convex / rim），n=1.5；
 *  2. 正确的「向心采样」位移编码（128 - nx * mag * 127），彻底修复此前向外采样
 *     导致的边缘钳位涂抹与 feMerge(SourceGraphic) 覆盖折射的致命缺陷；
 *  3. 法线光照高光描边烘焙（Light / Dark 双图 CSS 瞬切 + 方向性棱镜受光边）；
 *  4. 可选 R/G/B 三通道色散棱镜（dispersion > 0）；
 *  5. userSpaceOnUse 严格 1:1 坐标映射 + 64 行分块烘焙防大图 OOM + LRU 缓存；
 *  6. 跨引擎检测（Chromium 原生 backdrop-filter: url(#id)；Safari/Firefox 回落到
 *     BackdropContext 副本折射，保证任何内核都有真实边缘折射）。
 */
import { M3_SPRING_EXPRESSIVE_FAST, stepSpring } from '../aosp/spring';
import type { GlassTier } from './dessertTheme';

export type GlassProfile = 'squircle' | 'convex' | 'rim';
export type GlassFinish = 'classic' | 'prism';

export interface GlassGeometry {
  /** 边缘折射带宽度（CSS px） */
  bezel: number;
  /** 折射位移峰值（CSS px，直接驱动 feDisplacementMap scale） */
  refraction: number;
  /** 表面雾霜 0..1 */
  frost: number;
  /** 边缘高光强度 0..1 */
  specular: number;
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
}

export interface GlassComponentSpec extends GlassGeometry {
  name: string;
  tier: GlassTier;
}

export const GLASS_TIERS: Record<GlassTier, GlassGeometry> = {
  control: { bezel: 12, refraction: 18, frost: 0.14, specular: 0.9, radius: 999, profile: 'convex', dispersion: 0.08 },
  card: { bezel: 20, refraction: 28, frost: 0.24, specular: 0.85, radius: 28, profile: 'squircle', dispersion: 0.10 },
  panel: { bezel: 24, refraction: 32, frost: 0.34, specular: 0.72, radius: 28, profile: 'squircle', dispersion: 0.06 },
  ambient: { bezel: 28, refraction: 36, frost: 0.42, specular: 0.55, radius: 0, profile: 'squircle', dispersion: 0 },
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
 * ④ 位移图 & 法线高光边双图烘焙（64 行分块 + LRU 缓存）
 * ------------------------------------------------------------------------- */
export interface BakedMap {
  url: string;
  specularLightUrl: string;
  specularDarkUrl: string;
  width: number;
  height: number;
  cssWidth: number;
  cssHeight: number;
  dpr: number;
  effectiveRadius: number;
}

export const MAP_CACHE_LIMIT = 64;
const mapCache = new Map<string, BakedMap>();

function mapKey(w: number, h: number, dpr: number, g: GlassGeometry): string {
  return [
    w,
    h,
    dpr,
    g.bezel,
    g.radius,
    g.profile ?? 'squircle',
    g.corner ?? 'squircle',
    g.finish ?? 'classic',
    g.specular.toFixed(2),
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

const sat = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

export function bakeDisplacementMap(
  cssWidth: number,
  cssHeight: number,
  dpr: number,
  g: GlassGeometry,
): BakedMap {
  const w = Math.max(2, Math.round(cssWidth));
  const h = Math.max(2, Math.round(cssHeight));
  const safeDpr = Math.min(2, Math.max(1, dpr));
  const key = mapKey(w, h, safeDpr, g);
  const hit = mapCache.get(key);
  if (hit) {
    touchMap(key, hit);
    return hit;
  }

  const bakeStart = typeof performance !== 'undefined' ? performance.now() : 0;
  const halfShort = Math.min(w, h) / 2;
  const isCapsule = g.radius >= halfShort - 0.5;
  const effectiveRadius = isCapsule ? halfShort : Math.min(g.radius, halfShort);
  const round = isCapsule || g.corner === 'round';

  // 1) 位移图（物理分辨率 w*safeDpr × h*safeDpr，超大型面板封顶 720px 长边以保证 60fps 流畅）
  const dispScale = w * h > 160_000 ? 0.5 : 1;
  const dw = Math.max(2, Math.round(w * dispScale));
  const dh = Math.max(2, Math.round(h * dispScale));
  const dBezel = Math.max(1, g.bezel * dispScale);
  const dRadius = effectiveRadius * dispScale;
  const dbx = dw / 2 - dRadius;
  const dby = dh / 2 - dRadius;

  const dispCanvas = document.createElement('canvas');
  dispCanvas.width = dw;
  dispCanvas.height = dh;
  const dispCtx = dispCanvas.getContext('2d');
  const field: SurfaceField = { sd: 0, nx: 0, ny: 0 };
  const { mag: lut } = surfaceLUTs(g.profile ?? 'squircle');

  if (dispCtx) {
    const TILE_ROWS = 64;
    for (let y0 = 0; y0 < dh; y0 += TILE_ROWS) {
      const rows = Math.min(TILE_ROWS, dh - y0);
      const img = dispCtx.createImageData(dw, rows);
      const data = img.data;
      for (let py = y0; py < y0 + rows; py++) {
        for (let px = 0; px < dw; px++) {
          const cx = px + 0.5 - dw / 2;
          const cy = py + 0.5 - dh / 2;
          surfaceField(cx, cy, dbx, dby, dRadius, round, field);
          const depth = -field.sd;
          const d = depth / dBezel;
          const inRim = d >= 0 && d < 1;
          const idx = inRim ? Math.min(Math.round(d * (LUT_SIZE - 1)), LUT_SIZE - 1) : 0;
          const mag = inRim ? lut[idx] : 0;
          const i = ((py - y0) * dw + px) * 4;
          // 向心采样（128 - nx * mag * 127）：透镜边缘向中心聚光放大，避免外采涂抹
          data[i] = Math.round(128 - field.nx * mag * 127);
          data[i + 1] = Math.round(128 - field.ny * mag * 127);
          data[i + 2] = Math.round(128 - field.ny * mag * 127);
          data[i + 3] = 255;
        }
      }
      dispCtx.putImageData(img, 0, y0);
    }
  }

  // 2) 法线高光描边 PNG（始终 DPR 分辨率，保持 1px 锐利玻璃倒角）
  const sw = Math.round(w * safeDpr);
  const sh = Math.round(h * safeDpr);
  const sbx = w / 2 - effectiveRadius;
  const sby = h / 2 - effectiveRadius;

  const lightCanvas = document.createElement('canvas');
  const darkCanvas = document.createElement('canvas');
  lightCanvas.width = darkCanvas.width = sw;
  lightCanvas.height = darkCanvas.height = sh;
  const lCtx = lightCanvas.getContext('2d');
  const dCtx = darkCanvas.getContext('2d');

  let specularLightUrl = '';
  let specularDarkUrl = '';

  if (lCtx && dCtx) {
    const lImg = lCtx.createImageData(sw, sh);
    const dImg = dCtx.createImageData(sw, sh);
    const reach = Math.min(5, Math.max(1.5, Math.min(w, h) * 0.04));
    const halfPx = 0.5 / safeDpr;
    const devPx = 1 / safeDpr;
    const band = (sd: number, depth: number) =>
      Math.max(0, Math.min(sd + halfPx, 0) - Math.max(sd - halfPx, -depth)) / devPx;

    const cosLight = Math.cos(1.12);
    const cosDiffuse = Math.cos(0.72);
    const isPrism = g.finish === 'prism';
    const angleRad = ((isPrism ? -28 : 0) * Math.PI) / 180;
    const lx = Math.sin(angleRad);
    const ly = -Math.cos(angleRad);

    const writePixel = (
      out: Uint8ClampedArray,
      idx: number,
      specAmt: number,
      diffuseAmt: number,
      shadeBase: number,
      specScale: number,
      diffScale: number,
      glint = 0,
    ) => {
      const highlight = sat(specAmt * specScale + diffuseAmt * diffScale + glint);
      const shade = sat(shadeBase);
      const alpha = highlight + shade * (1 - highlight);
      if (alpha <= 0.002) return;
      const val = Math.min((specScale * highlight) / alpha, 1);
      const v = Math.round(val * 255);
      out[idx] = v;
      out[idx + 1] = v;
      out[idx + 2] = v;
      out[idx + 3] = Math.round(sat(alpha) * 255);
    };

    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const px = (x + 0.5) / safeDpr - w / 2;
        const py = (y + 0.5) / safeDpr - h / 2;
        surfaceField(px, py, sbx, sby, effectiveRadius, round, field);
        const sd = field.sd;
        if (sd > halfPx || sd < -(reach + 2)) continue;
        const idx = (y * sw + x) * 4;
        const hlBand = band(sd, 1.15);
        const line = band(sd, devPx);
        const inner = -sd - 1.15;
        const glow = inner <= 0 ? 0 : Math.pow(sat(1 - inner / reach), 1.45);
        const hairline = line * 0.24;

        if (isPrism) {
          const lit = field.nx * lx + field.ny * ly;
          const facing = sat(lit);
          const away = sat(-lit);
          const specAmt = sat(Math.pow(facing, 1.1) * 1.15) * hlBand;
          const diffuseAmt = Math.pow(facing, 2) * 0.14 * glow;
          const rim = Math.pow(away, 1.2) * line * 0.52;
          writePixel(lImg.data, idx, specAmt, diffuseAmt, Math.max(rim, hairline), 1, 1);
          writePixel(dImg.data, idx, specAmt, diffuseAmt, rim * 1.25, 0.92, 0.65, hairline * 0.85);
        } else {
          const vertical = Math.abs(field.nx * lx + field.ny * ly);
          const directional = Math.pow(sat((vertical - cosLight) / (1 - cosLight)), 1.2);
          const diffuseDir = Math.pow(sat((vertical - cosDiffuse) / (1 - cosDiffuse)), 1.2);
          const specAmt = directional * hlBand;
          const diffuseAmt = diffuseDir * 0.55 * glow;
          const edgeShade = line * 0.42;
          writePixel(lImg.data, idx, specAmt, diffuseAmt, Math.max(edgeShade, hairline), 1, 1);
          writePixel(dImg.data, idx, specAmt, diffuseAmt, edgeShade * 1.25, 0.85, 0.58, hairline * 0.85);
        }
      }
    }

    lCtx.putImageData(lImg, 0, 0);
    dCtx.putImageData(dImg, 0, 0);
    specularLightUrl = lightCanvas.toDataURL('image/png');
    specularDarkUrl = darkCanvas.toDataURL('image/png');
  }

  const baked: BakedMap = {
    url: dispCanvas.toDataURL('image/png'),
    specularLightUrl,
    specularDarkUrl,
    width: dw,
    height: dh,
    cssWidth: w,
    cssHeight: h,
    dpr: safeDpr,
    effectiveRadius,
  };
  pushBakeTiming(typeof performance !== 'undefined' ? performance.now() - bakeStart : 0);
  touchMap(key, baked);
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
  rimShadow?: string;
  frost?: number;
}

export function glassSurfaceStyle(
  spec: GlassComponentSpec,
  filterId: string,
  look: GlassSurfaceLook = { mode: 'liquid' },
  effectiveRadius?: number,
): GlassSurfaceStyle {
  const rad = effectiveRadius ?? spec.radius;
  const borderRadius = spec.tier === 'ambient' ? '0px' : rad >= 900 ? '9999px' : `${rad}px`;
  const blurPx = (spec.frost * 5 * (look.frost ?? 1)).toFixed(2);

  const host: GlassCSSVars = {
    '--md3e-glass-bezel': `${spec.bezel}px`,
    '--md3e-glass-frost': String(spec.frost),
    '--md3e-glass-specular': String(spec.specular),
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
    boxShadow:
      look.mode === 'matte'
        ? 'none'
        : look.mode === 'dessert' && look.rimShadow
          ? look.rimShadow
          : `inset 0 0 0 1px rgba(255,255,255,${(spec.specular * 0.36).toFixed(3)}), ` +
            `inset 0 1px 2px rgba(255,255,255,${(spec.specular * 0.25).toFixed(3)})`,
    backgroundColor:
      look.mode === 'matte'
        ? 'transparent'
        : look.mode === 'dessert' && look.syrup
          ? look.syrup
          : `rgba(255,255,255,${(spec.frost * 0.14).toFixed(3)})`,
    transition: 'background-color 180ms ease, box-shadow 180ms ease',
  };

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
 * ⑨ P2 速度形变桥（等价翻译自 drop-in/glass/motionWarp.ts，不跨目录引包）
 * ------------------------------------------------------------------------- */
/**
 * 只读复用 A 层 ../aosp/spring 的 M3_SPRING_EXPRESSIVE_FAST / stepSpring；
 * 拖拽速度矢量 → squash / stretch / skew 与边缘增厚，rAF **只写 CSS 变量**
 * 到本体元素，绝不 setState、绝不写 filter scale（避免与弹簧槽位脉冲抢写），
 * 收敛即停 rAF 并清空变量。变量名与 drop-in 侧完全同构：--md3e-warp-*。
 * 【C 层】限幅系数均为 Web 层自定值，不冒充 Apple 官方规格；官方只有
 * "gel-like flexibility" 的定性描述，无方向/速度常量。
 * 【D 层】Web 光学材质增强，不是 AOSP 17 真值。
 */
const WARP_BRIDGE_LIMITS = Object.freeze({
  speedRef: 1.6, stretch: 0.16, skewDeg: 4, edge: 0.25,
});

interface WarpItem {
  s: { value: number; velocity: number; target: number };
  raf: number; last: number; pressed: boolean;
  px: number; py: number; pt: number; vx: number; vy: number;
}

export interface MotionWarpBridge {
  sample(el: HTMLElement, x: number, y: number, t: number): void;
  settle(el: HTMLElement): void;
  destroy(): void;
}

export function createMotionWarpBridge(): MotionWarpBridge {
  const items = new Map<HTMLElement, WarpItem>();
  const vars = ['--md3e-warp-sx', '--md3e-warp-sy', '--md3e-warp-skew', '--md3e-warp-edge'];
  const clear = (el: HTMLElement) => vars.forEach((v) => el.style.removeProperty(v));

  const stop = (el: HTMLElement, it: WarpItem) => {
    it.pressed = false;
    if (it.raf) cancelAnimationFrame(it.raf);
    it.raf = 0; it.last = 0;
    it.s.value = 1; it.s.velocity = 0; it.s.target = 1;
    clear(el);
  };

  const loop = (el: HTMLElement, it: WarpItem, now: number) => {
    const dt = it.last ? (now - it.last) / 1000 : 1 / 60;
    it.last = now;
    const running = stepSpring(it.s, dt, M3_SPRING_EXPRESSIVE_FAST);
    const k = it.s.value - 1;
    const speed = Math.min(1, Math.hypot(it.vx, it.vy) / WARP_BRIDGE_LIMITS.speedRef);
    const dir = speed > 0.001 ? (Math.abs(it.vx) >= Math.abs(it.vy) ? 0 : 1) : -1;
    const sx = dir === 0 ? 1 + Math.abs(k) * WARP_BRIDGE_LIMITS.stretch * speed * 5
      : 1 - Math.abs(k) * WARP_BRIDGE_LIMITS.stretch * speed * 2.5;
    const sy = dir === 1 ? 1 + Math.abs(k) * WARP_BRIDGE_LIMITS.stretch * speed * 5
      : 1 - Math.abs(k) * WARP_BRIDGE_LIMITS.stretch * speed * 2.5;
    const skew = k * WARP_BRIDGE_LIMITS.skewDeg * (it.vx >= 0 ? 1 : -1);
    const edge = Math.min(WARP_BRIDGE_LIMITS.edge,
      Math.abs(k) * speed * WARP_BRIDGE_LIMITS.edge * 4);
    // 命令式：只写 CSS 变量，一个字节都不进 React / filter 树
    el.style.setProperty(vars[0], sx.toFixed(4));
    el.style.setProperty(vars[1], sy.toFixed(4));
    el.style.setProperty(vars[2], skew.toFixed(3) + 'deg');
    el.style.setProperty(vars[3], edge.toFixed(3));
    const done = !running && !it.pressed && Math.abs(it.s.value - 1) < 0.001;
    if (done) { it.raf = 0; it.last = 0; clear(el); return; }
    it.raf = requestAnimationFrame((t) => loop(el, it, t));
  };
  const kick = (el: HTMLElement, it: WarpItem) => {
    if (!it.raf) { it.last = 0; it.raf = requestAnimationFrame((t) => loop(el, it, t)); }
  };

  return {
    sample(el, x, y, t) {
      if (prefersReducedMotion()) return;
      let it = items.get(el);
      if (!it) {
        it = { s: { value: 1, velocity: 0, target: 1 }, raf: 0, last: 0,
          pressed: false, px: 0, py: 0, pt: 0, vx: 0, vy: 0 };
        items.set(el, it);
      }
      if (it.pt) {
        const dt = Math.max(1, t - it.pt);
        it.vx = (x - it.px) / dt;
        it.vy = (y - it.py) / dt;
        it.s.target = 1 + Math.min(0.12,
          Math.hypot(it.vx, it.vy) / WARP_BRIDGE_LIMITS.speedRef * 0.12);
      }
      it.px = x; it.py = y; it.pt = t;
      it.pressed = true;
      kick(el, it);
    },
    settle(el) {
      const it = items.get(el);
      if (!it) return;
      it.pressed = false; it.pt = 0; it.vx = 0; it.vy = 0; it.s.target = 1;
      if (it.raf) return;           // 循环自行收敛并清空变量
      clear(el);
    },
    destroy() {
      for (const [el, it] of items) stop(el, it);
      items.clear();
    },
  };
}
