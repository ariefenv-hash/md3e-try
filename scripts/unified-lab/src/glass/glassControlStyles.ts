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
  CONTROL_GLASS_REST_VAR,
  CONTROL_GLASS_TRANSIENT_REST,
  CONTROL_GLASS_TRANSIENT_VAR,
  useControlGlassBridge,
} from './controlBridge';
import type { DessertAppearance, DessertOptions, GlassMaterial } from './dessertTheme';
import { useLiquidGlassScope } from './LiquidGlassScope';
import { refractiveSemanticStyle } from './semanticPill';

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
  /** §29 旧版语义底色 + 唯一共享折射链：不吃 syrup 覆盖，色相/明度与 AOSP 原版一致 */
  semanticPill: (hex: string) => React.CSSProperties;
  /** §31 半透语义底色：Split 等分体按钮默认更透，仍走唯一折射链、零 syrup 覆盖 */
  translucentPill: (hex: string, alpha?: number) => React.CSSProperties;
}

type StyleWithVars = React.CSSProperties & Record<string, string | number | undefined>;

function bridgeVars(blurPx: number): StyleWithVars {
  const rest = `blur(${blurPx}px) saturate(1.28)`;
  // 静止常驻折射由桥按尺寸注入 --md3e-control-glass-resting；React 只写 var 表达式，
  // 重渲不会冲掉命令式折射，交互态仍由 ControlGlassBridge 覆盖属性。
  const chain = `var(${CONTROL_GLASS_REST_VAR}, var(${CONTROL_GLASS_ACTIVE_VAR}, ${rest}))`;
  return {
    [CONTROL_GLASS_ATTR]: '1',
    backdropFilter: chain,
    WebkitBackdropFilter: chain,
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

  /**
   * iOS 26 瞬态交互元件（Slider 拇指 / Switch 小球）：
   * 静止保持不透明扁平语义色、零模糊零折射零伪高光；仅在按压/拖拽时由
   * ControlGlassBridge 的 press 路径命令式写入 `blur(...) url(#shared-map)` 真实折射，
   * 白色底退去为 HCT 派生的半透明糖浆，并由弹簧槽位做 +28% scale 脉冲。
   *
   * backdropFilter 恒定写静态 'none'：React 重渲（pressed 切换）不会重写该属性，
   * 避免把桥命令式写入的折射冲掉；松手由 clearLens 逐字回写同一基线。
   * 代码级依据：bilalgursen/liquid-glass `physics.ts pressedLens()`（frost/refract/rim
   * 全由 press 门控）、`Switch.tsx`/`RangeSlider.tsx` restFrost=1；
   * PlugFox/g1455 `glass_controls.dart`（_lift 0→1、presence 0 at rest）；见 §20。
   */
  /** §29：与 refractiveSemanticStyle 同源，供组件本体直接调用（零 syrup、零渐变） */
  const semanticPill = (hex: string): React.CSSProperties =>
    refractiveSemanticStyle(hex) as StyleWithVars;

  /** §31：分体按钮两半默认更透（用户裁决）。底色仍是 M3 语义色 + 显式 alpha，
   *  不吃 appearance.syrup；折射链照走唯一桥契约，零渐变零伪高光。 */
  const translucentPill = (hex: string, alpha = 0.42): React.CSSProperties => ({
    ...refractiveSemanticStyle(hexWithAlpha(hex, alpha)),
  } as StyleWithVars);

  const lensThumb = (
    baseHex: string,
    opts?: { pressed?: boolean; isChecked?: boolean },
  ): React.CSSProperties => {
    const pressed = Boolean(opts?.pressed);
    if (!isGlass) return { backgroundColor: baseHex, boxShadow: 'none' };
    const body = pressed
      ? appearance
        ? hexWithAlpha(baseHex, 0.46)
        : hexWithAlpha(baseHex, 0.42)
      : baseHex;
    return {
      [CONTROL_GLASS_ATTR]: '1',
      [CONTROL_GLASS_TRANSIENT_VAR]: '1',
      backdropFilter: CONTROL_GLASS_TRANSIENT_REST,
      WebkitBackdropFilter: CONTROL_GLASS_TRANSIENT_REST,
      backgroundColor: body,
      boxShadow: 'none',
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
