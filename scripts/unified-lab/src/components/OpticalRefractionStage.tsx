"use client";
/**
 * OpticalRefractionStage —— MD3e × Liquid Glass 联合光学折射实验台
 * ============================================================================
 * 1. 全量控制件采用 MD3e 组件（M3SegmentedGroup / M3ExposedSelect / AospExpressiveSlider），
 *    零浏览器默认 <select> / <input type="range">；
 * 2. 提供高信息密度折射背景（内置 Pixel 壁纸 + 高反差光学网格 + 衬线排版标尺），
 *    解决纯色背景无法观察折射的物理问题；
 * 3. 可拖拽光学放大镜圆盘（Optical Puck）与悬浮胶囊工具栏均保持静止态边缘折射，
 *    按压时同步触发 M3_SPRING_EXPRESSIVE_FAST 折射脉冲与 AospRippleSurface 涟漪。
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  hexToRgbaWave,
  hexWithAlpha,
  type M3ThemeTokens,
  type ThemeVariant,
} from '../aosp/dynamicColor';
import { M3_SPRING_EXPRESSIVE_FAST, stepSpring, type SpringState } from '../aosp/spring';
import {
  DESSERT_FLAVORS,
  DESSERT_RANGES,
  type DessertOptions,
  type GlassMaterial,
} from '../glass/dessertTheme';
import { clamp, computeVelocityWarp, guardSelection } from '../glass/fluidPhysics';
import { GlassSurface } from '../glass/GlassSurface';
import { EDGE_REFRACTION, edgeOptics } from '../glass/edgeRefraction';
import { useGlassControlStyle } from '../glass/glassControlStyles';
import { prefersReducedMotion, type GlassProfile } from '../glass/liquidGlassKernel';
import {
  computeChannelScales,
  OPTICAL_MEDIA,
  type OpticalMediumPreset,
} from '../glass/opticalMedia';
import {
  Hand,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Share2,
  SkipBack,
  SkipForward,
  Sliders,
} from '../icons';
import { withBasePath } from '../lib/publicPath';
import { WALLPAPER_PRESETS } from './AmbientBackdrop';
import { WavyPlaybackBar } from './WavyPlaybackBar';
import { AospExpressiveSlider } from './AospExpressiveSlider';
import { AospExpressiveSwitch } from './AospExpressiveSwitch';
import { AospRippleSurface } from './AospRippleSurface';
import { FluidSegmentedLensPill } from './FluidSegmentedLensPill';
import type { LabConfigState } from './InteractiveLab';
import { LiquidDropletFusionLab } from './LiquidDropletFusionLab';
import { M3LoadingIndicator } from './M3LoadingIndicator';
import { MaterialButtonGroupDemo } from './MaterialButtonGroupDemo';
import { MdcCheckboxAvd, type MdcCheckboxState } from './MdcCheckboxAvd';
import { SplitButtonDemo } from './SplitButtonDemo';
import { M3Button, M3ExposedSelect, M3SegmentedGroup } from './m3/M3Primitives';
import { SHADOW, SHAPE } from './m3GalleryShared';

export type StageBackdropKind = 'botanical' | 'mineral' | 'indigo' | 'grid' | 'typography';

export interface OpticalRefractionStageProps {
  theme: M3ThemeTokens;
  config: LabConfigState;
  material: GlassMaterial;
  onMaterialChange: (m: GlassMaterial) => void;
  variant: ThemeVariant;
  onVariantChange: (v: ThemeVariant) => void;
  dessert: DessertOptions;
  onDessertChange: (next: Partial<DessertOptions>) => void;
  backdropKind: StageBackdropKind;
  onBackdropChange: (kind: StageBackdropKind) => void;
  onResetDessert: () => void;
  /** 可选：联动真实光学介质预设与透镜剖面（驱动可拖拽透镜实时色散与畸变） */
  medium?: OpticalMediumPreset;
  lensProfile?: GlassProfile;
}

/** §63 边缘折射契约：两条「始终保持边缘折射」的控件条按短边派生 */
const TOOLBAR_STRIP_SHORT = 52;
const HINT_STRIP_SHORT = 32;
const TOOLBAR_EDGE = edgeOptics(TOOLBAR_STRIP_SHORT);
const HINT_EDGE = edgeOptics(HINT_STRIP_SHORT);
const MATERIAL_OPTIONS: { value: GlassMaterial; label: string }[] = [
  { value: 'matte', label: 'Matte · 基准' },
  { value: 'liquid', label: 'Liquid · 清透' },
  { value: 'dessert', label: 'Dessert · 糖浆' },
];

