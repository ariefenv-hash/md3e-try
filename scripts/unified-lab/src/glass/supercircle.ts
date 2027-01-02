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
import { waistBell, WAIST_DEPTH_SCALE } from './containerField';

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
  n: number = CONTINUOUS_CORNER_N, ox = 0, oy = 0): string {
  const rr = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  const fx = (v: number) => (v + ox).toFixed(2);
  const fy = (v: number) => (v + oy).toFixed(2);
  const f = fx;
  if (rr <= 0) return `M ${fx(0)} ${fy(0)} L ${fx(w)} ${fy(0)} L ${fx(w)} ${fy(h)} L ${fx(0)} ${fy(h)} Z`;
  if (n !== CONTINUOUS_CORNER_N) {
    // 非标定档退化为 CSS 圆角矩形，不伪装成已标定
    return `M ${fx(rr)} ${fy(0)} L ${fx(w - rr)} ${fy(0)} A ${rr.toFixed(2)} ${rr.toFixed(2)} 0 0 1 ${fx(w)} ${fy(rr)}`
      + ` L ${fx(w)} ${fy(h - rr)} A ${rr.toFixed(2)} ${rr.toFixed(2)} 0 0 1 ${fx(w - rr)} ${fy(h)}`
      + ` L ${fx(rr)} ${fy(h)} A ${rr.toFixed(2)} ${rr.toFixed(2)} 0 0 1 ${fx(0)} ${fy(h - rr)}`
      + ` L ${fx(0)} ${fy(rr)} A ${rr.toFixed(2)} ${rr.toFixed(2)} 0 0 1 ${fx(rr)} ${fy(0)} Z`;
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
    return [cx + sx * rr * x + ox, cy + sy * rr * y + oy];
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
  let d = `M ${fx(rr)} ${fy(0)} L ${fx(w - rr)} ${fy(0)}`;
  d += arc(corners[0][0], corners[0][1], corners[0][2], corners[0][3], corners[0][4]);
  d += ` L ${fx(w)} ${fy(h - rr)}`;
  d += arc(corners[1][0], corners[1][1], corners[1][2], corners[1][3], corners[1][4]);
  d += ` L ${fx(rr)} ${fy(h)}`;
  d += arc(corners[2][0], corners[2][1], corners[2][2], corners[2][3], corners[2][4]);
  d += ` L ${fx(0)} ${fy(rr)}`;
  d += arc(corners[3][0], corners[3][1], corners[3][2], corners[3][3], corners[3][4]);
  return d + ' Z';
}

export function supercircleContract() {
  return { n: CONTINUOUS_CORNER_N, k: CONTINUOUS_CORNER_K,
    profileId: CONTINUOUS_PROFILE_ID, cornerSteps: CORNER_STEPS,
    noMathPow: true, source: '14.00s 稳定菜单角部拟合（360p 形状量级，非官方 token）' };
}


/** §68：把全体成员轮廓拼成**一条** path（多 subpath，nonzero 并集）。
 *  N 个 rect/path 各自叠加时，重叠处抗锯齿会叠出竖直接缝亮线；
 *  单一 path 节点的并集由填充规则一次算出，边缘光带连续。
 *  圆形/胶囊走圆弧（n=2），圆角矩形走连续圆角（n=3），与官方
 *  ○ △ Done 的「球保持正圆、相接处才收腰」形制一致。 */
export function unionOutlinePath(
  shapes: ReadonlyArray<{ x: number; y: number; w: number; h: number; radius: number }>,
): string {
  return shapes.map((s) => {
    const round = s.radius >= Math.min(s.w, s.h) / 2 - 0.5;
    return continuousRectPath(s.w, s.h, s.radius,
      round ? 2 : CONTINUOUS_CORNER_N, s.x, s.y);
  }).join(' ');
}


/* ---------------------------------------------------------------------------
 * §70 融合态单一连续波浪轮廓（取代「白并集 + 黑挖口」布尔拼接）
 * ===========================================================================
 * §68 用黑色月牙挖口在白并集上剪出内凹腰，端点虽做 bell 尖灭，但：
 *   ① 端点落在成员内部而非外轮廓上，与圆弧横切 → 小平台 / 直角台阶；
 *   ② 同一 waistR 用于两个不同尺寸的成员，大圆侧被削出平顶；
 *   ③ mask 剪掉的白区没有对应的位移图 rim（SDF 不含腰），光带在腰处
 *      被硬裁断 —— 用户：『剩余的地方像是被直接裁断了一样』。
 * 这里直接把整条外轮廓作为**一条闭合路径**生成：沿成员主轴采样半高
 * H(s)，减去各颈的 waist·waistBell(t)，端点 H→0 自然回到圆的极点，
 * 全程 Catmull-Rom→三次贝塞尔 C1，无端点相切问题、无内部接缝。
 * 仅当 necks 带 waist（自由吸附 merge 通道）时启用，其余场景零回归。
 * ------------------------------------------------------------------------- */
export interface FusedOutlineNeck {
  ax: number; ay: number; bx: number; by: number;
  radius: number; waist?: number; waistR?: number;
}

/** §70：相接体外轮廓采样（纯计算，供验收直接调，与 DOM 同源） */
export function fusedOutlineSamples(
  shapes: ReadonlyArray<{ x: number; y: number; w: number; h: number; radius: number }>,
  necks: ReadonlyArray<FusedOutlineNeck>,
  step = 1.0,
  /** §74 C4：传入统一二维 SDF 场求值器（整场 CSS 坐标）时，轮廓改由
      场的**零等值线**扫描得到，与位移图同源；默认 undefined 走 §70
      一维半高公式，纯计算单测逐值零回归。 */
  fieldSd?: (x: number, y: number) => number,
): { ox: number; oy: number; ux: number; uy: number; nx: number; ny: number;
     centerN: number; pts: number[][] } {
  const first = necks.find((n) => (n.waist ?? 0) > 0) ?? necks[0];
  const vx = first ? first.bx - first.ax : 1;
  const vy = first ? first.by - first.ay : 0;
  const L = Math.hypot(vx, vy) || 1;
  const ux = vx / L, uy = vy / L;
  const nx = -uy, ny = ux;
  const ox = first ? first.ax : 0, oy = first ? first.ay : 0;
  const cs = shapes.map((s) => ({
    s: (s.x + s.w / 2 - ox) * ux + (s.y + s.h / 2 - oy) * uy,
    n: (s.x + s.w / 2 - ox) * nx + (s.y + s.h / 2 - oy) * ny,
    r: Math.min(s.w, s.h) / 2,
  }));
  const centerN = cs.length ? cs.reduce((a, c) => a + c.n, 0) / cs.length : 0;
  let lo = Infinity, hi = -Infinity;
  for (const c of cs) { lo = Math.min(lo, c.s - c.r); hi = Math.max(hi, c.s + c.r); }
  if (!Number.isFinite(lo)) return { ox, oy, ux, uy, nx, ny, centerN, pts: [] };
  /* 颈展开区间也要被采样覆盖（相接时它深入成员内部，不会超出 lo/hi） */
  for (const n of necks) {
    const a = (n.ax - ox) * ux + (n.ay - oy) * uy;
    const b = (n.bx - ox) * ux + (n.by - oy) * uy;
    lo = Math.min(lo, a); hi = Math.max(hi, b);
  }
  /* §74 C4 主修复：mask 白区改由**场本身的零等值线**生成。
     旧一维 H(s) 把三个不同尺寸的成员都投影到单一 centerN 中心线，
     上/下缘强行对称 → 大圆被削平顶、相接处出现 V 尖角与竖直切口；
     又与 unifiedField 位移图的零等值线不是同一形状，折射光带在 mask
     边缘被硬裁断（用户：『被裁切、变形的很严重』）。
     这里逐主轴列沿法向扫描 SDF 符号，二分求零点，得到与位图同源的
     上下边界；bell/waist/bridge 全部由场自己决定，不再二次构造。 */
  if (fieldSd) {
    const maxR = Math.max(1, ...cs.map((c) => c.r)) * 1.35
      + Math.max(1, ...necks.map((n) => n.waist ?? 0)) * 0.5;
    const at = (s: number, n: number): number =>
      fieldSd(ox + ux * s + nx * n, oy + uy * s + ny * n);
    const count2 = Math.max(8, Math.ceil((hi - lo) / step));
    const top2: number[][] = [], bot2: number[][] = [];
    const scanStep = 3;
    const zero = (s: number, nInside: number, nOutside: number): number => {
      // 已知 at(s,nInside)<0、at(s,nOutside)>=0，二分求零点（返回 n）
      let a = nInside, b = nOutside;
      for (let k = 0; k < 9; k++) {
        const m = (a + b) / 2;
        if (at(s, m) < 0) a = m; else b = m;
      }
      return (a + b) / 2;
    };
    for (let k = 0; k <= count2; k++) {
      const s = lo + ((hi - lo) * k) / count2;
      let nTop = Infinity, nBot = -Infinity;
      let prevN = centerN - maxR, prevV = at(s, prevN);
      for (let n = centerN - maxR + scanStep; n <= centerN + maxR; n += scanStep) {
        const v = at(s, n);
        if (prevV < 0 && v >= 0) {
          // 内部 → 外部：下边界
          const z = zero(s, prevN, n);
          nBot = Math.max(nBot, z);
        } else if (prevV >= 0 && v < 0) {
          // 外部 → 内部：上边界
          const z = zero(s, n, prevN);
          nTop = Math.min(nTop, z);
        }
        prevN = n; prevV = v;
      }
      if (!Number.isFinite(nTop) || !Number.isFinite(nBot) || nBot <= nTop) {
        // 该列无场内部（成员极点/间隙外），退化为零宽点，轮廓自然收尖
        top2.push([s, centerN]); bot2.push([s, centerN]);
      } else {
        top2.push([s, nTop]); bot2.push([s, nBot]);
      }
    }
    const inU2 = [...top2, ...bot2.slice().reverse()];
    let pts2 = inU2.filter((p, i) => i === 0
      || Math.hypot(p[0] - inU2[i - 1][0], p[1] - inU2[i - 1][1]) > 1e-6);
    if (pts2.length > 3
      && Math.hypot(pts2[pts2.length - 1][0] - pts2[0][0],
        pts2[pts2.length - 1][1] - pts2[0][1]) < 0.05) {
      pts2 = pts2.slice(0, -1);
    }
    return { ox, oy, ux, uy, nx, ny, centerN, pts: pts2 };
  }
  const count = Math.max(8, Math.ceil((hi - lo) / step));
  const top: number[][] = [], bot: number[][] = [];
  for (let k = 0; k <= count; k++) {
    const s = lo + ((hi - lo) * k) / count;
    /* §70 单一公式：轮廓半高 = 成员半高的**平滑并集** − 各颈的 waist·bell。
       上一版用 min(Hs, R−w·bell) 会在两曲线交叉处产生斜率突变（min 折点），
       渲染出来就是 A/B、B/C 之间上缘的 V 形尖角。平滑并集（IQ smax，k 取
       0.3×腰深）在两圆之间连续加材料，减去同一 C1 钟形后整条曲线 C1，
       无折点、无平顶；bell(0)=bell(1)=0 → 端点回到真实成员圆弧、零台阶。 */
    const kS = 0.3 * Math.max(1, ...necks.map((n) => n.waist ?? 0));
    const smax = (a: number, b: number, k: number): number => {
      const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (a - b)) / k));
      /* smax(a,b,k) = −smin(−a,−b,k)，展开后以 b 打底；误写成 a 打底会
         退化成 min，在成员覆盖切换处造成 Hs 断崖（实测 s=16.5 掉 17px）。 */
      return b + (a - b) * h + k * h * (1 - h);
    };
    let Hs = -1e9, covered = false;
    for (const c of cs) {
      const q = c.r * c.r - (s - c.s) * (s - c.s);
      if (q > 0) {
        const h = Math.sqrt(q);
        Hs = covered ? smax(Hs, h, kS) : h;
        covered = true;
      }
    }
    if (!covered) Hs = 0;
    let cut = 0, neckHere = false;
    for (const n of necks) {
      const a = (n.ax - ox) * ux + (n.ay - oy) * uy;
      const b = (n.bx - ox) * ux + (n.by - oy) * uy;
      if (s < a - 0.001 || s > b + 0.001 || b - a < 0.5) continue;
      neckHere = true;
      const w = n.waist ?? 0;
      cut = Math.max(cut, w > 0 ? WAIST_DEPTH_SCALE * w * waistBell((s - a) / (b - a)) : 0);
      /* 真实 gap（无成员覆盖）时至少保留细颈，轮廓不断成尖点 */
      if (!covered) Hs = Math.max(Hs, w > 0 ? (n.waistR ?? n.radius * 3) : n.radius);
    }
    const H = Math.max(neckHere ? nRadiusFloor(necks) : 0, Hs - cut);
    top.push([s, centerN - H]);
    bot.push([s, centerN + H]);
  }
  /* 上缘正向 + 下缘反向，去掉两端 H=0 的重复点，闭合一圈 */
  const inU = [...top, ...bot.slice().reverse()];
  let pts = inU.filter((p, i) => i === 0 || Math.hypot(p[0] - inU[i - 1][0], p[1] - inU[i - 1][1]) > 1e-6);
  /* §70：两端 H→0，闭合环首末点几乎重合；留着会让最后一段三次贝塞尔
     退化出 180° 尖角（SVG 切线实测 3.094rad）。删掉末点，由闭合段收尾。 */
  if (pts.length > 3
    && Math.hypot(pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]) < 0.05) {
    pts = pts.slice(0, -1);
  }
  return { ox, oy, ux, uy, nx, ny, centerN, pts };
}

