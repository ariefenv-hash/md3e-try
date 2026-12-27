import { GLASS_TIERS, type GlassComponentSpec } from './liquidGlassKernel';
import type { GlassTier } from './dessertTheme';

const spec = (
  name: string,
  tier: GlassTier,
  over: Partial<GlassComponentSpec> = {},
): GlassComponentSpec => ({
  name,
  tier,
  ...GLASS_TIERS[tier],
  ...over,
});

export const GLASS_COMPONENT_SPECS: GlassComponentSpec[] = [
  spec('AmbientBackdrop', 'ambient', { frost: 0.42 }),
  spec('AospExpressiveSlider', 'control', { radius: 16, bezel: 10, refraction: 14 }),
  spec('AospExpressiveSwitch', 'control', { radius: 999, bezel: 10, refraction: 16 }),
  spec('AospRippleSurface', 'control', { frost: 0.12 }),
  spec('M3LoadingIndicator', 'control', { frost: 0.1 }),
  spec('MdcCheckboxAvd', 'control', { frost: 0.14, radius: 6 }),
  spec('CurveAndMathPanel', 'card'),
  spec('LoadingIndicatorDemo', 'card'),
  spec('MaterialButtonGroupDemo', 'card', { radius: 24 }),
  spec('MaterialShapesGallery', 'card'),
  spec('RowSqueezeGallery', 'card'),
  spec('SourceInspector', 'card'),
  spec('SplitButtonDemo', 'card', { radius: 24 }),
  spec('SpringLabDemo', 'card'),
  spec('StretchOverscrollDemo', 'card'),
  spec('VariableFontPlayground', 'card'),
  spec('WavyCircularDemo', 'card'),
  spec('WavyPlaybackBar', 'control', { radius: 999, bezel: 10, refraction: 16 }),
  spec('WavyProgressDemo', 'card'),
  spec('Cell', 'card', { radius: 20 }),
  spec('ComponentGallery', 'panel'),
  spec('ExpressiveControlsGallery', 'panel'),
  spec('InteractiveLab', 'panel'),
  spec('M3CoreComponentsGallery', 'panel'),
  spec('M3StructuralComponentsGallery', 'panel'),
  spec('OnlineFontLibrary', 'panel'),
  spec('RomAndAospPortSuite', 'panel'),
];

export function glassSpecFor(name: string): GlassComponentSpec {
  return GLASS_COMPONENT_SPECS.find((s) => s.name === name) ?? spec(name, 'card');
}

export const GLASS_COMPONENT_NAMES: string[] = GLASS_COMPONENT_SPECS.map((s) => s.name);
