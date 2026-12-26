/**
 * motionTransitions —— 统一标准微交互与视图切换过渡参数
 * ============================================================================
 * 仅覆盖透明度 / 颜色 / 圆角 / 玻璃缩放等属性过渡，绝不给坐标拖拽加 CSS 延迟。
 */

export const MOTION_SHORT_MS = 180;
export const MOTION_MEDIUM_MS = 280;
export const MOTION_FIELD_MS = 380;

/** Material Design Emphasized / iOS Fluid decelerate curve */
export const MOTION_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

/** 瞬态透明玻璃拇指按压放大倍率（Switch & Slider Clear Glass Drop） */
export const CONTROL_THUMB_GLASS_SCALE = 1.38;

/** 仅拼接受控属性的 CSS transition 字符串 */
export function motionTransition(
  props: readonly string[],
  durationMs: number = MOTION_SHORT_MS,
  ease: string = MOTION_EASE,
): string {
  return props.map((p) => `${p} ${durationMs}ms ${ease}`).join(', ');
}

export function prefersReducedMotionGlobal(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** 视图切换轻量 WAAPI 进场淡入 */
export function playViewEnterTransition(el: HTMLElement | null): void {
  if (!el || typeof el.animate !== 'function' || prefersReducedMotionGlobal()) return;
  el.animate(
    [
      { opacity: 0.72, transform: 'translate3d(0, 6px, 0)' },
      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
    ],
    {
      duration: MOTION_MEDIUM_MS,
      easing: MOTION_EASE,
      fill: 'none',
    },
  );
}

export function motionTransitionsContract() {
  return {
    short: MOTION_SHORT_MS,
    medium: MOTION_MEDIUM_MS,
    field: MOTION_FIELD_MS,
    ease: MOTION_EASE,
    thumbGlassScale: CONTROL_THUMB_GLASS_SCALE,
  };
}
