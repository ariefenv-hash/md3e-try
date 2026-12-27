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
  buildWaveLut,
  waveSegmentD,
  WAVE_HEIGHT,
  STROKE,
  LAMBDA_DET,
  WAVE_SPEED_MS_PER_LAMBDA,
  type WaveLut,
} from './WavyLinearProgressDemo';

/** 参考 robinWongM/liquid-glass Music.tsx 的 Album length 214s */
const DURATION = 214;
/** TrackActiveSpace 4dp（WavyProgressIndicator.kt） */
const GAP = 4;
/** StopSize 4dp */
const STOP_SIZE = 4;
const BAR_H = 34;
const THUMB_W = 14;
const THUMB_H = 26;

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
  const timeRef = useRef<HTMLSpanElement | null>(null);
  const lutRef = useRef<WaveLut | null>(null);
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
    const activeEnd = ratio * w;
    /* 官方 waveShift 以 λ 为周期回绕，避免 LUT 尾部被钳平 */
    const shift = s.shift % LAMBDA_DET;
    const dActive = waveSegmentD(lut, 0, activeEnd, shift, 1);
    const dRest = waveSegmentD(lut, activeEnd + GAP, w, shift, 1);
    if (activePathRef.current) activePathRef.current.setAttribute('d', dActive ?? '');
    if (restPathRef.current) restPathRef.current.setAttribute('d', dRest ?? '');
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
    width: THUMB_W,
    height: THUMB_H,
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
                stroke={hexWithAlpha(theme.onSurfaceVariant, 0.55)}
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
          </svg>
          {/* ③ 端点 stop indicator（官方 StopSize 4dp） */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-full"
            style={{ right: 0, width: STOP_SIZE, height: STOP_SIZE, backgroundColor: theme.primary, opacity: 0.9 }}
          />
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
