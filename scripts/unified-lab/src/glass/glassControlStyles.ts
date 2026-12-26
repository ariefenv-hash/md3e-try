/**
 * glassControlStyles —— 组件本体与外层 GlassSurface 共用同一套光学材质与共享折射桥（P1 + P4）
 * ============================================================================
 * - matte   -> 100% 还原 AOSP / MDC 不透明语义色阶，零透明零模糊。
 * - liquid  -> 高通透光学玻璃（半透纯色 + 小面积 blur；交互态由 ControlGlassBridge 注入共享 url(#...)）。
 * - dessert -> 只读 resolveDessertAppearance 派生 HCT 糖浆底色与对比度护栏。
 * 零 CSS 渐变、零伪高光描边、零内晕装饰。
 */
import type React from 'react';
import { hexWithAlpha, type M3ThemeTokens } from '../aosp/dynamicColor';
import {
  CONTROL_GLASS_ACTIVE_VAR,
  CONTROL_GLASS_ATTR,
  useControlGlassBridge,
} from './controlBridge';
import type { DessertAppearance, DessertOptions, GlassMaterial } from './dessertTheme';
import { useLiquidGlassScope } from './LiquidGlassScope';

export interface GlassControlContext {
  material: GlassMaterial;
  isGlass: boolean;
  isDessert: boolean;
  isDark: boolean;
  blurPx: number;
  /** 第三参保留作历史调用兼容占位，不产生伪高光描边 */
  surfaceTint: (hex: string, alpha?: number, ...legacyUnused: number[]) => React.CSSProperties;
  lensThumb: (
    baseHex: string,
    opts?: { pressed?: boolean; isChecked?: boolean },
  ) => React.CSSProperties;
  frostedTrack: (hex: string, alpha?: number) => React.CSSProperties;
}

type StyleWithVars = React.CSSProperties & Record<string, string | number | undefined>;

function bridgeVars(blurPx: number): StyleWithVars {
  const rest = `blur(${blurPx}px) saturate(1.28)`;
  return {
    [CONTROL_GLASS_ATTR]: '1',
    backdropFilter: `var(${CONTROL_GLASS_ACTIVE_VAR}, ${rest})`,
    WebkitBackdropFilter: `var(${CONTROL_GLASS_ACTIVE_VAR}, ${rest})`,
  };
}

export function resolveGlassControlStyle(
  material: GlassMaterial,
  theme: M3ThemeTokens | undefined,
  dessert?: Partial<DessertOptions>,
  appearance?: DessertAppearance | null,
): GlassControlContext {
  const isGlass = material !== 'matte';
  const isDessert = material === 'dessert';
  const isDark = theme?.isDark ?? false;
  const frostScale = Math.max(0.25, Math.min(1.6, dessert?.frost ?? 1));
  const blurPx = Math.round((isDessert ? 12 : 10) * frostScale);
  const syrupAlpha = appearance?.syrupAlpha ?? 0.56;

  const surfaceTint = (hex: string, alpha = 0.56): React.CSSProperties => {
    if (!isGlass) return { backgroundColor: hex };
    const effectiveAlpha = isDessert
      ? Math.min(0.84, Math.max(alpha, syrupAlpha) + 0.06)
      : alpha;
    return {
      ...bridgeVars(Math.max(4, Math.round(blurPx * 0.6))),
      backgroundColor: appearance?.syrup ?? hexWithAlpha(hex, effectiveAlpha),
      boxShadow: `0 2px 8px rgba(0,0,0,${isDark ? 0.24 : 0.08})`,
    } as StyleWithVars;
  };

  const frostedTrack = (hex: string, alpha = 0.28): React.CSSProperties => {
    if (!isGlass) return { backgroundColor: hex };
    return {
      ...bridgeVars(Math.max(4, Math.round(blurPx * 0.6))),
      backgroundColor: appearance
        ? hexWithAlpha(hex, Math.max(alpha, syrupAlpha * 0.5))
        : hexWithAlpha(hex, alpha),
      boxShadow: 'none',
    } as StyleWithVars;
  };

  const lensThumb = (
    baseHex: string,
    opts?: { pressed?: boolean; isChecked?: boolean },
  ): React.CSSProperties => {
    if (!isGlass) return { backgroundColor: baseHex };
    const pressed = Boolean(opts?.pressed);
    const isChecked = opts?.isChecked ?? true;
    const body = appearance
      ? hexWithAlpha(baseHex, pressed ? 0.46 : isChecked ? 0.62 : 0.5)
      : hexWithAlpha(baseHex, pressed ? 0.42 : 0.72);
    return {
      ...bridgeVars(Math.max(4, Math.round(blurPx * 0.6))),
      backgroundColor: body,
      boxShadow: `0 2px 8px rgba(0,0,0,${pressed ? 0.28 : 0.18})`,
    } as StyleWithVars;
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
  const bridge = useControlGlassBridge();
  const theme = themeOverride ?? scope.theme;
  return resolveGlassControlStyle(
    bridge?.mode ?? scope.material,
    theme,
    scope.dessert,
    bridge?.appearance,
  );
}
