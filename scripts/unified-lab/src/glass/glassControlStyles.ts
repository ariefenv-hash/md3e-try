/**
 * glassControlStyles —— 组件本体与外层 GlassSurface 共用同一套光学材质与共享折射桥
 * ============================================================================
 * - matte       -> 100% 还原 AOSP / MDC 不透明语义色阶，零透明零模糊。
 * - liquid      -> 高通透光学玻璃（半透语义底 + 光学 Hairline 描边；交互态触发共享 url(#...) 折射）。
 * - dessert     -> 叠加 resolveDessertAppearance HCT 糖浆底色，同时保障对比度护栏。
 * - semanticPill/translucentPill -> 保留原版高饱和语义色相 + 共享折射链（零糖浆冲淡）。
 */
import type React from 'react';
import { hexWithAlpha, type M3ThemeTokens } from '../aosp/dynamicColor';
import {
  CONTROL_GLASS_ACTIVE_VAR,
  CONTROL_GLASS_ATTR,
  CONTROL_GLASS_TRANSIENT_REST,
  CONTROL_GLASS_TRANSIENT_VAR,
  useControlGlassBridge,
} from './controlBridge';
import type { DessertAppearance, DessertOptions, GlassMaterial } from './dessertTheme';
import { useLiquidGlassScope } from './LiquidGlassScope';
import { refractiveSemanticStyle, resolveSemanticForeground } from './semanticPill';

export interface GlassControlContext {
  material: GlassMaterial;
  isGlass: boolean;
  isDessert: boolean;
  isDark: boolean;
  blurPx: number;
  surfaceTint: (hex: string, alpha?: number, ...legacyUnused: number[]) => React.CSSProperties;
  lensThumb: (
    baseHex: string,
    opts?: { pressed?: boolean; isChecked?: boolean },
  ) => React.CSSProperties;
  frostedTrack: (hex: string, alpha?: number) => React.CSSProperties;
  semanticPill: (hex: string) => React.CSSProperties;
  translucentPill: (hex: string, alpha?: number) => React.CSSProperties;
  /** §33 可读性护栏：按 surfaceTint 实际糖浆底在浅/深前景间择高（WCAG AA） */
  surfaceTintForeground: (hex: string, light: string, dark: string) => string;
}

type StyleWithVars = React.CSSProperties & Record<string, string | number | undefined>;

function bridgeVars(blurPx: number): StyleWithVars {
  const rest = `blur(${blurPx}px) saturate(1.26)`;
  return {
    [CONTROL_GLASS_ATTR]: '1',
    backdropFilter: `var(${CONTROL_GLASS_ACTIVE_VAR}, ${rest})`,
    WebkitBackdropFilter: `var(${CONTROL_GLASS_ACTIVE_VAR}, ${rest})`,
  };
}

