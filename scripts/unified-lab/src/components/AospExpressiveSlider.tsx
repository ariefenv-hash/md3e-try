"use client";
/**
 * AOSP / MDC-Android 1.14.0 表达性滑块 —— Web 忠实转译
 *
 * 尺寸令牌（sources/mdc-android/.../slider/res/values/tokens.xml）：
 *  - m3_comp_slider_active_handle_width: 4dp / 高度 44dp（press 时宽度×0.5 = 2dp，
 *    BaseSlider.java L277 THUMB_WIDTH_PRESSED_RATIO=.5f，L3460 updateThumbWidthWhenPressed()
 *    走 setThumbSize + invalidate —— 立即生效，源码无任何宽度过渡动画）
 *  - m3_comp_slider_active_handle_leading_space (thumbTrackGapSize): 6dp
 *  - m3_comp_slider_stop_indicator_size: 4dp
 *  - XS trackHeight 16dp / M 40dp / L 56dp（m3_comp_slider_{xsmall,medium,large}_active_track_height）
 *
 * 【拖动跟手性 · 2026-11-21 修复】BaseSlider.java 中唯一的动画只有标签（TooltipDrawable）
 * 进出场（L285-286：进场 83ms + DECELERATE_INTERPOLATOR；出场 117ms + FAST_OUT_LINEAR_IN），
 * 手柄与填充条位置由触摸事件直接 updateThumbPosition → invalidate，1:1 跟手、零过渡。
 * 旧实现给填充条 width/left 加 75ms、气泡加 150ms 的自创 transition，且每个 pointermove
 * 触发整棵 React 树重渲 —— 快速拖动时视觉永远慢半拍。修复：
 *  1) 移除全部位置/宽度过渡（源码即"即时生效"语义）；
 *  2) 拖动期视觉走 rAF 命令式写 DOM（手柄/两段轨道/气泡位置、数值文本），不等 React 提交；
 *  3) pointermove 事件合并到每帧最多一次（高回报率鼠标 1000Hz 不再排队）；
 *  4) 拖动开始时缓存一次 getBoundingClientRect（每 move 强制重排是卡顿源之一）。
 * 气泡进出场改为源码值：进场 83ms、出场 117ms；曲线为 AnimationUtils.java L43 两个插值器的
 * Web 复刻 —— DECELERATE_INTERPOLATOR（DecelerateInterpolator f(t)=1-(1-t)²）用 CSS linear()
 * 逐点采样精确复刻；FAST_OUT_LINEAR_IN（androidx PathInterpolator(0.4,0,1,1)）即同值贝塞尔。
 */
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { hexWithAlpha, M3ThemeTokens } from '../aosp/dynamicColor';
import { resolveSemanticForeground } from '../glass/semanticPill';
import { MOTION_SHORT_MS, getThumbEnlargeEnabled, subscribeThumbEnlarge, motionTransition,
  CONTROL_THUMB_ENLARGE_SCALE } from '../glass/motionTransitions';
import type {
  AospRippleEngineMode,
  RippleColorRGBA,
  SystemUiRippleShape,
} from '../aosp/RippleEngine';
import { useGlassControlStyle } from '../glass/glassControlStyles';

export type ExpressiveSliderSize = 'xs' | 'm' | 'l';

export interface AospExpressiveSliderProps {
  label: string;
  /** 参数读数强化档：实验室默认参数用 14px 标签 + 16px 高对比数值 chip（§25） */
  emphasis?: boolean;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  size?: ExpressiveSliderSize;
  icon?: React.ReactNode;
  showStops?: boolean;
  unit?: string;
  formatValue?: (value: number) => string;
  compact?: boolean;
  mode?: AospRippleEngineMode;
  waveColor?: RippleColorRGBA;
  sparkleColor?: RippleColorRGBA;
  sparkleStrength?: number;
  distortionStrength?: number;
  systemUiShape?: SystemUiRippleShape;
  speedMultiplier?: number;
  densityScale?: number;
  accentHex: string;
  theme?: M3ThemeTokens;
  onChange: (value: number) => void;
}

