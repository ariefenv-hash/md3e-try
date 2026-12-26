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
  /** MD3 对称按压（中心微胀、零方向性位移）；false 为 iOS 液滴拉伸演示语义 */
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
  /** MD3 Expressive 语义：中心对称微胀、零方向性位移（iOS 液滴拉伸不可照搬） */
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

  // M3 的按压层是「整体状态变化 + 弹簧」，不是液滴一端被钉住另一端跟手。
  // symmetric 模式：两轴同值、零 translate，拖拽滑块/开关时不会出现撕裂感。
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
  const range = Math.max(12, captureRange);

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

  if (gap >= range || gap <= -sumR * 0.35) {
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