function opticalRimColor(isDark: boolean, alphaScale = 1): string {
  return isDark
    ? `rgba(255, 255, 255, ${(0.2 * alphaScale).toFixed(2)})`
    : `rgba(255, 255, 255, ${(0.48 * alphaScale).toFixed(2)})`;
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
      ? Math.min(0.84, Math.max(alpha, syrupAlpha) + 0.04)
      : alpha;
    return {
      ...bridgeVars(Math.max(4, Math.round(blurPx * 0.55))),
      backgroundColor: appearance?.syrup ?? hexWithAlpha(hex, effectiveAlpha),
      border: `1px solid ${opticalRimColor(isDark, 0.72)}`,
      boxShadow: `0 2px 8px rgba(0,0,0,${isDark ? 0.24 : 0.08})`,
    } as StyleWithVars;
  };

  const frostedTrack = (hex: string, alpha = 0.28): React.CSSProperties => {
    if (!isGlass) return { backgroundColor: hex };
    return {
      ...bridgeVars(Math.max(4, Math.round(blurPx * 0.5))),
      backgroundColor: appearance
        ? hexWithAlpha(hex, Math.max(alpha, syrupAlpha * 0.45))
        : hexWithAlpha(hex, alpha),
      boxShadow: 'none',
    } as StyleWithVars;
  };

  const semanticPill = (hex: string): React.CSSProperties =>
    refractiveSemanticStyle(hex, Math.max(4, Math.round(blurPx * 0.45))) as StyleWithVars;

  /**
   * 【§33 最小可读性修复】dessert 模式下 surfaceTint 一律用 appearance.syrup
   * （primaryContainer 派生浅色 / 低 alpha），而 filled 按钮与分段选中态沿用
   * theme.onPrimary（近白）作前景 → 白字浅底、实测几乎不可读。
   * 这里用 syrup 与 theme.surface 的近似合成 hex 做底板，交给
   * resolveSemanticForeground (contrastRatioHex) 在 onPrimary / onSurface 间择高；
   * 不改底色、不改折射链、不动包的架构意图。
   */
  const surfaceTintForeground = (hex: string, light: string, dark: string): string => {
    if (!isGlass || !appearance || !theme) return light;
    const surface = theme.surface.replace('#', '');
    const u = [0, 2, 4].map((i) => parseInt(surface.slice(i, i + 2), 16));
    const a = Math.max(0, Math.min(1, appearance.syrupAlpha));
    const comp = appearance.tintRGB.map((c, i) => Math.round(c * a + u[i] * (1 - a)));
    const bg = '#' + comp.map((c) => c.toString(16).padStart(2, '0')).join('');
    return resolveSemanticForeground(bg, light, dark);
  };

  const translucentPill = (hex: string, alpha = 0.46): React.CSSProperties =>
    ({
      ...refractiveSemanticStyle(hexWithAlpha(hex, alpha), Math.max(4, Math.round(blurPx * 0.5))),
      border: `1px solid ${opticalRimColor(isDark, 0.85)}`,
    }) as StyleWithVars;

  /**
   * iOS 26 瞬态透明玻璃拇指（Switch / Slider）：
   * 静止呈 crisp MD3e 实体色（零模糊、高对比）；按压/拖拽瞬间由 ControlGlassBridge 注入
   * 专属凸面凸镜 url(#id) + 1.38× 放大，同时将实心底色切换为极低 alpha 的清透玻璃，
   * 让下方轨道边缘与高亮色彩直接透过拇指产生真实弯曲折射。
   */
  const lensThumb = (
    baseHex: string,
    opts?: { pressed?: boolean; isChecked?: boolean },
  ): React.CSSProperties => {
    if (!isGlass) return { backgroundColor: baseHex };
    const pressed = Boolean(opts?.pressed);
    const isChecked = opts?.isChecked ?? true;
    const body = pressed
      ? hexWithAlpha(baseHex, isDessert ? 0.16 : 0.08)
      : isChecked
        ? baseHex
        : baseHex;
    return {
      [CONTROL_GLASS_ATTR]: '1',
      [CONTROL_GLASS_TRANSIENT_VAR]: '1',
      backdropFilter: CONTROL_GLASS_TRANSIENT_REST,
      WebkitBackdropFilter: CONTROL_GLASS_TRANSIENT_REST,
      backgroundColor: body,
      border: pressed
        ? `1px solid ${opticalRimColor(isDark, 1.25)}`
        : '1px solid transparent',
      /* §47：按下态投影改无偏移接触影。
         方向性投影（向下 4px）会让小球轮廓外一圈沿方位明暗不均；
         参考实现的方向性交给独立 specular 层，投影本身只做接触阴影。 */
      boxShadow: pressed
        ? `0 0 10px 2px rgba(0,0,0,${isDark ? 0.30 : 0.10})`
        : '0 1px 3px rgba(0,0,0,0.16)',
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
    semanticPill,
    translucentPill,
    surfaceTintForeground,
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
