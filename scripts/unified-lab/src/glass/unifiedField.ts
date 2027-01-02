/**
 * unifiedField —— Route A P1 地基：单一二维 SDF 场（零回归对照实现）
 * ============================================================================
 * 本模块是 §74 深度核验报告「P1 最小可复用算法清单」的落地起点，对应建议书
 * 四项裁决里的第 2 条（动场层收敛）。**当前不作为生产真源**，供
 * `verify-section74.cjs` 的削边消融四档实验与后续 P1 主切换做 A/B。
 *
 * 借用的机制（只借机制，不借第三方数值）：
 *  - [C] lzq20121022-tech/the-best-liquid-glass@b357e20c: js/shaders.js:258-285
 *    `sdRR` 归一化防指数溢出；报告 P1-1。原实现 `pow(mm,n)` 撞 §44
 *    「Math.pow 把 p50 从 16.7ms 推到 66.7ms」红线，这里改乘法链 + n=2 圆弧分支。
 *  - [C] 同仓 src/liquid-glass.src.js:1327-1328 `noInvert` 位移限幅；报告 P1-2。
 *  - [C] Amir-Abushanab/liquid-glass-js@c8775f61: packages/core/src/group-map.ts
 *    「逐像素 2D 场 + 分组并集 + 中心差分求法线」范式；报告 P1-0。
 *
 * 与现有 `containerField.mergedSdf` 的根本差别：后者是「硬并集 + 事后细颈胶囊
 * + waistBell 挖腰补丁 + near 加权混合」，|∇d| 在补丁处被破坏；本模块把融合
 * 直接写进**场求值本身**，轮廓与法线出自同一个函数 —— 即 C4 的「单真源」。
 *
 * 硬边界（不得违反）：
 *  - 全程禁 Math.pow / 禁三角函数（§44 热路径红线）
 *  - 不做全局 smin（§34 已证 k/4 会让背向侧轮廓鼓包），只在相接对之间分组
 *  - 不引入任何「官方数值」；所有系数标为工程量级可调参
 */

/** 成员几何：与 containerField.FieldShape 同形，避免两套类型 */
export interface UFieldShape {
  x: number; y: number; w: number; h: number; radius: number;
}

/** 场配置：全部为工程量级可调参，非 Apple / AOSP 常数 */
export interface UFieldConfig {
  /** 相接判定的间隙窗口（与 restrained.window 同义） */
  window: number;
  /** 平滑并集半径；0 退化为硬 min */
  blend: number;
  /** 外轮廓内凹腰深；0 关闭 */
  waist: number;
}

export const UF_DEFAULT: UFieldConfig = { window: 12, blend: 6, waist: 0 };

/** IQ polynomial smooth minimum：C1 连续，与 containerField.smin 同式 */
export function uSmin(a: number, b: number, k: number): number {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k));
  return b + (a - b) * h - k * h * (1 - h);
}

/**
 * 归一化超椭圆圆角场（P1-1 / C5 统一口径）。
 * n=2 走圆弧精确式 `hypot(ox,oy)-r`，与 sdfRoundedRect 逐值一致；
 * n=3 用 q³ 乘法链 + Math.cbrt，无 pow。mm=m/mx 归一化防指数溢出。
 */
export function sdRR(px: number, py: number, s: UFieldShape, n: 2 | 3 = 2): number {
  const bx = s.w / 2 - s.radius;
  const by = s.h / 2 - s.radius;
  const qx = Math.abs(px - (s.x + s.w / 2)) - bx;
  const qy = Math.abs(py - (s.y + s.h / 2)) - by;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  if (qx > 0 && qy > 0) {
    if (n === 2) return Math.hypot(qx, qy) - s.radius;
    const x3 = qx * qx * qx;
    const y3 = qy * qy * qy;
    const q = Math.cbrt(x3 + y3);
    const len = Math.hypot(qx * qx, qy * qy) || 1;
    return ((q - s.radius) * q * q) / len;
  }
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - s.radius;
}

/**
 * noInvert 位移限幅（P1-2）：高折射在薄边/窄颈处反折会把盒边「削」出倒映。
 * lim = max(minHalf - dIn, 0) * 0.9 + 0.5，与 lzq 同式；系数属 [C] 工程量级。
 */
export function noInvertLimit(dIn: number, minHalf: number): number {
  return Math.max(minHalf - dIn, 0) * 0.9 + 0.5;
}

/** C1 钟形腰剖面：与 containerField.waistBell 同式，16t²(1-t)²，无 pow */
export function uWaistBell(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 16 * c * c * (1 - c) * (1 - c);
}

/** 相接对：沿中心连线做边界扫描，只在真实间隙 ≤ window 时登记 */
export interface UBridge {
  i: number; j: number;
  ax: number; ay: number; bx: number; by: number;
  /** 0→1 的接近度，连续量，取代 NECK_ONSET 阶跃 */
  bond: number;
  /** 拉伸比，供 TensionHysteresis / neckWaist 连续驱动 */
  stretch: number;
}

