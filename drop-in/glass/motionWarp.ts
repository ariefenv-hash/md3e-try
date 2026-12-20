/**
 * motionWarp —— 拖拽速度驱动的果冻形变（T3，严禁触发 60fps React 重渲）
 * ============================================================================
 * 【职责】Pointer 速度矢量 → squash / stretch / skew 与边缘折射增厚，rAF 只写
 * CSS 变量到玻璃覆盖层（不写 React state、不写组件本体 transform）。形变施加在
 * 覆盖层，故 Switch / Slider 的 padding-box 几何真值 0px 偏移不受影响。
 *
 * 【择优整合 · 来源与证据层】
 *  - A 层：Apple HIG / WWDC25 219 只定性描述 "gel-like flexibility" 与
 *    `.interactive()` 的缩放/弹跳/高光，**没有方向或速度常量**。
 *  - C 层：`samasante/liquid-glass` (MIT) 的 `useLensWobble (velocity
 *    squash-stretch)` 与 motion value 命令式写入；`iyinchao/liquid-glass-studio`
 *    的 Spring 形状参数；iOS 15+ Metal 复刻的 pullPoint + room 余量；
 *    `LiquidGlassAvaloniaUI` 的 VSync 弹簧 + 速度形变。具体限幅系数均为
 *    Web 层自定值，不冒充官方规格。
 *  - 只读复用 A 层 `../aosp/spring` 的 M3_SPRING_EXPRESSIVE_FAST / stepSpring。
 *
 * 【性能纪律】挂了位移滤镜的元素每帧改 transform 会迫使浏览器每帧重栅格整个
 * 滤镜，因此弹簧收敛后**立即停 rAF，一个字节都不再写**，下次交互再唤醒；
 * 静止零突变契约不变（未按压/未 hover 时无 rAF 空转、backdrop-filter: none）。
 * prefers-reduced-motion 下整层 no-op。
 *
 * 【D 层诚实标注】Web 光学材质增强，不是 AOSP 17 真值。
 */
import { M3_SPRING_EXPRESSIVE_FAST, stepSpring, type SpringState } from '../aosp/spring';
import { prefersReducedMotion } from './liquidGlassKernel';

/** 速度→形变限幅（Web 层自定值，非官方规格） */
export const WARP_LIMITS = Object.freeze({
  /** 参考速度 px/ms，用于归一 */
  speedRef: 1.6,
  /** 最大拉伸 / 压缩比 */
  stretch: 0.16,
  /** 最大 skew 度 */
  skewDeg: 4,
  /** 边缘增厚倍率上限（相对基准） */
  edge: 0.25,
});

export interface MotionWarpHandle {
  /** 采样一次指针位置（不启动额外 React 渲染） */
  sample(x: number, y: number, t: number): void;
  /** 松手：弹回 1.0，收敛后停循环 */
  settle(): void;
  /** 立即停止并清除变量 */
  stop(): void;
}

/**
 * 绑定到玻璃覆盖层。变量命名为 --md3e-warp-*，静止值 sx/sy=1、skew=0、edge=0；
 * 由 glassSurfaceStyle 的 rest 样式消费（transform / inset 阴影扩散）。
 */
export function createMotionWarp(target: HTMLElement | null): MotionWarpHandle {
  if (!target || prefersReducedMotion()) {
    return { sample: () => {}, settle: () => {}, stop: () => {} };
  }
  const s: SpringState = { value: 1, velocity: 0, target: 1 };
  let raf = 0, last = 0, pressed = false;
  let px = 0, py = 0, pt = 0;
  let vx = 0, vy = 0;
  let sx = 1, sy = 1, skew = 0, edge = 0;

  const write = () => {
    // 命令式：只写 CSS 变量，绝不 setState / 绝不重建位图
    target.style.setProperty('--md3e-warp-sx', sx.toFixed(4));
    target.style.setProperty('--md3e-warp-sy', sy.toFixed(4));
    target.style.setProperty('--md3e-warp-skew', skew.toFixed(3) + 'deg');
    target.style.setProperty('--md3e-warp-edge', edge.toFixed(3));
  };
  const clear = () => {
    target.style.removeProperty('--md3e-warp-sx');
    target.style.removeProperty('--md3e-warp-sy');
    target.style.removeProperty('--md3e-warp-skew');
    target.style.removeProperty('--md3e-warp-edge');
  };

  const loop = (t: number) => {
    const dt = last ? (t - last) / 1000 : 1 / 60;
    last = t;
    const running = stepSpring(s, dt, M3_SPRING_EXPRESSIVE_FAST);
    const k = s.value - 1;
    const speed = Math.min(1, Math.hypot(vx, vy) / WARP_LIMITS.speedRef);
    const dir = speed > 0.001 ? Math.abs(vx) >= Math.abs(vy) ? 0 : 1 : -1;
    sx = dir === 0 ? 1 + Math.abs(k) * WARP_LIMITS.stretch * speed * 5 : 1 - Math.abs(k) * WARP_LIMITS.stretch * speed * 2.5;
    sy = dir === 1 ? 1 + Math.abs(k) * WARP_LIMITS.stretch * speed * 5 : 1 - Math.abs(k) * WARP_LIMITS.stretch * speed * 2.5;
    skew = k * WARP_LIMITS.skewDeg * (vx >= 0 ? 1 : -1);
    edge = Math.min(WARP_LIMITS.edge, Math.abs(k) * speed * WARP_LIMITS.edge * 4);
    write();
    const done = !running && !pressed && Math.abs(s.value - 1) < 0.001;
    if (done) {
      raf = 0; last = 0;
      clear();               // 收敛即停：静止态不留任何变量与 rAF 空转
      return;
    }
    raf = requestAnimationFrame(loop);
  };
  const kick = () => { if (!raf) { last = 0; raf = requestAnimationFrame(loop); } };

  return {
    sample(x, y, t) {
      if (pt) {
        const dt = Math.max(1, t - pt);
        vx = (x - px) / dt;
        vy = (y - py) / dt;
        // 速度越大目标越偏离 1；收敛后由 settle() 弹回
        s.target = 1 + Math.min(0.12, Math.hypot(vx, vy) / WARP_LIMITS.speedRef * 0.12);
      }
      px = x; py = y; pt = t;
      pressed = true;
      kick();
    },
    settle() {
      pressed = false;
      pt = 0; vx = 0; vy = 0;
      s.target = 1;
      if (raf) return;        // 循环在跑，会自行收敛并清除变量
      clear();
    },
    stop() {
      pressed = false; pt = 0; vx = 0; vy = 0;
      if (raf) cancelAnimationFrame(raf);
      raf = 0; last = 0;
      s.value = 1; s.velocity = 0; s.target = 1;
      clear();
    },
  };
}
