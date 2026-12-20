/**
 * opticsSpring —— 交互态弹簧驱动光学
 * 复用 ../aosp/spring 的 M3_SPRING_EXPRESSIVE_FAST（k=800, ζ=0.6），
 * 按压时让边缘折射脉冲平滑弹向基准的 +28% 并自然回弹归位。
 */
import { M3_SPRING_EXPRESSIVE_FAST, stepSpring, type SpringState } from '../aosp/spring';
import { getFilterBaseScale, prefersReducedMotion, setFilterScale } from './liquidGlassKernel';

export const OPTICAL_PRESS_FACTOR = 1.28;

export interface OpticalSpringHandle {
  press(): void;
  release(onSettled?: () => void): void;
  stop(): void;
}

export function createOpticalSpring(filterId: string, explicitBase?: number): OpticalSpringHandle {
  const base = explicitBase || getFilterBaseScale(filterId);
  const state: SpringState = { value: 1, velocity: 0, target: 1 };
  let raf = 0;
  let last = 0;
  let pressed = false;
  let settledCb: (() => void) | null = null;

  const loop = (t: number) => {
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
    last = t;
    const running = stepSpring(state, dt, M3_SPRING_EXPRESSIVE_FAST);
    const activeBase = getFilterBaseScale(filterId) || base;
    setFilterScale(filterId, activeBase * state.value);
    const done = !running && !pressed && Math.abs(state.value - 1) < 0.002;
    if (done) {
      raf = 0;
      last = 0;
      const cb = settledCb;
      settledCb = null;
      if (cb) setTimeout(cb, 0);
      return;
    }
    raf = requestAnimationFrame(loop);
  };

  const kick = () => {
    if (!raf) {
      last = 0;
      raf = requestAnimationFrame(loop);
    }
  };

  return {
    press() {
      if (prefersReducedMotion()) return;
      pressed = true;
      settledCb = null;
      state.target = OPTICAL_PRESS_FACTOR;
      kick();
    },
    release(onSettled) {
      if (prefersReducedMotion()) {
        onSettled?.();
        return;
      }
      pressed = false;
      state.target = 1;
      settledCb = onSettled ?? null;
      if (raf) return;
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
      const activeBase = getFilterBaseScale(filterId) || base;
      setFilterScale(filterId, activeBase);
    },
  };
}
