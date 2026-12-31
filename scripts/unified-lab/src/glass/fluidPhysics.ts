/**
 * fluidPhysics —— iOS 26 液态玻璃交互物理与表面张力数学内核
 * ============================================================================
 * 纯 TypeScript 物理模块（无 React / 无外部依赖），综合提炼与转译自：
 *  1. zakisheriff/Liquid-Glass (src/engine/press.ts & selection.ts)：
 *     - 标准 Apple rubberband 渐近软限位函数；
 *     - 方向加权面积守恒太妃糖拉伸（cos²/sin² + -0.35 横轴压扁）；
 *     - 尾端微钉 + 跟随手指倾角位移（lean）；
 *     - 面积自适应按压微胀（natural = clamp(9 / sqrt(w*h), 0.05, 0.16)）；
 *     - 长按/拖拽期文本选区防护（editsText / guardSelection）。
 *  2. runvendo/fluidkit (src/liquid/tension.ts)：
 *     - 双阈值滞回水滴融合状态机（CONNECT_STRETCH=1.02 / SNAP_STRETCH=1.30）；
 *     - 断裂前粗颈部保持（MIN_WAIST_FACTOR=0.60），避免细丝伪影；
 *     - 靠近阶段的柔顺磁吸牵引向量（computeMagneticPull）。
 *
 * 注：本模块与早先 glass-lab “不做引力吸附/0px 偏移”旧纪律存在有意冲突，
 * 完整取舍理由见根目录 CHANGELOG_SYNC_SUMMARY.md 第四节。
 */

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Apple / iOS UIScrollView 标准渐近软限位公式（rubber-band）。
 * 随着偏移增大，阻力非线性上升，永远平滑收敛于 ±dim。
 */
export function rubberband(offset: number, dim: number, coeff = 0.55): number {
  if (dim <= 0 || offset === 0) return 0;
  const abs = Math.abs(offset);
  const mag = (1 - 1 / ((abs * coeff) / dim + 1)) * dim;
  return offset < 0 ? -mag : mag;
}

export interface TaffyPressOptions {
  /** 最大拉伸系数（默认 0.22） */
  stretch?: number;
  /** 跟随手指的弹性位移上限（px，默认 7） */
  lean?: number;
  /** 是否叠加尺寸自适应按压抬升（默认 true） */
  grow?: boolean;
  /** 面积守恒横向压扁比（默认 0.35） */
  squashRatio?: number;
  /** 最大位移跨度钳制（px，默认 64） */
  maxSpan?: number;
  /** 最小/最大缩放边界 */
  minScale?: number;
  maxScale?: number;
  /** 轨道类控件开启对称胀缩（避免与拇指位置驱动冲突），浮空按钮关闭以保留跟随倾角 */
  symmetric?: boolean;
}

export interface TaffyPressResult {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  base: number;
  reach: number;
}

/**
 * 计算按压并拖拽时玻璃控件的太妃糖果冻形变与跟随位移。
 * - 按压瞬间：依据控件面积产生克制的尺寸自适应膨胀（鼠标 0.75×，触控 1.0×）；
 * - 长按拖动：沿拖拽方向拉长、垂直方向按 -0.35 面积守恒压扁，并轻微向手指倾倒。
 */
