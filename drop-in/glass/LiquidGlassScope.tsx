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
import {
  DEFAULT_GLASS_PERF,
  getGlassPerfPolicy,
  setGlassPerfPolicy,
  type GlassPerfPolicy,
} from './liquidGlassKernel';

interface GlassScopeValue { policy: GlassPerfPolicy; backdropId: string }

const GlassScopeContext = createContext<GlassScopeValue>({
  policy: DEFAULT_GLASS_PERF,
  backdropId: '',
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
}

export const LiquidGlassScope: React.FC<LiquidGlassScopeProps> = ({
  children,
  backdrop = 'var(--md-sys-color-surface-container-low, #12131a)',
  policy,
  noBackdrop = false,
}) => {
  useEffect(() => {
    if (policy) setGlassPerfPolicy(policy);
  }, [policy]);

  const value = useMemo<GlassScopeValue>(() => ({
    policy: getGlassPerfPolicy(),
    backdropId: noBackdrop ? '' : 'md3e-glass-backdrop',
  }), [noBackdrop]);

  return (
    <GlassScopeContext.Provider value={value}>
      <div
        data-md3e-glass-scope="true"
        style={{ position: 'relative', isolation: 'isolate', minHeight: '100%' }}
      >
        {!noBackdrop && (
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
