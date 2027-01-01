"use client";
/**
 * ExpressiveAdvancedSliders —— 严格对照 AOSP / AndroidX 源码转译的扩展控件组
 * ============================================================================
 * 全部尺寸、间隙、圆角与颜色令牌直接核对自上游源码：
 *  - androidx/androidx (androidx-main, material3 1.6.0-alpha03):
 *    · tokens/SliderTokens.kt
 *    · tokens/MeasurementTokens.kt (Space50=4dp / Space75=6dp / Space100=8dp)
 *    · Slider.kt (L452 VerticalSlider / L627 RangeSlider / L2140 Centered / L3384 TrackHeight=16dp,
 *      ThumbWidth=4dp, ThumbHeight=44dp, ThumbTrackGapSize=6dp, TrackInsideCornerSize=2dp)
 *    · tokens/FloatingToolbarTokens.kt (VerticalContainerWidth=64dp, Leading/Trailing=8dp,
 *      BetweenSpace=4dp, Elevation=Level3)
 *    · tokens/StandardToolbarTokens.kt & tokens/VibrantToolbarTokens.kt
 *    · FloatingToolbar.kt L1117–1138 (Standard FAB=PrimaryContainer, Vibrant FAB=TertiaryContainer)
 *  - material-components/material-components-android (master, 1.14.0):
 *    · slider/BaseSlider.java (L277 THUMB_WIDTH_PRESSED_RATIO=.5f, L2815 isCentered())
 *    · slider/RangeSlider.java (minSeparation)
 *    · slider/res/values/tokens.xml (stop_indicator_size=4dp, handle_leading_space=6dp)
 */
import React, { useCallback, useRef, useState } from 'react';
import { hexToRgbaWave, hexWithAlpha, type M3ThemeTokens } from '../aosp/dynamicColor';
import type { DessertOptions, GlassMaterial } from '../glass/dessertTheme';
import { clamp } from '../glass/fluidPhysics';
import { GlassSurface } from '../glass/GlassSurface';
import { EDGE_REFRACTION } from '../glass/edgeRefraction';
import { useGlassControlStyle } from '../glass/glassControlStyles';
import {
  Bold,
  Heart,
  Italic,
  MoreVertical,
  Plus,
  Share2,
  Star,
  Underline,
} from '../icons';
import { AospRippleSurface } from './AospRippleSurface';
import type { LabConfigState } from './InteractiveLab';
import { M3SegmentedGroup } from './m3/M3Primitives';
import { Cell, SHADOW, SHAPE } from './m3GalleryShared';

export interface ExpressiveAdvancedSlidersProps {
  theme: M3ThemeTokens;
  config: LabConfigState;
  material: GlassMaterial;
  dessert: DessertOptions;
}

/** SliderTokens.kt / MeasurementTokens.kt / Slider.kt 逐值核实常量 */
const TRACK_HEIGHT = 16; // SliderTokens.InactiveTrackHeight = 16.0.dp
const TRACK_OUTER_RADIUS = TRACK_HEIGHT / 2; // ShapeKeyTokens.CornerFull = 8dp
const TRACK_INSIDE_RADIUS = 2; // Slider.kt L3396 TrackInsideCornerSize = 2.dp
const HANDLE_WIDTH_REST = 4; // SliderTokens.HandleWidth = 4.0.dp
const HANDLE_WIDTH_PRESSED = 2; // SliderTokens.PressedHandleWidth = 2.0.dp
const HANDLE_WIDTH_GLASS_PRESSED = 14; // Liquid/Dessert 按压瞬态清透液滴透镜宽度
const HANDLE_HEIGHT = 44; // SliderTokens.HandleHeight = 44.0.dp
const THUMB_TRACK_GAP = 6; // SliderTokens.ActiveHandleLeadingSpace = MeasurementTokens.Space75 = 6.0.dp
const STOP_INDICATOR_SIZE = 4; // SliderTokens.StopIndicatorSize = 4.0.dp
const STOP_INDICATOR_INSET = 4; // SliderTokens.StopIndicatorTrailingSpace = MeasurementTokens.Space50 = 4.0.dp

/** FloatingToolbarTokens.kt 逐值核实常量 */
const TOOLBAR_WIDTH = 64; // FloatingToolbarTokens.VerticalContainerWidth = 64.0.dp
const TOOLBAR_PAD = 8; // ContainerLeadingSpace / TrailingSpace = Space100 = 8.0.dp
const TOOLBAR_GAP = 4; // ContainerBetweenSpace = Space50 = 4.0.dp

