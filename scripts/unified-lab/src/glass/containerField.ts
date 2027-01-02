/**
 * containerField —— 容器级单一共享位移场（IQ polynomial smin 数学层）
 * ============================================================================
 * 纯计算模块，无 React / 无 DOM / 无 npm 依赖。
 *
 * 【§34 考证结论：全局 smin 必然产生「周边凸起」】
 * IQ polynomial smin 的末项 `-k·h·(1-h)` 在整条 `|a-b|<k` 带内只减不加，
 * 中线恒压 `k/4`，且低估带沿 Voronoi 边非局部延伸到无穷远（iquilezles.org/articles/smin）。
 * 故 `k = 2×spacing` 会把外扩锁成 `spacing/2`，**不只颈部，每个成员背向侧轮廓也鼓**。
 * 这不是参数微调问题，是"对成员两两做 smin"这条路线本身的结构性后果。
 *
 * 【克制通道 restrained】不改成员 SDF：成员并集取硬 `min`（各自维持各的样式），
 * 只在两成员边界间隙 `gap ≤ window` 时，向间隙里加一条半径 ≤ `radius` 的细颈胶囊，
 * 相接处用极小 `joinK` 做局部 C1 过渡。成员轮廓严格不变 → 周边凸起恒为 0；
 * 颈部粗细有硬上限 →「有一点点就行」；gap 门控 →「靠近才出现」。
 * 仍不建引力/吸附状态机，符合 Apple 官方「形状靠近时路径开始相互混合」的定性语义。
 */
import type { GlassField, FieldShape, RestrainedNeck } from './liquidGlassKernel';
import { buildBridges, unifiedSdf, type UBridge, type UFieldConfig } from './unifiedField';

/** IQ polynomial smooth minimum：C1 连续，间隙处自然生出液态融合颈部 */
export function smin(a: number, b: number, k: number): number {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k));
  return b + (a - b) * h - k * h * (1 - h);
}

/** 精确圆角矩形有符号距离场（内部为负）；坐标与位移图同尺度（物理像素） */
export function sdfRoundedRect(px: number, py: number, s: FieldShape): number {
  const hx = s.w / 2;
  const hy = s.h / 2;
  const r = Math.min(s.radius, hx, hy);
  const qx = Math.abs(px - (s.x + hx)) - (hx - r);
  const qy = Math.abs(py - (s.y + hy)) - (hy - r);
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
    Math.min(Math.max(qx, qy), 0) -
    r
  );
}

/* ---------------------------------------------------------------------------
 * §34 克制颈部：几何预算 + 局部胶囊
 * ------------------------------------------------------------------------- */
export interface NeckSegment {
  /** §59：成员索引，供交互帧把已相接成员合并成单一联合场 */
  i: number; j: number;
  ax: number; ay: number; bx: number; by: number;
  gap: number;
  weight: number;
  radius: number;
  joinK: number;
  /** §67：S 形接缝相位幅度（px，0=直线颈；仅在断裂脉冲期短暂出现） */
  seam?: number;
  /** §68：融合态外轮廓内凹腰深（px，0=退回 §34 克制细颈口径）。
   *  官方相接态是「平滑并集 + 收腰」而非「硬并集 + 加细颈」，
   *  腰深按成员短边派生；只在相接成员对的间隙邻域生效，背向侧不变。 */
  waist?: number;
  /** §68：该对成员较小半径（px），供 mask 凹口与成员外轮廓对齐 */
  waistR?: number;
  /** §68：中心线向两成员内部展开量（px），让腰成为有长度的 S 曲线而非一点 */
  extend?: number;
}

/** §68 腰形剖面：t=0/1 两端与成员圆弧相切（值为 0），t=0.5 腰最深（值为 1）。
 *  16t²(1-t)² 是 C1 钟形，纯乘无 Math.pow / 无三角函数，可在热路径调用。 */
export function waistBell(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  const v = u * (1 - u);
  return 16 * v * v;
}

/** 点到线段距离（颈胶囊的核） */
function distToSegment(px: number, py: number,
  ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax, vy = by - ay;
  const wx = px - ax, wy = py - ay;
  const len2 = vx * vx + vy * vy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / len2)) : 0;
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

