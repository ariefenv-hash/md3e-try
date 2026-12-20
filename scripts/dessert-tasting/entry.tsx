/**
 * 甜品玻璃「可视化试吃台」（scripts/ 内独立测试资产，不污染 drop-in/）
 * ============================================================================
 * 支持 Vite dev / build 本地打开亲手把玩：
 *   npx vite --config scripts/dessert-tasting/vite.config.ts
 * 顶栏：三态 / 明暗 / 10 口味（cmf 标明仅 palette）/ 甜度·厚度·霜度 / 壁纸预设
 * 主区：Switch · Slider · MaterialButtonGroup · SplitButton · Floating Bar / Card 对照
 *
 * 色值只读派生自 buildM3Theme（HCT A 层真值）；甜品玻璃为 D 层 Web 光学材质增强。
 * 零渐变（壁纸与糖浆底均为纯色/半透明 rgba 或 color-mix 派生）、零降采样、零 npm 运行时依赖。
 */
import React, { useEffect, useMemo, useState } from 'react';
import { buildM3Theme, hexToRgbaWave, type M3ThemeTokens, type ThemeVariant } from '../../drop-in/aosp/dynamicColor';
import { DEFAULT_LAB_CONFIG } from '../../drop-in/components/InteractiveLab';
import { LiquidGlassScope } from '../../drop-in/glass/LiquidGlassScope';
import {
  AospExpressiveSliderGlass,
  AospExpressiveSwitchGlass,
  CellGlass,
  MaterialButtonGroupDemoGlass,
  SplitButtonDemoGlass,
} from '../../drop-in/glass/wrapped';
import { DESSERT_FLAVORS, DESSERT_RANGES, resolveDessertAppearance,
  type DessertOptions, type GlassMaterial } from '../../drop-in/glass/dessertTheme';

const SEED = '#6750A4';
const VARIANTS: ThemeVariant[] = [
  'tonal_spot', 'spritz', 'vibrant', 'expressive', 'monochromatic',
  'rainbow', 'fidelity', 'content', 'fruit_salad', 'cmf',
];
const MODES: GlassMaterial[] = ['matte', 'liquid', 'dessert'];
/** 壁纸预设：HCT 令牌纯色底（对应 AmbientBackdrop 三预设语义，不引入图片资产/渐变） */
const WALLPAPERS = [
  { id: 'botanical', label: 'Pixel Botanical', key: 'surfaceContainerLow' },
  { id: 'mineral', label: 'Mineral Terracotta', key: 'secondaryContainer' },
  { id: 'indigo', label: 'Indigo Prism', key: 'primaryContainer' },
] as const;

type WallpaperKey = typeof WALLPAPERS[number]['key'];

interface TastingState {
  material: GlassMaterial;
  dark: boolean;
  variant: ThemeVariant;
  wallpaper: number;
  sweetness: number;
  thickness: number;
  frost: number;
}

const DEFAULT_TASTING: TastingState = {
  material: 'dessert', dark: false, variant: 'tonal_spot', wallpaper: 0,
  sweetness: 1, thickness: 1, frost: 1,
};

const api = {
  setMaterial: (_m: GlassMaterial) => {},
  setDark: (_b: boolean) => {},
  setVariant: (_v: ThemeVariant) => {},
  setWallpaper: (_i: number) => {},
  setDessert: (_o: Partial<DessertOptions>) => {},
  press: (_sel: string) => {},
  release: (_sel: string) => {},
};
declare global { interface Window { __tasting: typeof api & { ready: boolean; state: () => TastingState } } }

function props(theme: M3ThemeTokens, dark: boolean) {
  const wave = hexToRgbaWave(theme.primary, 0.26);
  return {
    theme, config: DEFAULT_LAB_CONFIG, isDark: dark,
    onConfigChange: () => {}, onTelemetryUpdate: () => {},
    checked: true, onChange: () => {}, ariaLabel: '试吃台探针',
    mode: 'framework', waveColor: wave, sparkleColor: wave, color: wave,
    sparkleStrength: 0.3, distortionStrength: 1, systemUiShape: 'circle',
    speedMultiplier: 1, densityScale: 2.1, accentHex: theme.primary,
    label: '甜度', value: 62, min: 0, max: 100, step: 1, unit: 'dp', compact: true,
    title: '试吃台', note: 'dessert glass', children: '糖浆果冻',
    telemetry: null, progress: 0.6, indeterminate: false, widthPx: 180,
    variant: 'tonal', icon: '◆', running: true,
    state: 'checked', boxColor: theme.primary, iconColor: theme.onPrimary,
    outlineColor: theme.onSurfaceVariant, indicatorSize: 34, containerSize: 48,
  };
}

