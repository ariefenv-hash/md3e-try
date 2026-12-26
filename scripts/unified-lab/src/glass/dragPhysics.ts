/**
 * dragPhysics —— 固定成员拖拽的橡皮筋限幅与「拉伸上限」（§32）
 * ============================================================================
 * 【考证来源（A/B/C 分层见 GLASS-LAB §32.1）】
 * - iOS UIScrollView 越界橡胶阻尼：`b(x,d,c) = (x·c·d)/(d + c·x)`，c = 0.55
 *   （iOS 原生实测逆向值）；等价写法 `f(x) = (1 - 1/(|x|·t/limit + 1))·limit`，
 *   `liquid_glass_widgets` 的 `SheetMorphGeometry.rubberBand` 逐式实现，
 *   文档原话「The result never passes limit」。
 * - `liquid-glass-dock`：`rubberbandClamp` 橡皮筋限位、松手带初速弹簧收尾、
 *   按压按速度横向拉伸 ≤16%；`GlassEffectContainer` 场景是过渡期变形，不是永久拖拽。
 * - `samasante/liquid-glass`：几何由轻量 motion values **命令式**逐帧写，
 *   "without re-rendering React"；`rubberBand` 是其 motion utilities 之一。
 *
 * 【语义】两个圆形组件固定；长按其一拖拽只是**临时**位移，松手直接回原位。
 * 因此颈部/拉伸必须有上限：越拉越重、渐近逼近 `limit`，永不越过。
 * 拖动中关 transition 跟手零延迟，松手才开回弹过渡（两段手感）。
 *
 * 【纪律】纯计算，无 React / 无 DOM / 无 npm 依赖；零渐变、零伪高光。
 * 【D 层诚实标注】公式属 iOS/第三方实现口径（B 层），`dragTravelLimit` 取
 * 「初始间距 − spacing」是本实验室 C 层适配，不是 Apple 官方常量。
 */

/** iOS 越界阻尼系数（起点斜率；低于 0.35 拉不动，高于 0.75 太轻） */
export const DRAG_TENSION = 0.55;
/** 拖动中零延迟 / 松手回弹时长（rubber-band.md 的 --mk-dur-4） */
export const DRAG_SETTLE_MS = 380;
/** 回弹曲线：轻微过冲读成「被弹回来」 */
export const DRAG_SETTLE_EASE = 'cubic-bezier(0.34, 1.56, 0.64, 1)';

/**
 * 橡皮筋限幅：界内 1:1 跟手，界外双曲阻尼，结果严格 `|r| < limit`。
 * 奇函数保留方向；limit ≤ 0 或非有限输入返回 0。
 */
export function rubberBand(x: number, limit: number, tension = DRAG_TENSION): number {
  if (limit <= 0 || !Number.isFinite(x) || x === 0) return 0;
  const magnitude = Math.abs(x);
  const damped = (1 - 1 / (magnitude * tension / limit + 1)) * limit;
  return x < 0 ? -damped : damped;
}

/**
 * 可用拖拽行程上限：初始间距减去容器 spacing（反应开始范围）。
 * 拖到极限时两成员仍相隔 spacing，颈部不会无限拉长、也不会完全重叠。
 */
export function dragTravelLimit(initialGap: number, spacing: number): number {
  return Math.max(0, initialGap - spacing);
}

/** 二维限幅：两轴各走一次橡皮筋，斜向拖拽同样有渐近上限 */
export function rubberBand2(
  dx: number, dy: number, limit: number, tension = DRAG_TENSION,
): { dx: number; dy: number } {
  return { dx: rubberBand(dx, limit, tension), dy: rubberBand(dy, limit, tension) };
}

/** 对外可查快照（闸门/宿主静态比对，无运行时副作用） */
export function dragPhysicsContract() {
  return {
    tension: DRAG_TENSION,
    settleMs: DRAG_SETTLE_MS,
    ease: DRAG_SETTLE_EASE,
    asymptote: '|rubberBand(x)| < limit（永不越过）',
    limitSource: 'initialGap - spacing（C 层适配）',
    gesture: 'pointercancel 回拖动前位置，不提交中途位移',
    evidence: 'B 层公式 / D 层 Web 表现增强',
  };
}