/* ---------------------------------------------------------------------------
 * §61 曲线型液滴颈（告别「一根线」）
 * ============================================================================
 * 旧颈是等半径胶囊：`dist - n.radius`，mask 里对应一根 stroke-width 恒定的
 * <line>。刚触发吸附时半径尚小，视觉上就是两个圆被**一根直棒**连通，
 * 没有水滴相接那种两侧内凹的颈部曲线。
 *
 * 改为沿连线变半径：两端略鼓、中间收腰，剖面 `|2t-1|^1.7` 给出 C1 内凹。
 * 与 §59 的局部 smin 联合场叠加后，相接处就是「两个液滴拉出腰身」的形状。
 * 只对颈邻域生效，成员背向侧轮廓完全不受影响（§34 周边凸起不会复活）。
 * ------------------------------------------------------------------------- */
/** §70：腰深作用系数（0.8×标定腰深）。实测 1.0× 会让腰区半高被截到 0，
 *  轮廓退化成一条线；0.8× 给 ≈6px 颈半高，对应官方 ≈0.12 球高的细颈。
 *  SDF 与 mask 轮廓共用，保证 rim 与白区严格同一条曲线。 */
export const WAIST_DEPTH_SCALE = 0.8;

export const NECK_WAIST = 0.72;
export const NECK_END_FLARE = 1.30;

/** 沿颈中心线的局部半径，t=0/1 为两端、t=0.5 为最细腰身。
 *  剖面用 u² 而非 Math.pow(u,1.7)：该函数在 fieldGradient 里每像素、每颈
 *  调用 5 次，pow 会把交互帧 p50 从 16.7ms 推到 66.7ms（§44 长任务实测）。
 *  u² 同样是 C1 内凹曲线，形状差异肉眼不可辨。 */
export function neckRadiusAt(radius: number, t: number, separation = 0): number {
  const u = Math.abs(2 * Math.max(0, Math.min(1, t)) - 1);
  /* §67 分离轴：0=完全相接、1=断裂；逐帧实测 188.43→188.77 约 0.34s，
     比值 0.364→0 单调收敛、断裂后无回弹。默认参 = 0，旧口径一字不变。 */
  return radius * (NECK_WAIST + (NECK_END_FLARE - NECK_WAIST) * u * u)
    * (1 - Math.max(0, Math.min(1, separation)));
}

/** §67 S 形接缝：32 项 sin LUT，模块级常量，fieldGradient 热路径零三角函数。
 *  188.30 帧腰回升 0.718 的接缝阶段，随脉冲上升出现、衰减归零。 */
const SIN_LUT_SIZE = 32;
const NECK_SIN_LUT: Float32Array = (() => {
  const a = new Float32Array(SIN_LUT_SIZE);
  for (let i = 0; i < SIN_LUT_SIZE; i++) a[i] = Math.sin((i / SIN_LUT_SIZE) * Math.PI * 2);
  return a;
})();
export function neckSeamAt(t: number, amp: number): number {
  if (amp <= 0) return 0;
  return amp * NECK_SIN_LUT[Math.max(0, Math.min(SIN_LUT_SIZE - 1,
    Math.round(Math.max(0, Math.min(1, t)) * (SIN_LUT_SIZE - 1))))];
}

/** 变半径颈的距离场：返回投影参数 t 与该处半径，供 SDF 与 mask 共用同一剖面 */
function taperedNeckDist(px: number, py: number, n: NeckSegment):
  { dist: number; t: number; radius: number } {
  const vx = n.bx - n.ax, vy = n.by - n.ay;
  const len2 = vx * vx + vy * vy;
  const t = len2 > 0
    ? Math.max(0, Math.min(1, ((px - n.ax) * vx + (py - n.ay) * vy) / len2))
    : 0;
  /* §67：S 形接缝只给法线方向加低幅相位，等效中心线弯曲；
     seam=0（默认）时与旧几何逐值相同，零回归。 */
  const seam = n.seam ? neckSeamAt(t, n.seam) : 0;
  const L = Math.sqrt(len2) || 1;
  const dist = Math.hypot(px - (n.ax + t * vx) - (vy / L) * seam,
    py - (n.ay + t * vy) + (vx / L) * seam);
  return { dist, t, radius: neckRadiusAt(n.radius, t) };
}

