"use client";
/**
 * MD3e × Liquid Glass Lab —— 统一视觉语言与真实折射应用主入口
 */
import { useEffect, useMemo, useState } from 'react';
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
import { LiquidGlassScope } from './glass/LiquidGlassScope';
import { Moon, Sun } from './icons';
import { withBasePath } from './lib/publicPath';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { ComponentGallery } from './components/ComponentGallery';
import { CurveAndMathPanel } from './components/CurveAndMathPanel';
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
import { RomAndAospPortSuite } from './components/RomAndAospPortSuite';
import { RowSqueezeGallery } from './components/RowSqueezeGallery';
import { SourceInspector } from './components/SourceInspector';
import { SplitButtonDemo } from './components/SplitButtonDemo';
import { SpringLabDemo } from './components/SpringLabDemo';
import { StretchOverscrollDemo } from './components/StretchOverscrollDemo';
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
  const [suiteTab, setSuiteTab] = useState<SuiteTab>('interactive');
  // 三态卡只做同台局部对照，不再一点就 setMaterial 重刷全站材质与 filter 树
  const [demoPick, setDemoPick] = useState<GlassMaterial>('dessert');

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
                  ）和色散高光层融为一体。全站所有表单、菜单、滑块、开关与按钮均采用原生 MD3e 组件实现。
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
              />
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
                  同色系糖霜高光边）。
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
                        'Snell 向心位移场 + 法线高光描边，无染色压暗，最大程度保留背景弯折。',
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
                      onClick={() => setDemoPick(mode)}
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
                          {demoPick === mode && (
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
                        'Snell 向心位移场',
                        'n=1.5 · 128-entry LUT · 128 - nx * mag * 127',
                        '修正在线版向外采样涂抹与 SourceGraphic 覆盖折射的问题，边缘形成真实聚光弯折。',
                      ],
                      [
                        '法线光照高光描边',
                        'Light / Dark 双图 PNG · 超椭圆 |x|⁴+|y|⁴=r⁴',
                        '顶/底弧受光高光与侧边 1px 玻璃倒角随主题明暗瞬切，不占用任何盒模型边框宽度。',
                      ],
                      [
                        '三通道棱镜色散',
                        'R/G/B feDisplacementMap + feColorMatrix',
                        '通过 Prism Dispersion 滑块可实时在玻璃倒角处呈现真实光学色散棱边。',
                      ],
                      [
                        '跨内核副本折射',
                        'Chromium backdrop-filter / Safari·Firefox 副本偏移',
                        '不支持 SVG backdrop-filter 的内核自动启用定位副本折射，确保全平台可见折射。',
                      ],
                      [
                        '弹簧协同驱动',
                        'M3_SPRING_EXPRESSIVE_FAST (k=800, ζ=0.6)',
                        '按压控件时圆角形变、WebGL2 涟漪与玻璃折射 scale 同步产生果冻弹性脉冲。',
                      ],
                      [
                        '纯正 MD3e 控件链',
                        'ExposedSelect / TextField / Slider / Switch / AVD Checkbox',
                        '彻底替换所有浏览器默认表单控件，全站统一 MDC-Android 1.14.0 视觉与触达规范。',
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
                  采用 Snell 折射率剖面、超椭圆有符号距离场与双向高光倒角烘焙，结合糖浆着色对比度护栏。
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
