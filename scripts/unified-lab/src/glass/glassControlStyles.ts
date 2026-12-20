/**
 * glassControlStyles —— 组件本体（开关 / 滑块 / 按钮 / 分段 / 下拉 / 进度条）
 * 与外层 GlassSurface 共用**同一棵折射 filter 树 / 同一张位移图**（P1）。
 *
 * 原则：
 * - material === 'matte'   -> 100% 还原 AOSP / MDC 不透明语义色阶，零透明零模糊。
 * - material === 'liquid' / 'dessert' -> 糖色只读 resolveDessertAppearance
 *   （M3ThemeTokens / HCT 10 变体派生）；静止态 backdrop-filter 为小面积 blur，观感由
 *   ControlGlassBridge 的唯一共享折射场层透出；交互态由桥命令式挂同一个
 *   sharedFilterId（活跃成员上限 3），模糊与边缘折射在同一滤镜串里一次完成。
 *
 * 【零渐变 / 零伪高光】全部糖浆体只用纯色 / rgba；不再叠加内阴影描边、
 * 内晕、烘焙高光位图或亮边装饰——边缘观感完全由真实 feDisplacementMap 折射承担。
 * 零布局占位，绝不改内层原组件 border-width 与 padding-box 几何。
 *
 * 【D 层诚实标注】D 层 Web 光学材质增强，不是 AOSP 17 真值。
 */
import type React from 'react';
import { hexWithAlpha, type M3ThemeTokens } from '../aosp/dynamicColor';
import type { DessertAppearance, DessertOptions, GlassMaterial } from './dessertTheme';
import {
  CONTROL_GLASS_ACTIVE_VAR,
  CONTROL_GLASS_ATTR,
  useControlGlassBridge,
} from './controlBridge';
import { useLiquidGlassScope } from './LiquidGlassScope';

export interface GlassControlContext {
  material: GlassMaterial;
  isGlass: boolean;
  isDessert: boolean;
  isDark: boolean;
  blurPx: number;
  /** 第三参为历史兼容占位：亮边强度已随伪高光一并移除，不影响任何渲染 */
  surfaceTint: (hex: string, alpha?: number, ...legacyUnused: number[]) => React.CSSProperties;
  lensThumb: (
    baseHex: string,
    opts?: { pressed?: boolean; isChecked?: boolean },
  ) => React.CSSProperties;
  frostedTrack: (hex: string, alpha?: number) => React.CSSProperties;
}

type StyleWithVars = React.CSSProperties & Record<string, string | number | undefined>;

/** 所有本体样式共用的桥接标记：
 *  静止态 —— 小面积 `blur() saturate()`（每个组件都有玻璃模糊，实测 96 个仍 16.7ms）；
 *  交互态 —— 桥命令式注入 `blur + url(#小位图)`，同尺寸本体共享同一 filterId。
 *  零 url(#…) 静止活跃，避免全屏/大位图折射的 10 倍掉帧。 */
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

  // 对比度护栏：糖浆底不透明度由 appearance.syrupAlpha 收敛，不强改原组件文字色
  const syrupAlpha = appearance?.syrupAlpha ?? 0.56;

  const surfaceTint = (
    hex: string,
    alpha = 0.56,
  ): React.CSSProperties => {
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
    // 零渐变 / 零伪高光：纯色糖浆，无次表面内晕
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
    material, isGlass, isDessert, isDark, blurPx,
    surfaceTint, lensThumb, frostedTrack,
  };
}

export function useGlassControlStyle(themeOverride?: M3ThemeTokens): GlassControlContext {
  const scope = useLiquidGlassScope();
  const bridge = useControlGlassBridge();
  const theme = themeOverride ?? scope.theme;
  // 桥存在时以桥的作用域级外观为准（一次解析，全组件共享），避免 50+ 处各算一次
  return resolveGlassControlStyle(
    bridge?.mode ?? scope.material,
    theme,
    scope.dessert,
    bridge?.appearance,
  );
}