/** 沿单位方向从形状中心出发，找 SDF 由负转正的边界距离（粗扫 + 二分细化） */
function boundaryAlong(shape: FieldShape, cx: number, cy: number,
  ux: number, uy: number, L: number, STEPS: number): number {
  let lo = 0, hi = -1;
  let prev = sdfRoundedRect(cx, cy, shape);
  for (let n = 1; n <= STEPS; n++) {
    const t = (n / STEPS) * L;
    const cur = sdfRoundedRect(cx + ux * t, cy + uy * t, shape);
    if (prev < 0 && cur >= 0) { lo = ((n - 1) / STEPS) * L; hi = t; break; }
    prev = cur;
  }
  if (hi < 0) return L;
  for (let i = 0; i < 18; i++) {
    const m = (lo + hi) / 2;
    if (sdfRoundedRect(cx + ux * m, cy + uy * m, shape) < 0) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}

/**
 * 沿两成员中心连线做一维边界扫描，求真实边缘间隙与两端点。
 * 对圆角矩形/圆形都成立，不假设相同半径。每帧只算一次（不在每像素调用）。
 */
export function buildNeckPlan(field: GlassField): NeckSegment[] {
  const cfg = field.restrained;
  if (!cfg || field.members.length < 2) return [];
  const out: NeckSegment[] = [];
  const STEPS = 48;
  for (let i = 0; i < field.members.length; i++) {
    for (let j = i + 1; j < field.members.length; j++) {
      const a = field.members[i], b = field.members[j];
      const cax = a.x + a.w / 2, cay = a.y + a.h / 2;
      const cbx = b.x + b.w / 2, cby = b.y + b.h / 2;
      const dx = cbx - cax, dy = cby - cay;
      const L = Math.hypot(dx, dy) || 1;
      const ux = dx / L, uy = dy / L;
      // 沿中心连线做粗扫 + 二分细化（<0.01px），避免离散步长把 window 边界算歪
      const exitA = boundaryAlong(a, cax, cay, ux, uy, L, STEPS);
      const enterB = L - boundaryAlong(b, cbx, cby, -ux, -uy, L, STEPS);
      const gap = Math.max(0, enterB - exitA);
      if (gap > cfg.window) continue;
      // 靠近才出现：gap=window → 0，gap=0 → 1（C1 渐入，无开关跳变）
      const weight = smoothstep(cfg.window, 0, gap);
      /* §59：旧式 radius = base*weight 在刚吸附的临界点趋于 0，
         mask 里就是一条 <1px 的「细线」。改为「靠近到一定程度才出现，
         一出现就有可见腰身」：门控 + 起步 0.58 倍半径，随后平滑加粗。 */
      const merging = Boolean(cfg.merge);
      /* §75 P2 裁决 ①「改事件驱动」：状态机给出连续 bond 时，撤掉
         NECK_ONSET=0.34 阶跃与 0.58 起步，颈宽由 neckWaist(stretch) 经
         四相状态机连续驱动；bond=0 时该对不生成颈（等价于旧门控的
         「未达到 onset」，但无硬阈值跳变）。默认 undefined 走旧口径零回归。 */
      const bond = cfg.bond;
      const continuous = bond !== undefined && merging;
      const NECK_ONSET = continuous ? 0 : (merging ? 0.34 : 0);
      if (weight < NECK_ONSET) continue;
      const grow = continuous
        ? Math.max(0, Math.min(1, bond))
        : (merging ? smoothstep(NECK_ONSET, 1, weight) : weight);
      const baseRadius = Math.min(cfg.radius, cfg.window * 0.4);
      /* §67：分离度由融合档 decay 段单调驱动（0→1），折进颈半径；
         到 1 时颈消失、断裂后无回弹。默认 0，§34/§44/§61/§62 口径不变。 */
      const separation = Math.max(0, Math.min(1, cfg.separation ?? 0));
      const seam = (cfg.seam ?? 0) * (1 - separation);
      /* §68：只有真正相接（merge 通道）才给外轮廓内凹腰；腰深按这对成员的
         较小短边派生，系数 0.31 对应官方「颈宽 ≈ 球高 0.33~0.56」的工程量级。
         分离轴进行中线性收细到 0，断裂后不回弹。默认 cfg.waist=0 时与 §67 逐值相同。 */
      const shortA = Math.min(a.w, a.h), shortB = Math.min(b.w, b.h);
      const shortMin = Math.min(shortA, shortB);
      const waist = merging
        ? shortMin * 0.5 * (cfg.waist ?? 0.62) * grow * (1 - separation)
        : 0;
      /* §68 展开轴：相接（甚至重叠）时 gap≈0，颈中心线只有一点，
         凹口会退化成竖直黑带把成员侧边削平。官方收腰是从 A 的侧面
         到 B 的侧面一整段 S 曲线，故向两成员内部各延伸 0.42×短边。
         gap/weight 门控仍按真实边间隙，§60 触发距离口径不变。 */
      const ext = waist > 0 ? shortMin * 0.42 : 0;
      const from = exitA - ext, to = enterB + ext;
      out.push({
        i, j,
        ax: cax + ux * from, ay: cay + uy * from,
        bx: cax + ux * to, by: cay + uy * to,
        gap, weight,
        radius: baseRadius * (continuous ? grow : (merging ? 0.58 + 0.42 * grow : weight)) * (1 - separation),
        joinK: cfg.joinK * (continuous ? grow : (merging ? 0.35 + 0.65 * grow : weight)) * (1 - separation),
        seam: seam > 0 ? seam : undefined,
        waist: waist > 0 ? waist : undefined,
        waistR: waist > 0 ? shortMin / 2 : undefined,
        extend: ext > 0 ? ext : undefined,
      });
    }
  }
  return out;
}

/** 全部成员一次求并：同时返回硬并集供融合区度量复用 */
export function mergedSdfWithRaw(
  px: number,
  py: number,
  field: GlassField,
  plan?: NeckSegment[],
): { d: number; raw: number; second: number } {
  /* §69：遍历时顺带求「第二小 SDF」。second < 0 表示该点同时落在至少两个
     成员内部 —— 正是组件融合区；外轮廓 rim 上 second > 0（只在自己内部）。
     零额外遍历，与求硬并集 min 同一循环，热路径成本可忽略。 */
  let raw = sdfRoundedRect(px, py, field.members[0]);
  let second = Infinity;
  for (let i = 1; i < field.members.length; i++) {
    const sd = sdfRoundedRect(px, py, field.members[i]);
    if (sd < raw) { second = raw; raw = sd; }
    else if (sd < second) second = sd;
  }
  // 【§35】生产路径统一走克制通道：plan 缺省时按场对象缓存自动 buildNeckPlan
  // （WeakMap 随场对象回收，绝不在像素循环里重复做 48 步边界扫描）；
  // 无 restrained 配置则得到空计划 = 纯硬并集。**不再有全局 smin 生产分支**，
  // 从结构上根除 k/4 周边外扩；smin 只保留在细颈与成员相接处的局部 C1 过渡。
  const segments = resolveNeckPlan(field, plan);
  let d = raw;
  for (const n of segments) {
    if (n.radius <= 0) continue;
    const dn = taperedNeckDist(px, py, n);
    const dist = dn.dist;
    /* §61：等半径直棒 → 两端鼓、中间收腰的曲线颈 */
    const neck = dn.dist - dn.radius;
    d = smin(d, neck, n.joinK);
    /* §59「真正融为一体」：硬 min 在这对成员的 Voronoi 交界处梯度突变，
       fieldGradient 便画出各自一圈 bezel 亮环（用户："并没有在视觉上真正
       融为一体，仍然保持着他们的边缘折射效果"）。只在颈邻域用局部 smin
       替换这对成员的并集，梯度连续 → 折射边连成一片；距离门控保证背向侧
       轮廓完全不受影响，§34 否决的全局 smin 周边凸起不复活。 */
    const a = field.members[n.i], b = field.members[n.j];
    if (!a || !b || !field.restrained?.merge) continue;
    /* §68：局部平滑并集的 k 由「细颈半径」升级为「外轮廓腰深」，
       门控范围同步放大到腰邻域。k 不再受 §60 的 2.5px 颈半径上限约束，
       但 near 仍只在两成员之间的间隙带内非零 → §34「背向侧凸起恒为 0」不破。 */
    const waist = n.waist ?? 0;
    const reach = Math.max(n.radius * 3.6, waist * 2.6);
    const near = 1 - smoothstep(Math.max(n.radius * 1.6, waist * 1.1), reach, dist);
    if (near <= 0) continue;
    const local = smin(sdfRoundedRect(px, py, a), sdfRoundedRect(px, py, b),
      Math.max(2, n.radius * 2.2, waist));
    /* 必须把颈胶囊并回去：只拿两成员的 smin 会把间隙处的颈凸起
       抹回正值（§34 场景回归「靠近后中线出现细颈」实测 alpha=0）。 */
    const merged = smin(local, neck, n.joinK);
    d += near * (merged - d);
  }
  /* §70：把内凹腰写进 SDF 本身。此前腰只由 mask 黑色挖口承担，位移图 rim
     按未挖口的平滑并集生成 → 光带在腰处被 mask 硬裁断（用户：「剩余的地方
     像是被直接裁断了一样」）。d += 正数 = 零等值线向内收，与 mask 的
     waistBell 剖面同式；bell 两端为 0 故轮廓自然回到成员圆弧、零台阶。
     gate 只在轮廓带内收，深内部不抬高 → 不会凭空生出一圈假 rim。 */
  for (const n of segments) {
    const w = n.waist ?? 0;
    if (w <= 0) continue;
    const vx = n.bx - n.ax, vy = n.by - n.ay;
    const len2 = vx * vx + vy * vy;
    const t = len2 > 0
      ? Math.max(0, Math.min(1, ((px - n.ax) * vx + (py - n.ay) * vy) / len2)) : 0;
    const bell = waistBell(t);
    if (bell <= 0) continue;
    const gate = 1 - smoothstep(w * 0.5, w * 1.6, -d);
    d += WAIST_DEPTH_SCALE * w * bell * gate;
  }
  return { d, raw, second };
}

/** 场级计划缓存：同一 GlassField 对象只扫描一次边界，随对象被 GC 回收 */
const neckPlanCache = new WeakMap<GlassField, NeckSegment[]>();
function resolveNeckPlan(field: GlassField, plan?: NeckSegment[]): NeckSegment[] {
  if (plan !== undefined) return plan;
  let cached = neckPlanCache.get(field);
  if (!cached) { cached = buildNeckPlan(field); neckPlanCache.set(field, cached); }
  return cached;
}

/**
 * 【§35 已清除的旧路线】全局 smin 求值，仅供几何回归脚本复现 k/4 周边凸起对照。
 * 生产路径不再调用；保留是为了让「为什么删掉它」永远可被机器验证。
 * @deprecated 仅用于 verify-restrained-blend.cjs 的旧路线复现
 */
export function legacyGlobalSmin(px: number, py: number, field: GlassField): number {
  const k = fieldBlendK(field);
  let d = sdfRoundedRect(px, py, field.members[0]);
  for (let i = 1; i < field.members.length; i++) {
    d = smin(d, sdfRoundedRect(px, py, field.members[i]), k);
  }
  return d;
}

export function mergedSdf(px: number, py: number, field: GlassField, plan?: NeckSegment[]): number {
  return mergedSdfWithRaw(px, py, field, plan).d;
}

/**
 * 融合系数：k = 2 × spacing；union 模式下把 k 抬至包围盒对角线尺度。
 * @deprecated §35 起仅服务于 legacyGlobalSmin 的旧路线对照，生产不调用。
 */
export function fieldBlendK(field: GlassField): number {
  if (!field.members.length) return 0;
  const span = fieldSpan(field);
  return field.union ? Math.max(2, span) : Math.max(1, field.spacing * 2);
}

/** 组合包围盒对角线，用作 union 模式的尺度基准 */
function fieldSpan(field: GlassField): number {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const m of field.members) {
    x0 = Math.min(x0, m.x);
    y0 = Math.min(y0, m.y);
    x1 = Math.max(x1, m.x + m.w);
    y1 = Math.max(y1, m.y + m.h);
  }
  return Math.hypot(x1 - x0, y1 - y0);
}

