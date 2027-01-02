"use client";
/**
 * WavyPlaybackBar —— 波浪式播放条（§58）
 * ============================================================================
 * 为什么加它：用户「像开关小球滑块这一类的……它们所折射的，是直接折射了
 *   它下方的实时的东西，这样子的折射才有意义；另外一方面把那个波浪式的
 *   播放条也加入进来」。
 *
 * 折射逻辑（真 Chrome 153 实证，见 docs GLASS-LAB §58）：
 *   backdrop-filter: saturate(1.45) url(#id)
 *     → feDisplacementMap 的 in="SourceGraphic" = **每帧实时刷新的 backdrop
 *       root**（元素背后、同 backdrop root 内先绘制的内容）
 *     → in2="dispmap" = 静态烘焙的 Snell 法线位移图（仅在形变时重绑，§41）
 *   静态的是「怎么弯」，实时的是「弯什么」。折射的意义全在后一半：
 *   玻璃下必须有会动、有边缘的内容，否则只剩一个略微发灰的方块。
 *
 * 本组件因此把「波浪波形」放在滑块**正下方、DOM 顺序在先**：波形按 AOSP
 * WavyProgressIndicator 的 LUT 逐帧滚动（λ/1000ms），已播放段用 accent、
 * 未播放段用 outline，外加刻度与端点。按下/拖动时 ControlGlassBridge 给玻璃
 * 滑块注入 url(#id) 凸透镜 + 1.38× 放大，直接弯折这层实时波形 —— 不是透出，
 * 是折射（§58 修掉 lightDispersion 把滤镜输出抹成透明的旧 bug 之后）。
 *
 * 波形绘制全部走 rAF 内命令式 setAttribute / style，不进 React 渲染周期
 * （与 taffy / opticsSpring / §43 帧末统一提交同口径）。
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { hexWithAlpha, type M3ThemeTokens } from '../aosp/dynamicColor';
import { useGlassControlStyle } from '../glass/glassControlStyles';
import { prefersReducedMotion } from '../glass/liquidGlassKernel';
import { Pause, Play } from '../icons';
import {
  amplitudeTarget,
  buildWaveLut,
  waveSegmentD,
  WAVE_HEIGHT,
  STROKE,
  CY,
  LAMBDA_DET,
  WAVE_SPEED_MS_PER_LAMBDA,
  EASE_STANDARD,
  EASE_EMPH_ACCEL,
  AMPLITUDE_MS,
  type WaveLut,
} from './WavyLinearProgressDemo';

/** 参考 robinWongM/liquid-glass Music.tsx 的 Album length 214s */
const DURATION = 214;
/** TrackActiveSpace 4dp（WavyProgressIndicator.kt） */
const GAP = 4;
/** StopSize 4dp */
const STOP_SIZE = 4;
/** 官方 currentStrokeCapWidth = max(stroke, trackStroke)/2 */
const CAP_W = STROKE / 2;
const BAR_H = 34;
/* §61：静止竖柄按 AOSP/MDC 真值 `m3_comp_slider_active_handle_width = 4dp`
   （见 AospExpressiveSlider.tsx 头注与 BaseSlider.java）。
   旧值 14px 是把「按压玻璃液滴」的尺寸误用到了默认态，肉眼明显偏粗。
   按压仍保留我们刻意保留的调整：官方 `THUMB_WIDTH_PRESSED_RATIO = 0.5f`
   会收窄到 2dp，但 2dp 细针无法承载折射位移图，故按压改用 14px 清透
   玻璃液滴（再乘 `--md3e-transient-drop-scale` 1.38），便于展现下方实时
   波形被真实弯折。这是明确登记的真源偏离，不是把真值写错。 */
const THUMB_W_REST = 4;
/* §65：按压放大倍率改由 controlBridge 注入（竖柄专属）。
   §74 二次拓宽 1.50 → 1.62：20×1.62=32.4px < BAR_H 34，
   上下各留 0.8px；「不顶边」判据从 h < bar-2 改为 h < bar-1
   （用户许可放宽余量，换取左右填充块进入折射采样范围）。见 motionTransitions.ts。 */
