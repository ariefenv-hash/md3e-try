"use client";
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Hand, Pause, Play, RotateCcw } from '../icons';
import {
  buildM3Theme,
  hexToRgbaWave,
  hexWithAlpha,
  M3ThemeTokens,
  ThemeVariant,
} from '../aosp/dynamicColor';
import {
  AOSP_MAX_RIPPLES,
  AOSP_RIPPLE_VIEW_DURATION,
  AOSP_MEDIA_TOUCH_RIPPLE_DURATION,
  AOSP_AUTH_RIPPLE_DURATION,
  AospRippleEngineMode,
  effectiveRasterDpr,
  FrameworkUniformSnapshot,
  RippleColorRGBA,
  RippleSession,
  SystemUiRippleShape,
  WebGL2RippleRenderer,
} from '../aosp/RippleEngine';
import { GlassSurface } from '../glass/GlassSurface';
import { useGlassControlStyle } from '../glass/glassControlStyles';
import { AospExpressiveSlider } from './AospExpressiveSlider';
import { M3Button, M3CheckboxRow, M3SegmentedGroup } from './m3/M3Primitives';

export interface ColorPreset {
  id: string;
  label: string;
  hex: string;
  isMonochrome?: boolean;
  lightWave: RippleColorRGBA;
  darkWave: RippleColorRGBA;
}

/** Palette id reserved for the accent extracted from wallpaper or custom color picker. */
export const AMBIENT_PRESET_ID = '__ambient';

export const COLOR_PRESETS: ColorPreset[] = [
  {
    id: 'indigo',
    label: 'Material Indigo',
    hex: '#4F46E5',
    lightWave: { r: 0.31, g: 0.275, b: 0.898, a: 0.24 },
    darkWave: { r: 0.506, g: 0.549, b: 0.973, a: 0.28 },
  },
  {
    id: 'teal',
    label: 'Dynamic Teal',
    hex: '#0D9488',
    lightWave: { r: 0.051, g: 0.58, b: 0.533, a: 0.24 },
    darkWave: { r: 0.176, g: 0.831, b: 0.749, a: 0.28 },
  },
  {
    id: 'rose',
    label: 'Pixel Coral',
    hex: '#E11D48',
    lightWave: { r: 0.882, g: 0.114, b: 0.282, a: 0.24 },
    darkWave: { r: 0.984, g: 0.443, b: 0.522, a: 0.28 },
  },
  {
    id: 'amber',
    label: 'Warm Amber',
    hex: '#D97706',
    lightWave: { r: 0.851, g: 0.467, b: 0.024, a: 0.24 },
    darkWave: { r: 0.984, g: 0.749, b: 0.141, a: 0.28 },
  },
  {
    id: 'neutral',
    label: 'AOSP System',
    hex: '#64748B',
    isMonochrome: true,
    lightWave: { r: 0.06, g: 0.09, b: 0.16, a: 0.18 },
    darkWave: { r: 1.0, g: 1.0, b: 1.0, a: 0.26 },
  },
];

export interface LabConfigState {
  mode: AospRippleEngineMode;
  presetId: string;
  themeVariant: ThemeVariant;
  /**
   * Monochrome 单色开关（第 34 轮改判：独立布尔，接线包版 AmbientBackdrop
   * 右栏「启用 Monochrome 单色」按钮）。undefined = 未显式覆盖，回落到
   * presetId 自带语义（AOSP System 预设天然单色）；显式 true/false 时覆盖。
   */
  isMonochrome?: boolean;
  /** Seed extracted from ambient wallpaper or picked manually. */
  customAccentHex?: string;
  customAccentLabel?: string;
  /**
   * 壁纸取色管线发布的种子候选（AmbientBackdrop：MCU QuantizerWsmeans + Score.java）。
   * 铁律四：其它需要种子输入的组件（如配色方案圆形预览）必须消费本字段，
   * 禁止另建平行演示输入。
   */
  wallpaperSeeds?: { name: string; hex: string; desc: string }[];
  waveAlpha: number;
  sparkleAlpha: number;
  sparkleStrength: number;
  distortionStrength: number;
  systemUiShape: SystemUiRippleShape;
  densityScale: number;
  speedMultiplier: number;
  /** SystemUI 模式效果时长。默认 1750ms = RippleView.kt L46 默认值（充电涟漪即用此值）。 */
  systemUiDurationMs: number;
  hasMask: boolean;
  maskRadius: number;
  autoRadius: boolean;
  manualRadius: number;
  showMathOverlay: boolean;
}

