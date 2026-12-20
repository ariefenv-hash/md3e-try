/**
 * 逐组件液态玻璃化导出（自动生成，勿手改顺序）
 * ============================================================================
 * 实验田 drop-in/components 下 26 个文件的全部 26 个可渲染组件导出，
 * 每个都由 withLiquidGlass 并列包装；原组件与真源取值零改动。
 * 规整化时按 GLASS_COMPONENT_SPECS 与本表一一对应核对。
 */
import { AmbientBackdrop } from '../components/AmbientBackdrop';
import { AospExpressiveSlider } from '../components/AospExpressiveSlider';
import { AospExpressiveSwitch } from '../components/AospExpressiveSwitch';
import { AospRippleSurface } from '../components/AospRippleSurface';
import { ComponentGallery } from '../components/ComponentGallery';
import { CurveAndMathPanel } from '../components/CurveAndMathPanel';
import { ExpressiveControlsGallery } from '../components/ExpressiveControlsGallery';
import { InteractiveLab } from '../components/InteractiveLab';
import { LoadingIndicatorDemo } from '../components/LoadingIndicatorDemo';
import { M3CoreComponentsGallery } from '../components/M3CoreComponentsGallery';
import { M3LoadingIndicator } from '../components/M3LoadingIndicator';
import { M3StructuralComponentsGallery } from '../components/M3StructuralComponentsGallery';
import { MaterialButtonGroupDemo } from '../components/MaterialButtonGroupDemo';
import { MaterialShapesGallery } from '../components/MaterialShapesGallery';
import { MdcCheckboxAvd } from '../components/MdcCheckboxAvd';
import { OnlineFontLibrary } from '../components/OnlineFontLibrary';
import { RomAndAospPortSuite } from '../components/RomAndAospPortSuite';
import { RowSqueezeGallery } from '../components/RowSqueezeGallery';
import { SourceInspector } from '../components/SourceInspector';
import { SplitButtonDemo } from '../components/SplitButtonDemo';
import { SpringLabDemo } from '../components/SpringLabDemo';
import { StretchOverscrollDemo } from '../components/StretchOverscrollDemo';
import { VariableFontPlayground } from '../components/VariableFontPlayground';
import { WavyCircularDemo } from '../components/WavyCircularProgressDemo';
import { WavyProgressDemo } from '../components/WavyLinearProgressDemo';
import { Cell } from '../components/m3GalleryShared';
import { glassSpecFor } from './componentSpecs';
import { withLiquidGlass } from './withLiquidGlass';

export const AmbientBackdropGlass = withLiquidGlass(AmbientBackdrop, glassSpecFor('AmbientBackdrop'));
export const AospExpressiveSliderGlass = withLiquidGlass(AospExpressiveSlider, glassSpecFor('AospExpressiveSlider'));
export const AospExpressiveSwitchGlass = withLiquidGlass(AospExpressiveSwitch, glassSpecFor('AospExpressiveSwitch'));
export const AospRippleSurfaceGlass = withLiquidGlass(AospRippleSurface, glassSpecFor('AospRippleSurface'));
export const ComponentGalleryGlass = withLiquidGlass(ComponentGallery, glassSpecFor('ComponentGallery'));
export const CurveAndMathPanelGlass = withLiquidGlass(CurveAndMathPanel, glassSpecFor('CurveAndMathPanel'));
export const ExpressiveControlsGalleryGlass = withLiquidGlass(ExpressiveControlsGallery, glassSpecFor('ExpressiveControlsGallery'));
export const InteractiveLabGlass = withLiquidGlass(InteractiveLab, glassSpecFor('InteractiveLab'));
export const LoadingIndicatorDemoGlass = withLiquidGlass(LoadingIndicatorDemo, glassSpecFor('LoadingIndicatorDemo'));
export const M3CoreComponentsGalleryGlass = withLiquidGlass(M3CoreComponentsGallery, glassSpecFor('M3CoreComponentsGallery'));
export const M3LoadingIndicatorGlass = withLiquidGlass(M3LoadingIndicator, glassSpecFor('M3LoadingIndicator'));
export const M3StructuralComponentsGalleryGlass = withLiquidGlass(M3StructuralComponentsGallery, glassSpecFor('M3StructuralComponentsGallery'));
export const MaterialButtonGroupDemoGlass = withLiquidGlass(MaterialButtonGroupDemo, glassSpecFor('MaterialButtonGroupDemo'));
export const MaterialShapesGalleryGlass = withLiquidGlass(MaterialShapesGallery, glassSpecFor('MaterialShapesGallery'));
export const MdcCheckboxAvdGlass = withLiquidGlass(MdcCheckboxAvd, glassSpecFor('MdcCheckboxAvd'));
export const OnlineFontLibraryGlass = withLiquidGlass(OnlineFontLibrary, glassSpecFor('OnlineFontLibrary'));
export const RomAndAospPortSuiteGlass = withLiquidGlass(RomAndAospPortSuite, glassSpecFor('RomAndAospPortSuite'));
export const RowSqueezeGalleryGlass = withLiquidGlass(RowSqueezeGallery, glassSpecFor('RowSqueezeGallery'));
export const SourceInspectorGlass = withLiquidGlass(SourceInspector, glassSpecFor('SourceInspector'));
export const SplitButtonDemoGlass = withLiquidGlass(SplitButtonDemo, glassSpecFor('SplitButtonDemo'));
export const SpringLabDemoGlass = withLiquidGlass(SpringLabDemo, glassSpecFor('SpringLabDemo'));
export const StretchOverscrollDemoGlass = withLiquidGlass(StretchOverscrollDemo, glassSpecFor('StretchOverscrollDemo'));
export const VariableFontPlaygroundGlass = withLiquidGlass(VariableFontPlayground, glassSpecFor('VariableFontPlayground'));
export const WavyCircularDemoGlass = withLiquidGlass(WavyCircularDemo, glassSpecFor('WavyCircularDemo'));
export const WavyProgressDemoGlass = withLiquidGlass(WavyProgressDemo, glassSpecFor('WavyProgressDemo'));
export const CellGlass = withLiquidGlass(Cell, glassSpecFor('Cell'));

export const GLASSIFIED_COMPONENTS = [AmbientBackdropGlass, AospExpressiveSliderGlass, AospExpressiveSwitchGlass, AospRippleSurfaceGlass, ComponentGalleryGlass, CurveAndMathPanelGlass, ExpressiveControlsGalleryGlass, InteractiveLabGlass, LoadingIndicatorDemoGlass, M3CoreComponentsGalleryGlass, M3LoadingIndicatorGlass, M3StructuralComponentsGalleryGlass, MaterialButtonGroupDemoGlass, MaterialShapesGalleryGlass, MdcCheckboxAvdGlass, OnlineFontLibraryGlass, RomAndAospPortSuiteGlass, RowSqueezeGalleryGlass, SourceInspectorGlass, SplitButtonDemoGlass, SpringLabDemoGlass, StretchOverscrollDemoGlass, VariableFontPlaygroundGlass, WavyCircularDemoGlass, WavyProgressDemoGlass, CellGlass];
