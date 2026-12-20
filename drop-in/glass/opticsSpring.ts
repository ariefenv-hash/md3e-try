/**
 * opticsSpring —— 交互态弹簧驱动光学（严禁触发 60fps React 重渲）
 * ============================================================================
 * 【职责】仅在组件已 acquireLens 获得活跃 lens（仍受 activeLensCap = 3 约束）且
 * 处于 dessert / liquid 模式时生效；按压把 feDisplacementMap 的 scale 平滑弹向
 * 基准值的 +20%（区间 15%~25%，模拟按扁果冻、边缘折射变厚），松开由弹簧自然
 * 回弹归位（ζ=0.6 自带轻微 overshoot），随后交还 HOC 释放 lens 回到静止态。
 *
 * 【真值】只读复用 ../aosp/spring 的 M3_SPRING_EXPRESSIVE_FAST（k=800, ζ=0.6，
 * ExpressiveMotionTokens.kt L28-29）与 stepSpring；本层属 D 层 Web 光学材质增强，
 * 不是 AOSP 17 源码真值。
 *
 * 【性能红线】rAF 循环里**禁止 setState**，只调 setFilterScale 直接写 SVG 属性；
 * 静止零突变契约：未按压/未 hover 时无任何 rAF 空转，backdrop-filter 仍为 none。
 * 【无障碍】prefers-reduced-motion 跳过 scale 脉冲；
 * prefers-reduced-transparency 由 HOC 判定退化为 matte（等同 glassOff）。
 */
import { M3_SPRING_EXPRESSIVE_FAST, stepSpring, type SpringState } from '../aosp/spring';
import { getFilterBaseScale, prefersReducedMotion, setFilterScale } from './liquidGlassKernel';

/** 按压峰值倍率（+20%，落在 15%~25% 要求区间内） */
export const OPTICAL_PRESS_FACTOR = 1.2;

export interface OpticalSpringHandle {
  /** 按压：目标弹向基准 ×1.2 */
  press(): void;
  /** 松开：目标回到基准，自然 overshoot 回弹；settle 后回调（供释放 lens） */
  release(onSettled?: () => void): void;
  /** 离屏/卸载时立即停止循环并归位 */
  stop(): void;
}

/**
 * 为一个 filter id 创建弹簧句柄（Step 3 起由 HOC 传入独立弹簧槽位 id）。
 * 静止时不启动任何循环；只有 press() 才拉起 rAF，settle 后自动收束。
 */
export function createOpticalSpring(filterId: string, explicitBase?: number): OpticalSpringHandle {
  const base = explicitBase || getFilterBaseScale(filterId);
  const state: SpringState = { value: 1, velocity: 0, target: 1 };
  let raf = 0;
  let last = 0;
  let pressed = false;
  let settledCb: (() => void) | null = null;

  const loop = (t: number) => {
    const dt = last ? (t - last) / 1000 : 1 / 60;
    last = t;
    const running = stepSpring(state, dt, M3_SPRING_EXPRESSIVE_FAST);
    setFilterScale(filterId, base * state.value);
    const done = !running && !pressed && Math.abs(state.value - 1) < 0.001;
    if (done) {
      raf = 0;
      last = 0;
      const cb = settledCb;
      settledCb = null;
      // 回调移出 rAF 帧：rAF 循环内只写 SVG 属性，setState / 槽位归还走 timer
      if (cb) setTimeout(cb, 0);
      return;
    }
    raf = requestAnimationFrame(loop);
  };
  const kick = () => { if (!raf) { last = 0; raf = requestAnimationFrame(loop); } };

  return {
    press() {
      if (prefersReducedMotion()) return;       // 无障碍：跳过弹簧 scale 脉冲
      pressed = true;
      settledCb = null;
      state.target = OPTICAL_PRESS_FACTOR;
      kick();
    },
    release(onSettled) {
      if (prefersReducedMotion()) { onSettled?.(); return; }
      pressed = false;
      state.target = 1;                        // ζ=0.6 自然 overshoot 回弹归位
      settledCb = onSettled ?? null;
      if (raf) return;                          // 循环在跑，会自行 settle 并回调
      // 未按压过（例如仅 hover 后离开）→ 无循环、无空转，直接交还
      onSettled?.();
    },
    stop() {
      pressed = false;
      settledCb = null;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
      state.value = 1;
      state.velocity = 0;
      state.target = 1;
      setFilterScale(filterId, base);          // 归位，不留下偏移的 scale
    },
  };
}