/** 试吃台主体：既供本地 Vite dev/build 独立挂载，也供 glass-pages 原版布局壳复用 */
export function TastingApp() {
  const [st, setSt] = useState<TastingState>(DEFAULT_TASTING);
  const theme = useMemo(() => buildM3Theme(SEED, st.variant, st.dark), [st.variant, st.dark]);
  const bag = useMemo(() => props(theme, st.dark), [theme, st.dark]);
  const wall = WALLPAPERS[st.wallpaper % WALLPAPERS.length];
  const wallColor = theme[wall.key as WallpaperKey];
  const dessert: Partial<DessertOptions> = {
    sweetness: st.sweetness, thickness: st.thickness, frost: st.frost,
  };
  const flavor = DESSERT_FLAVORS[st.variant];
  const [openMenu, setOpenMenu] = useState<'variant' | 'wallpaper' | null>(null);
  // 调试条一律用 HCT 外观派生的组件填充样式（syrup / 容器令牌），不落浏览器默认控件外观
  const appearance = resolveDessertAppearance(theme, st.material, 'control', dessert);
  const fill = appearance?.syrup ?? theme.surfaceContainerHigh;
  const chip = (active = false): React.CSSProperties => ({
    appearance: 'none', WebkitAppearance: 'none', fontFamily: 'inherit',
    backgroundColor: active ? theme.primaryContainer : fill,
    color: active ? theme.onPrimaryContainer : theme.onSurface,
    border: `1px solid ${theme.outline}`, borderRadius: 12,
    padding: '4px 10px', fontSize: 12, cursor: 'pointer',
  });
  const menuBox = (open: boolean): React.CSSProperties => ({
    position: 'absolute', top: '100%', left: 0, zIndex: 20, marginTop: 4,
    minWidth: 200, maxHeight: 264, overflowY: 'auto', padding: 4,
    backgroundColor: fill, border: `1px solid ${theme.outline}`, borderRadius: 12,
    boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
    visibility: open ? 'visible' : 'hidden',
  });
  const optionStyle = (active: boolean): React.CSSProperties => ({
    ...chip(active), border: 'none', display: 'block', width: '100%', textAlign: 'left',
  });

  useEffect(() => {
    window.__tasting = {
      setMaterial: (material) => setSt((s) => ({ ...s, material })),
      setDark: (dark) => setSt((s) => ({ ...s, dark })),
      setVariant: (variant) => setSt((s) => ({ ...s, variant })),
      setWallpaper: (wallpaper) => setSt((s) => ({ ...s, wallpaper })),
      setDessert: (o) => setSt((s) => ({ ...s,
        sweetness: o.sweetness ?? s.sweetness, thickness: o.thickness ?? s.thickness, frost: o.frost ?? s.frost })),
      press: (sel) => document.querySelector(sel)?.dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 7 })),
      release: (sel) => {
        const el = document.querySelector(sel);
        el?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', pointerId: 7 }));
        el?.dispatchEvent(new PointerEvent('pointerleave', { bubbles: true, pointerType: 'touch', pointerId: 7 }));
      },
      ready: true, state: () => st,
    };
  }, [st]);

  const bar = (
    <div data-tasting-bar style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '10px 12px' }}>
      <span style={{ fontSize: 13, color: theme.onSurface }}>调试条 · {MODES.map((m) => (
        <button key={m} type="button" data-tasting-mode={m}
          onClick={() => setSt((s) => ({ ...s, material: m }))}
          style={{ ...chip(st.material === m), marginLeft: 6 }}>{m}</button>
      ))}</span>
      <button type="button" data-tasting-dark onClick={() => setSt((s) => ({ ...s, dark: !s.dark }))}
        style={chip()}>{st.dark ? 'Dark' : 'Light'}</button>

      {/* 10 口味：组件化填充下拉（零原生下拉控件，零默认箭头/白底） */}
      <div data-tasting-variant style={{ position: 'relative' }}>
        <button type="button" style={chip()} aria-haspopup="listbox"
          onClick={() => setOpenMenu((o) => o === 'variant' ? null : 'variant')}>
          {flavor.name}{flavor.paletteOnly ? '（仅 palette）' : ''} ▾
        </button>
        <div role="listbox" aria-label="HCT 口味" style={menuBox(openMenu === 'variant')}>
          {VARIANTS.map((v) => (
            <button key={v} type="button" role="option" aria-selected={st.variant === v}
              data-tasting-option={v} style={optionStyle(st.variant === v)}
              onClick={() => { setSt((s) => ({ ...s, variant: v })); setOpenMenu(null); }}>
              {DESSERT_FLAVORS[v].name}{DESSERT_FLAVORS[v].paletteOnly ? '（仅 palette）' : ''}
            </button>
          ))}
        </div>
      </div>

      {/* 壁纸预设：同一套组件填充下拉 */}
      <div data-tasting-wallpaper style={{ position: 'relative' }}>
        <button type="button" style={chip()} aria-haspopup="listbox"
          onClick={() => setOpenMenu((o) => o === 'wallpaper' ? null : 'wallpaper')}>
          {wall.label} ▾
        </button>
        <div role="listbox" aria-label="壁纸预设" style={menuBox(openMenu === 'wallpaper')}>
          {WALLPAPERS.map((w, i) => (
            <button key={w.id} type="button" role="option" aria-selected={st.wallpaper === i}
              data-tasting-option={w.id} style={optionStyle(st.wallpaper === i)}
              onClick={() => { setSt((s) => ({ ...s, wallpaper: i })); setOpenMenu(null); }}>
              {w.label}
            </button>
          ))}
        </div>
      </div>

      {/* 三实时滑块：一律由 AospExpressiveSliderGlass 组件自绘 + 玻璃填充，零原生 range */}
      {(['sweetness', 'thickness', 'frost'] as const).map((k) => (
        <div key={k} data-tasting-slider={k} style={{ width: 168, display: 'grid', gridTemplateColumns: '168px' }}>
          <AospExpressiveSliderGlass {...(bag as never)}
            theme={theme} accentHex={theme.primary} label={k}
            value={st[k]} min={DESSERT_RANGES[k][0]} max={DESSERT_RANGES[k][1]} step={0.05}
            unit="" size="xs" compact
            onChange={(v: number) => setSt((s) => ({ ...s, [k]: v }))} />
        </div>
      ))}
      <span data-tasting-state={`${st.material}|${st.dark ? 'd' : 'l'}|${st.variant}|${st.wallpaper}|${st.sweetness}|${st.thickness}|${st.frost}`}
        style={{ fontSize: 11, color: theme.onSurfaceVariant }}>
        {flavor.name} · {flavor.note}{flavor.paletteOnly ? ' · 未接 2026 角色 tone 映射' : ''}
      </span>
    </div>
  );

  return (
    <LiquidGlassScope theme={theme} material={st.material} dessert={dessert} backdrop={wallColor}>
      <div data-tasting-root="true" style={{ minHeight: '100vh', padding: 16, color: theme.onSurface,
                                             fontFamily: 'system-ui, sans-serif' }}>
        {bar}
        <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', marginTop: 18 }}>
          <section id="tasting-controls" aria-label="小控件试吃" style={{ width: 420 }}>
            <h3 style={{ fontSize: 14, fontWeight: 600 }}>L2 果冻交互主角 · Switch / Slider</h3>
            <div style={{ margin: '12px 0' }}><AospExpressiveSwitchGlass {...(bag as never)} /></div>
            <div style={{ margin: '12px 0' }}><AospExpressiveSliderGlass {...(bag as never)} /></div>
          </section>
          <section id="tasting-groups" aria-label="按钮组试吃" style={{ width: 420 }}>
            <h3 style={{ fontSize: 14, fontWeight: 600 }}>按钮组 / 分体按钮</h3>
            <div style={{ margin: '12px 0' }}><MaterialButtonGroupDemoGlass {...(bag as never)} /></div>
            <div style={{ margin: '12px 0' }}><SplitButtonDemoGlass {...(bag as never)} /></div>
          </section>
          <section id="tasting-cards" aria-label="Floating Bar 与 Card 对照" style={{ width: 420 }}>
            <h3 style={{ fontSize: 14, fontWeight: 600 }}>Floating Bar / Card 对照</h3>
            <div id="tasting-floating" style={{ position: 'relative', height: 110 }}>
              <CellGlass {...(bag as never)} title="Floating Bar" note="悬浮胶囊" glassSpec={{ radius: 999 }}>
                <span style={{ fontSize: 13 }}>◈ 星河求索 · 慢旅</span>
              </CellGlass>
            </div>
            <div id="tasting-card">
              <CellGlass {...(bag as never)} title="Card" note="折射卡面" glassSpec={{ radius: 28 }}>
                <span style={{ fontSize: 13 }}>清霜满船弦，一粒一重天。</span>
              </CellGlass>
            </div>
          </section>
        </div>
      </div>
    </LiquidGlassScope>
  );
}