export function computeTaffyPress(
  dx: number,
  dy: number,
  width: number,
  height: number,
  pointerType: string = 'mouse',
  opts: TaffyPressOptions = {},
): TaffyPressResult {
  const w = Math.max(12, width);
  const h = Math.max(12, height);
  const stretch = opts.stretch ?? 0.22;
  const lean = opts.lean ?? 7;
  const grow = opts.grow ?? true;
  const squashRatio = opts.squashRatio ?? 0.35;
  const maxSpan = opts.maxSpan ?? 64;
  const minScale = opts.minScale ?? 0.86;
  const maxScale = opts.maxScale ?? 1.24;
  const symmetric = opts.symmetric ?? false;

  // 面积自适应按压微胀：小控件膨胀更明显，大卡片保持沉稳
  const pointerFactor = pointerType === 'mouse' ? 0.75 : 1.0;
  const natural = grow ? clamp(9 / Math.sqrt(w * h), 0.05, 0.16) * pointerFactor : 0;
  const base = 1 + natural;

  const dist = Math.hypot(dx, dy);
  if (dist < 0.001) {
    return { sx: base, sy: base, tx: 0, ty: 0, base, reach: 0 };
  }

  const nx = dx / dist;
  const ny = dy / dist;
  const cx = nx * nx;
  const cy = ny * ny;

  const span = Math.min(w * cx + h * cy, maxSpan);
  const reach = rubberband(dist, Math.max(4, span * stretch * 2), 0.55);

  const ex = (reach * cx) / w;
  const ey = (reach * cy) / h;

  if (symmetric) {
    const swell = clamp(base * (1 + Math.min(0.035, reach / (maxSpan * 4))), minScale, Math.min(1.08, maxScale));
    return { sx: swell, sy: swell, tx: 0, ty: 0, base, reach };
  }

  const sx = clamp(base * (1 + ex - ey * squashRatio), minScale, maxScale);
  const sy = clamp(base * (1 + ey - ex * squashRatio), minScale, maxScale);

  // 尾端微钉（reach * cx / 2）+ 整滴朝手指方向轻倾（rubberband lean）
  const tx = Math.sign(dx) * ((reach * cx * base) / 2) + rubberband(dx, lean * 0.7, 0.4);
  const ty = Math.sign(dy) * ((reach * cy * base) / 2) + rubberband(dy, lean * 0.7, 0.4);

  return { sx, sy, tx, ty, base, reach };
}

/** 速度驱动面积守恒果冻形变（用于分段胶囊滑动与自由拖拽透镜） */
export function computeVelocityWarp(
  vx: number,
  vy: number,
  opts: { speedRef?: number; maxStretch?: number; maxSkewDeg?: number } = {},
): { sx: number; sy: number; skewDeg: number } {
  const speedRef = opts.speedRef ?? 1.4;
  const maxStretch = opts.maxStretch ?? 0.14;
  const maxSkewDeg = opts.maxSkewDeg ?? 3.5;

  const speed = Math.hypot(vx, vy);
  if (speed < 0.001) return { sx: 1, sy: 1, skewDeg: 0 };

  const mag = clamp(speed / speedRef, 0, 1);
  const nx = vx / speed;
  const ny = vy / speed;
  const cx = nx * nx;
  const cy = ny * ny;

  const ex = mag * maxStretch * cx;
  const ey = mag * maxStretch * cy;
  const sx = clamp(1 + ex - ey * 0.42, 0.84, 1.2);
  const sy = clamp(1 + ey - ex * 0.42, 0.84, 1.2);
  const skewDeg = clamp((vx / speedRef) * maxSkewDeg, -maxSkewDeg, maxSkewDeg);
  return { sx, sy, skewDeg };
}

/* ---------------------------------------------------------------------------
 * 表面张力水滴滞回吸附状态机（参照 runvendo/fluidkit src/liquid/tension.ts）
 * ------------------------------------------------------------------------- */
/** stretch <= 1.02（刚接触或临近接触）触发水滴融合 */
export const CONNECT_STRETCH = 1.02;
/** stretch >= 1.30（明显拉扯超过接触距离）触发弹性断开并回弹 */
export const SNAP_STRETCH = 1.30;
/** 断开前最小颈部系数，保持液态玻璃的饱满质感而非拉成细丝 */
export const MIN_WAIST_FACTOR = 0.60;
/** 接触瞬间的基准颈部厚度系数 */
export const BASE_WAIST = 0.55;

export function neckWaist(stretch: number): number {
  const t = clamp((SNAP_STRETCH - stretch) / 0.35, MIN_WAIST_FACTOR, 1);
  return BASE_WAIST * t;
}

export function dropletStretch(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
): number {
  const sumR = Math.max(1, ar + br);
  return Math.hypot(bx - ax, by - ay) / sumR;
}