/**
 * Dimensions directly ported from AOSP / MDC-Android tokens.xml & BaseSlider.java:
 * - m3_comp_slider_active_handle_width: 4dp
 * - BaseSlider.THUMB_WIDTH_PRESSED_RATIO: 0.5f -> 2dp when pressed
 * - m3_comp_slider_active_handle_leading_space (thumbTrackGapSize): 6dp
 * - m3_comp_slider_stop_indicator_size: 4dp
 * - XS trackHeight 16dp / handleHeight 44dp
 * - M  trackHeight 40dp / handleHeight 44dp
 * - L  trackHeight 56dp / handleHeight 68dp
 */
const SIZE_TOKENS: Record<
  ExpressiveSliderSize,
  {
    trackHeight: number;
    handleHeight: number;
    outerRadius: number;
    innerRadius: number;
    iconSize: number;
  }
> = {
  xs: {
    trackHeight: 16,
    handleHeight: 44,
    outerRadius: 8,
    innerRadius: 2,
    iconSize: 0,
  },
  m: {
    trackHeight: 40,
    handleHeight: 44,
    outerRadius: 12,
    innerRadius: 4,
    iconSize: 20,
  },
  l: {
    trackHeight: 56,
    handleHeight: 68,
    outerRadius: 16,
    innerRadius: 4,
    iconSize: 24,
  },
};

const THUMB_WIDTH_REST = 4;
const THUMB_WIDTH_PRESSED = 2;
const THUMB_TRACK_GAP = 6;
const STOP_INDICATOR_SIZE = 4;

/**
 * AnimationUtils.DECELERATE_INTERPOLATOR（AnimationUtils.java L43，DecelerateInterpolator
 * f(t) = 1-(1-t)^2）的 CSS linear() 逐点采样（每 5% 一点，端点固定 0/1）。
 * 【诚实标注】这是源插值器的精确采样复刻，非贝塞尔近似。
 */
const LABEL_IN_EASING =
  'linear(0 0%, 0.0975 5%, 0.19 10%, 0.2775 15%, 0.36 20%, 0.4375 25%, 0.51 30%, ' +
  '0.5775 35%, 0.64 40%, 0.6975 45%, 0.75 50%, 0.7975 55%, 0.84 60%, 0.8775 65%, ' +
  '0.91 70%, 0.9375 75%, 0.96 80%, 0.9775 85%, 0.99 90%, 0.9975 95%, 1 100%)';
/** AnimationUtils.FAST_OUT_LINEAR_IN_INTERPOLATOR = androidx PathInterpolator(0.4, 0, 1, 1) */
const LABEL_OUT_EASING = 'cubic-bezier(0.4, 0, 1, 1)';
/** BaseSlider.java L285-286 默认值（motionDurationMedium4 / motionDurationShort3 的默认值） */
const LABEL_IN_DURATION_MS = 83;
const LABEL_OUT_DURATION_MS = 117;

