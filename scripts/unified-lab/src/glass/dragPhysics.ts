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

/** 回弹曲线：轻微过冲读成弹性复位 */
export const DRAG_SETTLE_EASE = 'cubic-bezier(0.34, 1.56, 0.64, 1)';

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

/** 二维限幅：两轴各走一次橡皮筋，斜向拖拽同样有渐近上限 */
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
  };
}