export function resolveSeedHex(config: LabConfigState): {
  hex: string;
  label: string;
  isMonochrome: boolean;
} {
  const found = COLOR_PRESETS.find((p) => p.id === config.presetId);
  if (found) {
    return {
      hex: found.hex,
      label: found.label,
      isMonochrome: config.isMonochrome ?? Boolean(found.isMonochrome),
    };
  }
  if (config.customAccentHex) {
    return {
      hex: config.customAccentHex,
      label: config.customAccentLabel ?? 'Ambient Theme',
      isMonochrome: config.isMonochrome ?? false,
    };
  }
  return {
    hex: COLOR_PRESETS[0].hex,
    label: COLOR_PRESETS[0].label,
    isMonochrome: config.isMonochrome ?? false,
  };
}

export function resolveTheme(config: LabConfigState, isDark: boolean): M3ThemeTokens {
  const { hex, isMonochrome } = resolveSeedHex(config);
  return buildM3Theme(hex, config.themeVariant ?? 'tonal_spot', isDark, { isMonochrome });
}

export function resolveAccent(config: LabConfigState): ColorPreset {
  const seed = resolveSeedHex(config);
  const lightTheme = buildM3Theme(seed.hex, config.themeVariant ?? 'tonal_spot', false, {
    isMonochrome: seed.isMonochrome,
  });
  const darkTheme = buildM3Theme(seed.hex, config.themeVariant ?? 'tonal_spot', true, {
    isMonochrome: seed.isMonochrome,
  });
  return {
    id: config.presetId === AMBIENT_PRESET_ID ? AMBIENT_PRESET_ID : seed.label,
    label: seed.label,
    hex: lightTheme.primary,
    isMonochrome: seed.isMonochrome,
    lightWave: hexToRgbaWave(lightTheme.primary, 0.24),
    darkWave: hexToRgbaWave(darkTheme.primary, 0.28),
  };
}

interface InteractiveLabProps {
  isDark: boolean;
  config: LabConfigState;
  theme?: M3ThemeTokens;
  onConfigChange: React.Dispatch<React.SetStateAction<LabConfigState>>;
  onTelemetryUpdate: (snapshot: FrameworkUniformSnapshot | null) => void;
}

export const DEFAULT_LAB_CONFIG: LabConfigState = {
  mode: 'framework',
  presetId: 'indigo',
  themeVariant: 'tonal_spot',
  waveAlpha: 0.26,
  sparkleAlpha: 0.553, // AOSP DEFAULT_EFFECT_COLOR 0x8d / 255
  sparkleStrength: 0.3, // AOSP SystemUI RIPPLE_SPARKLE_STRENGTH
  distortionStrength: 1.0,
  systemUiShape: 'circle',
  densityScale: 2.1, // AOSP RippleShader.java densityScale = 2.1f
  speedMultiplier: 1.0,
  systemUiDurationMs: AOSP_RIPPLE_VIEW_DURATION, // RippleView.kt L46 默认 1750ms（充电涟漪）
  hasMask: true,
  maskRadius: 24,
  autoRadius: true,
  manualRadius: 220,
  showMathOverlay: true,
  wallpaperSeeds: undefined,
};