const TOOLBAR_STYLE_OPTIONS: { value: 'standard' | 'vibrant'; label: string }[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'vibrant', label: 'Vibrant' },
];

export const ExpressiveAdvancedSliders: React.FC<ExpressiveAdvancedSlidersProps> = ({
  theme,
  config,
  material,
  dessert,
}) => {
  const glass = useGlassControlStyle(theme);
  const wave = hexToRgbaWave(theme.primary, 0.24);
  const sparkle = { r: 1, g: 1, b: 1, a: config.sparkleAlpha };
  const isGlass = material !== 'matte';

  // 1. CenteredSlider (-100 .. +100)
  const [centeredVal, setCenteredVal] = useState(32);
  const [centeredDrag, setCenteredDrag] = useState(false);
  const centeredRef = useRef<HTMLDivElement | null>(null);

  const updateCentered = useCallback((clientX: number) => {
    const r = centeredRef.current?.getBoundingClientRect();
    if (!r || r.width < 1) return;
    const t = clamp((clientX - r.left) / r.width, 0, 1);
    setCenteredVal(Math.round(-100 + t * 200));
  }, []);

  // 2. RangeSlider (0 .. 100, minSeparation = 8)
  const [rangeLow, setRangeLow] = useState(24);
  const [rangeHigh, setRangeHigh] = useState(74);
  const [rangeDrag, setRangeDrag] = useState<'low' | 'high' | null>(null);
  const rangeRef = useRef<HTMLDivElement | null>(null);

  const updateRange = useCallback(
    (which: 'low' | 'high', clientX: number) => {
      const r = rangeRef.current?.getBoundingClientRect();
      if (!r || r.width < 1) return;
      const pct = Math.round(clamp((clientX - r.left) / r.width, 0, 1) * 100);
      if (which === 'low') setRangeLow(Math.min(pct, rangeHigh - 8));
      else setRangeHigh(Math.max(pct, rangeLow + 8));
    },
    [rangeLow, rangeHigh],
  );

  // 3. VerticalSlider (0 .. 100)
  const [vertVal, setVertVal] = useState(64);
  const [vertDrag, setVertDrag] = useState(false);
  const vertRef = useRef<HTMLDivElement | null>(null);

  const updateVert = useCallback((clientY: number) => {
    const r = vertRef.current?.getBoundingClientRect();
    if (!r || r.height < 1) return;
    const t = 1 - clamp((clientY - r.top) / r.height, 0, 1);
    setVertVal(Math.round(t * 100));
  }, []);

  // 4. VerticalFloatingToolbar (Standard / Vibrant) + Overflow
  const [toolbarStyle, setToolbarStyle] = useState<'standard' | 'vibrant'>('vibrant');
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [activeTool, setActiveTool] = useState<'bold' | 'italic' | 'underline'>('bold');

  // SliderTokens.kt: InactiveTrack = SecondaryContainer, ActiveTrack = Primary,
  // StopIndicator = OnSecondaryContainer (inactive) / OnPrimary (active)
  const activeColor = theme.primary;
  const inactiveColor = hexWithAlpha(theme.secondaryContainer, isGlass ? 0.56 : 1);
  const inactiveStopColor = theme.onSecondaryContainer;
  const isVibrant = toolbarStyle === 'vibrant';

  // CenteredSlider 轨道切分（忠实对应 BaseSlider.java L2815-2858 & Slider.kt L2154-2190）
  const cT = (centeredVal + 100) / 200; // 0..1
  const cHalfThumb = (centeredDrag ? (isGlass ? HANDLE_WIDTH_GLASS_PRESSED : HANDLE_WIDTH_PRESSED) : HANDLE_WIDTH_REST) / 2;
  const cGap = cHalfThumb + THUMB_TRACK_GAP;
  const cLeft = Math.min(0.5, cT);
  const cRight = Math.max(0.5, cT);
  const isAtCenter = Math.abs(cT - 0.5) < 0.005;

  // RangeSlider 轨道切分（忠实对应 Slider.kt L2340-2405）
  const lowT = rangeLow / 100;
  const highT = rangeHigh / 100;
  const lowHalf = (rangeDrag === 'low' ? (isGlass ? HANDLE_WIDTH_GLASS_PRESSED : HANDLE_WIDTH_PRESSED) : HANDLE_WIDTH_REST) / 2;
  const highHalf = (rangeDrag === 'high' ? (isGlass ? HANDLE_WIDTH_GLASS_PRESSED : HANDLE_WIDTH_PRESSED) : HANDLE_WIDTH_REST) / 2;
  const lowGap = lowHalf + THUMB_TRACK_GAP;
  const highGap = highHalf + THUMB_TRACK_GAP;

  // VerticalSlider 轨道切分（忠实对应 Slider.kt L3388 VerticalThumbSize = 44dp × 4dp）
  const vertT = vertVal / 100;
  const vHalfThumb = (vertDrag ? (isGlass ? HANDLE_WIDTH_GLASS_PRESSED : HANDLE_WIDTH_PRESSED) : HANDLE_WIDTH_REST) / 2;
  const vGap = vHalfThumb + THUMB_TRACK_GAP;

  const thumbBaseStyle = (pressed: boolean): React.CSSProperties => ({
    backgroundColor:
      isGlass && pressed ? hexWithAlpha(theme.surface, theme.isDark ? 0.16 : 0.24) : activeColor,
    border: isGlass && pressed ? '1px solid rgba(255,255,255,0.68)' : 'none',
    boxShadow: pressed && isGlass ? '0 0 10px 2px rgba(0,0,0,0.28)' : 'none',
    backdropFilter: isGlass && pressed ? 'blur(2px) saturate(1.2)' : 'none',
  });

  // FloatingToolbar 真实配色映射（StandardToolbarTokens / VibrantToolbarTokens / FloatingToolbar.kt L1117–1138）
  const toolbarContainerBg = isVibrant ? theme.primaryContainer : theme.surfaceContainer;
  const toolbarContentColor = isVibrant ? theme.onPrimaryContainer : theme.onSurfaceVariant;
  const toolbarSelectedBg = isVibrant ? theme.surfaceContainer : theme.secondaryContainer;
  const toolbarSelectedFg = isVibrant ? theme.onSurface : theme.onSecondaryContainer;
  const fabContainerBg = isVibrant ? theme.tertiaryContainer : theme.primaryContainer;
  const fabContentFg = isVibrant ? theme.onTertiaryContainer : theme.onPrimaryContainer;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Cell
        title="Centered & Range Sliders · AndroidX Slider.kt"
        note="material3 1.6.0-alpha03 · Track=16dp · Gap=6dp · InsideCorner=2dp · Stop=4dp · SecondaryContainer"
      >
        <div className="space-y-7 pt-1">
          {/* 1. CenteredSlider */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium" style={{ color: theme.onSurface }}>
                CenteredSlider（isCentered · 双向对称切口）
              </span>
              <span className="font-mono tabular-nums font-semibold" style={{ color: theme.primary }}>
                {centeredVal > 0 ? `+${centeredVal}` : centeredVal}%
              </span>
            </div>
            <div
              ref={centeredRef}
              role="slider"
              tabIndex={0}
              aria-label="双向中心锚定滑块"
              aria-valuemin={-100}
              aria-valuemax={100}
              aria-valuenow={centeredVal}
              data-md3e-track-control="1"
              className="relative h-12 cursor-pointer select-none"
              style={{ touchAction: 'none' }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setCenteredDrag(true);
                updateCentered(e.clientX);
              }}
              onPointerMove={(e) => centeredDrag && updateCentered(e.clientX)}
              onPointerUp={() => setCenteredDrag(false)}
              onPointerCancel={() => setCenteredDrag(false)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft') setCenteredVal((v) => Math.max(-100, v - 5));
                if (e.key === 'ArrowRight') setCenteredVal((v) => Math.min(100, v + 5));
                if (e.key === 'Home') setCenteredVal(0);
              }}
            >
              {/* 左侧非激活段（BaseSlider.java drawInactiveTracks：手柄位于左侧或居中时保留 6dp 切口） */}
              <div
                className="absolute top-1/2 -translate-y-1/2"
                style={{
                  left: 0,
                  height: TRACK_HEIGHT,
                  width: `max(0px, calc(${(cLeft * 100).toFixed(2)}% - ${isAtCenter || cT < 0.5 ? cGap : 0}px))`,
                  backgroundColor: inactiveColor,
                  borderRadius:
                    isAtCenter || cT < 0.5
                      ? `${TRACK_OUTER_RADIUS}px ${TRACK_INSIDE_RADIUS}px ${TRACK_INSIDE_RADIUS}px ${TRACK_OUTER_RADIUS}px`
                      : `${TRACK_OUTER_RADIUS}px 0 0 ${TRACK_OUTER_RADIUS}px`,
                }}
              />
              {/* 左端 Stop Indicator (4dp, inset 4dp) */}
              <div
                aria-hidden="true"
                className="absolute top-1/2 -translate-y-1/2 rounded-full pointer-events-none"
                style={{
                  left: STOP_INDICATOR_INSET,
                  width: STOP_INDICATOR_SIZE,
                  height: STOP_INDICATOR_SIZE,
                  backgroundColor: inactiveStopColor,
                }}
              />

              {/* 右侧非激活段（手柄位于右侧或居中时保留 6dp 切口） */}
              <div
                className="absolute top-1/2 -translate-y-1/2"
                style={{
                  right: 0,
                  height: TRACK_HEIGHT,
                  width: `max(0px, calc(${((1 - cRight) * 100).toFixed(2)}% - ${isAtCenter || cT > 0.5 ? cGap : 0}px))`,
                  backgroundColor: inactiveColor,
                  borderRadius:
                    isAtCenter || cT > 0.5
                      ? `${TRACK_INSIDE_RADIUS}px ${TRACK_OUTER_RADIUS}px ${TRACK_OUTER_RADIUS}px ${TRACK_INSIDE_RADIUS}px`
                      : `0 ${TRACK_OUTER_RADIUS}px ${TRACK_OUTER_RADIUS}px 0`,
                }}
              />
              {/* 右端 Stop Indicator (4dp, inset 4dp) */}
              <div
                aria-hidden="true"
                className="absolute top-1/2 -translate-y-1/2 rounded-full pointer-events-none"
                style={{
                  right: STOP_INDICATOR_INSET,
                  width: STOP_INDICATOR_SIZE,
                  height: STOP_INDICATOR_SIZE,
                  backgroundColor: inactiveStopColor,
                }}
              />

              {/* 中心锚定激活段 */}
              {!isAtCenter && (
                <div
                  className="absolute top-1/2 -translate-y-1/2"
                  style={{
                    height: TRACK_HEIGHT,
                    left: cT > 0.5 ? '50%' : `calc(${(cT * 100).toFixed(2)}% + ${cGap}px)`,
                    right: cT < 0.5 ? '50%' : `calc(${((1 - cT) * 100).toFixed(2)}% + ${cGap}px)`,
                    backgroundColor: activeColor,
                    borderRadius:
                      cT > 0.5
                        ? `0 ${TRACK_INSIDE_RADIUS}px ${TRACK_INSIDE_RADIUS}px 0`
                        : `${TRACK_INSIDE_RADIUS}px 0 0 ${TRACK_INSIDE_RADIUS}px`,
                  }}
                />
              )}

              {/* 手柄：matte 严格 4dp→2dp；glass 按压瞬态清透液滴 */}
              <div
                className="absolute top-1/2 rounded-full pointer-events-none"
                style={{
                  left: `${(cT * 100).toFixed(2)}%`,
                  width: centeredDrag ? (isGlass ? HANDLE_WIDTH_GLASS_PRESSED : HANDLE_WIDTH_PRESSED) : HANDLE_WIDTH_REST,
                  height: HANDLE_HEIGHT,
                  transform: 'translate(-50%, -50%)',
                  ...thumbBaseStyle(centeredDrag),
                }}
              />
            </div>
          </div>

          {/* 2. RangeSlider */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium" style={{ color: theme.onSurface }}>
                RangeSlider（三段切口 · TrackInsideCorner 2dp）
              </span>
              <span className="font-mono tabular-nums font-semibold" style={{ color: theme.primary }}>
                {rangeLow}% – {rangeHigh}%
              </span>
            </div>
            <div
              ref={rangeRef}
              className="relative h-12 select-none"
              style={{ touchAction: 'none' }}
              onPointerMove={(e) => rangeDrag && updateRange(rangeDrag, e.clientX)}
              onPointerUp={() => setRangeDrag(null)}
              onPointerCancel={() => setRangeDrag(null)}
            >
              {/* 左段非激活轨 */}
              <div
                className="absolute top-1/2 -translate-y-1/2"
                style={{
                  left: 0,
                  height: TRACK_HEIGHT,
                  width: `max(0px, calc(${(lowT * 100).toFixed(2)}% - ${lowGap}px))`,
                  backgroundColor: inactiveColor,
                  borderRadius: `${TRACK_OUTER_RADIUS}px ${TRACK_INSIDE_RADIUS}px ${TRACK_INSIDE_RADIUS}px ${TRACK_OUTER_RADIUS}px`,
                }}
              />
              <div
                aria-hidden="true"
                className="absolute top-1/2 -translate-y-1/2 rounded-full pointer-events-none"
                style={{
                  left: STOP_INDICATOR_INSET,
                  width: STOP_INDICATOR_SIZE,
                  height: STOP_INDICATOR_SIZE,
                  backgroundColor: inactiveStopColor,
                }}
              />

              {/* 中段激活桥 */}
              <div
                className="absolute top-1/2 -translate-y-1/2"
                style={{
                  height: TRACK_HEIGHT,
                  left: `calc(${(lowT * 100).toFixed(2)}% + ${lowGap}px)`,
                  right: `calc(${((1 - highT) * 100).toFixed(2)}% + ${highGap}px)`,
                  backgroundColor: activeColor,
                  borderRadius: TRACK_INSIDE_RADIUS,
                }}
              />

              {/* 右段非激活轨 */}
              <div
                className="absolute top-1/2 -translate-y-1/2"
                style={{
                  right: 0,
                  height: TRACK_HEIGHT,
                  width: `max(0px, calc(${((1 - highT) * 100).toFixed(2)}% - ${highGap}px))`,
                  backgroundColor: inactiveColor,
                  borderRadius: `${TRACK_INSIDE_RADIUS}px ${TRACK_OUTER_RADIUS}px ${TRACK_OUTER_RADIUS}px ${TRACK_INSIDE_RADIUS}px`,
                }}
              />
              <div
                aria-hidden="true"
                className="absolute top-1/2 -translate-y-1/2 rounded-full pointer-events-none"
                style={{
                  right: STOP_INDICATOR_INSET,
                  width: STOP_INDICATOR_SIZE,
                  height: STOP_INDICATOR_SIZE,
                  backgroundColor: inactiveStopColor,
                }}
              />

              {/* 双手柄 */}
              {(['low', 'high'] as const).map((which) => {
                const pct = which === 'low' ? rangeLow : rangeHigh;
                const pressed = rangeDrag === which;
                return (
                  <div
                    key={which}
                    role="slider"
                    tabIndex={0}
                    aria-label={which === 'low' ? '区间下限' : '区间上限'}
                    aria-valuemin={which === 'low' ? 0 : rangeLow + 8}
                    aria-valuemax={which === 'low' ? rangeHigh - 8 : 100}
                    aria-valuenow={pct}
                    data-md3e-track-control="1"
                    className="absolute top-1/2 flex h-12 w-7 cursor-ew-resize items-center justify-center"
                    style={{ left: `${pct}%`, transform: 'translate(-50%, -50%)' }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setRangeDrag(which);
                      updateRange(which, e.clientX);
                    }}
                    onKeyDown={(e) => {
                      if (which === 'low') {
                        if (e.key === 'ArrowLeft') setRangeLow((v) => Math.max(0, v - 4));
                        if (e.key === 'ArrowRight') setRangeLow((v) => Math.min(rangeHigh - 8, v + 4));
                      } else {
                        if (e.key === 'ArrowLeft') setRangeHigh((v) => Math.max(rangeLow + 8, v - 4));
                        if (e.key === 'ArrowRight') setRangeHigh((v) => Math.min(100, v + 4));
                      }
                    }}
                  >
                    <div
                      className="rounded-full"
                      style={{
                        width: pressed ? (isGlass ? HANDLE_WIDTH_GLASS_PRESSED : HANDLE_WIDTH_PRESSED) : HANDLE_WIDTH_REST,
                        height: HANDLE_HEIGHT,
                        ...thumbBaseStyle(pressed),
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Cell>

      {/* 3. VerticalSlider + 4. VerticalFloatingToolbar (detached FAB matching FloatingToolbar.kt) */}
      <Cell
        title="VerticalSlider & VerticalFloatingToolbar · AndroidX"
        note="Track=16dp · Thumb=44×4dp · ToolbarWidth=64dp · Pad=8dp · Level3 · Vibrant FAB=TertiaryContainer"
      >
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            {/* VerticalSlider */}
            <div className="flex flex-col items-center gap-2">
              <div
                ref={vertRef}
                role="slider"
                tabIndex={0}
                aria-orientation="vertical"
                aria-label="纵向音量增益滑块"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={vertVal}
                data-md3e-track-control="1"
                className="relative h-48 w-12 cursor-pointer select-none"
                style={{ touchAction: 'none' }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setVertDrag(true);
                  updateVert(e.clientY);
                }}
                onPointerMove={(e) => vertDrag && updateVert(e.clientY)}
                onPointerUp={() => setVertDrag(false)}
                onPointerCancel={() => setVertDrag(false)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp') setVertVal((v) => Math.min(100, v + 5));
                  if (e.key === 'ArrowDown') setVertVal((v) => Math.max(0, v - 5));
                }}
              >
                {/* 上段非激活轨（16dp 宽，下端 2dp 内圆角，上端 4dp stop indicator） */}
                <div
                  className="absolute left-1/2 -translate-x-1/2"
                  style={{
                    top: 0,
                    width: TRACK_HEIGHT,
                    height: `max(0px, calc(${((1 - vertT) * 100).toFixed(2)}% - ${vGap}px))`,
                    backgroundColor: inactiveColor,
                    borderRadius: `${TRACK_OUTER_RADIUS}px ${TRACK_OUTER_RADIUS}px ${TRACK_INSIDE_RADIUS}px ${TRACK_INSIDE_RADIUS}px`,
                  }}
                />
                <div
                  aria-hidden="true"
                  className="absolute left-1/2 -translate-x-1/2 rounded-full pointer-events-none"
                  style={{
                    top: STOP_INDICATOR_INSET,
                    width: STOP_INDICATOR_SIZE,
                    height: STOP_INDICATOR_SIZE,
                    backgroundColor: inactiveStopColor,
                  }}
                />

                {/* 下段激活轨（16dp 宽，上端 2dp 内圆角） */}
                <div
                  className="absolute left-1/2 -translate-x-1/2"
                  style={{
                    bottom: 0,
                    width: TRACK_HEIGHT,
                    height: `max(0px, calc(${(vertT * 100).toFixed(2)}% - ${vGap}px))`,
                    backgroundColor: activeColor,
                    borderRadius: `${TRACK_INSIDE_RADIUS}px ${TRACK_INSIDE_RADIUS}px ${TRACK_OUTER_RADIUS}px ${TRACK_OUTER_RADIUS}px`,
                  }}
                />

                {/* 纵向手柄：VerticalThumbSize = 44dp × 4dp（matte 按压 2dp） */}
                <div
                  className="absolute left-1/2 rounded-full pointer-events-none"
                  style={{
                    bottom: `${(vertT * 100).toFixed(2)}%`,
                    width: HANDLE_HEIGHT,
                    height: vertDrag ? (isGlass ? HANDLE_WIDTH_GLASS_PRESSED : HANDLE_WIDTH_PRESSED) : HANDLE_WIDTH_REST,
                    transform: 'translate(-50%, 50%)',
                    ...thumbBaseStyle(vertDrag),
                  }}
                />
              </div>
              <span className="font-mono text-xs tabular-nums font-semibold" style={{ color: theme.primary }}>
                {vertVal}%
              </span>
            </div>

            <div className="space-y-3 max-w-[188px]">
              <div className="text-xs font-medium" style={{ color: theme.onSurface }}>
                工具栏官方配色令牌
              </div>
              <M3SegmentedGroup
                theme={theme}
                ariaLabel="浮动工具栏配色"
                options={TOOLBAR_STYLE_OPTIONS}
                value={toolbarStyle}
                onChange={setToolbarStyle}
                rippleMode={config.mode}
                compact
              />
              <p className="text-[11px] leading-relaxed" style={{ color: theme.onSurfaceVariant }}>
                {isVibrant ? (
                  <>
                    Vibrant：容器 <code className="font-mono">primaryContainer</code>、选中项{' '}
                    <code className="font-mono">surfaceContainer</code>、外置 FAB{' '}
                    <code className="font-mono">tertiaryContainer</code>。
                  </>
                ) : (
                  <>
                    Standard：容器 <code className="font-mono">surfaceContainer</code>、选中项{' '}
                    <code className="font-mono">secondaryContainer</code>、外置 FAB{' '}
                    <code className="font-mono">primaryContainer</code>。
                  </>
                )}
              </p>
            </div>
          </div>

          {/* 纵向浮动工具栏主体（64dp 宽, padding 8dp, gap 4dp, Level 3）+ 独立外置 FAB */}
          <div className="relative flex items-end gap-3">
            {overflowOpen && (
              <GlassSurface
                tier="control"
                /* §63 边缘契约：收敛为 rim 单通道，bezel/scale 保持已取证值 */
                profile={EDGE_REFRACTION.profile}
                dispersion={EDGE_REFRACTION.dispersion}
                material={material}
                theme={theme}
                dessert={dessert}
                radius={SHAPE.large}
                bezel={16}
                refractionStrength={22}
                refraction="always"
                surfaceTint={hexWithAlpha(theme.surfaceContainerHigh, theme.isDark ? 0.72 : 0.86)}
                className="p-2 flex flex-col gap-1"
                style={{ boxShadow: SHADOW.level3 }}
              >
                {[
                  { label: '收藏', icon: Heart },
                  { label: '星标', icon: Star },
                  { label: '分享', icon: Share2 },
                ].map(({ label, icon: Icon }) => (
                  <AospRippleSurface
                    key={label}
                    mode={config.mode}
                    color={wave}
                    sparkleColor={sparkle}
                    hasMask
                    maskRadius={12}
                    onClick={() => setOverflowOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium whitespace-nowrap"
                    style={{ color: theme.onSurface }}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </AospRippleSurface>
                ))}
              </GlassSurface>
            )}

            <div className="flex flex-col items-center gap-2">
              <GlassSurface
                tier="control"
                /* §63 边缘契约：收敛为 rim 单通道，bezel/scale 保持已取证值 */
                profile={EDGE_REFRACTION.profile}
                dispersion={EDGE_REFRACTION.dispersion}
                material={material}
                theme={theme}
                dessert={dessert}
                radius={999}
                bezel={14}
                refractionStrength={22}
                refraction="always"
                surfaceTint={hexWithAlpha(toolbarContainerBg, glass.isGlass ? 0.82 : 1)}
                className="flex flex-col items-center"
                style={{
                  width: TOOLBAR_WIDTH,
                  padding: TOOLBAR_PAD,
                  gap: TOOLBAR_GAP,
                  boxShadow: SHADOW.level3,
                  color: toolbarContentColor,
                }}
              >
                {(
                  [
                    { id: 'bold', label: '加粗', icon: Bold },
                    { id: 'italic', label: '斜体', icon: Italic },
                    { id: 'underline', label: '下划线', icon: Underline },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = activeTool === id;
                  return (
                    <AospRippleSurface
                      key={id}
                      mode={config.mode}
                      color={wave}
                      sparkleColor={sparkle}
                      hasMask
                      maskRadius={24}
                      centered
                      ariaLabel={label}
                      onClick={() => setActiveTool(id)}
                      className="flex h-12 w-12 items-center justify-center rounded-full"
                      style={{
                        backgroundColor: active ? toolbarSelectedBg : 'transparent',
                        color: active ? toolbarSelectedFg : toolbarContentColor,
                      }}
                    >
                      <Icon className="h-5 w-5" />
                    </AospRippleSurface>
                  );
                })}
                <AospRippleSurface
                  mode={config.mode}
                  color={wave}
                  sparkleColor={sparkle}
                  hasMask
                  maskRadius={24}
                  centered
                  ariaLabel="更多操作"
                  onClick={() => setOverflowOpen((o) => !o)}
                  className="flex h-12 w-12 items-center justify-center rounded-full"
                  style={{ color: toolbarContentColor }}
                >
                  <MoreVertical className="h-5 w-5" />
                </AospRippleSurface>
              </GlassSurface>

              {/* 独立外置 FloatingActionButton（FloatingToolbar.kt 默认配色角色） */}
              <AospRippleSurface
                mode={config.mode}
                color={wave}
                sparkleColor={sparkle}
                hasMask
                maskRadius={16}
                centered
                ariaLabel="新建"
                onClick={() => setOverflowOpen(false)}
                className="flex h-14 w-14 items-center justify-center rounded-2xl"
                style={{
                  backgroundColor: fabContainerBg,
                  color: fabContentFg,
                  boxShadow: SHADOW.level3,
                }}
              >
                <Plus className="h-6 w-6" />
              </AospRippleSurface>
            </div>
          </div>
        </div>
      </Cell>
    </div>
  );
};