/** 组合指纹：成员移动或 spacing/union 切换即变，纳入 LRU 缓存键 */
export function fieldFingerprint(field: GlassField | undefined): string {
  if (!field || !field.members.length) return '';
  const q = (n: number) => n.toFixed(1);
  return [
    /* §61 曲线颈剖面版本位：保证旧的等半径颈位图不会被 LRU 复用 */
    't61',
    field.members.length,
    field.spacing.toFixed(1),
    field.union ? 'u' : 's',
    field.restrained ? `r${field.restrained.window},${field.restrained.radius},${field.restrained.joinK}`
      + `,s${(field.restrained.separation ?? 0).toFixed(2)},m${(field.restrained.seam ?? 0).toFixed(2)}`
      + `,w${(field.restrained.waist ?? 0).toFixed(2)}` : 'g',
    ...field.members.map(
      (m) => `${q(m.x)},${q(m.y)},${q(m.w)},${q(m.h)},${q(m.radius)}`,
    ),
  ].join(';');
}

/** smoothstep C1 淡出：与平坦内部相接处不撕出硬环 */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)));
  return t * t * (3 - 2 * t);
}

/** §74 Route A：单一二维 SDF 场的运行时配置（由 GlassFieldScope 按场景派生） */
export interface RouteAConfig {
  cfg: UFieldConfig;
  bridges?: UBridge[];
}

