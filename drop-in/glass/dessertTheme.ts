/**
 * dessertTheme —— 甜品玻璃的色彩与口味层（D 层 Web 光学材质增强）
 * ============================================================================
 * 【职责解耦】几何继续归 componentSpecs.ts / liquidGlassKernel.ts；本文件只管
 * 「糖浆染色 + 口味元数据 + 可调甜度/厚度/霜度」，边缘观感由真实折射承担。
 * 色相 100% 只读派生自 M3ThemeTokens（HCT A 层真值），**零硬编码糖果色 HEX**。
 *
 * 【真源分层 · 诚实标注】甜品玻璃是 **D 层 Web 光学材质增强**（CSS/SVG filter、
 * rgba/color-mix 的组合），**不是 AOSP android-17.0.0_r1 源码真值**；
 * HCT 色板、涟漪、弹簧各有自己的 A 层真值，本层不得反向改写它们的行号注释。
 * `cmf` 变体维持 dynamicColor.ts 的诚实注记：仅 palette 定义，未接 2026 角色
 * tone 映射，故**不作为甜品默认演示口味**。
 *
 * 【零渐变 / 零伪高光】糖浆体只用纯色/半透明 rgba、color-mix；不再叠加
 * 内阴影描边、内晕、烘焙高光位图或亮边装饰；严禁 linear/radial/conic-gradient。
 * 【零盒模型偏移】绝不设置 border / borderWidth / padding。
 */
import {
  argbFromHex,
  blueFromArgb,
  contrastRatioHex,
  greenFromArgb,
  redFromArgb,
  type M3ThemeTokens,
  type ThemeVariant,
} from '../aosp/dynamicColor';
import type { GlassComponentSpec } from './liquidGlassKernel';

/** 三态材质：matte 等同 glassOff（AOSP 17 原貌对照）；liquid 为 Step 1 中性液态玻璃；dessert 为本轮新增 */
export type GlassMaterial = 'matte' | 'liquid' | 'dessert';

export interface DessertOptions {
  /** Tint 浓度系数 */
  sweetness: number;
  /** 折射 scale 倍率 */
  thickness: number;
  /** 背景模糊倍率 */
  frost: number;
}

export const DESSERT_DEFAULTS: DessertOptions = Object.freeze({
  sweetness: 1,
  thickness: 1,
  frost: 1,
});

export const DESSERT_RANGES: Record<keyof DessertOptions, [number, number]> = {
  sweetness: [0.4, 1.6],
  thickness: [0.6, 1.6],
  frost: [0.4, 1.8],
};

/** 安全范围钳制：任何越界输入都退回默认值邻域，不产生病态光学 */
export function clampDessertOptions(o?: Partial<DessertOptions>): DessertOptions {
  const out = { ...DESSERT_DEFAULTS, ...o };
  for (const k of Object.keys(DESSERT_RANGES) as (keyof DessertOptions)[]) {
    const [lo, hi] = DESSERT_RANGES[k];
    const v = out[k];
    out[k] = Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : DESSERT_DEFAULTS[k];
  }
  return out;
}

/* ---------------------------------------------------------------------------
 * ① 10 个 ThemeVariant → 甜品口味元数据
 * 仅展示名与参数系数微调；色相全部来自 M3ThemeTokens，不在本表写任何颜色值。
 * ------------------------------------------------------------------------- */

export interface DessertFlavor {
  /** 展示名（中文） */
  name: string;
  /** 一句话风味注记 */
  note: string;
  /** 糖浆浓度系数 */
  tint: number;
  /** 诚实标注：仅 palette 定义，未接 2026 角色 tone 映射 */
  paletteOnly?: boolean;
}

export const DESSERT_FLAVORS: Record<ThemeVariant, DessertFlavor> = {
  tonal_spot:     { name: '海盐清透',   note: '克制轻霜，主色透如薄盐', tint: 0.9 },
  spritz:         { name: '苏打气泡',   note: '轻快透亮，气泡感折射',   tint: 0.85 },
  vibrant:        { name: '浓郁果汁',   note: '糖浆厚、饱和度高',       tint: 1.15 },
  expressive:     { name: '撞色马卡龙', note: '撞色同色阶，折射活跃',   tint: 1.05 },
  monochromatic:  { name: '纯净矿泉冰晶', note: '零彩度，仅明暗折光',   tint: 0.8 },
  rainbow:        { name: '虹彩软糖',   note: '多色阶同源，不新增色相', tint: 1.0 },
  fidelity:       { name: '原味焦糖',   note: '忠实主色，少修饰',       tint: 0.95 },
  content:        { name: '内容奶盖',   note: '取内容色为底，柔边',     tint: 1.0 },
  fruit_salad:    { name: '热带琉璃',   note: '次色阶活跃，透光感强',   tint: 1.1 },
  // 严格沿用 dynamicColor.ts 的诚实注记，不作甜品默认演示口味
  cmf:            { name: 'CMF 色板稿', note: '仅 palette 定义，未接 2026 角色 tone 映射',
                    tint: 0.9, paletteOnly: true },
};

/** 默认演示口味（避开 cmf 的明确范围裁剪） */
export const DESSERT_DEMO_VARIANT: ThemeVariant = 'tonal_spot';

/* ---------------------------------------------------------------------------
 * ② 静态护栏（绝不读 tokens.error / 绝不由 onSurface 派生 scrim）
 * ------------------------------------------------------------------------- */