const VARIANT_OPTIONS: { value: ThemeVariant; label: string; note: string }[] = (
  Object.keys(DESSERT_FLAVORS) as ThemeVariant[]
).map((v) => ({
  value: v,
  label: `${DESSERT_FLAVORS[v].name} (${DESSERT_FLAVORS[v].enName})`,
  note: DESSERT_FLAVORS[v].note,
}));

const BACKDROP_OPTIONS: { value: StageBackdropKind; label: string; note: string }[] = [
  { value: 'botanical', label: 'Pixel Botanical', note: '植物微距壁纸' },
  { value: 'mineral', label: 'Mineral Terracotta', note: '矿物赤陶纹理' },
  { value: 'indigo', label: 'Indigo Prism', note: '靛蓝棱镜光束' },
  { value: 'grid', label: '光学标定网格', note: '高反差几何折光检测' },
  { value: 'typography', label: '衬线排版标尺', note: '文字放大与边缘弯折检测' },
];

export const OpticalRefractionStage: React.FC<OpticalRefractionStageProps> = ({
  theme,
  config,
  material,
  onMaterialChange,
  variant,
  onVariantChange,
  dessert,
  onDessertChange,
  backdropKind,
  onBackdropChange,
  onResetDessert,
  medium = OPTICAL_MEDIA.bk7,
  lensProfile = 'convex',
}) => {
  const glass = useGlassControlStyle(theme);
  const activeDispersion = Math.max(0.06, dessert.dispersion * medium.dispersionBoost);
  const puckChannelScales = useMemo(
    () => computeChannelScales(medium, activeDispersion),
    [medium, activeDispersion],
  );
  const [demoSwitch, setDemoSwitch] = useState(true);
  const [demoSlider, setDemoSlider] = useState(68);
  const [demoCheck, setDemoCheck] = useState<MdcCheckboxState>('checked');
  const [playingMedia, setPlayingMedia] = useState(true);
  const [liked, setLiked] = useState(false);

  // 可拖拽光学放大镜圆盘（Optical Magnifier Puck）：弹簧跟随 + 果冻形变 + 指尖微光
  const stageAreaRef = useRef<HTMLDivElement | null>(null);
  const puckOuterRef = useRef<HTMLDivElement | null>(null);
  const puckWarpTargetRef = useRef<HTMLDivElement | null>(null);
  const [puckHeld, setPuckHeld] = useState(false);
  const puckPhysRef = useRef<{
    x: SpringState;
    y: SpringState;
    sx: SpringState;
    sy: SpringState;
    raf: number;
    lastTs: number;
    active: boolean;
    pointerId: number;
    lastClientX: number;
    lastClientY: number;
    lastMoveTs: number;
    releaseGuard?: () => void;
  }>({
    x: { value: 50, velocity: 0, target: 50 },
    y: { value: 46, velocity: 0, target: 46 },
    sx: { value: 1, velocity: 0, target: 1 },
    sy: { value: 1, velocity: 0, target: 1 },
    raf: 0,
    lastTs: 0,
    active: false,
    pointerId: -1,
    lastClientX: 0,
    lastClientY: 0,
    lastMoveTs: 0,
  });

  const kickPuck = () => {
    const p = puckPhysRef.current;
    if (p.raf) return;
    p.lastTs = 0;
    const tick = (now: number) => {
      const dt = p.lastTs ? Math.min(0.032, (now - p.lastTs) / 1000) : 1 / 60;
      p.lastTs = now;
      const rx = stepSpring(p.x, dt, M3_SPRING_EXPRESSIVE_FAST, 0.03);
      const ry = stepSpring(p.y, dt, M3_SPRING_EXPRESSIVE_FAST, 0.03);
      const rsx = stepSpring(p.sx, dt, M3_SPRING_EXPRESSIVE_FAST, 0.002);
      const rsy = stepSpring(p.sy, dt, M3_SPRING_EXPRESSIVE_FAST, 0.002);
      if (puckOuterRef.current) {
        puckOuterRef.current.style.left = `${p.x.value.toFixed(2)}%`;
        puckOuterRef.current.style.top = `${p.y.value.toFixed(2)}%`;
      }
      if (puckWarpTargetRef.current) {
        puckWarpTargetRef.current.style.transform = `scale(${p.sx.value.toFixed(4)}, ${p.sy.value.toFixed(4)})`;
      }
      if (!p.active && !rx && !ry && !rsx && !rsy) {
        p.raf = 0;
        p.lastTs = 0;
        return;
      }
      p.raf = requestAnimationFrame(tick);
    };
    p.raf = requestAnimationFrame(tick);
  };

  const updatePuckGlow = (clientX: number, clientY: number) => {
    const el = puckWarpTargetRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    const px = clamp(((clientX - r.left) / r.width) * 100, 0, 100);
    const py = clamp(((clientY - r.top) / r.height) * 100, 0, 100);
    el.setAttribute('data-md3e-press-glow', '1');
    el.setAttribute('data-md3e-pressed', '1');
    el.style.setProperty('--md3e-lg-x', `${px.toFixed(1)}%`);
    el.style.setProperty('--md3e-lg-y', `${py.toFixed(1)}%`);
  };

  useEffect(() => {
    const p = puckPhysRef.current;
    return () => {
      if (p.raf) cancelAnimationFrame(p.raf);
      p.releaseGuard?.();
    };
  }, []);

  const wave = hexToRgbaWave(theme.primary, 0.24);
  const sparkle = { r: 1, g: 1, b: 1, a: config.sparkleAlpha };
  const activeFlavor = DESSERT_FLAVORS[variant];

  const wallpaperUrl = useMemo(() => {
    const found = WALLPAPER_PRESETS.find((w) => w.id === backdropKind);
    return found ? found.src : withBasePath('/wallpapers/wallpaper_pixel_botanical_1795891822621.jpg');
  }, [backdropKind]);

  const handlePuckDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = puckPhysRef.current;
    p.active = true;
    p.pointerId = e.pointerId;
    p.lastClientX = e.clientX;
    p.lastClientY = e.clientY;
    p.lastMoveTs = e.timeStamp;
    if (stageAreaRef.current) {
      p.releaseGuard?.();
      p.releaseGuard = guardSelection(stageAreaRef.current);
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setPuckHeld(true);
    if (!prefersReducedMotion()) {
      p.sx.target = 1.08;
      p.sy.target = 1.08;
    }
    updatePuckGlow(e.clientX, e.clientY);
    kickPuck();
  };

  const handlePuckMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = puckPhysRef.current;
    if (!p.active || e.pointerId !== p.pointerId || !stageAreaRef.current) return;
    const rect = stageAreaRef.current.getBoundingClientRect();
    p.x.target = clamp(((e.clientX - rect.left) / rect.width) * 100, 10, 90);
    p.y.target = clamp(((e.clientY - rect.top) / rect.height) * 100, 14, 86);

    const dt = Math.max(8, e.timeStamp - p.lastMoveTs);
    const vx = (e.clientX - p.lastClientX) / dt;
    const vy = (e.clientY - p.lastClientY) / dt;
    p.lastClientX = e.clientX;
    p.lastClientY = e.clientY;
    p.lastMoveTs = e.timeStamp;

    if (!prefersReducedMotion()) {
      const warp = computeVelocityWarp(vx, vy, { speedRef: 1.2, maxStretch: 0.16 });
      p.sx.target = warp.sx * 1.07;
      p.sy.target = warp.sy * 1.07;
    }
    updatePuckGlow(e.clientX, e.clientY);
    kickPuck();
  };

  const handlePuckUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = puckPhysRef.current;
    if (!p.active || e.pointerId !== p.pointerId) return;
    p.active = false;
    p.releaseGuard?.();
    p.releaseGuard = undefined;
    p.sx.target = 1;
    p.sy.target = 1;
    setPuckHeld(false);
    puckWarpTargetRef.current?.removeAttribute('data-md3e-pressed');
    kickPuck();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
  };

  const backdropVisual = useMemo(() => {
    if (backdropKind === 'grid') {
      return (
        <div
          aria-hidden="true"
          className="absolute inset-0 overflow-hidden"
          style={{
            background: `linear-gradient(125deg, ${theme.primary}, ${theme.tertiary}, ${theme.secondaryContainer})`,
          }}
        >
          <div
            className="absolute inset-0"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, transparent 0 23px, rgba(255,255,255,0.42) 23px 24px), ' +
                'repeating-linear-gradient(90deg, transparent 0 23px, rgba(255,255,255,0.42) 23px 24px)',
            }}
          />
          <div
            className="absolute -left-20 top-10 h-64 w-64 rounded-full blur-2xl opacity-65"
            style={{ backgroundColor: theme.primaryContainer }}
          />
          <div
            className="absolute right-8 bottom-8 h-72 w-72 rounded-full blur-2xl opacity-65"
            style={{ backgroundColor: theme.tertiaryContainer }}
          />
        </div>
      );
    }
    if (backdropKind === 'typography') {
      return (
        <div
          aria-hidden="true"
          className="absolute inset-0 overflow-hidden select-none p-8 flex flex-col justify-between"
          style={{
            background: `linear-gradient(135deg, ${theme.surfaceContainerHighest}, ${theme.primaryContainer})`,
            color: theme.onSurface,
          }}
        >
          <div
            style={{ fontFamily: 'var(--font-serif)', opacity: 0.28 }}
            className="text-5xl sm:text-7xl font-bold leading-none tracking-tight"
          >
            Snell’s Law n=1.5 · 折射光学 · MD3 Expressive
          </div>
          <div
            style={{ fontFamily: 'var(--font-mono)', opacity: 0.34 }}
            className="grid grid-cols-3 gap-4 text-xs sm:text-sm leading-relaxed"
          >
            <span>01. Squircle |x|⁴+|y|⁴=r⁴</span>
            <span>02. k=800 · ζ=0.6 FastSpatial</span>
            <span>03. feDisplacementMap R/G/B</span>
            <span>04. HCT Primary Container</span>
            <span>05. Corner Shape Spring</span>
            <span>06. True Perimeter Refraction</span>
          </div>
          <div
            style={{ fontFamily: 'var(--font-display)', opacity: 0.26 }}
            className="text-4xl sm:text-6xl font-bold leading-none tracking-tight text-right"
          >
            Liquid &amp; Dessert Glass
          </div>
        </div>
      );
    }
    return (
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
        <img
          src={wallpaperUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover scale-[1.03]"
        />
        <div
          className="absolute inset-0"
          style={{
            background: theme.isDark
              ? 'linear-gradient(180deg, rgba(10,12,20,0.34) 0%, rgba(10,12,20,0.52) 100%)'
              : 'linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(15,18,32,0.24) 100%)',
          }}
        />
      </div>
    );
  }, [backdropKind, wallpaperUrl, theme]);

  return (
    <div className="space-y-5">
      {/* 1. MD3e 控制台（全量 MD3e 组件，零原生浏览器控件） */}
      <GlassSurface
        tier="panel"
        material={material}
        theme={theme}
        dessert={dessert}
        radius={SHAPE.extraLarge}
        refraction="never"
        className="p-5"
        style={{
          boxShadow: SHADOW.level1,
        }}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <M3SegmentedGroup
                theme={theme}
                ariaLabel="材质模式切换"
                options={MATERIAL_OPTIONS}
                value={material}
                onChange={onMaterialChange}
                rippleMode={config.mode}
              />
              <M3ExposedSelect
                theme={theme}
                label="HCT 口味变体"
                value={variant}
                options={VARIANT_OPTIONS}
                onChange={onVariantChange}
                material={material}
                rippleMode={config.mode}
                minWidth={210}
              />
              <M3ExposedSelect
                theme={theme}
                label="折射标定背景"
                value={backdropKind}
                options={BACKDROP_OPTIONS}
                onChange={onBackdropChange}
                material={material}
                rippleMode={config.mode}
                minWidth={190}
              />
            </div>

            <M3Button
              theme={theme}
              variant="outlined"
              size="s"
              rippleMode={config.mode}
              icon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={onResetDessert}
            >
              重置光学参数
            </M3Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-2 pt-1">
            <AospExpressiveSlider
              size="xs"
              compact
              emphasis
              label="甜度 / 糖浆浓度"
              value={dessert.sweetness}
              min={DESSERT_RANGES.sweetness[0]}
              max={DESSERT_RANGES.sweetness[1]}
              step={0.05}
              formatValue={(v) => `${v.toFixed(2)}×`}
              accentHex={theme.primary}
              theme={theme}
              mode={config.mode}
              waveColor={wave}
              sparkleColor={sparkle}
              onChange={(v) => onDessertChange({ sweetness: v })}
            />
            <AospExpressiveSlider
              size="xs"
              compact
              emphasis
              label="厚度 / 边缘折射"
              value={dessert.thickness}
              min={DESSERT_RANGES.thickness[0]}
              max={DESSERT_RANGES.thickness[1]}
              step={0.05}
              formatValue={(v) => `${v.toFixed(2)}×`}
              accentHex={theme.primary}
              theme={theme}
              mode={config.mode}
              waveColor={wave}
              sparkleColor={sparkle}
              onChange={(v) => onDessertChange({ thickness: v })}
            />
            <AospExpressiveSlider
              size="xs"
              compact
              emphasis
              label="表面雾霜"
              value={dessert.frost}
              min={DESSERT_RANGES.frost[0]}
              max={DESSERT_RANGES.frost[1]}
              step={0.05}
              formatValue={(v) => `${v.toFixed(2)}×`}
              accentHex={theme.primary}
              theme={theme}
              mode={config.mode}
              waveColor={wave}
              sparkleColor={sparkle}
              onChange={(v) => onDessertChange({ frost: v })}
            />
            <AospExpressiveSlider
              size="xs"
              compact
              emphasis
              label="棱镜色散 (RGB)"
              value={dessert.dispersion}
              min={DESSERT_RANGES.dispersion[0]}
              max={DESSERT_RANGES.dispersion[1]}
              step={0.02}
              formatValue={(v) => `${(v * 100).toFixed(0)}%`}
              accentHex={theme.primary}
              theme={theme}
              mode={config.mode}
              waveColor={wave}
              sparkleColor={sparkle}
              onChange={(v) => onDessertChange({ dispersion: v })}
            />
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1"
            style={{ color: theme.onSurfaceVariant }}
          >
            <span>
              当前口味：{activeFlavor.name} · {activeFlavor.note}
              {activeFlavor.paletteOnly ? '（仅 palette 变体）' : ''}
            </span>
            <span className="font-mono tabular-nums text-[11px]">
              Matte / Liquid / Dessert · k=800 ζ=0.6
            </span>
          </div>
        </div>
      </GlassSurface>

      {/* 2. 光学折射展示舞台：可拖拽透镜 + MD3e 控件矩阵 + 悬浮胶囊工具栏 */}
      <div
        ref={stageAreaRef}
        className="relative overflow-hidden rounded-[28px] border p-5 sm:p-8 min-h-[540px] flex flex-col justify-between gap-6"
        style={{
          borderColor: theme.outlineVariant,
          boxShadow: SHADOW.level2,
        }}
      >
        {backdropVisual}

        {/* 顶部悬浮玻璃条：Floating Expressive Toolbar（始终保持边缘折射） */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <GlassSurface
            tier="control"
            material={material}
            theme={theme}
            dessert={dessert}
            radius={999}
            /* §63 统一边缘契约：原 convex + 三通道使 B 通道 scale 30.36 > 半径 26 */
            profile={EDGE_REFRACTION.profile}
            bezel={TOOLBAR_EDGE.bezel}
            refractionStrength={TOOLBAR_EDGE.refraction}
            dispersion={EDGE_REFRACTION.dispersion}
            refraction="always"
            frost={0.14}
            surfaceTint={hexWithAlpha(theme.surface, theme.isDark ? 0.36 : 0.44)}
            className="px-4 py-2"
            style={{
              boxShadow: SHADOW.level2,
              color: theme.onSurface,
            }}
          >
            <div className="flex items-center gap-3">
              <AospRippleSurface
                mode={config.mode}
                color={wave}
                sparkleColor={sparkle}
                hasMask
                maskRadius={16}
                centered
                ariaLabel="上一首"
                onClick={() => {}}
                className="flex h-8 w-8 items-center justify-center rounded-full"
              >
                <SkipBack className="h-4 w-4" />
              </AospRippleSurface>
              <AospRippleSurface
                mode={config.mode}
                color={wave}
                sparkleColor={sparkle}
                hasMask
                maskRadius={18}
                centered
                ariaLabel={playingMedia ? '暂停' : '播放'}
                onClick={() => setPlayingMedia((p) => !p)}
                className="flex h-9 w-9 items-center justify-center rounded-full"
                style={{
                  ...glass.surfaceTint(theme.primary, glass.isDessert ? 0.78 : 0.68, 0.56),
                  color: theme.onPrimary,
                }}
              >
                {playingMedia ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </AospRippleSurface>
              <AospRippleSurface
                mode={config.mode}
                color={wave}
                sparkleColor={sparkle}
                hasMask
                maskRadius={16}
                centered
                ariaLabel="下一首"
                onClick={() => {}}
                className="flex h-8 w-8 items-center justify-center rounded-full"
              >
                <SkipForward className="h-4 w-4" />
              </AospRippleSurface>
              <div className="h-4 w-px bg-current opacity-20" />
              <span className="text-xs font-semibold whitespace-nowrap pr-1">
                Floating Glass Toolbar
              </span>
              <AospRippleSurface
                mode={config.mode}
                color={wave}
                sparkleColor={sparkle}
                hasMask
                maskRadius={16}
                centered
                ariaLabel="收藏"
                onClick={() => setLiked((l) => !l)}
                className="flex h-8 w-8 items-center justify-center rounded-full"
                style={{ color: liked ? theme.primary : undefined }}
              >
                <Heart className="h-4 w-4" />
              </AospRippleSurface>
              <AospRippleSurface
                mode={config.mode}
                color={wave}
                sparkleColor={sparkle}
                hasMask
                maskRadius={16}
                centered
                ariaLabel="分享"
                onClick={() => {}}
                className="flex h-8 w-8 items-center justify-center rounded-full"
              >
                <Share2 className="h-4 w-4" />
              </AospRippleSurface>
            </div>
          </GlassSurface>

          <GlassSurface
            tier="control"
            material={material}
            theme={theme}
            dessert={dessert}
            radius={999}
            /* §63 统一边缘契约：原 convex + 三通道使 scale 27.83 > 半径 16（严重越界） */
            profile={EDGE_REFRACTION.profile}
            bezel={HINT_EDGE.bezel}
            refractionStrength={HINT_EDGE.refraction}
            dispersion={EDGE_REFRACTION.dispersion}
            refraction="always"
            frost={0.12}
            surfaceTint={hexWithAlpha(theme.surface, theme.isDark ? 0.36 : 0.44)}
            className="px-4 py-2"
            style={{
              boxShadow: SHADOW.level1,
              color: theme.onSurface,
            }}
          >
            <div className="flex items-center gap-2 text-xs font-medium whitespace-nowrap">
              <Hand className="h-3.5 w-3.5" />
              <span>拖拽下方透镜圆盘实时观察边缘折射</span>
            </div>
          </GlassSurface>
        </div>

        {/* 可拖拽光学折射放大镜圆盘（Draggable Convex Glass Lens Puck） */}
        <div
          ref={puckOuterRef}
          data-md3e-skip-taffy="1"
          onPointerDown={handlePuckDown}
          onPointerMove={handlePuckMove}
          onPointerUp={handlePuckUp}
          onPointerCancel={handlePuckUp}
          style={{
            position: 'absolute',
            left: '50%',
            top: '46%',
            transform: 'translate(-50%, -50%)',
            zIndex: 25,
            touchAction: 'none',
            cursor: puckHeld ? 'grabbing' : 'grab',
          }}
        >
          <div
            ref={puckWarpTargetRef}
            data-md3e-press-glow="1"
            className="rounded-full"
            style={{ transformOrigin: 'center', willChange: 'transform' }}
          >
            {/* 光学焦散微光投影（随介质折射率增强聚光亮度，位于透镜正下方外部） */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-3 left-1/2 -translate-x-1/2 h-6 w-28 sm:w-36 rounded-full blur-lg transition-opacity duration-200"
              style={{
                backgroundColor: theme.isDark ? 'rgba(200,225,255,0.42)' : 'rgba(255,255,255,0.65)',
                opacity: Math.min(0.85, (puckHeld ? 0.62 : 0.34) * medium.refractionMultiplier),
              }}
            />
            <GlassSurface
              tier="control"
              material={material === 'matte' ? 'liquid' : material}
              theme={theme}
              dessert={dessert}
              radius={999}
              corner="round"
              profile={lensProfile}
              finish="prism"
              ior={medium.nd}
              channelScales={puckChannelScales}
              bezel={puckHeld ? 34 : 30}
              refractionStrength={Math.round((puckHeld ? 44 : 38) * medium.refractionMultiplier)}
              frost={puckHeld ? 0.01 : 0.02}
              dispersion={activeDispersion}
              refraction="always"
              className="h-36 w-36 sm:h-44 sm:w-44 flex items-center justify-center select-none"
              style={{
                boxShadow: puckHeld
                  ? '0 24px 52px rgba(0,0,0,0.38), 0 6px 16px rgba(0,0,0,0.22)'
                  : '0 18px 42px rgba(0,0,0,0.32), 0 4px 12px rgba(0,0,0,0.18)',
                transition: 'box-shadow 180ms ease',
              }}
            >
              <div
                className="flex flex-col items-center justify-center text-center px-3 pointer-events-none"
                style={{
                  color: theme.isDark ? '#ffffff' : '#0f172a',
                  textShadow: theme.isDark
                    ? '0 1px 4px rgba(0,0,0,0.65)'
                    : '0 1px 3px rgba(255,255,255,0.8)',
                }}
              >
                <Sliders className="h-4 w-4 mb-1 opacity-85" />
                <span className="text-xs font-semibold tracking-tight">Optical Lens</span>
                <span className="font-mono text-[10px] opacity-80">Snell n=1.5 · 弹簧拖拽</span>
              </div>
            </GlassSurface>
          </div>
        </div>

        {/* 舞台主展示卡组：L2 果冻交互组件与 MD3e 按钮组直接浮于折射背景之上 */}
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2 gap-5 pt-24 sm:pt-28">
          {/* 卡片 A：MD3e 开关 / 滑块 / AVD 复选框 / 变形加载指示器 */}
          <GlassSurface
            tier="card"
            material={material}
            theme={theme}
            dessert={dessert}
            radius={SHAPE.extraLarge}
            bezel={22}
            refractionStrength={26}
            refraction="always"
            surfaceTint={hexWithAlpha(theme.surface, theme.isDark ? 0.34 : 0.42)}
            className="p-5"
            style={{
              boxShadow: SHADOW.level2,
            }}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-semibold" style={{ color: theme.onSurface }}>
                    Expressive 交互控件矩阵
                  </h3>
                  <p className="text-xs" style={{ color: theme.onSurfaceVariant }}>
                    按压时驱动圆角弹簧与玻璃折射厚度脉冲
                  </p>
                </div>
                <M3LoadingIndicator
                  theme={theme}
                  contained
                  running={playingMedia}
                  indicatorSize={28}
                  containerSize={40}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 py-1">
                <div className="flex items-center gap-3">
                  <AospExpressiveSwitch
                    checked={demoSwitch}
                    onChange={setDemoSwitch}
                    ariaLabel="舞台示例开关"
                    mode={config.mode}
                    waveColor={wave}
                    sparkleColor={sparkle}
                    sparkleStrength={config.sparkleStrength}
                    distortionStrength={config.distortionStrength}
                    systemUiShape={config.systemUiShape}
                    speedMultiplier={config.speedMultiplier}
                    densityScale={config.densityScale}
                    accentHex={theme.primary}
                    onPrimaryHex={theme.onPrimary}
                    inactiveTrackHex={theme.surfaceContainerHighest}
                    outlineHex={theme.outline}
                    thumbUncheckedHex={theme.outline}
                    thumbUncheckedIconHex={theme.surfaceContainerHighest}
                  />
                  <span className="text-xs font-medium" style={{ color: theme.onSurface }}>
                    FastSpatial Switch
                  </span>
                </div>

                <AospRippleSurface
                  mode={config.mode}
                  color={wave}
                  sparkleColor={sparkle}
                  hasMask
                  maskRadius={18}
                  onClick={() =>
                    setDemoCheck((c) =>
                      c === 'unchecked' ? 'checked' : c === 'checked' ? 'indeterminate' : 'unchecked',
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-full px-3 py-1.5"
                  style={{
                    ...glass.frostedTrack(theme.surfaceContainerHigh, 0.36),
                    color: theme.onSurface,
                  }}
                >
                  <MdcCheckboxAvd
                    state={demoCheck}
                    size={26}
                    boxColor={theme.primary}
                    iconColor={theme.onPrimary}
                    outlineColor={theme.onSurfaceVariant}
                    ariaLabel="三态 AVD 复选框"
                  />
                  <span className="text-xs font-medium">AVD Checkbox</span>
                </AospRippleSurface>
              </div>

              <AospExpressiveSlider
                label={`Expressive 滑块 (${material === 'matte' ? '2dp 按压压扁' : '按压瞬时清透透镜'} + 6dp 轨道间隙)`}
                value={demoSlider}
                min={0}
                max={100}
                step={1}
                unit="%"
                size="m"
                accentHex={theme.primary}
                theme={theme}
                mode={config.mode}
                waveColor={wave}
                sparkleColor={sparkle}
                onChange={setDemoSlider}
              />

              {/* §58 波浪式播放条：波形逐帧滚动，玻璃滑块按下时直接折射它下方的
                  实时波形（backdrop root 内先绘制的内容），而不是静态快照。 */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2 text-[11px]" style={{ color: theme.onSurfaceVariant }}>
                  <span className="font-semibold">波浪式播放条 · 实时折射源</span>
                  <span className="font-mono">λ=40dp · 1λ/1000ms</span>
                </div>
                <WavyPlaybackBar theme={theme} embedded />
              </div>
            </div>
          </GlassSurface>

          {/* 卡片 B：MD3e 连通按钮组 + 分体按钮 */}
          <GlassSurface
            tier="card"
            material={material}
            theme={theme}
            dessert={dessert}
            radius={SHAPE.extraLarge}
            bezel={22}
            refractionStrength={26}
            refraction="always"
            surfaceTint={hexWithAlpha(theme.surface, theme.isDark ? 0.34 : 0.42)}
            className="p-5"
            style={{
              boxShadow: SHADOW.level2,
            }}
          >
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-base font-semibold" style={{ color: theme.onSurface }}>
                  MaterialButtonGroup &amp; SplitButton
                </h3>
                <p className="text-xs" style={{ color: theme.onSurfaceVariant }}>
                  邻项挤压变形 + 200ms Overshoot 展开角标，置于真实光学玻璃表面
                </p>
              </div>
              <MaterialButtonGroupDemo theme={theme} embedded />
              <div className="pt-1">
                <SplitButtonDemo theme={theme} embedded />
              </div>
            </div>
          </GlassSurface>
        </div>
      </div>

      {/* 3. 可拖拽液态水滴吸附融合实验室（GlassEffectContainer / smin + 滞回状态机） */}
      <GlassSurface
        tier="card"
        material={material}
        theme={theme}
        dessert={dessert}
        radius={SHAPE.extraLarge}
        refraction="never"
        className="p-5"
        style={{ boxShadow: SHADOW.level1 }}
      >
        <LiquidDropletFusionLab
          theme={theme}
          config={config}
          material={material}
          dessert={dessert}
          blurPx={glass.blurPx}
          backdropVisual={backdropVisual}
        />
      </GlassSurface>

      {/* 4. iOS 26 流体磁吸分段透镜胶囊（Fluid Magnetic Segmented Lens Pill） */}
      <GlassSurface
        tier="card"
        material={material}
        theme={theme}
        dessert={dessert}
        radius={SHAPE.extraLarge}
        refraction="never"
        className="p-5"
        style={{ boxShadow: SHADOW.level1 }}
      >
        <div className="space-y-4">
          <div>
            <h3 className="font-display text-base font-semibold" style={{ color: theme.onSurface }}>
              流体磁吸分段透镜胶囊（Fluid Segmented Lens Pill）
            </h3>
            <p className="text-xs leading-relaxed" style={{ color: theme.onSurfaceVariant }}>
              模拟 iOS 26 液态玻璃分段控件：按住滑块水平拖动时会抬升并放大边缘折射，随速度面积守恒拉伸、越界橡胶阻尼回弹，松手按 Expressive 弹簧吸附落位。
            </p>
          </div>
          <div
            className="relative overflow-hidden rounded-2xl border p-5 sm:p-7"
            style={{ borderColor: theme.outlineVariant }}
          >
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none opacity-85">
              {backdropVisual}
            </div>
            <div className="relative z-10 mx-auto max-w-xl">
              <FluidSegmentedLensPill
                theme={theme}
                material={material}
                dessert={dessert}
              />
            </div>
          </div>
        </div>
      </GlassSurface>
    </div>
  );
};