/**
 * 由生产场 + restrained 配置派生 Route A 参数。全部为工程量级，逐项对齐
 * buildNeckPlan 的既有尺度（window / radius / waist / separation），不新造第二套数值。
 */
/**
 * §74 档位开关：用户「先试试你之前提到的档二 smin，当时我看的时候感觉
 * 这个还可以」。档 2 = unifiedSdf + 分组 smin（blend 有效、**waist=0**），
 * 即削边消融四档里法线一阶导 p95 0.0028、性能 p95 约为档 0 的 0.5~0.7×
 * 那一档；不启用 §70 内凹腰 / noInvert 补偿（档 3）。
 * 关闭内凹腰后，mask 改由**同一场零等值线**生成（见 ensureFieldMaskSync
 * 的 fieldSd 分支），从根上消掉一维 H(s) 把不同尺寸成员压到单一中心线
 * 造成的削平顶 / V 尖角 / 竖直裁断。
 */
export const ROUTE_A_TIER2_SMIN = true;

export function routeAConfigFor(field: GlassField): RouteAConfig | undefined {
  const r = field.restrained;
  if (!r || !r.merge) return undefined;
  const shortMin = Math.min(...field.members.map((m) => Math.min(m.w, m.h)));
  const separation = Math.max(0, Math.min(1, r.separation ?? 0));
  const cfg: UFieldConfig = {
    window: r.window,
    /* blend 取 §68 局部平滑并集 k 的同量级（max(2, radius*2.2)），
       分离度线性收细到 0，断裂后不回弹（§67 口径）。 */
    /* §75 P2：状态机连续 bond 驱动平滑并集宽度，缺省 1 = 旧口径零回归。
       下限 0.5 不可省：bond=0（未相接/冷却期）若让 blend 归 0，档 2 分组 smin
       会退化成硬 min，首屏自由吸附位图与滤镜树状态全变，切到其它场景后
       §45 ① 同帧契约 / ② 曲线颈实测双双回归。下限保证 smin 恒有效。 */
    blend: Math.max(2, r.radius * 2.2) * (1 - separation)
      * (r.bond === undefined ? 1 : 0.5 + 0.5 * Math.max(0, Math.min(1, r.bond))),
    /* 档 2：waist 恒 0 —— 轮廓只由分组 smin 的场零等值线决定。
       档 3 口径保留在下方注释，供 A/B 回退比对：
       shortMin*0.5*(r.waist??0.62)*(1-separation)*WAIST_DEPTH_SCALE。 */
    waist: ROUTE_A_TIER2_SMIN
      ? 0
      : shortMin * 0.5 * (r.waist ?? 0.62) * (1 - separation) * WAIST_DEPTH_SCALE,
  };
  return { cfg, bridges: buildBridges(field.members, cfg) };
}

