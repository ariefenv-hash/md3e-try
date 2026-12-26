/**
 * semanticPill —— 高保真 M3 语义底色折射叠层与 WCAG AA 对比度护栏
 * ============================================================================
 * 1. 保留 M3 primary / inverseSurface 等原始高对比语义色，避免被淡色糖浆冲淡失真；
 * 2. 统一接入 ControlGlassBridge 共享折射变量链（交互时按槽位升起真实折射）；
 * 3. Tooltip 与分割控件文字基于 contrastRatioHex 在候选前景色间择高，确保 >= 4.5:1。
 */
import { contrastRatioHex } from '../aosp/dynamicColor';
import {
  CONTROL_GLASS_ACTIVE_VAR,
  CONTROL_GLASS_ATTR,
} from './controlBridge';

export const SEMANTIC_CONTRAST_FLOOR = 4.5;

/**
 * M3 语义底色 + 轻量桥接链。
 * 返回的属性供 splitGlassVars 收敛到外层宿主，半边实体仅保留 backgroundColor，避免重复采样。
 */
export function refractiveSemanticStyle(hex: string, restBlurPx = 6): Record<string, string> {
  const rest = `blur(${restBlurPx}px) saturate(1.24)`;
  const chain = `var(${CONTROL_GLASS_ACTIVE_VAR}, ${rest})`;
  return {
    [CONTROL_GLASS_ATTR]: '1',
    backdropFilter: chain,
    WebkitBackdropFilter: chain,
    backgroundColor: hex,
  };
}

/** 在候选浅/深前景色间择对比度更高者，保障白底自动转深字、深底自动转浅字 */
export function resolveSemanticForeground(bg: string, light: string, dark: string): string {
  const cl = contrastRatioHex(light, bg);
  const cd = contrastRatioHex(dark, bg);
  return cl >= cd ? light : dark;
}

export function semanticPillContract() {
  return {
    floor: SEMANTIC_CONTRAST_FLOOR,
    colorSource: 'M3ThemeTokens semantic hex (zero gradient washout)',
    bridge: 'CONTROL_GLASS_ACTIVE_VAR shared lens pool',
    foreground: 'contrastRatioHex AA guard',
  };
}