export class TensionHysteresis {
  private readonly connected = new Set<string>();

  private key(a: string, b: string): string {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  }

  /**
   * 评估一对水滴的融合状态：
   * 返回当前是否处于桥接状态，以及本帧是否刚刚发生 connect / snap 跳变。
   */
  update(
    aId: string,
    bId: string,
    stretch: number,
  ): { connected: boolean; event: 'none' | 'connect' | 'snap' } {
    const k = this.key(aId, bId);
    const was = this.connected.has(k);
    if (!was && stretch <= CONNECT_STRETCH) {
      this.connected.add(k);
      return { connected: true, event: 'connect' };
    }
    if (was && stretch >= SNAP_STRETCH) {
      this.connected.delete(k);
      return { connected: false, event: 'snap' };
    }
    return { connected: was, event: 'none' };
  }

  isConnected(aId: string, bId: string): boolean {
    return this.connected.has(this.key(aId, bId));
  }

  connectedCount(): number {
    return this.connected.size;
  }

  clear(): void {
    this.connected.clear();
  }
}

/**
 * 计算邻居水滴之间的磁吸牵引偏移量（px）。
 * - 靠近且尚未接触（gap 在 [0, captureRange]）：产生轻柔向心吸附力；
 * - 已融合桥接（connected === true）：产生温和阻尼回拉，增强液滴黏连手感；
 * - 超出捕获范围：返回零向量。
 */
export function computeMagneticPull(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
  captureRange: number,
  connected: boolean,
  strength: number = 1,
): { px: number; py: number; influence: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.001 || strength <= 0) {
    return { px: 0, py: 0, influence: 0 };
  }
  const sumR = ar + br;
  const gap = dist - sumR;
  /* §60：旧下限 12 会把真源 8px 系统档悄悄抬到 12，等于私下放大触发距离。
     捕获范围统一由 fusionParamsFor(spacing) 给出（真源 maxDistance: spacing），
     这里只守 1px 数值下限，不再替调用方放大。 */
  const range = Math.max(1, captureRange);

  if (connected) {
    // 桥接期间的黏性回拉，随拉伸增加并在接近 SNAP_STRETCH 前封顶
    const stretch = dist / Math.max(1, sumR);
    const pullT = clamp((stretch - 0.85) / (SNAP_STRETCH - 0.85), 0, 1);
    const mag = Math.min(18, pullT * 16 * strength);
    return {
      px: (dx / dist) * mag,
      py: (dy / dist) * mag,
      influence: pullT,
    };
  }

  /* §54：只在「有边缘间隙」时向心吸附。旧下限 `-sumR * 0.35` 允许 35% 重叠，
     重叠区仍算 `smooth=1` 的满额向心拉力，会把非活动液滴持续推进活动液滴，
     与内容分离约束形成逐帧拉锯（真 Chrome 实测拖动时图标/文字叠压）。
     KDoc 本就写「靠近且尚未接触（gap 在 [0, captureRange]）」，此处对齐语义。 */
  if (gap >= range || gap <= 0) {
    return { px: 0, py: 0, influence: 0 };
  }

  // 临近未接触：smoothstep 曲线产生渐强磁吸，避免突然吸跳
  const u = clamp(1 - gap / range, 0, 1);
  const smooth = u * u * (3 - 2 * u);
  const mag = Math.min(14, smooth * 12 * strength);
  return {
    px: (dx / dist) * mag,
    py: (dy / dist) * mag,
    influence: smooth,
  };
}

/* ---------------------------------------------------------------------------
 * §54 内容分离约束（融合态「永不穿模」）
 * ---------------------------------------------------------------------------
 * 自由吸附模式此前没有最小中心距：液滴可以拖到中心距 7px、stretch 0.085，
 * 玻璃场把两圆几乎并成一个，图标与文字标签直接叠压（真 Chrome 实测
 * icon 相交 11x9px、txt 相交 18x5px，松手后仍保持重叠）。
 *
 * Apple 的 GlassEffectContainer 融合的是**形状轮廓**，glyph / 内容层必须各自可读；
 * 同仓 RubberBandEraserPencil 早就用「留 2px 不重叠余量」做了同样保护。
 * 这里把保护提到物理层：最小中心距 = (rA+rB) × MIN_CONTENT_STRETCH。
 * 0.82 < CONNECT_STRETCH(1.02) → 仍触发融合颈部/滞回连接，语义不变；
 * 0.82 × 82px ≈ 67px > 图标 18px、文字 30px 半宽之和 → 内容不相压。
 */
