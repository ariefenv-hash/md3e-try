"use client";
/**
 * MD3e × Liquid Glass Lab —— 统一视觉语言与真实折射应用主入口
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { hexWithAlpha, type ThemeVariant } from './aosp/dynamicColor';
import { useGlobalStretchOverscroll } from './aosp/globalStretch';
import {
  DESSERT_DEFAULTS,
  DESSERT_DEMO_VARIANT,
  DESSERT_FLAVORS,
  type DessertOptions,
  type GlassMaterial,
} from './glass/dessertTheme';
import { GlassSurface } from './glass/GlassSurface';
import { resolveGlassControlStyle } from './glass/glassControlStyles';
import type { GlassProfile } from './glass/liquidGlassKernel';
import { LiquidGlassScope } from './glass/LiquidGlassScope';
import { playViewEnterTransition } from './glass/motionTransitions';
import { OPTICAL_MEDIA, type OpticalMediumId } from './glass/opticalMedia';
import { Moon, Sun } from './icons';
import { withBasePath } from './lib/publicPath';
import { AmbientBackdrop, WALLPAPER_PRESETS } from './components/AmbientBackdrop';
import { ComponentGallery } from './components/ComponentGallery';
import { CurveAndMathPanel } from './components/CurveAndMathPanel';
import { ExpressiveAdvancedSliders } from './components/ExpressiveAdvancedSliders';
import { ExpressiveControlsGallery } from './components/ExpressiveControlsGallery';
import {
  DEFAULT_LAB_CONFIG,
  InteractiveLab,
  resolveTheme,
  type LabConfigState,
} from './components/InteractiveLab';
import { LoadingIndicatorDemo } from './components/LoadingIndicatorDemo';
import { M3CoreComponentsGallery } from './components/M3CoreComponentsGallery';
import { M3StructuralComponentsGallery } from './components/M3StructuralComponentsGallery';
import { MaterialButtonGroupDemo } from './components/MaterialButtonGroupDemo';
import { MaterialShapesGallery } from './components/MaterialShapesGallery';
import {
  OpticalRefractionStage,
  type StageBackdropKind,
} from './components/OpticalRefractionStage';
import { OpticalMediumBench } from './components/OpticalMediumBench';
import { RomAndAospPortSuite } from './components/RomAndAospPortSuite';
import { RowSqueezeGallery } from './components/RowSqueezeGallery';
import { SourceInspector } from './components/SourceInspector';
import { SplitButtonDemo } from './components/SplitButtonDemo';
import { SpringLabDemo } from './components/SpringLabDemo';
import { StretchOverscrollDemo } from './components/StretchOverscrollDemo';
import UnifiedFieldBench from './components/UnifiedFieldBench';
import { VariableFontPlayground } from './components/VariableFontPlayground';
import { WavyCircularDemo } from './components/WavyCircularProgressDemo';
import { WavyProgressDemo } from './components/WavyLinearProgressDemo';
import { M3Button, M3SegmentedGroup } from './components/m3/M3Primitives';
import { SHADOW, SHAPE } from './components/m3GalleryShared';
import type { FrameworkUniformSnapshot } from './aosp/RippleEngine';

type SuiteTab = 'interactive' | 'expressive' | 'm3' | 'typography' | 'system';

const SUITE_TABS: { value: SuiteTab; label: string }[] = [
  { value: 'interactive', label: '交互涟漪与几何' },
  { value: 'expressive', label: 'Expressive 动效组件' },
  { value: 'm3', label: 'M3 核心与结构组件' },
  { value: 'typography', label: '动态配色与可变字体' },
  { value: 'system', label: 'AOSP 系统移植与源码' },
];

export default function App() {
  const [isDark, setIsDark] = useState(false);
  const [config, setConfig] = useState<LabConfigState>(DEFAULT_LAB_CONFIG);
  const [telemetry, setTelemetry] = useState<FrameworkUniformSnapshot | null>(null);
  const [material, setMaterial] = useState<GlassMaterial>('dessert');
  const [dessert, setDessert] = useState<DessertOptions>(DESSERT_DEFAULTS);
  const [backdropKind, setBackdropKind] = useState<StageBackdropKind>('botanical');
  const [mediumId, setMediumId] = useState<OpticalMediumId>('bk7');
  const [lensProfile, setLensProfile] = useState<GlassProfile>('convex');
  const [suiteTab, setSuiteTab] = useState<SuiteTab>('interactive');
  const suiteHostRef = useRef<HTMLDivElement | null>(null);
  const activeMedium = OPTICAL_MEDIA[mediumId];
  /* §59 净增量性能适配：#optics 光谱台（光路 canvas + 5 面常驻折射）只在
     接近视口时挂载，避免整页高频拖拽期离屏节点持续参与合成（§44 长任务口径）。 */
  const [opticsMounted, setOpticsMounted] = useState(false);
  const opticsRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = opticsRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setOpticsMounted(true); return; }
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setOpticsMounted(true); io.disconnect(); }
    }, { rootMargin: '800px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    playViewEnterTransition(suiteHostRef.current);
  }, [suiteTab]);

  const setStretchTarget = useGlobalStretchOverscroll();
  const theme = useMemo(() => resolveTheme(config, isDark), [config, isDark]);

  // 同步 ThemeVariant 到 config（保证全站组件与玻璃口味严格同源）
  const activeVariant: ThemeVariant = config.themeVariant ?? DESSERT_DEMO_VARIANT;
  const handleVariantChange = (v: ThemeVariant) => {
    setConfig((prev) => ({ ...prev, themeVariant: v }));
  };

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.style.setProperty('--md-sys-color-primary', theme.primary);
    root.style.setProperty('--md-sys-color-on-primary', theme.onPrimary);
    root.style.setProperty('--md-sys-color-primary-container', theme.primaryContainer);
    root.style.setProperty('--md-sys-color-on-primary-container', theme.onPrimaryContainer);
    root.style.setProperty('--md-sys-color-secondary-container', theme.secondaryContainer);
    root.style.setProperty('--md-sys-color-on-secondary-container', theme.onSecondaryContainer);
    root.style.setProperty('--md-sys-color-tertiary-container', theme.tertiaryContainer);
    root.style.setProperty('--md-sys-color-on-tertiary-container', theme.onTertiaryContainer);
    root.style.setProperty('--md-sys-color-surface', theme.surface);
    root.style.setProperty('--md-sys-color-surface-container-low', theme.surfaceContainerLow);
    root.style.setProperty('--md-sys-color-surface-container', theme.surfaceContainer);
    root.style.setProperty('--md-sys-color-surface-container-high', theme.surfaceContainerHigh);
    root.style.setProperty('--md-sys-color-on-surface', theme.onSurface);
    root.style.setProperty('--md-sys-color-on-surface-variant', theme.onSurfaceVariant);
    root.style.setProperty('--md-sys-color-outline', theme.outline);
    root.style.setProperty('--md-sys-color-outline-variant', theme.outlineVariant);
  }, [isDark, theme]);

  const scopeBackdropNode = useMemo(
    () => (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background: isDark
            ? `radial-gradient(circle at 18% 15%, ${hexWithAlpha(theme.primaryContainer, 0.28)}, transparent 55%), ${theme.surface}`
            : `radial-gradient(circle at 18% 15%, ${hexWithAlpha(theme.primaryContainer, 0.45)}, transparent 55%), ${theme.surface}`,
        }}
      />
    ),
    [isDark, theme],
  );

  const headerGlass = resolveGlassControlStyle(material, theme, dessert);

  const benchBackdropVisual = useMemo(() => {
    if (backdropKind === 'grid') {
      return (
        <div
          className="h-full w-full"
          style={{
            background: `linear-gradient(125deg, ${theme.primary}, ${theme.tertiary}, ${theme.secondaryContainer})`,
            backgroundImage:
              'repeating-linear-gradient(0deg, transparent 0 23px, rgba(255,255,255,0.38) 23px 24px), ' +
              'repeating-linear-gradient(90deg, transparent 0 23px, rgba(255,255,255,0.38) 23px 24px)',
          }}
        />
      );
    }
    if (backdropKind === 'typography') {
      return (
        <div
          className="h-full w-full p-5 flex flex-col justify-between select-none"
          style={{
            background: `linear-gradient(135deg, ${theme.surfaceContainerHighest}, ${theme.primaryContainer})`,
            color: theme.onSurface,
          }}
        >
          <div className="font-serif text-4xl font-bold leading-none opacity-30">
            Cauchy Dispersion · Abbe Vd
          </div>
          <div className="font-mono text-xs leading-relaxed opacity-35 grid grid-cols-3 gap-2">
            <span>n(λ) = A + B/λ²</span>
            <span>R(θ) = R₀+(1-R₀)(1-c)⁵</span>
            <span>M3E k=800 ζ=0.6</span>
          </div>
          <div className="font-display text-3xl font-bold text-right opacity-30">
            Fluted · Prism · Dome
          </div>
        </div>
      );
    }
    const found = WALLPAPER_PRESETS.find((w) => w.id === backdropKind);
    const src = found
      ? found.src
      : withBasePath('/wallpapers/wallpaper_pixel_botanical_1795891822621.jpg');
    return (
      <img
        src={src}
        alt=""
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover"
      />
    );
  }, [backdropKind, theme]);


  return (
    <LiquidGlassScope
      material={material}
      theme={theme}
      dessert={dessert}
      backdropNode={scopeBackdropNode}
    >
      <div id="stretch-portal-host" />
      <div className="relative z-10 min-h-screen transition-colors">
        {/* Top Bar Contract: 3 zones（Brand wordmark / 单行导航 / 1 个明暗切换 MD3e 按钮） */}
        <header
          className="sticky top-0 z-40 border-b transition-colors"
          style={{
            ...(headerGlass.isGlass
              ? headerGlass.surfaceTint(theme.surface, isDark ? 0.62 : 0.66, 0.36)
              : { backgroundColor: theme.surface }),
            borderColor: hexWithAlpha(theme.outlineVariant, headerGlass.isGlass ? 0.55 : 1),
          }}
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
            <a
              href="#stage"
              className="font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0"
              style={{ color: theme.onSurface }}
            >
              Glass Lab · MD3e
            </a>

            <nav
              aria-label="主导航"
              className="hidden md:flex min-w-0 items-center gap-6 text-sm font-medium overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              style={{ color: theme.onSurfaceVariant }}
            >
              <a
                href="#stage"
                className="hover:underline whitespace-nowrap shrink-0 transition-colors"
              >
                光学折射台
              </a>
              <a
                href="#optics"
                className="hover:underline whitespace-nowrap shrink-0 transition-colors"
              >
                光谱与折射
              </a>
              <a
                href="#materials"
                className="hover:underline whitespace-nowrap shrink-0 transition-colors"
              >
                三态材质对照
              </a>
              <a
                href="#components"
                className="hover:underline whitespace-nowrap shrink-0 transition-colors"
              >
                MD3e 组件矩阵
              </a>
              <a
                href="#field-lab"
                className="hover:underline whitespace-nowrap shrink-0 transition-colors"
              >
                统一 SDF 场
              </a>
              <a
                href="#architecture"
                className="hover:underline whitespace-nowrap shrink-0 transition-colors"
              >
                技术契约
              </a>
            </nav>

            <div className="flex items-center shrink-0">
              <M3Button
                theme={theme}
                variant="filled"
                size="s"
                rippleMode={config.mode}
                icon={isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                onClick={() => setIsDark((d) => !d)}
              >
                {isDark ? '浅色模式' : '深色模式'}
              </M3Button>
            </div>
          </div>
        </header>

        <div ref={setStretchTarget}>
          <main className="mx-auto max-w-7xl px-6 py-10 space-y-16">
            {/* Hero & Live Optical Refraction Stage */}
            <section id="stage" className="scroll-mt-24 space-y-6">
              <div className="max-w-3xl space-y-3">
                <div
                  className="flex flex-wrap items-center gap-2 text-xs"
                  style={{ color: theme.onSurfaceVariant }}
                >
                  <span>Material Design 3 Expressive</span>
                  <span aria-hidden="true">·</span>
                  <span>Snell Perimeter Refraction</span>
                  <span aria-hidden="true">·</span>
                  <span>Monet HCT &amp; Spring Physics</span>
                </div>
                <h1
                  className="font-display text-3xl sm:text-5xl font-bold tracking-tight [text-wrap:balance]"
                  style={{ color: theme.onSurface }}
                >
                  液态玻璃光学折射 × MD3e 组件融合实验室
                </h1>
                <p
                  className="text-base leading-relaxed"
                  style={{ color: theme.onSurfaceVariant }}
                >
                  将 AOSP Android 17 / MDC 1.14.0 的动态取色、WebGL2 涟漪与弹簧物理，与基于 Snell
                  折射定律的曲面边缘位移场（<code className="font-mono text-xs">feDisplacementMap</code>
                  ）和真实棱镜色散折射融为一体。全站所有表单、菜单、滑块、开关与按钮均采用原生 MD3e 组件实现。
                </p>
              </div>

              <OpticalRefractionStage
                theme={theme}
                config={config}
                material={material}
                onMaterialChange={setMaterial}
                variant={activeVariant}
                onVariantChange={handleVariantChange}
                dessert={dessert}
                onDessertChange={(next) => setDessert((prev) => ({ ...prev, ...next }))}
                backdropKind={backdropKind}
                onBackdropChange={setBackdropKind}
                onResetDessert={() => setDessert(DESSERT_DEFAULTS)}
                medium={activeMedium}
                lensProfile={lensProfile}
              />
            </section>

            {/* 真实光学介质光谱台、长虹玻璃样品与 ScrollEdgeEffect */}
            <section id="optics" ref={opticsRef} className="scroll-mt-24">
              {opticsMounted && <OpticalMediumBench
                theme={theme}
                config={config}
                material={material}
                dessert={dessert}
                medium={activeMedium}
                onMediumChange={setMediumId}
                lensProfile={lensProfile}
                onLensProfileChange={setLensProfile}
                backdropVisual={benchBackdropVisual}
              />}
            </section>

            {/* 三态材质同台光学对照 */}
            <section id="materials" className="scroll-mt-24 space-y-5">
              <div className="max-w-3xl space-y-2">
                <h2
                  className="font-display text-2xl font-bold tracking-tight"
                  style={{ color: theme.onSurface }}
                >
                  Matte / Liquid / Dessert 三态材质同台对照
                </h2>
                <p className="text-sm leading-relaxed" style={{ color: theme.onSurfaceVariant }}>
                  同一条高反差渐变与网格标尺之上，直观对比{' '}
                  <code className="font-mono text-xs">Matte</code>（AOSP 原貌对照）、
                  <code className="font-mono text-xs">Liquid</code>（中性清透光学透镜）与{' '}
                  <code className="font-mono text-xs">Dessert</code>（Monet HCT 糖浆着色 +
                  真实边缘折射）。
                </p>
              </div>

              <div
                className="relative overflow-hidden rounded-[28px] border p-6"
                style={{ borderColor: theme.outlineVariant }}
              >
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    backgroundImage: `url(${withBasePath('/wallpapers/wallpaper_indigo_prism_1795891822833.jpg')})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                  }}
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 opacity-35"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(90deg, transparent 0 19px, rgba(255,255,255,0.6) 19px 20px)',
                  }}
                />

                <div className="relative z-10 grid gap-5 md:grid-cols-3">
                  {(
                    [
                      [
                        'matte',
                        'Matte · AOSP 基准',
                        '零滤镜零透明，严格遵循 Material 3 不透明容器色阶与海拔阴影。',
                      ],
                      [
                        'liquid',
                        'Liquid · 清透光学玻璃',
                        'Snell 向心位移场，无染色压暗、无伪高光装饰，最大程度保留背景弯折。',
                      ],
                      [
                        'dessert',
                        `Dessert · ${DESSERT_FLAVORS[activeVariant].name}`,
                        '叠加 Monet primaryContainer 糖浆底与 contrast ≥ 4.5:1 保护护栏。',
                      ],
                    ] as [GlassMaterial, string, string][]
                  ).map(([mode, title, desc]) => (
                    <GlassSurface
                      key={mode}
                      tier="card"
                      material={mode}
                      theme={theme}
                      dessert={dessert}
                      radius={SHAPE.extraLarge}
                      bezel={24}
                      refractionStrength={32}
                      frost={mode === 'liquid' ? 0.08 : 0.16}
                      refraction="always"
                      surfaceTint={hexWithAlpha(theme.surface, isDark ? 0.28 : 0.34)}
                      className="p-5 cursor-pointer"
                      onClick={() => setMaterial(mode)}
                      style={{
                        boxShadow: SHADOW.level2,
                      }}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <h3
                            className="font-display text-base font-semibold"
                            style={{ color: theme.onSurface }}
                          >
                            {title}
                          </h3>
                          {material === mode && (
                            <span
                              className="font-mono text-[11px] font-semibold"
                              style={{ color: theme.primary }}
                            >
                              Active
                            </span>
                          )}
                        </div>
                        <p
                          className="text-xs leading-relaxed"
                          style={{ color: theme.onSurfaceVariant }}
                        >
                          {desc}
                        </p>
                      </div>
                    </GlassSurface>
                  ))}
                </div>
              </div>
            </section>

            {/* MD3e 全量组件矩阵（Segmented 切换工作区，兼顾流畅帧率与全量展示） */}
            <section id="components" className="scroll-mt-24 space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="max-w-2xl space-y-2">
                  <h2
                    className="font-display text-2xl font-bold tracking-tight"
                    style={{ color: theme.onSurface }}
                  >
                    AOSP / MDC 移植组件全集
                  </h2>
                  <p className="text-sm leading-relaxed" style={{ color: theme.onSurfaceVariant }}>
                    切换下方分组以交互体验全部 26 个移植模块；所有 M3 卡片容器已与当前材质模式（
                    <code className="font-mono text-xs">{material}</code>）联动。
                  </p>
                </div>

                <M3SegmentedGroup
                  theme={theme}
                  ariaLabel="组件分类导航"
                  options={SUITE_TABS}
                  value={suiteTab}
                  onChange={setSuiteTab}
                  rippleMode={config.mode}
                  compact
                />
              </div>

              <div ref={suiteHostRef}>
                {suiteTab === 'interactive' && (
                <div className="space-y-12">
                  <InteractiveLab
                    isDark={isDark}
                    config={config}
                    onConfigChange={setConfig}
                    onTelemetryUpdate={setTelemetry}
                    theme={theme}
                  />
                  <div className="grid gap-6 lg:grid-cols-2">
                    <CurveAndMathPanel mode={config.mode} telemetry={telemetry} theme={theme} />
                    <SpringLabDemo theme={theme} />
                  </div>
                  <MaterialShapesGallery theme={theme} />
                </div>
              )}

              {suiteTab === 'expressive' && (
                <div className="space-y-12">
                  <ExpressiveControlsGallery isDark={isDark} config={config} theme={theme} />
                  <ExpressiveAdvancedSliders
                    theme={theme}
                    config={config}
                    material={material}
                    dessert={dessert}
                  />
                  <ComponentGallery config={config} isDark={isDark} theme={theme} />
                  <div className="grid gap-6 lg:grid-cols-2">
                    <WavyProgressDemo theme={theme} config={config} />
                    <WavyCircularDemo theme={theme} config={config} />
                  </div>
                  <div className="grid gap-6 lg:grid-cols-2">
                    <LoadingIndicatorDemo theme={theme} />
                    <RowSqueezeGallery isDark={isDark} theme={theme} config={config} />
                  </div>
                  <div className="grid gap-6 lg:grid-cols-2">
                    <MaterialButtonGroupDemo theme={theme} />
                    <SplitButtonDemo theme={theme} />
                  </div>
                  <StretchOverscrollDemo theme={theme} />
                </div>
              )}

              {suiteTab === 'm3' && (
                <div className="space-y-12">
                  <M3CoreComponentsGallery theme={theme} config={config} />
                  <M3StructuralComponentsGallery theme={theme} config={config} />
                </div>
              )}

              {suiteTab === 'typography' && (
                <div className="space-y-12">
                  <AmbientBackdrop config={config} onConfigChange={setConfig} theme={theme} />
                  <VariableFontPlayground theme={theme} />
                </div>
              )}

              {suiteTab === 'system' && (
                <div className="space-y-12">
                  <RomAndAospPortSuite theme={theme} isDark={isDark} />
                  <SourceInspector />
                </div>
              )}
              </div>
            </section>

            {/* §74 Route A P1：统一二维 SDF 场消融对照（线上可见展台） */}
            <section id="field-lab" className="scroll-mt-24 space-y-4">
              <GlassSurface
                tier="card"
                theme={theme}
                radius={SHAPE.large}
                refraction="never"
                className="p-5 sm:p-6"
              >
                <UnifiedFieldBench theme={theme} />
              </GlassSurface>
            </section>

            {/* 技术契约与光学参数表 */}
            <section id="architecture" className="scroll-mt-24 space-y-4">
              <h2
                className="font-display text-2xl font-bold tracking-tight"
                style={{ color: theme.onSurface }}
              >
                光学折射与 MD3e 融合契约
              </h2>
              <GlassSurface
                tier="card"
                theme={theme}
                radius={SHAPE.large}
                refraction="never"
                className="overflow-x-auto"
              >
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead
                    style={{
                      backgroundColor: headerGlass.isGlass
                        ? hexWithAlpha(theme.surfaceContainer, 0.42)
                        : theme.surfaceContainer,
                      color: theme.onSurfaceVariant,
                    }}
                  >
                    <tr>
                      <th className="px-4 py-3 font-semibold">层级 / 机制</th>
                      <th className="px-4 py-3 font-semibold">核心实现</th>
                      <th className="px-4 py-3 font-semibold">设计语言融合作用</th>
                    </tr>
                  </thead>
                  <tbody
                    className="divide-y"
                    style={{
                      borderColor: theme.outlineVariant,
                      color: theme.onSurface,
                    }}
                  >
                    {[
                      [
                        '分级玻璃层次（Content vs Control）',
                        'Layer 1 悬浮控制 · Layer 2 瞬态液滴 · Layer 3 纯净内容卡',
                        '严格对齐 iOS 26 HIG：内容卡片保持 refraction="never" 零叠糊，悬浮工具栏、拖拽棱镜与按压瞬间才启用真实折射。',
                      ],
                      [
                        'Snell 向心位移场与色散',
                        'n=1.5 · 128-entry LUT · R/G/B feDisplacementMap',
                        '修正向外涂抹伪像与 SourceGraphic 覆盖，按尺寸共享 64 行平滑 PNG 位移图并在倒角呈现实景聚光与棱镜色散。',
                      ],
                      [
                        '同场 smin 液滴吸附融合',
                        'GlassEffectContainer · 克制细颈 · TensionHysteresis · rubberClamp2',
                        '统一拖拽吸附、滞回停驻与橡皮筋松手回弹；中桥随距离淡化接缝、FAB 子动作从母体内部渐进萌发。',
                      ],
                      [
                        '瞬态清透滑块与开关液滴',
                        'Thumb 4dp → 14px Clear Glass Drop + Rim Lens',
                        '静止态保留 MD3e 锐利对比，按压瞬间以单通道 rim 透镜蜕变为具 1px 光学亮边与实景折射的清透水滴，修复 2dp 细针不可折射缺陷。',
                      ],
                      [
                        '弹簧协同与非对称微倾',
                        'M3_SPRING_EXPRESSIVE_FAST (k=800, ζ=0.6) + Taffy Press',
                        '独立悬浮按钮保留方向性跟手果冻微倾，连通单选组采用对称果冻弹性，WebGL2 涟漪与光学厚度脉冲同频触发。',
                      ],
                      [
                        '纯正 MD3e 控件链',
                        'M3SegmentedGroup / ExposedSelect / Slider / Switch / AVD Checkbox',
                        '彻底消除任何浏览器默认表单或原生按钮拼接，全站统一 AOSP android-17.0.0_r1 与 MDC-Android 1.14.0 触达规范。',
                      ],
                      [
                        'Cauchy/Abbe 物理介质与 AndroidX M3E 扩展',
                        'opticalMedia (H₂O / BK7 / SF11 / Sapphire / Diamond) · fluted / dome · ScrollEdgeEffect',
                        '真实阿贝数与非对称 R/G/B 通道色散驱动实时光路与样品窗；Centered/Range/Vertical Slider 与 VerticalFloatingToolbar 逐值核对自 androidx-main (1.6.0-alpha03) 源码。',
                      ],
                    ].map(([name, impl, role]) => (
                      <tr key={name} style={{ borderColor: theme.outlineVariant }}>
                        <td className="px-4 py-3 font-medium whitespace-nowrap">{name}</td>
                        <td className="px-4 py-3 font-mono tabular-nums text-[11px]">{impl}</td>
                        <td className="px-4 py-3 leading-relaxed" style={{ color: theme.onSurfaceVariant }}>
                          {role}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </GlassSurface>
            </section>
          </main>

          <footer
            className="border-t mt-16 py-10"
            style={{ borderColor: theme.outlineVariant }}
          >
            <div className="mx-auto max-w-7xl px-6 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold" style={{ color: theme.onSurface }}>
                  Material Design 3 Expressive
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: theme.onSurfaceVariant }}>
                  色彩、弹簧、波浪进度、形状形变与涟漪着色器严格对齐 AOSP android-17.0.0_r1 与 MDC-Android 1.14.0。
                </p>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold" style={{ color: theme.onSurface }}>
                  Optical Liquid Glass
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: theme.onSurfaceVariant }}>
                  采用 Snell 折射率剖面、超椭圆有符号距离场与 64 行分块位移图烘焙，支持容器级 smin 共享场与速度形变。
                </p>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold" style={{ color: theme.onSurface }}>
                  Zero Default Controls
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: theme.onSurfaceVariant }}>
                  全站调试栏、选择器、文本域、复选框与滑块均由 MD3e 组件构建，保持视觉与交互手感一致。
                </p>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold" style={{ color: theme.onSurface }}>
                  Clean Source Delivery
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: theme.onSurfaceVariant }}>
                  独立精简的 Vite + React + TypeScript 源码包，内置离线可变字体与壁纸资产，无无关模板残留。
                </p>
              </div>
            </div>
          </footer>
        </div>
      </div>
    </LiquidGlassScope>
  );
}