/** 遮罩层：静态 black@0.32，与 AOSP/MDC scrim 口径一致，不由 onSurface 派生 */
export const DESSERT_SCRIM = 'rgba(0,0,0,0.32)';
/** error 语义维持静态 error 色（M3 baseline），M3ThemeTokens 无 error 字段，故不读取 */
export const DESSERT_ERROR = '#B3261E';

/* ---------------------------------------------------------------------------
 * ③ 四档糖浆参数（L1 轻糖霜 / L2 果冻交互主角）
 * ------------------------------------------------------------------------- */

/** §31：同一套 M3 主题的四种派生容器色分别落到一个档位（与统一实验室侧同构语义）。 */
type TierSource = 'primaryContainer' | 'secondaryContainer' | 'tertiaryContainer' | 'surfaceContainerHigh';
interface TierRecipe {
  /** 糖浆底来源：四种派生容器色之一 */
  source: TierSource;
  /** 基础糖浆透明度 */
  syrup: number;
}

const TIER_RECIPES: Record<GlassComponentSpec['tier'], TierRecipe> = {
  // 四种派生色全应用：每档一种，互不重复； syrup 系数维持原档位克制程度（L1 轻 / L2 主角）
  ambient: { source: 'surfaceContainerHigh', syrup: 0.10 },
  panel:   { source: 'secondaryContainer',   syrup: 0.14 },
  // L2 果冻交互主角：低透明纯色糖浆底，零渐变、零装饰叠层
  card:    { source: 'tertiaryContainer',    syrup: 0.22 },
  control: { source: 'primaryContainer',     syrup: 0.20 },
};

/** 供闸门/测试读取的四档派生色清单（无运行时副作用） */
export const DESSERT_TIER_SOURCES: readonly TierSource[] = Object.freeze(
  (Object.keys(TIER_RECIPES) as GlassComponentSpec['tier'][]).map((t) => TIER_RECIPES[t].source),
);

function rgbOf(hex: string): [number, number, number] {
  const a = argbFromHex(hex);
  return [redFromArgb(a), greenFromArgb(a), blueFromArgb(a)];
}
function rgba(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha.toFixed(3)})`;
}
function mixHex(over: string, under: string, alpha: number): string {
  const a = rgbOf(over), b = rgbOf(under);
  const ch = (i: number) => Math.round(a[i] * alpha + b[i] * (1 - alpha)).toString(16).padStart(2, '0');
  return `#${ch(0)}${ch(1)}${ch(2)}`;
}

/* ---------------------------------------------------------------------------
 * ④ 外观解析：糖浆底 / 对比度护栏 / 暗色适配（零伪高光）
 * ------------------------------------------------------------------------- */

export interface DessertAppearance {
  mode: GlassMaterial;
  tier: GlassComponentSpec['tier'];
  variant: ThemeVariant;
  dark: boolean;
  flavor: string;
  /** 纯色半透明糖浆底（零渐变） */
  syrup: string;
  syrupAlpha: number;
  /** 位图/缓存键需要的数值化色彩因子 */
  tintRGB: [number, number, number];
  refractionScale: number;
  frostScale: number;
  /** 缓存键：含色彩、模式、口味、明暗与全部可调参数 */
  cacheKey: string;
}

const CONTRAST_FLOOR = 4.5; // WCAG 2.1 AA 正文下限（纯数值保护）

/**
 * 由 M3ThemeTokens 只读派生甜品外观。无 theme 或非 dessert 模式返回 null（诚实回落，不造色）。
 */
export function resolveDessertAppearance(
  theme: M3ThemeTokens | undefined,
  mode: GlassMaterial,
  tier: GlassComponentSpec['tier'],
  options?: Partial<DessertOptions>,
): DessertAppearance | null {
  if (mode !== 'dessert' || !theme) return null;
  const opt = clampDessertOptions(options);
  const flavor = DESSERT_FLAVORS[theme.variant] ?? DESSERT_FLAVORS[DESSERT_DEMO_VARIANT];
  const recipe = TIER_RECIPES[tier];
  const dark = Boolean(theme.isDark);

  // 糖浆底：只读主题令牌，零硬编码色相
  const tintRGB = rgbOf(theme[recipe.source]);
  let syrupAlpha = Math.min(0.96, recipe.syrup * flavor.tint * opt.sweetness * (dark ? 0.86 : 1));
  // 对比度下限护栏：底层透色较强导致文字对比不足时，抬高糖浆底不透明度保底
  // （纯数值保护；不强改 AOSP 原组件文字色）
  for (let i = 0; i < 8; i++) {
    const composite = mixHex(theme[recipe.source], theme.surface, syrupAlpha);
    if (contrastRatioHex(theme.onSurface, composite) >= CONTRAST_FLOOR) break;
    syrupAlpha = Math.min(0.96, syrupAlpha + 0.08);
  }

  const cacheKey = [
    mode, tier, theme.variant, dark ? 'd' : 'l',
    recipe.source,
    theme[recipe.source],
    syrupAlpha.toFixed(3),
    tintRGB.join(','),
    opt.sweetness.toFixed(3), opt.thickness.toFixed(3), opt.frost.toFixed(3),
  ].join('|');

  return {
    mode, tier, variant: theme.variant, dark,
    flavor: flavor.name,
    syrup: rgba(tintRGB, syrupAlpha),
    syrupAlpha,
    tintRGB,
    refractionScale: opt.thickness,
    frostScale: opt.frost,
    cacheKey,
  };
}

/** 供闸门/调试读取：口味数量与 cmf 诚实标注 */
export function dessertFlavorNames(): string[] {
  return Object.values(DESSERT_FLAVORS).map((f) => f.name);
}
