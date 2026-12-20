/**
 * glassControlStyles —— 让组件本体（开关 / 滑块 / 按钮 / 分段 / 下拉 / 进度条）
 * 与外层 GlassSurface 共用同一套 Liquid / Dessert 光学材质系统。
 *
 * 原则：
 * - material === 'matte'   -> 100% 还原 AOSP / MDC 不透明语义色阶，零透明零模糊。
 * - material === 'liquid'  -> 高通透晶体光学质感（半透底色 + backdrop-filter + 折射高光倒角）。
 * - material === 'dessert' -> 融入 Monet HCT 糖浆着色饱和度与明/暗自适应内发光边缘。
 */
import type React from 'react';
import { hexWithAlpha, type M3ThemeTokens } from '../aosp/dynamicColor';
import type { DessertOptions, GlassMaterial } from './dessertTheme';
import { useLiquidGlassScope } from './LiquidGlassScope';

export interface GlassControlContext {
  material: GlassMaterial;
  isGlass: boolean;
  isDessert: boolean;
  isDark: boolean;
  blurPx: number;
  surfaceTint: (hex: string, alpha?: number, rimAlpha?: number) => React.CSSProperties;
  lensThumb: (
    baseHex: string,
    opts?: { pressed?: boolean; isChecked?: boolean },
  ) => React.CSSProperties;
  frostedTrack: (hex: string, alpha?: number) => React.CSSProperties;
}

export function resolveGlassControlStyle(
  material: GlassMaterial,
  theme: M3ThemeTokens | undefined,
  dessert?: Partial<DessertOptions>,
): GlassControlContext {
  const isGlass = material !== 'matte';
  const isDessert = material === 'dessert';
  const isDark = theme?.isDark ?? false;
  const frostScale = Math.max(0.25, Math.min(1.6, dessert?.frost ?? 1));
  const blurPx = Math.round((isDessert ? 12 : 10) * frostScale);

  const surfaceTint = (
    hex: string,
    alpha = 0.56,
    rimAlpha = 0.42,
  ): React.CSSProperties => {
    if (!isGlass) {
      return { backgroundColor: hex };
    }
    const effectiveAlpha = isDessert ? Math.min(0.84, alpha + 0.1) : alpha;
    const sat = isDessert ? 1.48 : 1.32;
    const topGlow = isDark
      ? `rgba(255,255,255,${(rimAlpha * 0.65).toFixed(2)})`
      : `rgba(255,255,255,${Math.min(0.9, rimAlpha * 1.15).toFixed(2)})`;
    const bottomEdge = isDark
      ? 'rgba(0,0,0,0.34)'
      : 'rgba(15,23,42,0.10)';
    return {
      backgroundColor: hexWithAlpha(hex, effectiveAlpha),
      backdropFilter: `blur(${blurPx}px) saturate(${sat})`,
      WebkitBackdropFilter: `blur(${blurPx}px) saturate(${sat})`,
      boxShadow: `inset 0 1px 1px ${topGlow}, inset 0 -1px 1px ${bottomEdge}, 0 2px 8px rgba(0,0,0,${isDark ? 0.24 : 0.08})`,
    };
  };

  const frostedTrack = (hex: string, alpha = 0.28): React.CSSProperties => {
    if (!isGlass) {
      return { backgroundColor: hex };
    }
    const sat = isDessert ? 1.42 : 1.28;
    const edgeLight = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.62)';
    const edgeShade = isDark ? 'rgba(0,0,0,0.36)' : 'rgba(15,23,42,0.10)';
    return {
      backgroundColor: hexWithAlpha(hex, alpha),
      backdropFilter: `blur(${Math.max(6, blurPx - 2)}px) saturate(${sat})`,
      WebkitBackdropFilter: `blur(${Math.max(6, blurPx - 2)}px) saturate(${sat})`,
      boxShadow: `inset 0 1px 1.5px ${edgeLight}, inset 0 -1px 1.5px ${edgeShade}`,
    };
  };

  const lensThumb = (
    baseHex: string,
    opts?: { pressed?: boolean; isChecked?: boolean },
  ): React.CSSProperties => {
    if (!isGlass) {
      return { backgroundColor: baseHex };
    }
    const pressed = Boolean(opts?.pressed);
    const isChecked = opts?.isChecked ?? true;
    const sat = pressed ? 1.75 : 1.48;
    const thumbBlur = pressed ? 2 : 4;
    const specularTop = isDark ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.95)';
    const specularBody = isChecked
      ? hexWithAlpha(baseHex, pressed ? 0.42 : isDark ? 0.56 : 0.72)
      : hexWithAlpha(baseHex, pressed ? 0.36 : 0.62);
    const rimHighlight = isDark ? 'rgba(255,255,255,0.52)' : 'rgba(255,255,255,0.88)';
    const rimBottom = isDark ? 'rgba(0,0,0,0.38)' : 'rgba(15,23,42,0.18)';

    return {
      background: `linear-gradient(155deg, ${specularTop} 0%, ${specularBody} 48%, ${hexWithAlpha(baseHex, pressed ? 0.55 : 0.8)} 100%)`,
      backdropFilter: `blur(${thumbBlur}px) saturate(${sat})`,
      WebkitBackdropFilter: `blur(${thumbBlur}px) saturate(${sat})`,
      boxShadow: `inset 0 1.5px 1.5px ${rimHighlight}, inset 0 -1.5px 2px ${rimBottom}, 0 2px 8px rgba(0,0,0,${pressed ? 0.28 : 0.18})`,
    };
  };

  return {
    material,
    isGlass,
    isDessert,
    isDark,
    blurPx,
    surfaceTint,
    lensThumb,
    frostedTrack,
  };
}

export function useGlassControlStyle(themeOverride?: M3ThemeTokens): GlassControlContext {
  const scope = useLiquidGlassScope();
  return resolveGlassControlStyle(scope.material, themeOverride ?? scope.theme, scope.dessert);
}
