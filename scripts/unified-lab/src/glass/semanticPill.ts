/**
 * semanticPill —— 旧版语义底色的折射叠层 + 指示条对比度护栏（§29）
 * ============================================================================
 * 【问题】玻璃态把 activeTrack / 浮动数值指示条一律换成 resolveDessertAppearance
 * 的 syrup（primaryContainer 派生淡色半透明），于是左侧轨道比旧版 AOSP primary
 * 纯色淡得多；而指示条文字仍取 inverseOnSurface（浅色模式近白），叠在浅糖浆底上
 * 对比度近乎 0，完全不可读。
 *
 * 【解法】配色方式回到旧版：底色仍取原语义色（primary / inverseSurface），
 * 只叠加唯一桥契约的共享折射链，色相与明度一字不改；指示条前景按底板实际
 * 对比度在 inverseOnSurface / onSurface 语义色之间择高，白底自动转深字。
 *
 * 【纪律】零 syrup 覆盖、零 CSS 渐变、零硬编码糖果色 HEX、零伪高光；
 * 折射链走 CONTROL_GLASS_* 唯一桥契约，不新造第二条渲染管线；
 * 对比度工具只读 A 层 dynamicColor.contrastRatioHex。
 * 【D 层诚实标注】本模块是 D 层 Web 光学材质增强，不是 AOSP 17 真值。
 * 两侧（drop-in 增量区 / 统一实验室自包含包）逐项同构，由 verify-fusion 断言一致。
 */
import { contrastRatioHex } from '../aosp/dynamicColor';
import {
  CONTROL_GLASS_ACTIVE_VAR,
  CONTROL_GLASS_ATTR,
  CONTROL_GLASS_REST_VAR,
  CONTROL_GLASS_TRANSIENT_REST,
} from './controlBridge';

/** WCAG 2.1 AA 正文下限；与 dessertTheme 的 CONTRAST_FLOOR 同口径 */
export const SEMANTIC_CONTRAST_FLOOR = 4.5;

/**
 * 旧版语义纯色底 + 共享折射链。
 * 返回 bridge 变量与 backdropFilter 是为了让消费侧（如 §27 收敛后的 Slider 宿主）
 * 用 splitGlassVars 把它们收走；半边元素最终只保留 backgroundColor，零重复叠 backdrop。
 */
export function refractiveSemanticStyle(hex: string): Record<string, string> {
  const chain = `var(${CONTROL_GLASS_REST_VAR}, var(${CONTROL_GLASS_ACTIVE_VAR}, ${CONTROL_GLASS_TRANSIENT_REST}))`;
  return {
    [CONTROL_GLASS_ATTR]: '1',
    backdropFilter: chain,
    WebkitBackdropFilter: chain,
    backgroundColor: hex,
  };
}

/**
 * 指示条前景护栏：在两个 M3 语义候选色中选与底板对比度更高者。
 * M3 令牌保证 inverseOnSurface / onSurface 二者之一必达 AA；
 * 因此底板被玻璃冲淡成白时，自动落到深色前景，不会出现白字白底。
 */
export function resolveSemanticForeground(bg: string, light: string, dark: string): string {
  const cl = contrastRatioHex(light, bg);
  const cd = contrastRatioHex(dark, bg);
  return cl >= cd ? light : dark;
}

/** 对外可查的能力快照（供闸门 / 宿主静态比对，无运行时副作用） */
export function semanticPillContract() {
  return {
    floor: SEMANTIC_CONTRAST_FLOOR,
    colorSource: 'M3ThemeTokens 语义色（零 syrup 覆盖 / 零渐变 / 零硬编码糖果色）',
    bridge: 'CONTROL_GLASS_REST_VAR → CONTROL_GLASS_ACTIVE_VAR 唯一共享折射链',
    foreground: 'inverseOnSurface / onSurface 按 contrastRatioHex 择高',
    evidence: 'D 层 Web 光学材质增强',
  };
}
