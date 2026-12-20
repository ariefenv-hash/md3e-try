/**
 * dessertTheme —— 甜品玻璃的色彩与口味层（D 层 Web 光学材质增强）
 * 与 M3ThemeTokens（Monet HCT）统一派生，保证 Liquid Glass 与 MD3e 共用同一色彩语法。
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

export type GlassMaterial = 'matte' | 'liquid' | 'dessert';
export type GlassTier = 'control' | 'card' | 'panel' | 'ambient';

export interface DessertOptions {
  /** 糖浆染色浓度系数 (0.4 .. 1.6) */
  sweetness: number;
  /** 光学折射厚度倍率 (0.5 .. 1.8) */
  thickness: number;
  /** 表面霜化扩散倍率 (0.2 .. 1.8) */
  frost: number;
  /** 边缘色散棱镜强度 (0 .. 0.32) */
  dispersion: number;
}

export const DESSERT_DEFAULTS: DessertOptions = Object.freeze({
  sweetness: 1.0,
  thickness: 1.15,
  frost: 0.75,
  dispersion: 0.10,
});

export const DESSERT_RANGES: Record<keyof DessertOptions, [number, number]> = {
  sweetness: [0.4, 1.6],
  thickness: [0.5, 1.8],
  frost: [0.2, 1.8],
  dispersion: [0, 0.32],
};

export function clampDessertOptions(o?: Partial<DessertOptions>): DessertOptions {
  const out = { ...DESSERT_DEFAULTS, ...o };
  for (const k of Object.keys(DESSERT_RANGES) as (keyof DessertOptions)[]) {
    const [lo, hi] = DESSERT_RANGES[k];
    const v = out[k];
    out[k] = Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : DESSERT_DEFAULTS[k];
  }
  return out;
}

export interface DessertFlavor {
  name: string;
  enName: string;
  note: string;
  tint: number;
  rim: number;
  blendTertiary?: boolean;
  paletteOnly?: boolean;
}

export const DESSERT_FLAVORS: Record<ThemeVariant, DessertFlavor> = {
  tonal_spot: { name: '海盐清透', enName: 'Tonal Spot', note: '克制轻霜，主色透如薄盐', tint: 0.85, rim: 1.0 },
  spritz: { name: '苏打气泡', enName: 'Spritz', note: '亮边轻快，气泡感高光', tint: 0.8, rim: 1.1 },
  vibrant: { name: '浓郁果汁', enName: 'Vibrant', note: '糖浆厚润、色彩饱和', tint: 1.15, rim: 1.0 },
  expressive: { name: '撞色马卡龙', enName: 'Expressive', note: '糖霜边微混 Tertiary 同色阶', tint: 1.0, rim: 1.15, blendTertiary: true },
  monochromatic: { name: '纯净冰晶', enName: 'Monochrome', note: '零彩度，仅明暗折光', tint: 0.72, rim: 1.05 },
  rainbow: { name: '虹彩软糖', enName: 'Rainbow', note: '多色阶同源，通透折射', tint: 0.95, rim: 1.1 },
  fidelity: { name: '原味焦糖', enName: 'Fidelity', note: '忠实种子主色，少修饰', tint: 0.92, rim: 0.92 },
  content: { name: '内容奶盖', enName: 'Content', note: '取内容色为底，柔边折射', tint: 0.96, rim: 0.96 },
  fruit_salad: { name: '热带琉璃', enName: 'Fruit Salad', note: '次色阶活跃，透光感强', tint: 1.08, rim: 1.12 },
  cmf: { name: 'CMF 色板稿', enName: 'CMF Palette', note: '仅 palette 定义（实验变体）', tint: 0.88, rim: 0.95, paletteOnly: true },
};

export const DESSERT_DEMO_VARIANT: ThemeVariant = 'expressive';
export const DESSERT_SCRIM = 'rgba(0,0,0,0.34)';
export const DESSERT_ERROR = '#B3261E';

interface TierRecipe {
  source: 'primaryContainer' | 'surfaceContainerHigh';
  syrup: number;
  rim: number;
  bleed: number;
}

const TIER_RECIPES: Record<GlassTier, TierRecipe> = {
  ambient: { source: 'surfaceContainerHigh', syrup: 0.14, rim: 0.42, bleed: 0.5 },
  panel: { source: 'surfaceContainerHigh', syrup: 0.22, rim: 0.52, bleed: 0.65 },
  card: { source: 'primaryContainer', syrup: 0.26, rim: 0.68, bleed: 1.0 },
  control: { source: 'primaryContainer', syrup: 0.24, rim: 0.78, bleed: 1.1 },
};