export const MIN_CONTENT_STRETCH = 0.82;

export function contentMinDistance(ar: number, br: number): number {
  return (ar + br) * MIN_CONTENT_STRETCH;
}

export interface SeparationBody {
  id: string;
  x: number;
  y: number;
  radius: number;
}

/**
 * 位置级排斥投影（PBD 风格，原地修改 bodies，返回是否发生修正）。
 * - 活动液滴（手指按住的那个）**严格不移动**，保证 1:1 跟手；
 * - 其余液滴沿中心连线让位，被推出后停在新位置；
 * - §54 实测三体链 3 次迭代会震荡不收敛（dAB 61.25 < 67.24），
 *   迭代 16 次完全收敛（8 次时 dAB 仍差 0.19px）；成本仅 3 体 × 3 对 × 16 = 144 次标量运算，每帧可忽略；
 * - 完全重合时给固定 (1,0) 方向避免除零；
 * - bounds 把推开的液滴钳回容器内，不越界。
 */
export function resolveContentSeparation<T extends SeparationBody>(
  bodies: T[],
  activeId: string | null,
  bounds?: { w: number; h: number },
  iterations = 16,
): boolean {
  let changed = false;
  for (let it = 0; it < iterations; it++) {
    let passChanged = false;
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        const minD = contentMinDistance(a.radius, b.radius);
        let dx = b.x - a.x, dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= minD) continue;
        if (d < 0.001) { dx = 1; dy = 0; d = 0.001; }
        const ux = dx / d, uy = dy / d;
        const push = minD - d;
        const aFixed = activeId === a.id;
        const bFixed = activeId === b.id;
        const wa = aFixed ? 0 : bFixed ? 1 : 0.5;
        const wb = bFixed ? 0 : aFixed ? 1 : 0.5;
        a.x -= ux * push * wa; a.y -= uy * push * wa;
        b.x += ux * push * wb; b.y += uy * push * wb;
        if (bounds) {
          for (const o of [a, b]) {
            o.x = clamp(o.x, o.radius + 8, Math.max(o.radius + 8, bounds.w - o.radius - 8));
            o.y = clamp(o.y, o.radius + 8, Math.max(o.radius + 8, bounds.h - o.radius - 8));
          }
        }
        passChanged = true;
        changed = true;
      }
    }
    if (!passChanged) break;
  }
  return changed;
}

/* ---------------------------------------------------------------------------
 * 拖拽与长按选区防护（参照 zakisheriff/Liquid-Glass src/engine/selection.ts）
 * ------------------------------------------------------------------------- */
export function editsText(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') {
    const type = (target as HTMLInputElement).type?.toLowerCase() ?? 'text';
    return !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color'].includes(type);
  }
  return Boolean(target.closest('input, textarea, [contenteditable="true"], [contenteditable=""]'));
}

export function guardSelection(el: HTMLElement): () => void {
  const prevUserSelect = el.style.userSelect;
  const prevWebkitUserSelect = (el.style as CSSStyleDeclaration & { webkitUserSelect?: string }).webkitUserSelect ?? '';
  el.style.userSelect = 'none';
  (el.style as CSSStyleDeclaration & { webkitUserSelect?: string }).webkitUserSelect = 'none';
  try {
    window.getSelection()?.removeAllRanges();
  } catch {
    // ignore
  }
  return () => {
    el.style.userSelect = prevUserSelect;
    (el.style as CSSStyleDeclaration & { webkitUserSelect?: string }).webkitUserSelect = prevWebkitUserSelect;
  };
}