/** 宽 epsilon 中心差分梯度，避开中轴 1px 零折射线
 *  routeA 传入时走 unifiedField 单一二维 SDF 场（轮廓与法线同源），
 *  其余场景与 §74 之前逐值一致（默认分支一字未改）。 */
export function fieldGradient(
  px: number,
  py: number,
  field: GlassField,
  bezelPx: number,
  plan?: NeckSegment[],
  routeA?: RouteAConfig,
): { nx: number; ny: number; dist: number; raw: number; second: number; bridgeFade: number } {
  const eps = Math.max(1, Math.min(16, bezelPx * 0.3));
  let dist: number, dx: number, dy: number;
  if (routeA) {
    const f = (x: number, y: number) => unifiedSdf(x, y, field.members, routeA.cfg, routeA.bridges);
    dist = f(px, py);
    dx = f(px + eps, py) - f(px - eps, py);
    dy = f(px, py + eps) - f(px, py - eps);
  } else {
    const c = mergedSdfWithRaw(px, py, field, plan);
    dist = c.d;
    dx = mergedSdfWithRaw(px + eps, py, field, plan).d - mergedSdfWithRaw(px - eps, py, field, plan).d;
    dy = mergedSdfWithRaw(px, py + eps, field, plan).d - mergedSdfWithRaw(px, py - eps, field, plan).d;
  }
  const len = Math.hypot(dx, dy) || 1;
  /* raw / second 恒按成员硬并集求，与场求值分支解耦：§69「融合区折射边缘
     几乎消失」的 cover 淡出判据在 Route A 下继续生效，口径逐值不变。 */
  let raw = sdfRoundedRect(px, py, field.members[0]);
  let second = Infinity;
  for (let i = 1; i < field.members.length; i++) {
    const sd = sdfRoundedRect(px, py, field.members[i]);
    if (sd < raw) { second = raw; raw = sd; }
    else if (sd < second) second = sd;
  }
  return { nx: dx / len, ny: dy / len, dist, raw, second,
    bridgeFade: routeA ? bridgeFadeAt(px, py, routeA.bridges ?? [], second) : 0 };
}

