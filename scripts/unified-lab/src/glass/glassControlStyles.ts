/**
 * glassControlStyles —— 组件本体（开关 / 滑块 / 按钮 / 分段 / 下拉 / 进度条）
 * 与外层 GlassSurface 共用**同一棵折射 filter 树 / 同一张位移图**（P1）。
 *
 * 原则：
 * - material === 'matte'   -> 100% 还原 AOSP / MDC 不透明语义色阶，零透明零模糊。
 * - material === 'liquid' / 'dessert' -> 糖色与高光只读 resolveDessertAppearance
 *   （M3ThemeTokens / HCT 10 变体派生）；静止态 backdrop-filter 为 none，观感由
 *   ControlGlassBridge 的唯一共享折射场层透出；交互态由桥命令式挂同一个
 *   sharedFilterId（活跃成员上限 3），模糊与边缘折射在同一滤镜串里一次完成。
 *
 * 【零渐变】全部糖浆体与糖霜高光边只用纯色 / rgba / box-shadow: inset；
 * 高光边 0px 布局占位，绝不改内层原组件 border-width 与 padding-box 几何。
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
  surfaceTint: (hex: string, alpha?: number, rimAlpha?: number) => React.CSSProperties;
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

  // 糖霜高光边：明/暗两套强度全部来自 HCT 外观解析；无主题时退化为静态白/黑 inset
  const rimShadow = appearance?.rimShadow
    ?? (isDark
      ? 'inset 0 1px 1px rgba(255,255,255,0.22), inset 0 -1px 1px rgba(0,0,0,0.34)'
      : 'inset 0 1px 1px rgba(255,255,255,0.62), inset 0 -1px 1px rgba(15,23,42,0.10)');
  // 对比度护栏：糖浆底不透明度由 appearance.syrupAlpha 收敛，不强改原组件文字色
  const syrupAlpha = appearance?.syrupAlpha ?? 0.56;

  const surfaceTint = (
    hex: string,
    alpha = 0.56,
    _rimAlpha = 0.42,
  ): React.CSSProperties => {
    if (!isGlass) return { backgroundColor: hex };
    const effectiveAlpha = isDessert
      ? Math.min(0.84, Math.max(alpha, syrupAlpha) + 0.06)
      : alpha;
    return {
      ...bridgeVars(Math.max(4, Math.round(blurPx * 0.6))),
      backgroundColor: appearance?.syrup ?? hexWithAlpha(hex, effectiveAlpha),
      // P2：--md3e-warp-edge 由速度形变桥命令式写入，驱动 inset 糖霜边的扩散，
      // 形成「边缘折射增厚」的视觉等价；不写 filter scale，避免与弹簧脉冲抢写。
      boxShadow: `${rimShadow}, 0 2px 8px rgba(0,0,0,${isDark ? 0.24 : 0.08}), ` +
        `inset 0 0 calc(var(--md3e-warp-edge, 0) * 16px) ${appearance?.bleed ?? 'rgba(255,255,255,0.18)'}`,
      '--md3e-warp-edge-boost': '1',
    } as StyleWithVars;
  };

  const frostedTrack = (hex: string, alpha = 0.28): React.CSSProperties => {
    if (!isGlass) return { backgroundColor: hex };
    return {
      ...bridgeVars(Math.max(4, Math.round(blurPx * 0.6))),
      backgroundColor: appearance
        ? hexWithAlpha(hex, Math.max(alpha, syrupAlpha * 0.5))
        : hexWithAlpha(hex, alpha),
      boxShadow: `${rimShadow}, inset 0 0 calc(var(--md3e-warp-edge, 0) * 12px) ` +
        `${appearance?.bleed ?? 'rgba(255,255,255,0.18)'}`,
    } as StyleWithVars;
  };

  const lensThumb = (
    baseHex: string,
    opts?: { pressed?: boolean; isChecked?: boolean },
  ): React.CSSProperties => {
    if (!isGlass) return { backgroundColor: baseHex };
    const pressed = Boolean(opts?.pressed);
    const isChecked = opts?.isChecked ?? true;
    // 零渐变：纯色糖浆 + 同色系 inset 次表面内晕（0px 布局占位）
    const body = appearance
      ? hexWithAlpha(baseHex, pressed ? 0.46 : isChecked ? 0.62 : 0.5)
      : hexWithAlpha(baseHex, pressed ? 0.42 : 0.72);
    const specular = isDark
      ? 'inset 0 1.5px 1.5px rgba(255,255,255,0.52), inset 0 -1.5px 2px rgba(0,0,0,0.38)'
      : 'inset 0 1.5px 1.5px rgba(255,255,255,0.88), inset 0 -1.5px 2px rgba(15,23,42,0.18)';
    return {
      ...bridgeVars(Math.max(4, Math.round(blurPx * 0.6))),
      backgroundColor: body,
      boxShadow: `${specular}, 0 2px 8px rgba(0,0,0,${pressed ? 0.28 : 0.18})`,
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
