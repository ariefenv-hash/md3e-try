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

/**
 * §65 波浪播放条竖柄专属按压放大倍率。
 * 用户：「把竖柄按下时放大的程度再调得稍微大一点……能够更加明确地看到
 * 它的折射效果，因为当前仍然仅仅是到它的边缘，折射效果不明显」。
 * 1.38 → 1.50（+8.7%）：20×1.50=30px < BAR_H 34，上下仍各留 2px 采样余量。
 * §74 二次拓宽：用户「再次拓宽按下普通竖柄，使它放大的程度能够让其更加
 * 明显地看到对于两侧的填充块的折射」。1.50 → 1.62（+8%）：14×1.62=22.68px
 * 宽、20×1.62=32.4px 高 < BAR_H 34（上下各留 0.8px）。按用户许可把
 * 「h < bar-2」的顶边余量限制改为「h < bar-1」，滤镜输出等比放大后环带
 * 外移，左右两侧紫色填充块进入折射采样范围；C6 对称外扩防裁断照旧。
 * 开关小球 / 滑块拇指的 1.38 与 1.449 transform 口径一字未动。
 */
export const PLAYBACK_THUMB_GLASS_SCALE = 1.62;

/**
 * §74 普通滑块拇指（数柄）按压放大倍率。
 * 用户：「普通的滑块数柄请进行查看，也把它们进行一定的拓展……查看的过程中
 * 显示折射仍然不太明显」。原先与开关共用 1.38，且玻璃拇指宽仅 14px →
 * short=14 派生 bezel/refraction=6px，两侧填充块几乎采不到折射。
 * 改为 1.55（介于开关 1.38 与竖柄 1.62 之间）：配合玻璃拇指宽 14→18，
 * 环带 6→8px，左右两侧紫色填充块进入折射采样范围；高度按有效 handle
 * 高度等比放大，不新增 DOM 层、不改 EDGE 契约与开关/竖柄口径。
 */
export const SLIDER_THUMB_GLASS_SCALE = 1.55;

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
    playbackThumbGlassScale: PLAYBACK_THUMB_GLASS_SCALE,
  };
}
