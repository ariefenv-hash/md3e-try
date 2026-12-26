/**
 * nativeBackdrop —— §36「不采纳登记」：原生 HTML-in-Canvas 背景快照
 * ============================================================================
 * 【裁决结论】不实现、不挂载。依据 docs/CHROME158-NECESSITY.md：
 *
 *  1. 158 不是能力门槛，只是修了 157 的滚动绘制 bug；能力门槛是 157 +
 *     WebGPU（参考仓 main.tsx 的 Gate 允许 157 "Continue anyway"）。
 *  2. 本项目 CSS/SVG 链（feDisplacementMap 向心 Snell 位移图 +
 *     backdrop-filter 双路光源）在 Chrome 153 上实测完整可用，有替代。
 *  3. 参考仓 README 自述「每次变化重绘整个 GlassRoot，滚动大页面慢」，
 *     不是数倍性能增强，全仓无任何量化倍数证据。
 *  4. 参考仓真正的抓屏是 `GPUQueue.drawElementImageToTexture({source: el})`；
 *     §35 那版只插入一张空 canvas 并调 `updateElementGeometry`，对视觉零贡献，
 *     却会在线上 157/158 浏览器多插一层 DOM —— 属"为了兼容而兼容"的复杂度。
 *
 * 保留本文件与恒等句柄，是为了：
 *  - 让「为什么不搬」永远可被后续会话查到，避免重新把 158 当成目标；
 *  - 万一外部误调用 `attachNativeBackdrop`，安全返回 IDLE 而非抛错（silent 回落）。
 *  `LiquidGlassScope` 自 §36 起不再调用它。
 */
import { resolveEngine } from './engineCapabilities';

export interface NativeBackdropHandle {
  active: boolean;
  engine: string;
  reason: string;
  destroy(): void;
}

const IDLE: NativeBackdropHandle = {
  active: false, engine: 'none', reason: 'disabled', destroy() {},
};

/**
 * 恒返回 IDLE：明确不接管整页渲染、不新增 DOM 层。
 * 仅读取能力档位填进 reason 供诊断，不做任何 GPU 申请或绘制。
 */
export function attachNativeBackdrop(_host: HTMLElement | null): NativeBackdropHandle {
  const snap = resolveEngine();
  return { active: false, engine: snap.engine, reason: `not-adopted:${snap.reason}`, destroy() {} };
}

export function nativeBackdropContract() {
  return {
    adopted: false,
    optIn: 'none',
    takeover: false,
    fallback: 'silent → 现有 CSS / SVG 路径',
    layoutDelta: 0,
    rafIdle: 0,
    basis: 'docs/CHROME158-NECESSITY.md',
  };
}
