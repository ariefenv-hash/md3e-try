/**
 * 逐组件液态玻璃规格表（glass-lab 分支）
 * ============================================================================
 * 覆盖 drop-in/components/ 下**全部 26 个文件的全部 26 个可渲染组件导出**。
 * 一条规格 = 一个组件，便于规整化时按表核对、按档位统一调参。
 *
 * 档位只决定几何（bezel / refraction / frost / specular / radius），
 * 不决定颜色：色值一律由运行时 M3 HCT 令牌（--md-*）提供，
 * 保持「HCT 管色 / 玻璃管厚度 / 涟漪管回弹」三层不抢活。
 */
import { GLASS_TIERS, type GlassComponentSpec } from './liquidGlassKernel';

const spec = (name: string, tier: GlassComponentSpec['tier'], over: Partial<GlassComponentSpec> = {}): GlassComponentSpec => ({
  name,
  tier,
  ...GLASS_TIERS[tier],
  ...over,
});

export const GLASS_COMPONENT_SPECS: GlassComponentSpec[] = [
  // —— 背景 / 全站层 ——
  spec('AmbientBackdrop', 'ambient', { frost: 0.54, specular: 0.5 }),
  // —— 小控件 ——
  spec('AospExpressiveSlider', 'control'),
  spec('AospExpressiveSwitch', 'control'),
  spec('AospRippleSurface', 'control', { frost: 0.12, specular: 0.9 }),
  spec('M3LoadingIndicator', 'control', { frost: 0.1, specular: 0.9 }),
  spec('MdcCheckboxAvd', 'control', { frost: 0.14, radius: 4 }),
  // —— 卡片 / 单演示 ——
  spec('CurveAndMathPanel', 'card'),
  spec('LoadingIndicatorDemo', 'card'),
  spec('MaterialButtonGroupDemo', 'card'),
  spec('MaterialShapesGallery', 'card'),
  spec('RowSqueezeGallery', 'card'),
  spec('SourceInspector', 'card'),
  spec('SplitButtonDemo', 'card'),
  spec('SpringLabDemo', 'card'),
  spec('StretchOverscrollDemo', 'card'),
  spec('VariableFontPlayground', 'card'),
  spec('WavyCircularDemo', 'card'),
  spec('WavyProgressDemo', 'card'),
  spec('Cell', 'card', { radius: 16 }),
  // —— 大面板 / 聚合画廊 ——
  spec('ComponentGallery', 'panel'),
  spec('ExpressiveControlsGallery', 'panel'),
  spec('InteractiveLab', 'panel'),
  spec('M3CoreComponentsGallery', 'panel'),
  spec('M3StructuralComponentsGallery', 'panel'),
  spec('OnlineFontLibrary', 'panel'),
  spec('RomAndAospPortSuite', 'panel'),
];

/** 运行时按组件名取规格；未知组件回落到 card 档（不静默放行） */
export function glassSpecFor(name: string): GlassComponentSpec {
  return GLASS_COMPONENT_SPECS.find((s) => s.name === name) ?? spec(name, 'card');
}

export const GLASS_COMPONENT_NAMES: string[] = GLASS_COMPONENT_SPECS.map((s) => s.name);
