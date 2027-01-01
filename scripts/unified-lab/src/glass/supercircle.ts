/**
 * supercircle —— §67 连续圆角形状真源（样式整改）
 * ============================================================================
 * 依据：发布会视频 14.00s 稳定菜单角部拟合 superellipse n≈2.95
 *      （CSS 正圆角是 n=2 圆弧），定性支持「连续曲率角部，不是圆弧」。
 *      360p 下角部只有十几像素、残差 0.20，故 n 只是**形状起点的工程量级**，
 *      不是 Apple 常数；参考仓 src/glass/supercircle.ts 的 K=1.5286649 是
 *      5 次多项式角部场的另一量纲，此处登记不宣称等价。
 *
 * 性能红线（§44）：fieldGradient 每像素、每颈调用 5 次；Math.pow 会把交互帧
 * p50 从 16.7ms 推到 66.7ms。故本文件**全程无 Math.pow**：n=3 用 u*u*u +
 * Math.cbrt（原生快函数），角部采样表在模块初始化时算一次，不在热路径做
 * 三角函数。
 */
import type { FieldShape } from './liquidGlassKernel';

/** 连续圆角指数（n≈3，工程量级） */
export const CONTINUOUS_CORNER_N = 3;
export const CONTINUOUS_PROFILE_ID = 'continuous';
/** 参考仓真源口径，仅登记、不参与逐像素计算 */
export const CONTINUOUS_CORNER_K = 1.5286649465560913;

/** 8 段三次贝塞尔的角部采样表：x=cos(θ)^(2/n), y=sin(θ)^(2/n), θ∈[0,π/2]。
 *  n=3 → 指数 2/3，用 Math.cbrt(c*c) 展开，零 Math.pow。 */
const CORNER_STEPS = 8;
const CORNER_SAMPLES: ReadonlyArray<readonly [number, number]> = (() => {
  const out: Array<[number, number]> = [];
  for (let k = 0; k <= CORNER_STEPS; k++) {
    const th = (k / CORNER_STEPS) * Math.PI / 2;
    const c = Math.cos(th), s = Math.sin(th);
    out.push([Math.cbrt(c * c), Math.cbrt(s * s)]);
  }
  return out;
})();

/** 角区带符号距离近似：u^n + v^n <= 1 的超椭圆角部。
 *  只在角区（u>0 && v>0）走超椭圆；直边仍由 sdfRoundedRect 负责。
 *  n=3：q=(u³+v³)^(1/3)，返回 q-r；无 Math.pow。 */
export function continuousCornerField(px: number, py: number, shape: FieldShape,
  n: number = CONTINUOUS_CORNER_N): number {
  const hx = shape.w / 2, hy = shape.h / 2;
  const r = Math.min(shape.radius, hx, hy);
  const u = Math.abs(px - (shape.x + hx)) - (hx - r);
  const v = Math.abs(py - (shape.y + hy)) - (hy - r);
  if (u <= 0 || v <= 0) return Math.hypot(Math.max(u, 0), Math.max(v, 0))
    + Math.min(Math.max(u, v), 0) - r;
  if (n === 3) return Math.cbrt(u * u * u + v * v * v) - r;
  // 其它 n 退化为圆弧，不引入 pow
  return Math.hypot(u, v) - r;
}

/** 8 段三次贝塞尔近似 superellipse 角部，返回完整闭合 SVG path。
 *  直边保持恒定法线，只有角区走连续曲率采样；供 ensureFieldMaskSync 的
 *  <path data-md3e-continuous-corner-outline> 使用。 */
export function continuousRectPath(w: number, h: number, r: number,
  n: number = CONTINUOUS_CORNER_N): string {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  const f = (v: number) => v.toFixed(2);
  if (rr <= 0) return `M 0 0 L ${f(w)} 0 L ${f(w)} ${f(h)} L 0 ${f(h)} Z`;
  if (n !== CONTINUOUS_CORNER_N) {
    // 非标定档退化为 CSS 圆角矩形，不伪装成已标定
    return `M ${f(rr)} 0 L ${f(w - rr)} 0 A ${f(rr)} ${f(rr)} 0 0 1 ${f(w)} ${f(rr)}`
      + ` L ${f(w)} ${f(h - rr)} A ${f(rr)} ${f(rr)} 0 0 1 ${f(w - rr)} ${f(h)}`
      + ` L ${f(rr)} ${f(h)} A ${f(rr)} ${f(rr)} 0 0 1 0 ${f(h - rr)}`
      + ` L 0 ${f(rr)} A ${f(rr)} ${f(rr)} 0 0 1 ${f(rr)} 0 Z`;
  }
  // 四角：中心、符号、是否反向遍历采样表
  const corners: Array<[number, number, number, number, boolean]> = [
    [w - rr, rr, 1, -1, true],
    [w - rr, h - rr, 1, 1, false],
    [rr, h - rr, -1, 1, true],
    [rr, rr, -1, -1, false],
  ];
  const point = (cx: number, cy: number, sx: number, sy: number, k: number): [number, number] => {
    const [x, y] = CORNER_SAMPLES[k];
    return [cx + sx * rr * x, cy + sy * rr * y];
  };
  const arc = (cx: number, cy: number, sx: number, sy: number, rev: boolean): string => {
    const idx = rev
      ? Array.from({ length: CORNER_SAMPLES.length }, (_, i) => CORNER_SAMPLES.length - 1 - i)
      : Array.from({ length: CORNER_SAMPLES.length }, (_, i) => i);
    const pts = idx.map((k) => point(cx, cy, sx, sy, k));
    let out = '';
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      // Catmull-Rom → 三次贝塞尔控制点（切线差分，8 段已足够平滑）
      const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      out += ` C ${f(c1x)} ${f(c1y)} ${f(c2x)} ${f(c2y)} ${f(p2[0])} ${f(p2[1])}`;
    }
    return out;
  };
  let d = `M ${f(rr)} 0 L ${f(w - rr)} 0`;
  d += arc(corners[0][0], corners[0][1], corners[0][2], corners[0][3], corners[0][4]);
  d += ` L ${f(w)} ${f(h - rr)}`;
  d += arc(corners[1][0], corners[1][1], corners[1][2], corners[1][3], corners[1][4]);
  d += ` L ${f(rr)} ${f(h)}`;
  d += arc(corners[2][0], corners[2][1], corners[2][2], corners[2][3], corners[2][4]);
  d += ` L 0 ${f(rr)}`;
  d += arc(corners[3][0], corners[3][1], corners[3][2], corners[3][3], corners[3][4]);
  return d + ' Z';
}

export function supercircleContract() {
  return { n: CONTINUOUS_CORNER_N, k: CONTINUOUS_CORNER_K,
    profileId: CONTINUOUS_PROFILE_ID, cornerSteps: CORNER_STEPS,
    noMathPow: true, source: '14.00s 稳定菜单角部拟合（360p 形状量级，非官方 token）' };
}
