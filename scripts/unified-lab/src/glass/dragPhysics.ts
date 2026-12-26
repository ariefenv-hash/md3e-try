/**
 * dragPhysics —— 固定成员拖拽的橡皮筋限幅与「拉伸上限」
 * ============================================================================
 * - 参照 iOS UIScrollView 越界橡胶阻尼 b(x, d, c) = (x*c*d)/(d + c*x), c = 0.55
 * - 严格渐近约束：|rubberBand(x, limit)| < limit（永不越过）
 * - 纯计算模块，无 React / DOM / 外部依赖；零渐变、零伪高光
 */

/** iOS 越界阻尼系数 */
export const DRAG_TENSION = 0.55;

/** 拖动中零延迟 / 松手回弹时长 */
export const DRAG_SETTLE_MS = 380;

/**
 * §34 回弹曲线：临界阻尼、无过冲环。
 * 旧值 cubic-bezier(0.34,1.56,0.64,1) 的过冲会在复位末段二次拉起颈部，
 * 与「靠近才一点点融合、别突兀」相冲；改用接近临界阻尼的 ease-out。
 * 依据：shayxo "returns the press and the pull critically damped, with no ring"；
 * Apple 官方 dampingRatio=1.0 即临界阻尼。
 */
export const DRAG_SETTLE_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * 橡皮筋限幅：界内 1:1 跟手，界外双曲阻尼，结果严格 |r| < limit。
 * 奇函数保留方向；limit <= 0 或非有限输入返回 0。
 */
export function rubberBand(x: number, limit: number, tension = DRAG_TENSION): number {
  if (limit <= 0 || !Number.isFinite(x) || x === 0) return 0;
  const magnitude = Math.abs(x);
  const damped = (1 - 1 / ((magnitude * tension) / limit + 1)) * limit;
  return x < 0 ? -damped : damped;
}

/** 可用拖拽行程上限：初始间距减去容器 spacing（反应开始范围） */
export function dragTravelLimit(initialGap: number, spacing: number): number {
  return Math.max(0, initialGap - spacing);
}

/**
 * §34 界内 1:1 跟手、界外才阻尼（iOS UIScrollView / rubberClamp 正确语义）。
 * 此前把 rubberBand 直接套在全部位移上，等于把「越界阻尼」误用成「全程阻尼」：
 * c=0.55 的起点斜率让拖 34px 只走 12px，永远进不了接近窗口，手感发死。
 * 现在 |x| ≤ limit 原样返回；超出部分才走双曲阻尼，渐近上限 limit+overshoot。
 * 出处：rubber-band.md「界内 1:1 跟手，界外用双曲阻尼」「拖动中关过渡」。
 */
export function rubberClamp(
  x: number, limit: number, overshoot = 4, tension = DRAG_TENSION,
): number {
  if (!Number.isFinite(x) || limit <= 0) return 0;
  const a = Math.abs(x);
  if (a <= limit) return x;
  return (x < 0 ? -1 : 1) * (limit + rubberBand(a - limit, overshoot, tension));
}

/** 二维版：两轴独立界内直通、界外阻尼，斜向拖拽同样成立 */
export function rubberClamp2(
  dx: number, dy: number, limit: number, overshoot = 4, tension = DRAG_TENSION,
): { dx: number; dy: number } {
  return {
    dx: rubberClamp(dx, limit, overshoot, tension),
    dy: rubberClamp(dy, limit, overshoot, tension),
  };
}

/** 二维限幅（旧口径，全程阻尼）：两轴各走一次橡皮筋，斜向拖拽同样有渐近上限 */
export function rubberBand2(
  dx: number,
  dy: number,
  limit: number,
  tension = DRAG_TENSION,
): { dx: number; dy: number } {
  return { dx: rubberBand(dx, limit, tension), dy: rubberBand(dy, limit, tension) };
}

export function dragPhysicsContract() {
  return {
    tension: DRAG_TENSION,
    settleMs: DRAG_SETTLE_MS,
    ease: DRAG_SETTLE_EASE,
    asymptote: '|rubberBand(x)| < limit',
    limitSource: 'initialGap - spacing',
    clamp: 'rubberClamp: 界内 1:1 跟手 / 界外双曲阻尼（§34）',
  };
}