/** §70：采样点 → 闭合 Catmull-Rom→三次贝塞尔 SVG path（C1 连续） */
export function fusedOutlinePath(
  shapes: ReadonlyArray<{ x: number; y: number; w: number; h: number; radius: number }>,
  necks: ReadonlyArray<FusedOutlineNeck>,
  /** §74 档 2：场同源零等值线（CSS 坐标求值器），与位移图同形 */
  fieldSd?: (x: number, y: number) => number,
): string {
  const smp = fusedOutlineSamples(shapes, necks, 1.0, fieldSd);
  const P = smp.pts;
  if (P.length < 4) return unionOutlinePath(shapes);
  const xy = (p: number[]): [number, number] => [
    smp.ox + smp.ux * p[0] + smp.nx * p[1],
    smp.oy + smp.uy * p[0] + smp.ny * p[1],
  ];
  const f = (v: number) => v.toFixed(2);
  const q = xy(P[0]);
  let d = `M ${f(q[0])} ${f(q[1])}`;
  const N = P.length;
  for (let i = 0; i < N; i++) {
    const p0 = xy(P[(i - 1 + N) % N]), p1 = xy(P[i]);
    const p2 = xy(P[(i + 1) % N]), p3 = xy(P[(i + 2) % N]);
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${f(c1x)} ${f(c1y)} ${f(c2x)} ${f(c2y)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d + ' Z';
}



/** §70：无覆盖采样点的最低颈半高（防路径退化成零长度段） */
function nRadiusFloor(necks: ReadonlyArray<FusedOutlineNeck>): number {
  let m = 0;
  for (const n of necks) m = Math.max(m, 0.12 * (n.waistR ?? n.radius * 3));
  return m;
}
