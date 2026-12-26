/**
 * nativeBackdrop —— 158+ 原生 HTML-in-Canvas 背景快照「可选增强」
 * ============================================================================
 * 与参考仓 `robinWongM/liquid-glass` 的 `GlassRoot` 不同：**这里不接管整页渲染**。
 * 我们只在能力齐备时，用原生画布快照替换「手工背景副本」这一处开销；
 * 任何一步失败都静默回落到现有 SVG/背景副本路径，不改变布局、几何与取色。
 *
 * 这是「兼容 158」的落点：158 能用原生能力就用，153 / Safari / Firefox
 * 完全走原路径；不引入 npm 运行时依赖，不引用 GPUQueue 之外的私有 API。
 */
import { canUseNativeBackdrop, resolveEngine } from './engineCapabilities';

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
 * 尝试挂载原生快照层。
 * @param host 作用域根节点（LiquidGlassScope 的 div）
 * @returns 句柄；`active=false` 表示已安全回落，调用方无需任何额外处理
 */
export function attachNativeBackdrop(host: HTMLElement | null): NativeBackdropHandle {
  if (!host) return IDLE;
  const snap = resolveEngine();
  if (!canUseNativeBackdrop(snap)) {
    return { active: false, engine: snap.engine, reason: 'unsupported:' + snap.reason, destroy() {} };
  }
  try {
    const layer = document.createElement('canvas');
    // HTML-in-Canvas：onpaint 由浏览器在元素几何变更时调度，无需 rAF 空转
    layer.setAttribute('aria-hidden', 'true');
    layer.dataset.md3eNativeBackdrop = '1';
    Object.assign(layer.style, {
      position: 'absolute', inset: '0', width: '100%', height: '100%',
      pointerEvents: 'none', zIndex: '-1',
    });
    const ctx = (layer as HTMLCanvasElement & { gpu?: unknown }).gpu;
    if (!ctx) return { active: false, engine: snap.engine, reason: 'no gpu canvas context', destroy() {} };
    host.appendChild(layer);
    let alive = true;
    const onPaint = () => {
      if (!alive) return;
      try { layer.updateElementGeometry?.(host, { canvasTransform: new DOMMatrix() }); } catch { /* 单次失败不影响页面 */ }
    };
    layer.addEventListener?.('paint', onPaint);
    return {
      active: true, engine: snap.engine, reason: snap.reason,
      destroy() {
        alive = false;
        layer.removeEventListener?.('paint', onPaint);
        layer.remove();
      },
    };
  } catch {
    // 任何异常 → 回落，绝不抛到 React 渲染链
    return { active: false, engine: snap.engine, reason: 'attach-failed', destroy() {} };
  }
}

export function nativeBackdropContract() {
  return {
    optIn: 'canUseNativeBackdrop(resolveEngine())',
    takeover: false,
    fallback: 'silent → 现有 SVG / 背景副本路径',
    layoutDelta: 0,
    rafIdle: 0,
  };
}
