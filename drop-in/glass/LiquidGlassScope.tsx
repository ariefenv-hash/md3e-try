"use client";
/**
 * LiquidGlassScope —— 背景副本与性能策略的作用域（GlassScope / LiquiBackdrop 语义）
 * ============================================================================
 * Safari 与 Firefox 至今不绘制带 SVG filter 的 `backdrop-filter: url(#…)`；
 * Liqui Design 的做法是用 LiquiBackdrop 告诉玻璃「背后是什么」，让它折射一份
 * 背景副本。本作用域提供同一份副本（纯 CSS 背景，不新增 canvas/WebGL），
 * 并统一注入性能策略，避免每个组件各自读 matchMedia / 各自限流。
 */
import React, { createContext, useContext, useEffect, useMemo } from 'react';
import type { M3ThemeTokens } from '../aosp/dynamicColor';
import type { DessertOptions, GlassMaterial } from './dessertTheme';
import {
  DEFAULT_GLASS_PERF,
  getGlassPerfPolicy,
  setGlassPerfPolicy,
  type GlassPerfPolicy,
} from './liquidGlassKernel';

interface GlassScopeValue {
  policy: GlassPerfPolicy;
  backdropId: string;
  /** 作用域级材质（单实例可用 glassMaterial 覆盖） */
  material: GlassMaterial;
  /** HCT 主题令牌（只读）：甜品玻璃全部色相由它派生 */
  theme?: M3ThemeTokens;
  /** 作用域级甜度/厚度/霜度 */
  dessert?: Partial<DessertOptions>;
}

const GlassScopeContext = createContext<GlassScopeValue>({
  policy: DEFAULT_GLASS_PERF,
  backdropId: '',
  material: 'liquid',
});

export function useLiquidGlassScope(): GlassScopeValue { return useContext(GlassScopeContext); }

export interface LiquidGlassScopeProps {
  children: React.ReactNode;
  /** 背景副本：CSS background 值（由 M3 HCT 令牌拼出，非图片资产） */
  backdrop?: string;
  /** 覆盖默认性能策略 */
  policy?: Partial<GlassPerfPolicy>;
  /** 关闭背景副本（Chromium 原生 backdrop-filter 场景） */
  noBackdrop?: boolean;
  /** 作用域级三态材质，默认 liquid（与 Step 1 中性液态玻璃向后兼容） */
  material?: GlassMaterial;
  /** 只读主题令牌：dessert 模式无 theme 时诚实回落到 liquid，不造色 */
  theme?: M3ThemeTokens;
  /** 甜度/厚度/霜度（安全范围由 clampDessertOptions 保证） */
  dessert?: Partial<DessertOptions>;
  /** 强制走 Safari/Firefox 背景副本回落分支（跨引擎验证用；即使 noBackdrop 也渲染副本） */
  forceBackdropFallback?: boolean;
}

export const LiquidGlassScope: React.FC<LiquidGlassScopeProps> = ({
  children,
  backdrop = 'var(--md-sys-color-surface-container-low, #12131a)',
  policy,
  noBackdrop = false,
  material = 'liquid',
  theme,
  dessert,
  forceBackdropFallback = false,
}) => {
  useEffect(() => {
    if (policy) setGlassPerfPolicy(policy);
  }, [policy]);

  const useBackdrop = forceBackdropFallback || !noBackdrop;
  const value = useMemo<GlassScopeValue>(() => ({
    policy: getGlassPerfPolicy(),
    backdropId: useBackdrop ? 'md3e-glass-backdrop' : '',
    material,
    theme,
    dessert,
  }), [useBackdrop, material, theme, dessert]);

  return (
    <GlassScopeContext.Provider value={value}>
      <div
        data-md3e-glass-scope="true"
        data-md3e-glass-material={material}
        data-md3e-glass-fallback={forceBackdropFallback ? 'forced' : undefined}
        style={{ position: 'relative', isolation: 'isolate', minHeight: '100%' }}
      >
        {useBackdrop && (
          <div
            id="md3e-glass-backdrop"
            aria-hidden="true"
            style={{ position: 'fixed', inset: 0, zIndex: -1, background: backdrop, pointerEvents: 'none' }}
          />
        )}
        {children}
      </div>
    </GlassScopeContext.Provider>
  );
};
