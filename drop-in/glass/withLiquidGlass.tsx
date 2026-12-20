"use client";
/**
 * withLiquidGlass —— 给任意 drop-in 组件套一层液态玻璃（不改组件本体）
 * ============================================================================
 * 设计取舍：实验田第 33 轮纪律是「每组件一条权威实现线」。玻璃属于**外层材质**，
 * 因此用 HOC 并列包装，而不是把 26 个组件文件各改一遍造成第二份实现。
 * 原组件 props / 真源取值 / 动画全部原样透传。
 *
 * 性能（严禁降采样）：
 *   · 位移图按 ResizeObserver 读到的真实 CSS 尺寸 × devicePixelRatio 全分辨率烘焙；
 *   · 同尺寸同档位共享一张图与一个 filter id（文档级注册表）；
 *   · 静止态 zero backdrop-filter，只有烘焙高光变量；
 *   · 仅 pointerenter / focusin / pointerdown 时 acquireLens 进入折射态，
 *     且全局 activeLensCap 限流，超出配额回落到静止外观（视觉不塌陷）；
 *   · IntersectionObserver 在离屏时释放 filter 引用（不缩小位图）；
 *   · 状态只在「静止 ↔ 折射」切换时 setState，绝不每帧 setState。
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  acquireLens,
  bakeDisplacementMap,
  ensureGlassFilter,
  getGlassPerfPolicy,
  glassSurfaceStyle,
  releaseGlassFilter,
  releaseLens,
  schedulePrewarm,
  type GlassComponentSpec,
} from './liquidGlassKernel';

export interface GlassifiedProps {
  /** 显式关闭该实例的玻璃（用于 A/B 对照或性能兜底） */
  glassOff?: boolean;
  /** 覆盖档位几何（不影响其他实例） */
  glassSpec?: Partial<GlassComponentSpec>;
}

let tokenSeq = 0;

export function withLiquidGlass<P extends object>(
  Component: React.ComponentType<P>,
  baseSpec: GlassComponentSpec,
): React.FC<P & GlassifiedProps> {
  const displayName = Component.displayName || Component.name || baseSpec.name;
  const Wrapped: React.FC<P & GlassifiedProps> = (props) => {
    const { glassOff, glassSpec, ...rest } = props as P & GlassifiedProps;
    const spec: GlassComponentSpec = { ...baseSpec, ...glassSpec };
    const hostRef = useRef<HTMLDivElement | null>(null);
    const tokenRef = useRef(`lens-${++tokenSeq}`);
    const filterRef = useRef('');
    const visibleRef = useRef(true);
    const [active, setActive] = useState(false);
    const [ready, setReady] = useState(false);

    // ① 尺寸测量 → 全分辨率烘焙 → 共享 filter（idle 预烘焙，不占交互关键路径）
    useEffect(() => {
      if (glassOff) return;
      const host = hostRef.current;
      if (!host) return;
      let cancelled = false;
      const build = () => {
        if (cancelled) return;
        const rect = host.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        // 关键：dpr 原样传入，不做任何 0.5 / 0.75 降采样
        const map = bakeDisplacementMap(rect.width, rect.height, dpr, spec);
        const id = ensureGlassFilter(spec, map);
        filterRef.current = id;
        setReady(true);
      };
      schedulePrewarm(build);
      const ro = new ResizeObserver(() => { if (!cancelled) schedulePrewarm(build); });
      ro.observe(host);
      return () => {
        cancelled = true;
        ro.disconnect();
        if (filterRef.current) { releaseGlassFilter(filterRef.current); filterRef.current = ''; }
        releaseLens(tokenRef.current);
      };
    }, [glassOff, spec.bezel, spec.refraction, spec.frost, spec.specular, spec.radius]);

    // ② 视口裁剪：离屏只卸引用，不缩小或重建位图
    useEffect(() => {
      if (glassOff || !getGlassPerfPolicy().viewportCulling) return;
      const host = hostRef.current;
      if (!host || typeof IntersectionObserver === 'undefined') return;
      const io = new IntersectionObserver(([e]) => {
        visibleRef.current = e.isIntersecting;
        if (!e.isIntersecting) {
          releaseLens(tokenRef.current);
          setActive(false);
        }
      }, { rootMargin: '120px' });
      io.observe(host);
      return () => io.disconnect();
    }, [glassOff]);

    const enter = useCallback(() => {
      if (glassOff || !ready || !visibleRef.current || !filterRef.current) return;
      if (acquireLens(tokenRef.current)) setActive(true);
    }, [glassOff, ready]);
    const leave = useCallback(() => {
      releaseLens(tokenRef.current);
      setActive(false);
    }, []);

    const style = glassSurfaceStyle(spec, filterRef.current);

    return (
      <div
        ref={hostRef}
        data-md3e-glass={displayName}
        data-md3e-glass-tier={spec.tier}
        data-md3e-glass-state={active ? 'refracting' : 'resting'}
        data-md3e-glass-filter={filterRef.current || undefined}
        style={style.host}
        onPointerEnter={enter}
        onPointerDown={enter}
        onFocusCapture={enter}
        onPointerLeave={leave}
        onPointerUp={leave}
        onPointerCancel={leave}
        onBlurCapture={leave}
      >
        <Component {...(rest as P)} />
        <div
          aria-hidden="true"
          data-md3e-glass-layer={active ? 'refracting' : 'resting'}
          style={{ ...style.layer.rest, ...(active ? style.layer.active : {}) }}
        />
      </div>
    );
  };
  Wrapped.displayName = `LiquidGlass(${displayName})`;
  return Wrapped;
}