/**
 * §74 Route A：融合间隙带的折射淡出量（0..1）。
 * §69 的 cover=-second 只在「被≥2 成员覆盖」时非零；而统一场的融合恰恰
 * 发生在**两成员之间的间隙**（second>0、尚未覆盖），那里若长出一圈 smin
 * 梯度就会被当成外轮廓 rim 保留 —— 实测 BC 段内轮廓/外轮廓 0.659。
 * 这里按点到桥中心线的径向距离与连续 bond 给出同源淡出，外轮廓（远离
 * 桥段或 bond=0）恒为 0，与 §69 判据互补而非替代。
 */
function bridgeFadeAt(px: number, py: number, bridges: readonly UBridge[], second: number): number {
  if (bridges.length === 0) return 0;
  let fade = 0;
  for (const n of bridges) {
    const vx = n.bx - n.ax, vy = n.by - n.ay;
    const len2 = vx * vx + vy * vy;
    if (len2 < 1) continue;
    const t = Math.max(0, Math.min(1, ((px - n.ax) * vx + (py - n.ay) * vy) / len2));
    const radial = Math.hypot(px - (n.ax + vx * t), py - (n.ay + vy * t));
    /* 桥段两端深入成员内部，间隙带的径向尺度取 bond 对应的捕获窗口 */
    const reach = Math.max(4, len2 > 0 ? Math.sqrt(len2) * 0.22 : 4);
    const local = 1 - smoothstep(reach * 0.35, reach, radial);
    fade = Math.max(fade, n.bond * local);
  }
  return fade;
}

/** 融合组成员上限（与活动透镜 cap 独立计数） */
export const FIELD_MEMBER_CAP = 8;