function rgbOf(hex: string): [number, number, number] {
  const a = argbFromHex(hex);
  return [redFromArgb(a), greenFromArgb(a), blueFromArgb(a)];
}

function rgba(rgb: [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`;
}

function mixRgb(a: [number, number, number], b: [number, number, number], ratioB: number): [number, number, number] {
  const k = 1 - ratioB;
  return [
    Math.round(a[0] * k + b[0] * ratioB),
    Math.round(a[1] * k + b[1] * ratioB),
    Math.round(a[2] * k + b[2] * ratioB),
  ];
}

function mixHex(over: string, under: string, alpha: number): string {
  const a = rgbOf(over);
  const b = rgbOf(under);
  const ch = (i: number) => Math.round(a[i] * alpha + b[i] * (1 - alpha)).toString(16).padStart(2, '0');
  return `#${ch(0)}${ch(1)}${ch(2)}`;
}

export interface DessertAppearance {
  mode: GlassMaterial;
  tier: GlassTier;
  variant: ThemeVariant;
  dark: boolean;
  flavor: string;
  syrup: string;
  syrupAlpha: number;
  rimShadow: string;
  bleed: string;
  rimAlpha: number;
  tintRGB: [number, number, number];
  rimRGB: [number, number, number];
  refractionScale: number;
  frostScale: number;
  dispersion: number;
  cacheKey: string;
}

const CONTRAST_FLOOR = 4.5;

export function resolveDessertAppearance(
  theme: M3ThemeTokens | undefined,
  mode: GlassMaterial,
  tier: GlassTier,
  options?: Partial<DessertOptions>,
): DessertAppearance | null {
  if (mode !== 'dessert' || !theme) return null;

  const opt = clampDessertOptions(options);
  const flavor = DESSERT_FLAVORS[theme.variant] ?? DESSERT_FLAVORS.tonal_spot;
  const recipe = TIER_RECIPES[tier];
  const dark = theme.isDark;

  const tintRGB = rgbOf(theme[recipe.source]);
  const baseRimRGB = rgbOf(dark ? theme.primary : theme.primaryContainer);
  const tertiaryRGB = rgbOf(dark ? theme.tertiary : theme.tertiaryContainer);
  const rimRGB = flavor.blendTertiary ? mixRgb(baseRimRGB, tertiaryRGB, 0.35) : baseRimRGB;

  const rimStrength = Math.min(1.4, recipe.rim * flavor.rim);
  let syrupAlpha = Math.min(0.68, recipe.syrup * flavor.tint * opt.sweetness * (dark ? 0.92 : 0.88));

  for (let i = 0; i < 6; i++) {
    const composite = mixHex(theme[recipe.source], theme.surface, syrupAlpha);
    if (contrastRatioHex(theme.onSurface, composite) >= CONTRAST_FLOOR) break;
    syrupAlpha = Math.min(0.84, syrupAlpha + 0.06);
  }

  const rimAlpha = Math.min(0.88, rimStrength * 0.56);
  const bleedAlpha = Math.min(0.42, rimStrength * 0.16 * opt.frost);
  const bleedPx = Math.max(2, Math.round(recipe.bleed * 10 * opt.frost));

  const rim = rgba(rimRGB, rimAlpha);
  const bleed = rgba(rimRGB, bleedAlpha);
  const darkEdge = rgba(rgbOf(theme.inverseSurface), dark ? 0.22 : 0.12);

  const rimShadow = [
    `inset 0 0 0 1px ${rim}`,
    `inset 0 ${Math.round(bleedPx / 3)}px ${bleedPx}px ${bleed}`,
    `inset 0 -1px 0 ${darkEdge}`,
  ].join(', ');

  const cacheKey = [
    mode,
    tier,
    theme.variant,
    dark ? 'd' : 'l',
    theme[recipe.source],
    syrupAlpha.toFixed(3),
    rimAlpha.toFixed(3),
    opt.sweetness.toFixed(2),
    opt.thickness.toFixed(2),
    opt.frost.toFixed(2),
    opt.dispersion.toFixed(2),
  ].join('|');

  return {
    mode,
    tier,
    variant: theme.variant,
    dark,
    flavor: flavor.name,
    syrup: rgba(tintRGB, syrupAlpha),
    syrupAlpha,
    rimShadow,
    bleed,
    rimAlpha,
    tintRGB,
    rimRGB,
    refractionScale: opt.thickness,
    frostScale: opt.frost,
    dispersion: opt.dispersion,
    cacheKey,
  };
}
