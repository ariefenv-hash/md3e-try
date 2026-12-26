/**
 * motionTransitions —— §31 状态变化过渡的统一口径（两侧同构）
 * ============================================================================
 * 此前若干形变/状态变化是「直接切换」：手柄宽度 4dp→2dp、瞬态放大变量、
 * 场景成员间距、材质/明暗/视图切换。本模块只提供时长与曲线常量及一个
 * CSS transition 串构造器，不引入动画库、不引入 rAF、不改几何真值。
 *
 * 【纪律】零渐变、零伪高光、零 npm 依赖；M3 标准强调曲线
 * cubic-bezier(0.2,0,0,1)（M3 emphasized / standard），时长取短动效档。
 * 【D 层诚实标注】过渡时长/曲线是 D 层 Web 表现增强，不是 AOSP 17 真值；
 * AOSP 侧内角/宽度切换由状态列表即时生效，本实验室的过渡属显式表现层选择。
 */
export const MOTION_SHORT_MS = 180;
export const MOTION_MEDIUM_MS = 260;
export const MOTION_FIELD_MS = 360;
export const MOTION_EASE = 'cubic-bezier(0.2, 0, 0, 1)';
export const MOTION_EASE_SPRING = 'cubic-bezier(0.34, 1.3, 0.64, 1)';

/** 构造 `prop 180ms cubic-bezier(...)` 串，多个属性逗号连接 */
export function motionTransition(props: readonly string[], ms = MOTION_SHORT_MS,
  ease = MOTION_EASE): string {
  return props.map((p) => `${p} ${ms}ms ${ease}`).join(', ');
}

/** 手柄实验：默认关闭；仅测试用，偏离 AOSP/MDC 状态列表即时切换语义 */
export const CONTROL_THUMB_ENLARGE_ATTR = 'data-md3e-thumb-enlarge';
export const CONTROL_THUMB_ENLARGE_SCALE = 1.55;

/** §31 手柄放大实验开关：DOM 属性 + 自定义事件，零 context 改动、零每帧 React 重渲。
 *  默认关闭；开启后滑块手柄按下不再按 AOSP 收窄，改由 clear drop 放大显出折射质感。
 *  明确偏离 MDC 状态列表即时切换语义，仅作测试用。 */
const THUMB_EVENT = 'md3e-thumb-enlarge-change';
export function getThumbEnlargeEnabled(): boolean {
  return typeof document !== 'undefined' &&
    document.documentElement.getAttribute(CONTROL_THUMB_ENLARGE_ATTR) === '1';
}
export function setThumbEnlargeEnabled(on: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const next = on ? '1' : '0';
  if (root.getAttribute(CONTROL_THUMB_ENLARGE_ATTR) === next) return;
  root.setAttribute(CONTROL_THUMB_ENLARGE_ATTR, next);
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(THUMB_EVENT));
}
export function subscribeThumbEnlarge(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(THUMB_EVENT, cb);
  return () => window.removeEventListener(THUMB_EVENT, cb);
}

/** 对外可查快照（闸门/宿主静态比对，无运行时副作用） */
export function motionTransitionsContract() {
  return {
    short: MOTION_SHORT_MS,
    medium: MOTION_MEDIUM_MS,
    field: MOTION_FIELD_MS,
    ease: MOTION_EASE,
    thumbEnlargeAttr: CONTROL_THUMB_ENLARGE_ATTR,
    thumbEnlargeScale: CONTROL_THUMB_ENLARGE_SCALE,
    thumbExperiment: 'test-only / deviates from MDC state-list',
    evidence: 'D 层 Web 表现增强',
  };
}