/* §62 竖柄微调：真因是**高度**而非宽度 —— 旧按压 26×1.38 = 35.9px
   顶满 34px 播放条上下边（用户「仅仅是碰触到两边的进度条的边」），
   凸透镜环带落在波形外侧。保留按压宽 14px（×1.38 ≈ 19.3px，覆盖官方
   10dp 波形振幅 + 4dp 圆端帽，实测折射 ROI 足够），只把按压高度收到
   20px（×1.38 ≈ 27.6px < BAR_H 34），四周留出折射采样余量；静止仍 4×26
   真值竖柄。宽度收窄到 12px 的 A/B 会让折射 ROI 从 14.9 掉到 3.5，已否决。 */
const THUMB_W_GLASS_PRESSED = 14;
const THUMB_H = 26;
const THUMB_H_GLASS_PRESSED = 20;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const timecode = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

interface PlaybackState {
  at: number;
  shift: number;
  playing: boolean;
  dragging: boolean;
  width: number;
  last: number;
  rectLeft: number;
}

export interface WavyPlaybackBarProps {
  theme: M3ThemeTokens;
  /** 嵌入舞台卡片时关掉自带标题，避免与卡片标题重复 */
  embedded?: boolean;
}

export function WavyPlaybackBar({ theme, embedded = false }: WavyPlaybackBarProps) {
  const glass = useGlassControlStyle();
  const [playing, setPlaying] = useState(true);
  const [pressed, setPressed] = useState(false);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const activePathRef = useRef<SVGPathElement | null>(null);
  const restPathRef = useRef<SVGPathElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const stopRef = useRef<SVGCircleElement | null>(null);
  const timeRef = useRef<HTMLSpanElement | null>(null);
  const lutRef = useRef<WaveLut | null>(null);
  const ampRef = useRef(1);
  const ampTweenRef = useRef<{ from: number; to: number; start: number; easing: (t: number) => number } | null>(null);
  const st = useRef<PlaybackState>({
    at: 37, shift: 0, playing: true, dragging: false,
    width: 0, last: 0, rectLeft: 0,
  });

  /** 单帧命令式提交：波形路径 / 滑块位置 / 时间码 / aria 值同帧落地 */
  const draw = useCallback(() => {
    const s = st.current;
    const lut = lutRef.current;
    const w = s.width;
    if (!lut || w < 2) return;
    const ratio = clamp(s.at / DURATION, 0, 1);
    /* §59 官方确定态口径（WavyProgressIndicator.kt / LinearWavyProgressModifiers.kt）：
       只有 active indicator 取波形段；inactive track 是**中心线直线**，
       不再像旧版那样把右边也画成波浪。 */
    const amp = ampRef.current;
    const tween = ampTweenRef.current;
    if (tween) {
      const k = clamp((performance.now() - tween.start) / AMPLITUDE_MS, 0, 1);
      ampRef.current = tween.from + (tween.to - tween.from) * tween.easing(k);
      if (k >= 1) ampTweenRef.current = null;
    }
    const shift = amp > 0 ? s.shift % LAMBDA_DET : 0;
    const barHeadRaw = ratio * w;
    const adjHead = clamp(barHeadRaw, CAP_W, w - CAP_W);
    const adjTail = CAP_W; // 确定态 start 恒 0 → clamp 到 capW
    const dActive = waveSegmentD(lut, adjTail, adjHead, shift, amp);
    if (activePathRef.current) activePathRef.current.setAttribute('d', dActive ?? '');

    /* 轨道：[head + adaptiveSpacing → W − capWidth]（官方 L1035-1037 / L1108-1119） */
    const activeVisible = barHeadRaw >= CAP_W;
    const adjustedGap = barHeadRaw < CAP_W ? 0 : Math.min(barHeadRaw - CAP_W, GAP);
    const spacing = activeVisible ? adjustedGap + CAP_W * 2 : adjustedGap;
    const trackStart = Math.max(CAP_W, adjHead + spacing);
    const trackEnd = w - CAP_W;
    if (restPathRef.current) {
      restPathRef.current.setAttribute('d', trackEnd > trackStart
        ? `M ${trackEnd.toFixed(2)} ${CY} L ${trackStart.toFixed(2)} ${CY}`
        : '');
    }
    /* 停止指示点：头部逼近时收缩（drawStopIndicator L729-777） */
    const stop = stopRef.current;
    if (stop) {
      let stopSize = Math.min(STROKE, STOP_SIZE);
      let indicatorX = w - stopSize;
      const progressX = barHeadRaw + CAP_W;
      if (indicatorX <= progressX) {
        stopSize = Math.max(0, stopSize - (progressX - indicatorX));
        indicatorX = progressX;
      }
      if (stopSize > 0) {
        stop.removeAttribute('display');
        stop.setAttribute('cx', (indicatorX + stopSize / 2).toFixed(2));
        stop.setAttribute('cy', (BAR_H / 2).toFixed(2));
        stop.setAttribute('r', (stopSize / 2).toFixed(2));
      } else stop.setAttribute('display', 'none');
    }
    if (thumbRef.current) thumbRef.current.style.left = `${(ratio * 100).toFixed(3)}%`;
    if (timeRef.current) timeRef.current.textContent = `${timecode(s.at)} / ${timecode(DURATION)}`;
    hostRef.current?.setAttribute('aria-valuenow', String(Math.round(s.at)));
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const measure = () => {
      const w = Math.max(2, Math.round(host.getBoundingClientRect().width));
      st.current.width = w;
      lutRef.current = buildWaveLut(w, LAMBDA_DET);
      draw();
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(host);
    return () => ro?.disconnect();
  }, [draw]);

  useEffect(() => { st.current.playing = playing; }, [playing]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let raf = 0;
    const reduced = prefersReducedMotion();
    const tick = (now: number) => {
      const s = st.current;
      const dt = s.last ? Math.min(0.05, (now - s.last) / 1000) : 1 / 60;
      s.last = now;
      if (s.playing && !s.dragging) {
        s.at = (s.at + dt) % DURATION;
        /* 官方 waveSpeed：每 WAVE_SPEED_MS_PER_LAMBDA(1000ms) 滚动一个波长 */
        s.shift += (dt * 1000 / WAVE_SPEED_MS_PER_LAMBDA) * LAMBDA_DET;
      } else if (s.playing && s.dragging) {
        /* 拖拽时进度由指针写入，但波形相位继续流动 —— 它仍是「实时的东西」 */
        s.shift += (dt * 1000 / WAVE_SPEED_MS_PER_LAMBDA) * LAMBDA_DET;
      }
      /* 官方 indicatorAmplitude：≤10% / ≥95% 波形塌平，500ms tween 过渡 */
      const target = amplitudeTarget(clamp(s.at / DURATION, 0, 1));
      if (target !== (ampTweenRef.current?.to ?? ampRef.current)) {
        ampTweenRef.current = {
          from: ampRef.current, to: target, start: now,
          easing: target > ampRef.current ? EASE_STANDARD : EASE_EMPH_ACCEL,
        };
      }
      if (!reduced || s.dragging) draw();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [draw]);

  const seekFromClientX = useCallback((clientX: number) => {
    const s = st.current;
    const w = s.width || 1;
    s.at = clamp((clientX - s.rectLeft) / w, 0, 1) * DURATION;
    draw();
  }, [draw]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const host = hostRef.current;
    if (!host) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = host.getBoundingClientRect();
    st.current.rectLeft = r.left;
    st.current.width = Math.max(2, Math.round(r.width));
    st.current.dragging = true;
    setPressed(true);
    seekFromClientX(e.clientX);
  };
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!st.current.dragging) return;
    seekFromClientX(e.clientX);
  };
  const endDrag = () => {
    if (!st.current.dragging) return;
    st.current.dragging = false;
    setPressed(false);
  };
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const s = st.current;
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = s.at + 5;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = s.at - 5;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = DURATION;
    if (next === null) return;
    e.preventDefault();
    s.at = clamp(next, 0, DURATION);
    draw();
  };

  const hostStyle: React.CSSProperties = {
    /* frostedTrack 提供 --md3e-control-glass:1 与 backdrop-filter var；
       ControlGlassBridge 据此在按下时把宿主压平为单层、把滑块挂上凸透镜 */
    ...(glass.isGlass ? glass.frostedTrack(theme.surfaceContainerHighest, 0.18) : {}),
    height: BAR_H,
    touchAction: 'none',
    cursor: pressed ? 'grabbing' : 'pointer',
    backgroundColor: glass.isGlass
      ? hexWithAlpha(theme.surface, theme.isDark ? 0.14 : 0.2)
      : theme.surfaceContainerHighest,
  } as React.CSSProperties;

  const thumbStyle: React.CSSProperties = {
    ...(glass.isGlass
      ? glass.lensThumb(theme.primary, { pressed, isChecked: true })
      : { backgroundColor: theme.primary }),
    width: pressed && glass.isGlass ? THUMB_W_GLASS_PRESSED : THUMB_W_REST,
    height: pressed && glass.isGlass ? THUMB_H_GLASS_PRESSED : THUMB_H,
    transition: 'width 150ms cubic-bezier(0.22, 1, 0.36, 1), height 150ms cubic-bezier(0.22, 1, 0.36, 1)',
    left: `${(37 / DURATION) * 100}%`,
    scale: 'var(--md3e-transient-drop-scale, 1)',
    zIndex: 3,
  } as React.CSSProperties;

  return (
    <div className={embedded ? '' : 'space-y-2'}>
      {!embedded && (
        <div className="flex items-center justify-between gap-2 text-xs" style={{ color: theme.onSurfaceVariant }}>
          <span className="font-semibold">波浪式播放条 · Wavy Playback Bar</span>
          <span className="font-mono text-[11px]">λ={LAMBDA_DET}dp · 1λ/1000ms</span>
        </div>
      )}
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={playing ? '暂停波形播放' : '播放波形'}
          onClick={() => setPlaying((v) => !v)}
          className="shrink-0 flex h-8 w-8 items-center justify-center rounded-full"
          style={{
            backgroundColor: theme.primary,
            color: theme.onPrimary,
            border: 'none',
            cursor: 'pointer',
          }}
        >
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>

        <div
          ref={hostRef}
          role="slider"
          tabIndex={0}
          aria-label="波浪式播放进度"
          aria-valuemin={0}
          aria-valuemax={DURATION}
          aria-valuenow={37}
          data-md3e-wavy-playback="1"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
          onKeyDown={handleKeyDown}
          className="relative flex-1 min-w-0 select-none overflow-visible rounded-full focus-visible:outline-2"
          style={hostStyle}
        >
          {/* ① 静态刻度：折射需要边缘分明的底，纯色底没有东西可折射 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              backgroundImage: `repeating-linear-gradient(90deg, ${hexWithAlpha(theme.onSurfaceVariant, 0.28)} 0 1px, transparent 1px 24px)`,
              opacity: 0.7,
            }}
          />
          {/* ② 实时波形：DOM 顺序在滑块之前 → 落在滑块的 backdrop root 内 */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            width="100%"
            height={BAR_H}
            style={{ overflow: 'visible' }}
          >
            {/* 无 viewBox：用户单位 = CSS px，waveSegmentD 的 px 坐标直接落位。
                纵向 ×2 让官方 10dp 波形在 34px 播放条里读得清；
                non-scaling-stroke 保住 4dp 圆端帽不被非均匀缩放拉扁。 */}
            <g transform={`translate(0 ${(BAR_H - WAVE_HEIGHT * 2) / 2}) scale(1, 2)`}>
              <path
                ref={restPathRef}
                fill="none"
                stroke={hexWithAlpha(theme.secondaryContainer, 0.95)}
                strokeWidth={STROKE}
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
              <path
                ref={activePathRef}
                fill="none"
                stroke={theme.primary}
                strokeWidth={STROKE}
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
            {/* ③ 端点 stop indicator（官方 StopSize 4dp，放缩放组外避免椭圆化） */}
            <circle ref={stopRef} fill={theme.primary} />
          </svg>
          {/* ④ 玻璃滑块：按下时由 ControlGlassBridge 注入 url(#id) 凸透镜 */}
          <div
            ref={thumbRef}
            aria-hidden="true"
            data-md3e-playback-thumb="1"
            className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={thumbStyle}
          />
        </div>

        <span
          ref={timeRef}
          className="shrink-0 font-mono tabular-nums text-[11px]"
          style={{ color: theme.onSurfaceVariant }}
        >
          0:37 / 3:34
        </span>
      </div>
    </div>
  );
}
