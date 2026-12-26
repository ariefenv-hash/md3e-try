/**
 * gaussianField —— 借参考仓机制的纯计算层（零 DOM / 零 npm / 零降采样）
 * ============================================================================
 * 参考 `robinWongM/liquid-glass` 的 `render/sdfGaussian.js`（gaussianPlan / narrowKernel）
 * 与 `motion/flex.js`（softLimit）以及 `glassGPU.js` 的 fieldKey，**只借数学，不搬 WebGPU**。
 *
 * 关键口径：高斯作用于 **SDF 场的重算次数与融合平滑**，不是把最终显示位图缩小；
 * 位图仍严格 `CSS 尺寸 × DPR`（零降采样红线不变）。
 */
const f32 = Math.fround;

/** 参考仓 gaussianPlan：把大半径拆成 reductions + 若干 pass，保持场分辨率不变 */
export function gaussianPlan(radius: number, scale = 1): { reductions: number; passes: number; variance: number } {
  const r = f32(f32(radius) * f32(scale));
  let v = f32(r * r), reductions = 0;
  for (;;) {
    const next = v / 16 - 1.1025;
    if (!(next > 7.5)) break;
    v = next; reductions++;
  }
  const passes = Math.max(1, Math.ceil(v / (6.1 * 6.1)));
  return { reductions, passes, variance: f32(v / passes) };
}

/** 参考仓 narrowKernel：14 抽头可分核，权重 <0.002 的远抽头并入中心（不降分辨率） */
export function narrowKernel(variance: number): { weights: number[]; offsets: number[] } {
  const g = Array.from({ length: 14 }, (_, i) => Math.exp(-0.5 * i * i / variance));
  const z = 1 + 2 * g.slice(1).reverse().reduce((a, b) => a + b, 0);
  for (let i = 0; i < 14; i++) g[i] /= z;
  const weights = [g[0] / 2 + g[1]], offsets = [g[1] / weights[0]];
  for (let i = 2; i < 14; i += 2) {
    const w = g[i] + g[i + 1];
    weights.push(w); offsets.push(i + g[i + 1] / w);
  }
  const dropped = weights.slice(1).filter((w) => w < 0.002).reduce((a, b) => a + b, 0);
  const kept = [weights[0] + dropped, ...weights.slice(1).map((w) => (w >= 0.002 ? w : 0))];
  return { weights: kept.map(f32), offsets: kept.map((w, i) => (w ? f32(offsets[i]) : 0)) };
}

/** 参考仓 softLimit：tanh 软限位，界内 1:1、界外渐近，给形变一个硬上限 */
export function softLimit(v: number, lower: number, upper: number): number {
  const extension = (upper - lower) / 3;
  if (v < lower) {
    const edge = lower - extension, width = lower - edge;
    return edge + width * (Math.tanh(((v - edge) / width) * 0.55 - 0.55) + 1);
  }
  if (v > upper) {
    const width = upper + extension - upper;
    return upper + width * Math.tanh(((v - upper) / width) * 0.55);
  }
  return v;
}

/**
 * 参考仓 Pulse.scale 的尺寸自适应上限：
 * L = min(√maxScale, √((size + maxPoints) / size))，小控件不会被拉爆。
 */
export function pulseEnvelope(size: number, x: number, maxScale = 1.2, maxPoints = 16): number {
  const L = Math.min(Math.sqrt(maxScale), Math.sqrt((size + maxPoints) / Math.max(1, size)));
  return 1 / L + x * (L - 1 / L);
}

/**
 * 参考仓 fieldKey：几何 / spacing / gaussian / DPR / 材质因子一律进缓存键，
 * 保证外观变化必重算、不变必复用（LRU 64 口径不变）。
 */
export function fieldCacheKey(f: {
  w: number; h: number; dpr: number; spacing: number; gaussian: number;
  restrained?: boolean; appearance?: string; members: { x: number; y: number; w: number; h: number; radius: number }[];
}): string {
  return JSON.stringify([
    f.w, f.h, f.dpr, f.spacing, f.gaussian, f.restrained ? 1 : 0, f.appearance ?? '',
    ...f.members.map((m) => [m.x, m.y, m.w, m.h, m.radius].map((n) => n.toFixed(1))),
  ]);
}

export function gaussianFieldContract() {
  return { plan: 'gaussianPlan', kernel: 'narrowKernel', limit: 'softLimit',
    pulse: 'pulseEnvelope', cacheKey: 'fieldCacheKey', downsample: 0 };
}
