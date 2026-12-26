"use client";
/**
 * LiquidGlassScope —— 全局材质作用域 + 跨内核副本折射容器
 */
import React, { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import type { M3ThemeTokens } from '../aosp/dynamicColor';
import type { DessertOptions, GlassMaterial } from './dessertTheme';
import { ControlGlassBridge } from './controlBridge';
import {
  DEFAULT_GLASS_PERF,
  getGlassPerfPolicy,
  setGlassPerfPolicy,
  type GlassPerfPolicy,
} from './liquidGlassKernel';
import { resolveEngine, engineCapabilitiesContract } from './engineCapabilities';
import { attachNativeBackdrop } from './nativeBackdrop';
import { publishFieldProfiler } from './fieldProfiler';

interface GlassScopeValue {
  policy: GlassPerfPolicy;
  material: GlassMaterial;
  theme?: M3ThemeTokens;
  dessert?: Partial<DessertOptions>;
  backdropRef: React.RefObject<HTMLDivElement | null>;
  backdropNode?: React.ReactNode;
  revision: number;
}

const GlassScopeContext = createContext<GlassScopeValue>({
  policy: DEFAULT_GLASS_PERF,
  material: 'dessert',
  backdropRef: { current: null },
  revision: 0,
});

export function useLiquidGlassScope(): GlassScopeValue {
  return useContext(GlassScopeContext);
}

export interface LiquidGlassScopeProps {
  children: React.ReactNode;
  /** CSS 背景或 ReactNode 场景（用于跨引擎副本折射） */
  backdropNode?: React.ReactNode;
  /** 当容器位置变化时递增以刷新副本对齐 */
  revision?: number;
  policy?: Partial<GlassPerfPolicy>;
  material?: GlassMaterial;
  theme?: M3ThemeTokens;
  dessert?: Partial<DessertOptions>;
  className?: string;
  style?: React.CSSProperties;
}

export const LiquidGlassScope: React.FC<LiquidGlassScopeProps> = ({
  children,
  backdropNode,
  revision = 0,
  policy,
  material = 'dessert',
  theme,
  dessert,
  className = '',
  style,
}) => {
  const backdropRef = useRef<HTMLDivElement | null>(null);
  // §35 158 兼容：能力探测只降档不升档，原生增强失败静默回落
  const engine = useMemo(() => resolveEngine(), []);
  const nativeRef = useRef<ReturnType<typeof attachNativeBackdrop> | null>(null);

  useEffect(() => {
    if (policy) setGlassPerfPolicy(policy);
  }, [policy]);

  useEffect(() => {
    publishFieldProfiler();
    const handle = attachNativeBackdrop(backdropRef.current);
    nativeRef.current = handle;
    return () => { handle.destroy(); nativeRef.current = null; };
  }, []);

  const value = useMemo<GlassScopeValue>(
    () => ({
      policy: getGlassPerfPolicy(),
      material,
      theme,
      dessert,
      backdropRef,
      backdropNode,
      revision,
    }),
    [material, theme, dessert, backdropNode, revision],
  );

  return (
    <GlassScopeContext.Provider value={value}>
      <div
        ref={backdropRef}
        data-md3e-glass-scope="true"
        data-md3e-glass-material={material}
        data-md3e-glass-engine={engine.engine}
        data-md3e-glass-engine-reason={engine.reason}
        data-md3e-glass-engine-native={nativeRef.current?.active ? '1' : '0'}
        data-md3e-glass-engine-order={engineCapabilitiesContract().order.join(',')}
        className={`relative isolate ${className}`}
        style={style}
      >
        {backdropNode}
        <ControlGlassBridge theme={theme} material={material} dessert={dessert}>
          {children}
        </ControlGlassBridge>
      </div>
    </GlassScopeContext.Provider>
  );
};