export function buildBridges(shapes: readonly UFieldShape[], cfg: UFieldConfig): UBridge[] {
  const out: UBridge[] = [];
  for (let i = 0; i < shapes.length; i++) {
    for (let j = i + 1; j < shapes.length; j++) {
      const a = shapes[i], b = shapes[j];
      const cax = a.x + a.w / 2, cay = a.y + a.h / 2;
      const cbx = b.x + b.w / 2, cby = b.y + b.h / 2;
      const dx = cbx - cax, dy = cby - cay;
      const L = Math.hypot(dx, dy) || 1;
      const ux = dx / L, uy = dy / L;
      // 边界距离：对圆形/圆角矩形都成立的保守估计（半短边沿轴向）
      const reachA = Math.min(a.w, a.h) / 2;
      const reachB = Math.min(b.w, b.h) / 2;
      const gap = Math.max(0, L - reachA - reachB);
      if (gap > cfg.window) continue;
      const w = cfg.window > 0 ? Math.max(0, Math.min(1, 1 - gap / cfg.window)) : 1;
      // C1 渐入 smoothstep，无开关跳变
      const bond = w * w * (3 - 2 * w);
      out.push({
        i, j,
        ax: cax + ux * reachA * 0.6, ay: cay + uy * reachA * 0.6,
        bx: cbx - ux * reachB * 0.6, by: cby - uy * reachB * 0.6,
        bond,
        stretch: L / Math.max(1, reachA + reachB),
      });
    }
  }
  return out;
}

/**
 * 单一二维 SDF 场求值（P1-0）：轮廓与法线同源。
 * 分组平滑并集只在相接对之间发生，背向侧轮廓严格保持成员自身 SDF
 * （§34「周边凸起恒为 0」不破）；腰深写进零等值线本身，无事后补丁。
 */
export function unifiedSdf(
  px: number,
  py: number,
  shapes: readonly UFieldShape[],
  cfg: UFieldConfig,
  bridges?: readonly UBridge[],
): number {
  if (!shapes.length) return 1e6;
  const br = bridges ?? buildBridges(shapes, cfg);
  const sd: number[] = new Array(shapes.length);
  for (let i = 0; i < shapes.length; i++) sd[i] = sdRR(px, py, shapes[i]);
  /* 簇合并（Amir group-map.ts 范式）：相接对 union-find 成组，**组内**用
     smin 逐个合并到场值本身，**组间**仍硬 min。近邻带加权补丁
     `d += near*(merged-d)` 是 C3 的病根（破坏 |∇d|=1），这里彻底不写。
     背向侧轮廓仍由成员自身 SDF 决定，§34 周边凸起不复活。 */
  const parent = sd.map((_, i) => i);
  const find = (v) => { while (parent[v] !== v) { parent[v] = parent[parent[v]]; v = parent[v]; } return v; };
  const bondOf = new Map();
  for (const n of br) {
    const ra = find(n.i), rb = find(n.j);
    if (ra !== rb) parent[rb] = ra;
  }
  for (const n of br) {
    const r = find(n.i);
    bondOf.set(r, Math.max(bondOf.get(r) ?? 0, n.bond));
  }
  const groupSd = new Map();
  for (let i = 0; i < sd.length; i++) {
    const r = find(i);
    const k = cfg.blend * (bondOf.get(r) ?? 0);
    groupSd.set(r, groupSd.has(r) ? uSmin(groupSd.get(r), sd[i], k) : sd[i]);
  }
  let d = Infinity;
  for (const v of groupSd.values()) d = Math.min(d, v);
  // 外轮廓内凹腰：与 mask 共用 uWaistBell，写进 d 本身而非事后加偏移
  if (cfg.waist > 0) {
    for (const n of br) {
      const vx = n.bx - n.ax, vy = n.by - n.ay;
      const len2 = vx * vx + vy * vy;
      const t = len2 > 0
        ? Math.max(0, Math.min(1, ((px - n.ax) * vx + (py - n.ay) * vy) / len2)) : 0;
      const bell = uWaistBell(t);
      if (bell <= 0) continue;
      // 只在轮廓带内收，深内部不抬高 → 不生假 rim
      const gate = 1 - Math.max(0, Math.min(1, (-d) / (cfg.waist * 1.6)));
      d += cfg.waist * bell * gate * n.bond;
    }
  }
  return d;
}

/** 中心差分法线（Amir group-map.ts 范式）：场与法线同一真源，|∇d|≈1 */
export function unifiedGradient(
  px: number, py: number,
  shapes: readonly UFieldShape[], cfg: UFieldConfig,
  bridges?: readonly UBridge[],
): { nx: number; ny: number; dist: number } {
  const e = 0.5;
  const dx = unifiedSdf(px + e, py, shapes, cfg, bridges)
    - unifiedSdf(px - e, py, shapes, cfg, bridges);
  const dy = unifiedSdf(px, py + e, shapes, cfg, bridges)
    - unifiedSdf(px, py - e, shapes, cfg, bridges);
  const len = Math.hypot(dx, dy) || 1;
  return { nx: dx / len, ny: dy / len, dist: unifiedSdf(px, py, shapes, cfg, bridges) };
}