export const InteractiveLab: React.FC<InteractiveLabProps> = ({
  isDark,
  config,
  theme: themeProp,
  onConfigChange,
  onTelemetryUpdate,
}) => {
  const theme = themeProp ?? resolveTheme(config, isDark);
  const glass = useGlassControlStyle(theme);

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<WebGL2RippleRenderer | null>(null);
  const sessionsRef = useRef<RippleSession[]>([]);
  /** 第 23 轮修复：按 pointerId 记账的舞台按压 session（多指/快速连点各自独立释放） */
  const pointerSessionsRef = useRef<Map<number, RippleSession>>(new Map());
  /** 第 23 轮修复：按 session id 记账的演示释放定时器（旧实现单槽 demoTimerRef，
   *  快速连点“触发点击/长按”会 clearTimeout 掉上一个 session 的释放定时器，
   *  导致它永远停留在 HOLDING——framework 模式下填充层（底色）永久铺在舞台底部 */
  const demoTimersRef = useRef<Map<number, number>>(new Map());
  const nextIdRef = useRef(1);
  const rafRef = useRef<number | null>(null);
  const onTelemetryUpdateRef = useRef(onTelemetryUpdate);
  const configRef = useRef(config);
  const isDarkRef = useRef(isDark);
  useEffect(() => {
    onTelemetryUpdateRef.current = onTelemetryUpdate;
    configRef.current = config;
    isDarkRef.current = isDark;
  });

  const [webglSupported, setWebglSupported] = useState(true);
  const [telemetry, setTelemetry] = useState<FrameworkUniformSnapshot | null>(null);
  const [activeCount, setActiveCount] = useState(0);
  const [isHoldingDemo, setIsHoldingDemo] = useState(false);
  const [stageSize, setStageSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const update = () => {
      const r = stage.getBoundingClientRect();
      setStageSize({ w: r.width, h: r.height });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);

  const getActiveWaveColor = useCallback((): RippleColorRGBA => {
    const c = configRef.current;
    const activeTheme = resolveTheme(c, isDarkRef.current);
    return hexToRgbaWave(activeTheme.primary, c.waveAlpha);
  }, []);

  // render 期从 props 直接推导，避免在渲染中访问 ref（react-hooks/refs）
  const renderTheme = themeProp ?? resolveTheme(config, isDark);
  const renderWaveColor = hexToRgbaWave(renderTheme.primary, config.waveAlpha);

  const renderFrameRef = useRef<() => void>(() => {});

  const renderFrame = useCallback(() => {
    const stage = stageRef.current;
    const renderer = rendererRef.current;
    if (!stage || !renderer) {
      rafRef.current = null;
      return;
    }

    const rect = stage.getBoundingClientRect();
    // 第 26 轮：大面积 WebGL 舞台 cap 由 2.5 提到 4（覆盖 2x 屏 200% 缩放），
    // 捏合缩放同样计入但被 cap 限幅 —— 软边涟漪下更高分辨率收益递减，限幅保帧率
    const dpr = effectiveRasterDpr(4);
    const now = performance.now();
    const sessions = sessionsRef.current;

    // 第 23 轮防漏保险：任何 HOLDING 超过 15s 的 session（无论何种未来泄漏路径）
    // 强制释放——AOSP 语义里 hold 只应持续到用户抬手，演示最长 1.2s。
    for (const s of sessions) {
      if (s.isHolding && now - s.startTimeMs > 15000) {
        s.release(now);
      }
    }

    renderer.renderSessions(sessions, rect.width, rect.height, dpr, now);

    const alive = sessions.filter((s) => !s.finished);
    // 修复报告缺陷 #8：会话收尾当帧同步输出最终快照，避免遥测滞后一帧
    const finishedLast =
      alive.length === 0 && sessions.length > 0
        ? sessions[sessions.length - 1]
        : null;
    sessionsRef.current = alive;
    setActiveCount(alive.length);

    if (alive.length > 0) {
      const latest = alive[alive.length - 1];
      const snap = latest.getTelemetry(now);
      setTelemetry(snap);
      onTelemetryUpdateRef.current(snap);
      rafRef.current = requestAnimationFrame(() => renderFrameRef.current());
    } else if (finishedLast) {
      const snap = finishedLast.getTelemetry(now);
      setTelemetry(snap);
      onTelemetryUpdateRef.current(snap);
      rafRef.current = null;
    } else {
      setTelemetry(null);
      onTelemetryUpdateRef.current(null);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    renderFrameRef.current = renderFrame;
  }, [renderFrame]);

  const ensureLoop = useCallback(() => {
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(() => renderFrameRef.current());
    }
  }, []);

  const spawnRippleAt = useCallback(
    (xCss: number, yCss: number, holdMs?: number) => {
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      // 与 tick 同口径（cap 4）
      const dpr = effectiveRasterDpr(4);
      const c = configRef.current;

      if (sessionsRef.current.length >= AOSP_MAX_RIPPLES) {
        const evicted = sessionsRef.current.shift();
        // 第 23 轮：被挤出的 session 若还有待触发的释放定时器，一并清账
        if (evicted) {
          const pending = demoTimersRef.current.get(evicted.id);
          if (pending !== undefined) {
            window.clearTimeout(pending);
            demoTimersRef.current.delete(evicted.id);
          }
        }
      }

      const session = new RippleSession(
        nextIdRef.current++,
        {
          mode: c.mode,
          touchX: xCss,
          touchY: yCss,
          originX: rect.width * 0.5,
          originY: rect.height * 0.5,
          width: rect.width,
          height: rect.height,
          dpr,
          maxRadiusOverride: c.autoRadius ? null : c.manualRadius,
          color: getActiveWaveColor(),
          sparkleColor: { r: 1, g: 1, b: 1, a: c.sparkleAlpha },
          sparkleStrength: c.sparkleStrength,
          distortionStrength: c.distortionStrength,
          systemUiShape: c.systemUiShape,
          hasMask: c.hasMask,
          maskRadius: c.maskRadius,
          densityScale: c.densityScale,
          speedMultiplier: c.speedMultiplier,
          durationMs: c.systemUiDurationMs,
        },
        performance.now()
      );

      sessionsRef.current.push(session);
      ensureLoop();

      if (typeof holdMs === 'number') {
        // 第 23 轮：释放定时器按 session 各自记账（旧单槽实现会被下一次点击
        // clearTimeout，前一个 session 永不释放 → 底色残留）。同 session 重入
        // （理论不发生）只重置自己的定时器，不影响其他在途 session。
        const existing = demoTimersRef.current.get(session.id);
        if (existing !== undefined) window.clearTimeout(existing);
        const timer = window.setTimeout(() => {
          demoTimersRef.current.delete(session.id);
          session.release(performance.now());
          if (demoTimersRef.current.size === 0) {
            setIsHoldingDemo(false);
          }
          ensureLoop();
        }, holdMs);
        demoTimersRef.current.set(session.id, timer);
      }

      return session;
    },
    [ensureLoop, getActiveWaveColor]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new WebGL2RippleRenderer(canvas);
    rendererRef.current = renderer;
    setWebglSupported(renderer.isSupported());

    const timer = window.setTimeout(() => {
      const stage = stageRef.current;
      if (stage) {
        const rect = stage.getBoundingClientRect();
        spawnRippleAt(rect.width * 0.38, rect.height * 0.45, 220);
      }
    }, 240);

    return () => {
      window.clearTimeout(timer);
      // 第 23 轮：卸载时清空全部演示定时器，避免卸载后 setState / 释放已死 session
      demoTimersRef.current.forEach((t) => window.clearTimeout(t));
      demoTimersRef.current.clear();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      renderer.dispose();
    };
  }, [spawnRippleAt]);

  useEffect(() => {
    for (const s of sessionsRef.current) {
      s.updateConfig({
        color: getActiveWaveColor(),
        sparkleColor: { r: 1, g: 1, b: 1, a: config.sparkleAlpha },
        sparkleStrength: config.sparkleStrength,
        distortionStrength: config.distortionStrength,
        systemUiShape: config.systemUiShape,
        hasMask: config.hasMask,
        maskRadius: config.maskRadius,
        maxRadiusOverride: config.autoRadius ? null : config.manualRadius,
        densityScale: config.densityScale,
        speedMultiplier: config.speedMultiplier,
        durationMs: config.systemUiDurationMs,
      });
    }
  }, [config, isDark, getActiveWaveColor]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const session = spawnRippleAt(e.clientX - rect.left, e.clientY - rect.top);
    if (session) {
      // 第 23 轮：多指/快速连点各 pointer 独立记账，抬手只释放自己的 session
      pointerSessionsRef.current.set(e.pointerId, session);
    }
  };

  const handlePointerRelease = (e?: React.PointerEvent<HTMLDivElement>) => {
    // 第 23 轮：只释放触发事件的 pointer 自己的 session（旧实现只释放最后一个，
    // 多指场景下先前 pointer 的 session 泄漏为永久底色）；pointerleave 时
    // 未带事件的路径释放全部在按 session（对应官方 md-ripple "移出即释放"语义）。
    if (e && pointerSessionsRef.current.size > 0) {
      const own = pointerSessionsRef.current.get(e.pointerId);
      if (own) {
        own.release(performance.now());
        pointerSessionsRef.current.delete(e.pointerId);
        return;
      }
    }
    if (!e || pointerSessionsRef.current.size === 0) {
      pointerSessionsRef.current.forEach((s) => s.release(performance.now()));
      pointerSessionsRef.current.clear();
    }
  };

  const triggerCenterTap = () => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    spawnRippleAt(rect.width * 0.32, rect.height * 0.4, 80);
  };

  const triggerLongHoldDemo = () => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    setIsHoldingDemo(true);
    spawnRippleAt(rect.width * 0.65, rect.height * 0.56, 1200);
  };

  const resetDefaults = () => {
    onConfigChange(DEFAULT_LAB_CONFIG);
  };

  const waveColor = renderWaveColor;
  const sparkleColor = { r: 1, g: 1, b: 1, a: config.sparkleAlpha };

  return (
    <section id="lab" className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left Interactive WebGL2 Stage */}
      <div className="lg:col-span-8 flex flex-col gap-4">
        <div
          ref={stageRef}
          role="application"
          aria-label="AOSP Ripple Shader Interactive Canvas"
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerRelease}
          onPointerCancel={handlePointerRelease}
          onPointerLeave={handlePointerRelease}
          style={{
            borderRadius: config.hasMask ? `${config.maskRadius}px` : '0px',
            ...(glass.isGlass
              ? glass.surfaceTint(theme.surfaceContainerLow, 0.56, 0.45)
              : { backgroundColor: theme.surfaceContainerLow }),
            borderColor: hexWithAlpha(theme.outlineVariant, glass.isGlass ? 0.55 : 1),
          }}
          className={`relative min-h-[420px] lg:min-h-[480px] w-full select-none cursor-crosshair border shadow-sm transition-[border-radius] duration-200 ${
            config.hasMask ? 'overflow-hidden' : 'overflow-visible'
          }`}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-40 dark:opacity-25"
            style={{
              backgroundImage:
                'radial-gradient(circle, rgba(100,116,139,0.28) 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          />

          <div className="pointer-events-none relative z-10 flex h-full min-h-[420px] lg:min-h-[480px] flex-col justify-between p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: theme.onSurfaceVariant }}>
              <div className="flex items-center gap-2">
                <span className="font-medium" style={{ color: theme.onSurface }}>
                  {config.mode === 'framework'
                    ? 'RippleDrawable · STYLE_PATTERNED'
                    : 'SystemUI · SurfaceEffects RippleShader'}
                </span>
                <span aria-hidden="true">·</span>
                <span>WebGL2 GLSL ES 3.00</span>
              </div>
              <span className="font-mono tabular-nums">
                Active Sessions: {activeCount}/{AOSP_MAX_RIPPLES}
              </span>
            </div>

            <div className="mx-auto my-auto max-w-md text-center">
              <div
                className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-700"
                style={{
                  backgroundColor: theme.primaryContainer,
                  color: theme.onPrimaryContainer,
                }}
              >
                <Hand className="h-5 w-5" />
              </div>
              <p className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                点击或长按画布任意位置触发 AOSP 涟漪
              </p>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                {config.mode === 'framework'
                  ? '短按触发 450ms 入场 + 375ms 退场；长按保持 progress=0.5 观察长达 7000ms 噪声闪烁过程'
                  : `SystemUI 模式：单段 STANDARD 缓动全程 ${config.systemUiDurationMs}ms（RippleView 默认/媒体/解锁真实取值表），可在右侧切换`}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              <span>
                {config.mode === 'framework'
                  ? 'ENTER 450ms (0.4, 0, 0.2, 1) · EXIT 375ms (Linear)'
                  : `STANDARD (0.2, 0, 0, 1) · ${config.systemUiDurationMs} ms · Shape: ${config.systemUiShape.toUpperCase()}`}
              </span>
              <span>
                {config.hasMask
                  ? `Mask: RoundedRect(${config.maskRadius}px)`
                  : 'Mask: Unbounded (in_hasMask = 0)'}
              </span>
            </div>
          </div>

          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 h-full w-full"
          />

          {config.showMathOverlay && telemetry && stageSize && (
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-30 h-full w-full"
              viewBox={`0 0 ${stageSize.w} ${stageSize.h}`}
            >
              <circle
                cx={stageSize.w * 0.5}
                cy={stageSize.h * 0.5}
                r={3.5}
                fill="none"
                stroke="#64748b"
                strokeWidth={1.25}
              />
              {config.mode === 'framework' && (
                <>
                  <line
                    x1={telemetry.centerX}
                    y1={telemetry.centerY}
                    x2={stageSize.w * 0.5}
                    y2={stageSize.h * 0.5}
                    stroke={theme.primary}
                    strokeDasharray="4 4"
                    strokeWidth={1}
                    opacity={0.75}
                  />
                  <circle
                    cx={telemetry.centerX}
                    cy={telemetry.centerY}
                    r={4}
                    fill={theme.primary}
                  />
                  <circle
                    cx={telemetry.centerX}
                    cy={telemetry.centerY}
                    r={
                      (telemetry.maxRadius * telemetry.scaleIn) /
                      effectiveRasterDpr(4)
                    }
                    fill="none"
                    stroke={theme.primary}
                    strokeWidth={1}
                    strokeDasharray="6 4"
                    opacity={0.55}
                  />
                </>
              )}
            </svg>
          )}

          {!webglSupported && (
            <div
              className="absolute inset-0 z-40 flex items-center justify-center p-6 text-center"
              style={
                glass.isGlass
                  ? glass.frostedTrack(theme.surfaceContainerHigh, 0.88)
                  : { backgroundColor: theme.surfaceContainerHigh }
              }
            >
              <p className="text-sm" style={{ color: theme.isDark ? '#f2b8b5' : '#b3261e' }}>
                当前浏览器环境不支持 WebGL2，无法运行 AOSP GLSL ES 3.00 着色器。
              </p>
            </div>
          )}
        </div>

        {/* Live Uniform Telemetry Bar */}
        <GlassSurface tier="card" theme={theme} radius={16} refraction="never" className="grid grid-cols-2 sm:grid-cols-5 gap-3 px-4 py-3 text-xs">
          <div>
            <div style={{ color: theme.onSurfaceVariant }}>State</div>
            <div className="mt-0.5 font-mono font-semibold tabular-nums" style={{ color: theme.onSurface }}>
              {telemetry ? telemetry.stage : 'IDLE'}
            </div>
          </div>
          <div>
            <div style={{ color: theme.onSurfaceVariant }}>in_progress</div>
            <div
              className="mt-0.5 font-mono font-semibold tabular-nums"
              style={{ color: theme.primary }}
            >
              {telemetry ? telemetry.progress.toFixed(3) : '0.000'}
            </div>
          </div>
          <div>
            <div style={{ color: theme.onSurfaceVariant }}>in_noisePhase</div>
            <div className="mt-0.5 font-mono font-semibold tabular-nums" style={{ color: theme.onSurface }}>
              {telemetry ? telemetry.inNoisePhase.toFixed(4) : '0.0000'}
            </div>
          </div>
          <div>
            <div style={{ color: theme.onSurfaceVariant }}>Sparkle Alpha</div>
            <div className="mt-0.5 font-mono font-semibold tabular-nums" style={{ color: theme.onSurface }}>
              {telemetry
                ? Math.min(telemetry.fadeIn, 1 - telemetry.fadeOutNoise).toFixed(3)
                : '0.000'}
            </div>
          </div>
          <div>
            <div style={{ color: theme.onSurfaceVariant }}>Elapsed</div>
            <div className="mt-0.5 font-mono font-semibold tabular-nums" style={{ color: theme.onSurface }}>
              {telemetry ? `${Math.round(telemetry.elapsedMs)} ms` : '0 ms'}
            </div>
          </div>
        </GlassSurface>
      </div>

      {/* Right Parameter & Shader Deck */}
      <GlassSurface tier="card" theme={theme} radius={16} refraction="never" className="lg:col-span-4 flex flex-col justify-between p-5 shadow-sm">
        <div className="space-y-5">
          {/* Engine Mode Segmented Switch */}
          <div>
            <label className="block text-xs font-medium mb-2" style={{ color: theme.onSurfaceVariant }}>
              AOSP 着色器引擎
            </label>
            <M3SegmentedGroup
              theme={theme}
              ariaLabel="AOSP 着色器引擎"
              rippleMode={config.mode}
              compact
              value={config.mode}
              onChange={(mode) => onConfigChange((prev) => ({ ...prev, mode }))}
              options={[
                { value: 'framework', label: 'Framework Java' },
                { value: 'systemui', label: 'SystemUI Kt' },
              ]}
            />
          </div>

          {config.mode === 'systemui' && (
            <div className="space-y-4">
              <div>
                <span className="block text-xs font-medium mb-2" style={{ color: theme.onSurfaceVariant }}>
                  效果时长（AOSP 真实调用方取值表）
                </span>
                <M3SegmentedGroup
                  theme={theme}
                  ariaLabel="SystemUI 效果时长"
                  rippleMode={config.mode}
                  compact
                  value={String(config.systemUiDurationMs)}
                  onChange={(v) =>
                    onConfigChange((prev) => ({
                      ...prev,
                      systemUiDurationMs: Number(v),
                    }))
                  }
                  options={[
                    { value: String(AOSP_RIPPLE_VIEW_DURATION), label: '默认 · 1750ms' },
                    { value: String(AOSP_MEDIA_TOUCH_RIPPLE_DURATION), label: '媒体 · 1500ms' },
                    { value: String(AOSP_AUTH_RIPPLE_DURATION), label: '解锁 · 800ms' },
                  ]}
                />
                <p className="mt-1.5 text-[10px] leading-relaxed" style={{ color: theme.onSurfaceVariant }}>
                  SystemUI surfaceeffects 库不内置默认时长（RippleAnimationConfig.duration
                  由调用方指定）；真实取值 = RippleView 默认 1750ms / 媒体触控 1500ms /
                  解锁 800ms。
                </p>
              </div>
              <div>
                <span className="block text-xs font-medium mb-2" style={{ color: theme.onSurfaceVariant }}>
                  SDF 几何形态 (RippleShape)
                </span>
                <M3SegmentedGroup
                  theme={theme}
                  ariaLabel="SDF 几何形态"
                  rippleMode={config.mode}
                  compact
                  value={config.systemUiShape}
                  onChange={(shape) =>
                    onConfigChange((prev) => ({ ...prev, systemUiShape: shape }))
                  }
                  options={[
                    { value: 'circle', label: 'Circle' },
                    { value: 'rounded_box', label: 'Rounded' },
                    { value: 'ellipse', label: 'Ellipse' },
                  ]}
                />
              </div>
            </div>
          )}

          {/* Sliders */}
          <div className="space-y-3">
            <AospExpressiveSlider
              size="xs"
              compact
              mode={config.mode}
              waveColor={waveColor}
              sparkleColor={sparkleColor}
              sparkleStrength={config.sparkleStrength}
              distortionStrength={config.distortionStrength}
              systemUiShape={config.systemUiShape}
              speedMultiplier={config.speedMultiplier}
              densityScale={config.densityScale}
              accentHex={theme.primary}
              theme={theme}
              label="时间倍率 (Playback Speed)"
              value={config.speedMultiplier}
              min={0.15}
              max={2.0}
              step={0.05}
              formatValue={(v) => `${v.toFixed(2)}×`}
              onChange={(v) =>
                onConfigChange((prev) => ({ ...prev, speedMultiplier: v }))
              }
            />

            <AospExpressiveSlider
              size="xs"
              compact
              mode={config.mode}
              waveColor={waveColor}
              sparkleColor={sparkleColor}
              sparkleStrength={config.sparkleStrength}
              distortionStrength={config.distortionStrength}
              systemUiShape={config.systemUiShape}
              speedMultiplier={config.speedMultiplier}
              densityScale={config.densityScale}
              accentHex={theme.primary}
              theme={theme}
              label="波纹不透明度 (in_color.a)"
              value={config.waveAlpha}
              min={0.05}
              max={0.65}
              step={0.01}
              formatValue={(v) => v.toFixed(2)}
              onChange={(v) =>
                onConfigChange((prev) => ({ ...prev, waveAlpha: v }))
              }
            />

            {config.mode === 'framework' ? (
              <AospExpressiveSlider
                size="xs"
                compact
                mode={config.mode}
                waveColor={waveColor}
                sparkleColor={sparkleColor}
                sparkleStrength={config.sparkleStrength}
                distortionStrength={config.distortionStrength}
                systemUiShape={config.systemUiShape}
                speedMultiplier={config.speedMultiplier}
                densityScale={config.densityScale}
                accentHex={theme.primary}
                theme={theme}
                label="星斑透明度 (in_sparkleColor.a)"
                value={config.sparkleAlpha}
                min={0}
                max={1}
                step={0.01}
                formatValue={(v) => v.toFixed(3)}
                onChange={(v) =>
                  onConfigChange((prev) => ({ ...prev, sparkleAlpha: v }))
                }
              />
            ) : (
              <>
                <AospExpressiveSlider
                  size="xs"
                  compact
                  mode={config.mode}
                  waveColor={waveColor}
                  sparkleColor={sparkleColor}
                  sparkleStrength={config.sparkleStrength}
                  distortionStrength={config.distortionStrength}
                  systemUiShape={config.systemUiShape}
                  speedMultiplier={config.speedMultiplier}
                  densityScale={config.densityScale}
                  accentHex={theme.primary}
                  theme={theme}
                  label="星斑强度 (in_sparkle_strength)"
                  value={config.sparkleStrength}
                  min={0}
                  max={1}
                  step={0.02}
                  formatValue={(v) => v.toFixed(2)}
                  onChange={(v) =>
                    onConfigChange((prev) => ({ ...prev, sparkleStrength: v }))
                  }
                />
                <AospExpressiveSlider
                  size="xs"
                  compact
                  mode={config.mode}
                  waveColor={waveColor}
                  sparkleColor={sparkleColor}
                  sparkleStrength={config.sparkleStrength}
                  distortionStrength={config.distortionStrength}
                  systemUiShape={config.systemUiShape}
                  speedMultiplier={config.speedMultiplier}
                  densityScale={config.densityScale}
                  accentHex={theme.primary}
                  theme={theme}
                  label="边缘扰动 (distortionStrength)"
                  value={config.distortionStrength}
                  min={0}
                  max={1.5}
                  step={0.05}
                  formatValue={(v) => v.toFixed(2)}
                  onChange={(v) =>
                    onConfigChange((prev) => ({ ...prev, distortionStrength: v }))
                  }
                />
              </>
            )}

            <AospExpressiveSlider
              size="xs"
              compact
              mode={config.mode}
              waveColor={waveColor}
              sparkleColor={sparkleColor}
              sparkleStrength={config.sparkleStrength}
              distortionStrength={config.distortionStrength}
              systemUiShape={config.systemUiShape}
              speedMultiplier={config.speedMultiplier}
              densityScale={config.densityScale}
              accentHex={theme.primary}
              theme={theme}
              label="噪声颗粒尺度 (densityScale)"
              value={config.densityScale}
              min={1.0}
              max={6.0}
              step={0.1}
              formatValue={(v) => `${v.toFixed(1)} px`}
              onChange={(v) =>
                onConfigChange((prev) => ({ ...prev, densityScale: v }))
              }
            />

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-600 dark:text-slate-300">
                  扩散半径 (computeRadius)
                </span>
                <M3CheckboxRow
                  theme={theme}
                  checked={config.autoRadius}
                  onChange={(checked) =>
                    onConfigChange((prev) => ({
                      ...prev,
                      autoRadius: checked,
                    }))
                  }
                  label={config.autoRadius ? 'Auto' : `${config.manualRadius}px`}
                />
              </div>
              {!config.autoRadius && (
                <AospExpressiveSlider
                  size="xs"
                  compact
                  mode={config.mode}
                  waveColor={waveColor}
                  sparkleColor={sparkleColor}
                  sparkleStrength={config.sparkleStrength}
                  distortionStrength={config.distortionStrength}
                  systemUiShape={config.systemUiShape}
                  speedMultiplier={config.speedMultiplier}
                  densityScale={config.densityScale}
                  accentHex={theme.primary}
                  theme={theme}
                  label="手动最大半径 (maxRadius)"
                  value={config.manualRadius}
                  min={80}
                  max={420}
                  step={10}
                  formatValue={(v) => `${Math.round(v)} px`}
                  onChange={(v) =>
                    onConfigChange((prev) => ({ ...prev, manualRadius: v }))
                  }
                />
              )}
            </div>
          </div>

          {/* Mask & Overlay Toggles */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <M3CheckboxRow
              theme={theme}
              checked={config.hasMask}
              onChange={(checked) =>
                onConfigChange((prev) => ({ ...prev, hasMask: checked }))
              }
              label="边界遮罩 (in_hasMask)"
            />
            <M3CheckboxRow
              theme={theme}
              checked={config.showMathOverlay}
              onChange={(checked) =>
                onConfigChange((prev) => ({
                  ...prev,
                  showMathOverlay: checked,
                }))
              }
              label="几何辅助线"
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-6 pt-4 border-t flex flex-wrap gap-2" style={{ borderColor: hexWithAlpha(theme.outlineVariant, glass.isGlass ? 0.5 : 1) }}>
          <M3Button
            theme={theme}
            variant="filled"
            rippleMode={config.mode}
            icon={<Play className="h-3.5 w-3.5" />}
            onClick={triggerCenterTap}
            className="flex-1"
          >
            触发点击
          </M3Button>
          <M3Button
            theme={theme}
            variant="outlined"
            rippleMode={config.mode}
            disabled={isHoldingDemo}
            icon={<Pause className="h-3.5 w-3.5" />}
            onClick={triggerLongHoldDemo}
            className="flex-1"
          >
            {isHoldingDemo ? '长按中...' : '长按 1.2s'}
          </M3Button>
          <M3Button
            theme={theme}
            variant="tonal"
            rippleMode={config.mode}
            ariaLabel="重置 AOSP 默认参数"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={resetDefaults}
          >
            重置
          </M3Button>
        </div>
      </GlassSurface>
    </section>
  );
};
