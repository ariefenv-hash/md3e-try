/**
 * glass-lab Step 2 · 运行时演示 / 压测入口（分支内独立测试资产，不进 drop-in）
 * ============================================================================
 * 供 scripts/verify-glass-runtime.cjs 用真 Chrome + Playwright 驱动：
 *   solo   —— 逐一挂载 26 个 XGlass（matte / liquid / dessert 三态 + glassOff 对照）
 *   geom   —— Switch / Slider 在 matte vs dessert 下的几何零偏移对照
 *   stress —— 48 块长列表（dessert，混用 4 档几何），对标 LiquiKit GLASS.md 基准口径
 *   variant/dark —— 10 个 ThemeVariant × 明暗共 20 次切换，验 LRU 缓存上限
 *
 * 色值只读来自 buildM3Theme（HCT A 层真值）；甜品玻璃为 D 层 Web 光学材质增强。
 * 零 npm 运行时依赖（React 为 drop-in 既有宿主依赖）、零 @/ 别名、零降采样、零渐变。
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { buildM3Theme, hexToRgbaWave, type M3ThemeTokens, type ThemeVariant } from '../drop-in/aosp/dynamicColor';
import { AmbientBackdrop } from '../drop-in/components/AmbientBackdrop';
import { DEFAULT_LAB_CONFIG } from '../drop-in/components/InteractiveLab';
import { LiquidGlassScope } from '../drop-in/glass/LiquidGlassScope';
import {
  AospExpressiveSliderGlass,
  AospExpressiveSwitchGlass,
  CellGlass,
  GLASSIFIED_COMPONENTS,
} from '../drop-in/glass/wrapped';
import { GLASS_COMPONENT_SPECS, glassSpecFor } from '../drop-in/glass/componentSpecs';
import {
  GLASS_TIERS,
  MAP_CACHE_LIMIT,
  SPRING_SLOT_CAP,
  getBakeTimings,
  activeLensCount,
  glassDebug,
  getGlassPerfPolicy,
} from '../drop-in/glass/liquidGlassKernel';
import { DESSERT_FLAVORS, type GlassMaterial } from '../drop-in/glass/dessertTheme';

const SEED = '#6750A4';
const VARIANTS: ThemeVariant[] = [
  'tonal_spot', 'spritz', 'vibrant', 'expressive', 'monochromatic',
  'rainbow', 'fidelity', 'content', 'fruit_salad', 'cmf',
];

type PageMode = 'solo' | 'geom' | 'stress' | 'all26' | 'concurrency' | 'fallback';

function commonProps(theme: M3ThemeTokens, dark: boolean): Record<string, unknown> {
  const wave = hexToRgbaWave(theme.primary, 0.26);
  return {
    theme, config: DEFAULT_LAB_CONFIG, isDark: dark,
    onConfigChange: () => {}, onTelemetryUpdate: () => {},
    checked: true, onChange: () => {}, ariaLabel: 'glass-probe',
    mode: 'framework', waveColor: wave, sparkleColor: wave, color: wave,
    sparkleStrength: 0.3, distortionStrength: 1, systemUiShape: 'circle',
    speedMultiplier: 1, densityScale: 2.1, accentHex: theme.primary,
    label: 'probe', value: 40, min: 0, max: 100, step: 1, unit: 'dp',
    title: 'probe', note: 'glass', children: 'glass probe content',
    indicatorSize: 34, containerSize: 48,
    state: 'checked', boxColor: theme.primary, iconColor: theme.onPrimary,
    outlineColor: theme.onSurfaceVariant,
    telemetry: null, progress: 0.55, indeterminate: false, widthPx: 180,
    variant: 'tonal', icon: '◆', running: true,
  };
}

const probe = {
  setVariant: (_v: ThemeVariant) => {},
  setDark: (_b: boolean) => {},
  setMaterial: (_m: GlassMaterial) => {},
  setPage: (_p: PageMode) => {},
  setSolo: (_i: number) => {},
  setGlassOff: (_b: boolean) => {},
  setWallpaper: (_i: number) => {},
};
declare global { interface Window { __glassProbe: typeof probe & { ready: boolean } } }

function App() {
  const [variant, setVariant] = useState<ThemeVariant>('tonal_spot');
  const [dark, setDark] = useState(false);
  const [material, setMaterial] = useState<GlassMaterial>('dessert');
  const [page, setPage] = useState<PageMode>('solo');
  const [solo, setSolo] = useState(0);
  const [glassOff, setGlassOff] = useState(false);
  const [wallpaper, setWallpaper] = useState(0);

  const theme = useMemo(() => buildM3Theme(SEED, variant, dark), [variant, dark]);
  const bag = useMemo(() => commonProps(theme, dark), [theme, dark]);

  useEffect(() => {
    window.__glassProbe = {
      setVariant, setDark, setMaterial, setPage, setSolo, setGlassOff, setWallpaper, ready: true,
    };
  }, []);

  const wallpapers = [theme.surfaceContainerLow, theme.primaryContainer, theme.tertiaryContainer];
  const scope = (
    <LiquidGlassScope theme={theme} material={material} backdrop={wallpapers[wallpaper % 3]}
      forceBackdropFallback={page === 'fallback'} noBackdrop={page === 'fallback'}>
      {page === 'solo' && (() => {
        const C = GLASSIFIED_COMPONENTS[solo];
        return (
          <div data-probe-page="solo" style={{ padding: 20, height: 220, overflow: "hidden" }}>
            <div data-probe-label={GLASSIFIED_COMPONENTS[solo].displayName} style={{ fontSize: 12, marginBottom: 8 }}>
              {GLASSIFIED_COMPONENTS[solo].displayName} / {glassSpecFor(GLASSIFIED_COMPONENTS[solo].displayName?.replace(/^LiquidGlass\(|\)$/g, '') ?? '').tier}
            </div>
            <C {...(bag as never)} glassOff={glassOff} />
          </div>
        );
      })()}
      {page === 'geom' && (
        <div data-probe-page="geom" style={{ padding: 20, display: 'flex', gap: 40 }}>
          <div id="geom-matte">
            <div style={{ fontSize: 12 }}>matte</div>
            <AospExpressiveSwitchGlass {...(bag as never)} glassMaterial="matte" />
            <AospExpressiveSliderGlass {...(bag as never)} glassMaterial="matte" />
          </div>
          <div id="geom-dessert">
            <div style={{ fontSize: 12 }}>dessert</div>
            <AospExpressiveSwitchGlass {...(bag as never)} glassMaterial="dessert" />
            <AospExpressiveSliderGlass {...(bag as never)} glassMaterial="dessert" />
          </div>
        </div>
      )}
      {page === 'stress' && (
        <div data-probe-page="stress" id="stress-list" style={{ padding: 20 }}>
          {Array.from({ length: 48 }, (_, i) => {
            // 4 档几何 × 轻量组件，重复 12 轮凑 48 块（贴合 LiquiKit 48 panes 同规格基准）
            const tiers = ['control', 'card', 'panel', 'ambient'];
            const tier = tiers[i % 4];
            const reps = [AospExpressiveSwitchGlass, CellGlass, AospExpressiveSliderGlass, CellGlass];
            const C = reps[i % 4];
            return (
              <div key={i} data-probe-item={i} data-probe-tier={tier}
                   style={{ height: 96, overflow: 'hidden', marginBottom: 12 }}>
                <C {...(bag as never)} glassOff={glassOff}
                   glassSpec={{ ...GLASS_TIERS[tier], tier }} />
              </div>
            );
          })}
        </div>
      )}
      {page === 'all26' && (
        <div data-probe-page="all26" id="all26-list" style={{ padding: 20 }}>
          {/* AmbientBackdrop 壁纸：真实组件，铺底纯色 surface（零渐变、零外链资产） */}
          <div data-probe-wallpaper="ambient" style={{ position: 'relative', height: 40 }}>
            <AmbientBackdrop {...(bag as never)} />
          </div>
          {GLASSIFIED_COMPONENTS.map((C, i) => (
            // 固定尺寸窗口：同档位同外观同尺寸 → 4 棵静态共享树（+ 3 弹簧槽位 <= 7）
            <div key={i} data-probe-item={i} data-probe-name={C.displayName}
                 style={{ width: 320, height: 150, overflow: 'hidden', marginBottom: 12 }}>
              <C {...(bag as never)} glassOff={glassOff}
                 glassSpec={{ ...GLASS_TIERS[glassSpecFor(C.displayName?.replace(/^LiquidGlass\(|\)$/g, '') ?? '').tier] }} />
            </div>
          ))}
        </div>
      )}
      {page === 'concurrency' && (
        <div data-probe-page="concurrency" style={{ padding: 20, display: 'flex', gap: 24 }}>
          {['a', 'b', 'c'].map((k, i) => {
            const C = [AospExpressiveSwitchGlass, AospExpressiveSliderGlass, AospExpressiveSwitchGlass][i];
            return (
              <div key={k} id={`conc-${k}`} data-probe-conc={k}
                   style={{ width: 240, height: 150, overflow: 'hidden' }}>
                <C {...(bag as never)} glassSpec={{ ...GLASS_TIERS.control }} />
              </div>
            );
          })}
        </div>
      )}
      {page === 'fallback' && (
        <div data-probe-page="fallback" style={{ padding: 20 }}>
          <div style={{ width: 320, height: 150, overflow: 'hidden' }}>
            <AospExpressiveSwitchGlass {...(bag as never)} />
          </div>
        </div>
      )}
    </LiquidGlassScope>
  );

  return (
    <>
      {/* 压测页固定宿主盒尺寸：使同档位同外观共享 4 棵静态树（位图仍全分辨率） */}
      <style>{`
        #all26-list > [data-probe-item] > [data-md3e-glass] {
          width: 320px !important; height: 150px !important; overflow: hidden !important;
        }
        [data-probe-conc] > [data-md3e-glass] {
          width: 240px !important; height: 150px !important; overflow: hidden !important;
        }
      `}</style>
      <div data-probe-state={`${variant}|${dark ? 'd' : 'l'}|${material}|${page}|${solo}|${glassOff ? 'off' : 'on'}|${wallpaper}`} />
      <div id="probe-stats" />
      {scope}
    </>
  );
}

// 只读统计挂到 window，供 Playwright 无需 import 即可取数
Object.assign(probe, {
  stats: () => ({
    debug: glassDebug(), lenses: activeLensCount(), policy: getGlassPerfPolicy(),
    mapCacheLimit: MAP_CACHE_LIMIT, flavors: Object.keys(DESSERT_FLAVORS).length,
    variants: VARIANTS.length, count: GLASSIFIED_COMPONENTS.length,
  }),
});
(window as unknown as { __glassStats: () => unknown }).__glassStats = () => ({
  debug: glassDebug(), lenses: activeLensCount(), policy: getGlassPerfPolicy(),
  mapCacheLimit: MAP_CACHE_LIMIT, variants: VARIANTS.length, count: GLASSIFIED_COMPONENTS.length,
  springSlotCap: SPRING_SLOT_CAP, bakeMs: getBakeTimings(),
});

createRoot(document.getElementById('root')!).render(<App />);
