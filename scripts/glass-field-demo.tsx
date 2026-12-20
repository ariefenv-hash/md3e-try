/**
 * glass-lab Step 4 · 容器级共享场运行时演示 / 压测入口（分支内独立测试资产，不进 drop-in）
 * ============================================================================
 * 供 scripts/verify-glass-step4.cjs 用真 Chrome + Playwright 驱动：
 *   field   —— 代表性组件置于 GlassFieldScope，验唯一 filterId / 静止零 filter /
 *              组合指纹重绑 / 速度形变 / 双实例并发按压
 *   geom    —— Switch / Slider 在 matte vs dessert 下几何零偏移
 *   stress  —— 26 个 XGlass 同屏挂在同一容器内（滚动 + hover，验 lens ≤3 / filter ≤7）
 *
 * 色值只读来自 buildM3Theme（HCT A 层真值）；甜品玻璃与容器场均为 D 层 Web 光学增强。
 */
import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { buildM3Theme, hexToRgbaWave, type M3ThemeTokens, type ThemeVariant } from '../drop-in/aosp/dynamicColor';
import { DEFAULT_LAB_CONFIG } from '../drop-in/components/InteractiveLab';
import { LiquidGlassScope } from '../drop-in/glass/LiquidGlassScope';
import { GlassFieldScope } from '../drop-in/glass/GlassFieldScope';
import {
  AospExpressiveSliderGlass, AospExpressiveSwitchGlass, CellGlass,
  GLASSIFIED_COMPONENTS, MaterialButtonGroupDemoGlass, SplitButtonDemoGlass,
} from '../drop-in/glass/wrapped';
import { glassDebug, filterDomCount, activeLensCount, bakedMapCount,
  springSlotBusyCount, MAP_CACHE_LIMIT, SPRING_SLOT_CAP } from '../drop-in/glass/liquidGlassKernel';
import { fieldBlendK, fieldFingerprint, fieldGradient, mergedSdf, smin, smoothstep,
  FIELD_MEMBER_CAP } from '../drop-in/glass/containerField';
import type { GlassField, FieldShape } from '../drop-in/glass/liquidGlassKernel';

const SEED = '#6750A4';
type Page = 'field' | 'geom' | 'stress';

function commonProps(theme: M3ThemeTokens, dark: boolean): Record<string, unknown> {
  const wave = hexToRgbaWave(theme.primary, 0.26);
  return {
    theme, config: DEFAULT_LAB_CONFIG, isDark: dark, onConfigChange: () => {}, onTelemetryUpdate: () => {},
    checked: true, onChange: () => {}, ariaLabel: 'field-probe',
    waveColor: wave, sparkleColor: wave, color: wave, sparkleStrength: 0.3,
    accentHex: theme.primary, label: 'probe', value: 40, min: 0, max: 100,
    step: 1, unit: 'dp', title: 'probe', note: 'field', children: 'field probe',
    indicatorSize: 34, containerSize: 48, state: 'checked', boxColor: theme.primary,
    iconColor: theme.onPrimary, outlineColor: theme.onSurfaceVariant,
    telemetry: null, progress: 0.55, indeterminate: false, widthPx: 180,
    variant: 'tonal', icon: '◆', running: true, mode: 'framework',
  };
}

const probe = {
  setSpacing: (_n: number) => {}, setUnion: (_b: boolean) => {},
  setVariant: (_v: ThemeVariant) => {}, setDark: (_b: boolean) => {},
  setMaterial: (_m: 'matte' | 'liquid' | 'dessert') => {}, setPage: (_p: Page) => {},
};
declare global { interface Window { __fieldProbe: typeof probe & { ready: boolean } } }

function App() {
  const [variant, setVariant] = useState<ThemeVariant>('tonal_spot');
  const [dark, setDark] = useState(false);
  const [material, setMaterial] = useState<'matte' | 'liquid' | 'dessert'>('dessert');
  const [spacing, setSpacing] = useState(40);
  const [union, setUnion] = useState(false);
  const [page, setPage] = useState<Page>('field');
  const theme = useMemo(() => buildM3Theme(SEED, variant, dark), [variant, dark]);
  const bag = useMemo(() => commonProps(theme, dark), [theme, dark]);

  useEffect(() => {
    window.__fieldProbe = { setSpacing, setUnion, setVariant, setDark, setMaterial, setPage, ready: true };
  }, []);

  const container = (children: React.ReactNode) => (
    <LiquidGlassScope theme={theme} material={material} backdrop={theme.surfaceContainerLow}>
      <GlassFieldScope spacing={spacing} union={union} appearanceKey={`${variant}|${dark}|${material}`}>
        {children}
      </GlassFieldScope>
    </LiquidGlassScope>
  );

  let body: React.ReactNode;
  if (page === 'geom') {
    body = (
      <div data-probe-page="geom" style={{ display: 'flex', gap: 40, padding: 20 }}>
        <div id="geom-matte">
          <AospExpressiveSwitchGlass {...(bag as never)} glassMaterial="matte" />
          <AospExpressiveSliderGlass {...(bag as never)} glassMaterial="matte" />
        </div>
        <div id="geom-dessert">
          <AospExpressiveSwitchGlass {...(bag as never)} glassMaterial="dessert" />
          <AospExpressiveSliderGlass {...(bag as never)} glassMaterial="dessert" />
        </div>
      </div>
    );
  } else if (page === 'stress') {
    body = (
      <div data-probe-page="stress" id="field-stress" style={{ padding: 16, height: 520, overflowY: 'auto' }}>
        {GLASSIFIED_COMPONENTS.map((C, i) => (
          <div key={i} data-field-item={i} style={{ marginBottom: 12 }}>
            <C {...(bag as never)} />
          </div>
        ))}
      </div>
    );
  } else {
    body = (
      <div data-probe-page="field" id="field-main" style={{ padding: 20, display: 'flex', flexWrap: 'wrap', gap: 24 }}>
        <div data-field-item="switch"><AospExpressiveSwitchGlass {...(bag as never)} /></div>
        <div data-field-item="slider"><AospExpressiveSliderGlass {...(bag as never)} /></div>
        <div data-field-item="btn"><MaterialButtonGroupDemoGlass {...(bag as never)} /></div>
        <div data-field-item="split"><SplitButtonDemoGlass {...(bag as never)} /></div>
        <div data-field-item="cell"><CellGlass {...(bag as never)} /></div>
      </div>
    );
  }

  return (
    <>
      <style>{`
        #field-main > [data-field-item] > [data-md3e-glass] {
          width: 240px !important; height: 120px !important; overflow: hidden !important;
        }
        #field-stress > [data-field-item] > [data-md3e-glass] {
          width: 320px !important; height: 130px !important; overflow: hidden !important;
        }
      `}</style>
      <div data-field-state={`${variant}|${dark}|${material}|${spacing}|${union}|${page}`} />
      {container(body)}
    </>
  );
}

(window as unknown as { __fieldStats: () => unknown }).__fieldStats = () => ({
  debug: glassDebug(), filterDom: filterDomCount(), lenses: activeLensCount(),
  maps: bakedMapCount(), mapLimit: MAP_CACHE_LIMIT, busy: springSlotBusyCount(),
  slotCap: SPRING_SLOT_CAP, memberCap: FIELD_MEMBER_CAP,
});
Object.assign(window, { __fieldMath: { smin, mergedSdf, fieldGradient, fieldFingerprint,
  fieldBlendK, smoothstep } });

createRoot(document.getElementById('root')!).render(<App />);