export const AospExpressiveSlider: React.FC<AospExpressiveSliderProps> = ({
  label,
  emphasis = false,
  value,
  min = 0,
  max = 100,
  step = 1,
  size = 'xs',
  icon,
  showStops = false,
  unit = '%',
  formatValue,
  compact = false,
  accentHex,
  theme,
  onChange,
}) => {
  const glass = useGlassControlStyle(theme);
  const trackWrapRef = useRef<HTMLDivElement>(null);
  // 拖动期命令式目标：位置更新不等 React 提交（见文件头"拖动跟手性"注）
  const activeTrackRef = useRef<HTMLDivElement>(null);
  const inactiveTrackRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const valueTextRef = useRef<HTMLSpanElement>(null);

  const [isPressed, setIsPressed] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [trackWidthPx, setTrackWidthPx] = useState(0);

  const dragRef = useRef<{
    active: boolean;
    rect: DOMRect | null;
    raf: number;
    clientX: number;
  }>({ active: false, rect: null, raf: 0, clientX: 0 });
  // 最近一次已提交给父级的值：BaseSlider 仅在值真正变化时才回调 onValueChanged，
  // 重复的同值提交（末帧 + 松手收尾各一次）既浪费也违背源码语义
  const lastEmittedRef = useRef<number | null>(null);

  useEffect(() => {
    const wrap = trackWrapRef.current;
    if (!wrap) return;
    const measure = () => setTrackWidthPx(wrap.getBoundingClientRect().width);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  const tokens = SIZE_TOKENS[size];
  const clamped = Math.min(max, Math.max(min, value));
  const ratio = max > min ? (clamped - min) / (max - min) : 0;

  const formatDisplay = useCallback(
    (v: number) =>
      formatValue ? formatValue(v) : `${step >= 1 ? Math.round(v) : v.toFixed(2)}${unit}`,
    [formatValue, step, unit]
  );

  // 由 clientX 换算步进后的目标值（使用拖动开始时缓存的 rect，避免每 move 强制重排）
  const computeValueFromClientX = useCallback(
    (clientX: number, rect: DOMRect | null) => {
      if (!rect) return null;
      const rawRatio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
      const rawVal = min + rawRatio * (max - min);
      const stepped = Math.round((rawVal - min) / step) * step + min;
      return Number(Math.min(max, Math.max(min, stepped)).toFixed(4));
    },
    [max, min, step]
  );

  /** rAF 帧回调：命令式写全部拖动相关视觉，再向父级提交一次 onChange（每帧至多一次）。 */
  const applyDragFrame = useCallback(() => {
    const drag = dragRef.current;
    drag.raf = 0;
    if (!drag.active || drag.rect === null) return;
    const next = computeValueFromClientX(drag.clientX, drag.rect);
    if (next === null) return;

    const r = max > min ? (next - min) / (max - min) : 0;
    const pct = r * 100;
    const handleWidth = THUMB_WIDTH_PRESSED; // 拖动中 = 按压宽度（BaseSlider PRESSED_RATIO）
    const halfGap = handleWidth * 0.5 + THUMB_TRACK_GAP;

    if (handleRef.current) {
      handleRef.current.style.left = `clamp(2px, ${pct}%, calc(100% - 2px))`;
    }
    if (activeTrackRef.current) {
      activeTrackRef.current.style.width = `max(0px, calc(${pct}% - ${halfGap}px))`;
    }
    if (inactiveTrackRef.current) {
      inactiveTrackRef.current.style.left = `calc(${pct}% + ${halfGap}px)`;
    }
    if (tooltipRef.current) {
      tooltipRef.current.style.left = `clamp(16px, ${pct}%, calc(100% - 16px))`;
    }
    const text = formatDisplay(next);
    if (tooltipRef.current) tooltipRef.current.textContent = text;
    if (valueTextRef.current) valueTextRef.current.textContent = text;

    if (lastEmittedRef.current !== next) {
      lastEmittedRef.current = next;
      onChange(next);
    }
  }, [computeValueFromClientX, formatDisplay, max, min, onChange]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const wrap = trackWrapRef.current;
    if (!wrap) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current.active = true;
    dragRef.current.clientX = e.clientX;
    dragRef.current.rect = wrap.getBoundingClientRect();
    lastEmittedRef.current = null;
    setIsPressed(true);
    // 首帧立即生效（与 Android onTouchAction DOWN 即 invalidate 一致），不经 rAF 延迟
    applyDragFrame();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.active) return;
    drag.clientX = e.clientX;
    if (drag.raf === 0) {
      drag.raf = requestAnimationFrame(applyDragFrame);
    }
  };

  const endDrag = () => {
    const drag = dragRef.current;
    if (!drag.active) return;
    if (drag.raf !== 0) {
      // 收尾：取消未决帧，避免松手后画面补帧"追尾"
      cancelAnimationFrame(drag.raf);
      drag.raf = 0;
    }
    // 同步落定最后一次移动的值（applyDragFrame 依赖 active=true，先落定再置 false）
    applyDragFrame();
    drag.active = false;
    drag.rect = null;
    setIsPressed(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      next = Math.min(max, clamped + step);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      next = Math.max(min, clamped - step);
    } else if (e.key === 'Home') {
      next = min;
    } else if (e.key === 'End') {
      next = max;
    }
    if (next !== null) {
      e.preventDefault();
      onChange(Number(next.toFixed(4)));
    }
  };

  // 【§31 手柄放大实验（仅测试用）】默认严格走 MDC 状态列表 4dp→2dp；
  // 开关开启时不再收窄，让桥的 clear drop 1.55× 放大直接显出折射质感（与开关小球同构）。
  const thumbEnlarge = useSyncExternalStore(subscribeThumbEnlarge, getThumbEnlargeEnabled, () => false);
  const handleWidth = isPressed
    ? (thumbEnlarge ? THUMB_WIDTH_REST : THUMB_WIDTH_PRESSED)
    : THUMB_WIDTH_REST;
  const handleTransition = motionTransition(
    ['width', 'scale', 'background-color', 'backdrop-filter'], MOTION_SHORT_MS);
  const halfGap = handleWidth * 0.5 + THUMB_TRACK_GAP;
  const pct = ratio * 100;

  const activePrimary = theme?.primary ?? accentHex;
  const activeOnPrimary = theme?.onPrimary ?? '#ffffff';
  const inactiveTrackBg = theme?.secondaryContainer;
  const tooltipBg = theme?.inverseSurface;
  // 【§29 指示条可读性护栏】旧版白字 + 玻璃糖浆浅底对比度近乎 0；
  // 前景在 inverseOnSurface / onSurface 语义色间按底板实际对比度择高，
  // 白底自动转深字。色源仍只读 M3ThemeTokens，零硬编码糖果色。
  const tooltipBase = tooltipBg ?? (glass.isDark ? '#f8fafc' : '#0f172a');
  const tooltipFg = resolveSemanticForeground(
    tooltipBase,
    theme?.inverseOnSurface ?? '#ffffff',
    theme?.onSurface ?? '#1b1b1f',
  );

  /**
   * 【单一共享折射场 · nine-slice "not rebaking"】
   * 原来 activeTrack / inactiveTrack 各自挂一份 `--md3e-control-glass` 常驻折射：
   * 拖动时两半边宽度连续变化，桥按实时尺寸反复烘焙新 filter 树，且各树的
   * filter region 与半边实际宽度不匹配，交界处就出现「左右半边互相覆盖」。
   * 现把 bridge 变量收敛到 role=slider 宿主：宿主尺寸拖动期间恒定 → 共享位图
   * 与 filter region 一次烘焙、零重烘焙；两半边只保留纯色糖浆底，不重复叠 backdrop。
   * 依据：nordify/css-liquid-glass HOW-IT-WORKS §3 / §9、gentpan/liquidglass SKILL.md。
   */
  const splitGlassVars = (style: React.CSSProperties): { solid: React.CSSProperties; bridge: React.CSSProperties } => {
    const solid: Record<string, unknown> = {};
    const bridge: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(style as Record<string, unknown>)) {
      if (k === 'backdropFilter' || k === 'WebkitBackdropFilter' || k.startsWith('--md3e-control-glass')) bridge[k] = v;
      else solid[k] = v;
    }
    return { solid: solid as React.CSSProperties, bridge: bridge as React.CSSProperties };
  };
  // 【§29 配色回到旧版】左侧 activeTrack 原来经 surfaceTint 被换成
  // appearance.syrup（primaryContainer 派生淡色），比 AOSP 原版 primary 纯色淡得多。
  // 改用 semanticPill：底色严格保持 activePrimary，只叠唯一共享折射链；
  // splitGlassVars 仍把 bridge 变量收敛到 role=slider 宿主（§27 不变）。
  const activeTrackStyle: React.CSSProperties = glass.isGlass
    ? glass.semanticPill(activePrimary)
    : { backgroundColor: activePrimary };
  const inactiveTrackStyle: React.CSSProperties = glass.isGlass
    ? glass.frostedTrack(inactiveTrackBg ?? (glass.isDark ? '#334155' : '#e2e8f0'), 0.28)
    : { backgroundColor: inactiveTrackBg };
  const { solid: activeSolid, bridge: sliderBridge } = splitGlassVars(activeTrackStyle);
  const { solid: inactiveSolid } = splitGlassVars(inactiveTrackStyle);

  // BaseSlider.java: trailing 4dp stop indicator is inset by trackHeight * 0.5 from endcap
  // and hidden when the thumb gap would collide with it.
  const stopInsetPx = tokens.trackHeight * 0.5;
  const thumbCenterPx = ratio * trackWidthPx;
  const stopCenterPx = Math.max(0, trackWidthPx - stopInsetPx);
  const showTrailingStop =
    ratio < 0.999 &&
    (trackWidthPx <= 0 ||
      Math.abs(stopCenterPx - thumbCenterPx) > halfGap + STOP_INDICATOR_SIZE * 0.5 + 1);

  const stopPositions: number[] = [];
  if (showStops && step > 0 && (max - min) / step <= 12) {
    const count = Math.round((max - min) / step);
    for (let i = 1; i < count; i++) {
      stopPositions.push(i / count);
    }
  }

  const wrapperHeight = compact
    ? Math.max(32, tokens.trackHeight + 16)
    : Math.max(tokens.handleHeight, 48);
  const effectiveHandleHeight = compact && size === 'xs' ? 32 : tokens.handleHeight;

  return (
    <div className={compact ? 'space-y-1' : 'space-y-2'}>
      <div className={`flex items-center justify-between gap-2 ${emphasis ? 'text-sm' : 'text-xs'}`}>
        <span
          className={emphasis ? 'font-semibold' : compact ? 'font-normal' : 'font-medium'}
          style={{
            color: theme
              ? emphasis
                ? theme.onSurface
                : compact
                  ? theme.onSurfaceVariant
                  : theme.onSurface
              : undefined,
          }}
        >
          {label}
        </span>
        <span
          ref={valueTextRef}
          className={emphasis
            ? 'font-mono tabular-nums font-bold text-base rounded-lg px-2 py-0.5'
            : 'font-mono tabular-nums font-semibold'}
          style={emphasis
            ? { color: theme?.onPrimary ?? theme?.onSurface, backgroundColor: theme?.primary ?? 'transparent' }
            : { color: theme?.onSurface }}
        >
          {formatDisplay(clamped)}
        </span>
      </div>

      <div
        ref={trackWrapRef}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clamped}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={endDrag}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onKeyDown={handleKeyDown}
        style={{ height: `${wrapperHeight}px`, ...sliderBridge }}
        className="relative flex items-center select-none touch-none cursor-pointer focus-visible:outline-none overflow-visible"
      >
        {/* Active Track (Left of Handle - Gap) —— 位置无过渡：BaseSlider 拖动即 invalidate，1:1 跟手 */}
        <div
          ref={activeTrackRef}
          style={{
            height: `${tokens.trackHeight}px`,
            width: `max(0px, calc(${pct}% - ${halfGap}px))`,
            ...activeSolid,
            borderTopLeftRadius: `${tokens.outerRadius}px`,
            borderBottomLeftRadius: `${tokens.outerRadius}px`,
            borderTopRightRadius: `${tokens.innerRadius}px`,
            borderBottomRightRadius: `${tokens.innerRadius}px`,
          }}
          className="relative overflow-hidden flex items-center"
        >
          {icon && size !== 'xs' && (
            <span
              className="ml-2.5 shrink-0 pointer-events-none flex items-center justify-center"
              style={{
                width: `${tokens.iconSize}px`,
                height: `${tokens.iconSize}px`,
                color: activeOnPrimary,
              }}
            >
              {icon}
            </span>
          )}
        </div>

        {/* Inactive Track (Right of Handle + Gap) —— 位置无过渡，理由同上 */}
        <div
          ref={inactiveTrackRef}
          style={{
            height: `${tokens.trackHeight}px`,
            left: `calc(${pct}% + ${halfGap}px)`,
            right: 0,
            ...inactiveSolid,
            borderTopLeftRadius: `${tokens.innerRadius}px`,
            borderBottomLeftRadius: `${tokens.innerRadius}px`,
            borderTopRightRadius: `${tokens.outerRadius}px`,
            borderBottomRightRadius: `${tokens.outerRadius}px`,
          }}
          className={`absolute ${
            inactiveTrackBg || glass.isGlass ? '' : 'bg-slate-200 dark:bg-slate-700/80'
          }`}
        />

        {/* Trailing End Stop Indicator centered along endcap axis (BaseSlider.java) */}
        {showTrailingStop && (
          <span
            aria-hidden="true"
            style={{
              width: `${STOP_INDICATOR_SIZE}px`,
              height: `${STOP_INDICATOR_SIZE}px`,
              right: `${stopInsetPx - STOP_INDICATOR_SIZE * 0.5}px`,
              backgroundColor: activePrimary,
            }}
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-full opacity-90"
          />
        )}

        {/* Discrete Tick Dots */}
        {stopPositions.map((posRatio) => {
          const isCovered = posRatio <= ratio;
          if (Math.abs(posRatio - ratio) < 0.04) return null;
          return (
            <span
              key={posRatio}
              aria-hidden="true"
              style={{
                left: `calc(${posRatio * 100}% - 2px)`,
                width: `${STOP_INDICATOR_SIZE}px`,
                height: `${STOP_INDICATOR_SIZE}px`,
                backgroundColor: isCovered ? activeOnPrimary : activePrimary,
              }}
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-full opacity-90"
            />
          );
        })}

        {/* Floating Value Indicator Pill on Drag —— 进出场 83/117ms 仅动 opacity/transform，
            位置与手柄 1:1（MDC 标签 revealFraction 只作用于淡入淡出与位移，不滞后于拇指） */}
        <div
          ref={tooltipRef}
          aria-hidden="true"
          style={{
            left: `clamp(16px, ${pct}%, calc(100% - 16px))`,
            bottom: `calc(50% + ${effectiveHandleHeight * 0.5 + 8}px)`,
            ...(glass.isGlass
              ? glass.semanticPill(tooltipBase)
              : { backgroundColor: tooltipBg }),
            color: tooltipFg,
            transition: isPressed
              ? `opacity ${LABEL_IN_DURATION_MS}ms ${LABEL_IN_EASING}, transform ${LABEL_IN_DURATION_MS}ms ${LABEL_IN_EASING}`
              : `opacity ${LABEL_OUT_DURATION_MS}ms ${LABEL_OUT_EASING}, transform ${LABEL_OUT_DURATION_MS}ms ${LABEL_OUT_EASING}`,
          }}
          className={`pointer-events-none absolute -translate-x-1/2 rounded-full px-2.5 py-1 text-[11px] font-mono font-semibold tabular-nums shadow-sm ${
            tooltipBg ? '' : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
          } ${
            isPressed ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-90 translate-y-1'
          }`}
        >
          {formatDisplay(clamped)}
        </div>

        {/* Expressive Vertical Bar Handle (4dp -> 2dp on press) ——
            BaseSlider.updateThumbWidthWhenPressed 即时生效，无宽度动画（L3460-3470） */}
        <div
          ref={handleRef}
          aria-hidden="true"
          style={{
            left: `clamp(2px, ${pct}%, calc(100% - 2px))`,
            width: `${handleWidth}px`,
            height: `${effectiveHandleHeight}px`,
            ...(glass.isGlass
              ? glass.lensThumb(activePrimary, { pressed: isPressed, isChecked: true })
              : { backgroundColor: activePrimary }),
            // 独立 translate（Tailwind -translate-x/y-1/2）与独立 scale 同绕中心，
            // 放大居中正确；变量由 controlBridge 的 clear-drop 路径写入。
            scale: thumbEnlarge && isPressed
              ? String(CONTROL_THUMB_ENLARGE_SCALE)
              : 'var(--md3e-transient-drop-scale, 1)',
            transition: handleTransition,
            boxShadow: isFocused
              ? `0 0 0 3px ${hexWithAlpha(activePrimary, 0.35)}`
              : glass.isGlass
                ? `0 2px 6px rgba(0,0,0,0.22)`
                : undefined,
          }}
          className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-30 rounded-full"
        />
      </div>
    </div>
  );
};
