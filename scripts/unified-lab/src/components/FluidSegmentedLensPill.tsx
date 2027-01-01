"use client";
/**
 * FluidSegmentedLensPill —— iOS 26 流体磁吸分段透镜胶囊
 * ============================================================================
 * 1. 点击任意分段或按住滑块水平拖动，活跃液态玻璃透镜会：
 *    - 随指针速度做面积守恒果冻拉伸（computeVelocityWarp）；
 *    - 越过左右边界时呈现标准 Apple rubber-band 渐近阻尼；
 *    - 按住期间轻抬放大并增强边缘折射厚度与指尖跟随微光；
 *    - 松手时按 M3_SPRING_EXPRESSIVE_FAST 弹簧回弹落位。
 * 2. 标注 `data-md3e-skip-taffy="1"` 避免与全局 ControlGlassBridge 重复缩放。
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { hexWithAlpha, type M3ThemeTokens } from '../aosp/dynamicColor';
import { M3_SPRING_EXPRESSIVE_FAST, stepSpring, type SpringState } from '../aosp/spring';
import type { DessertOptions, GlassMaterial } from '../glass/dessertTheme';
import { clamp, computeVelocityWarp, guardSelection, rubberband } from '../glass/fluidPhysics';
import { GlassSurface } from '../glass/GlassSurface';
import { EDGE_REFRACTION, edgeOptics } from '../glass/edgeRefraction';
import { prefersReducedMotion } from '../glass/liquidGlassKernel';
import { Bolt, Palette, Search, Type } from '../icons';

export interface LensSegmentOption {
  id: string;
  label: string;
  caption: string;
  icon: React.ReactNode;
}

/** §63：胶囊玻璃按统一边缘折射契约派生（短边 34px = 轨道 46 − 上下各 4 − 边框 2×1 的实测值） */
const PILL_GLASS_SHORT = 34;
const PILL_EDGE = edgeOptics(PILL_GLASS_SHORT);

const DEFAULT_SEGMENTS: LensSegmentOption[] = [
  { id: 'explore', label: '探索', caption: 'Snell 边缘聚光', icon: <Search className="h-3.5 w-3.5" /> },
  { id: 'optics', label: '光学', caption: 'RGB 三通道色散', icon: <Palette className="h-3.5 w-3.5" /> },
  { id: 'spring', label: '弹簧', caption: 'k=800 ζ=0.6 弹性', icon: <Bolt className="h-3.5 w-3.5" /> },
  { id: 'type', label: '排版', caption: '衬线缩放弯折', icon: <Type className="h-3.5 w-3.5" /> },
];

export interface FluidSegmentedLensPillProps {
  theme: M3ThemeTokens;
  material: GlassMaterial;
  dessert: DessertOptions;
  segments?: LensSegmentOption[];
  value?: string;
  onChange?: (id: string) => void;
}

export const FluidSegmentedLensPill: React.FC<FluidSegmentedLensPillProps> = ({
  theme,
  material,
  dessert,
  segments = DEFAULT_SEGMENTS,
  value,
  onChange,
}) => {
  const [internalVal, setInternalVal] = useState(segments[0]?.id ?? 'explore');
  const activeId = value ?? internalVal;
  const activeIdx = Math.max(
    0,
    segments.findIndex((s) => s.id === activeId),
  );

  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const [isHolding, setIsHolding] = useState(false);

  const physRef = useRef<{
    x: SpringState;
    sx: SpringState;
    sy: SpringState;
    lift: SpringState;
    raf: number;
    lastTs: number;
    dragging: boolean;
    pointerId: number;
    dragStartX: number;
    dragStartThumbX: number;
    lastClientX: number;
    lastMoveTs: number;
    segW: number;
    padX: number;
    releaseGuard?: () => void;
  }>({
    x: { value: 0, velocity: 0, target: 0 },
    sx: { value: 1, velocity: 0, target: 1 },
    sy: { value: 1, velocity: 0, target: 1 },
    lift: { value: 1, velocity: 0, target: 1 },
    raf: 0,
    lastTs: 0,
    dragging: false,
    pointerId: -1,
    dragStartX: 0,
    dragStartThumbX: 0,
    lastClientX: 0,
    lastMoveTs: 0,
    segW: 96,
    padX: 4,
  });

  const measure = useCallback(() => {
    const track = trackRef.current;
    if (!track) return 96;
    const padX = 4;
    const segW = Math.max(40, (track.clientWidth - padX * 2) / segments.length);
    physRef.current.segW = segW;
    physRef.current.padX = padX;
    if (thumbRef.current) {
      thumbRef.current.style.width = `${segW}px`;
    }
    return segW;
  }, [segments.length]);

  const applyThumbTransform = useCallback(() => {
    const thumb = thumbRef.current;
    if (!thumb) return;
    const p = physRef.current;
    const totalSx = p.sx.value * p.lift.value;
    const totalSy = p.sy.value * p.lift.value;
    thumb.style.transform = `translate3d(${p.x.value.toFixed(2)}px, 0, 0) scale(${totalSx.toFixed(4)}, ${totalSy.toFixed(4)})`;
  }, []);

  const kick = useCallback(() => {
    const p = physRef.current;
    if (p.raf) return;
    p.lastTs = 0;
    const loop = (now: number) => {
      const dt = p.lastTs ? Math.min(0.032, (now - p.lastTs) / 1000) : 1 / 60;
      p.lastTs = now;
      const rX = stepSpring(p.x, dt, M3_SPRING_EXPRESSIVE_FAST, 0.08);
      const rSx = stepSpring(p.sx, dt, M3_SPRING_EXPRESSIVE_FAST, 0.002);
      const rSy = stepSpring(p.sy, dt, M3_SPRING_EXPRESSIVE_FAST, 0.002);
      const rLift = stepSpring(p.lift, dt, M3_SPRING_EXPRESSIVE_FAST, 0.002);
      applyThumbTransform();
      if (!p.dragging && !rX && !rSx && !rSy && !rLift) {
        p.raf = 0;
        p.lastTs = 0;
        return;
      }
      p.raf = requestAnimationFrame(loop);
    };
    p.raf = requestAnimationFrame(loop);
  }, [applyThumbTransform]);

  const selectIndex = useCallback(
    (idx: number) => {
      const clamped = clamp(idx, 0, segments.length - 1);
      const next = segments[clamped];
      if (!next) return;
      if (value === undefined) setInternalVal(next.id);
      onChange?.(next.id);
      const segW = measure();
      physRef.current.x.target = clamped * segW;
      if (prefersReducedMotion()) {
        physRef.current.x.value = clamped * segW;
        physRef.current.x.velocity = 0;
        applyThumbTransform();
      } else {
        kick();
      }
    },
    [segments, value, onChange, measure, applyThumbTransform, kick],
  );

  // 初始化与窗口尺寸变化时同步滑块位置
  useEffect(() => {
    const sync = () => {
      const segW = measure();
      const targetX = activeIdx * segW;
      physRef.current.x.target = targetX;
      if (!physRef.current.dragging) {
        if (prefersReducedMotion() || physRef.current.raf === 0) {
          physRef.current.x.value = targetX;
          physRef.current.x.velocity = 0;
          applyThumbTransform();
        } else {
          kick();
        }
      }
    };
    sync();
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(sync);
    ro.observe(track);
    return () => ro.disconnect();
  }, [activeIdx, measure, applyThumbTransform, kick]);

  useEffect(() => {
    const p = physRef.current;
    return () => {
      if (p.raf) cancelAnimationFrame(p.raf);
      p.releaseGuard?.();
    };
  }, []);

  const updateGlow = (clientX: number, clientY: number) => {
    const thumb = thumbRef.current;
    if (!thumb) return;
    const r = thumb.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    const px = clamp(((clientX - r.left) / r.width) * 100, 0, 100);
    const py = clamp(((clientY - r.top) / r.height) * 100, 0, 100);
    thumb.setAttribute('data-md3e-press-glow', '1');
    thumb.setAttribute('data-md3e-pressed', '1');
    thumb.style.setProperty('--md3e-lg-x', `${px.toFixed(1)}%`);
    thumb.style.setProperty('--md3e-lg-y', `${py.toFixed(1)}%`);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    if (!track) return;
    const segW = measure();
    const p = physRef.current;
    const rect = track.getBoundingClientRect();
    const localX = e.clientX - rect.left - p.padX;
    const clickedIdx = clamp(Math.floor(localX / segW), 0, segments.length - 1);

    p.dragging = true;
    p.pointerId = e.pointerId;
    p.dragStartX = e.clientX;
    p.dragStartThumbX = clickedIdx === activeIdx ? p.x.value : clickedIdx * segW;
    p.lastClientX = e.clientX;
    p.lastMoveTs = e.timeStamp;
    p.releaseGuard?.();
    p.releaseGuard = guardSelection(track);

    e.currentTarget.setPointerCapture(e.pointerId);
    setIsHolding(true);

    // 若点在非当前分段上，滑块立即朝手指弹性奔赴（带拉伸脉冲）
    if (clickedIdx !== activeIdx) {
      p.x.target = clickedIdx * segW;
      p.sx.target = 1.12;
      p.sy.target = 0.92;
      if (value === undefined) setInternalVal(segments[clickedIdx].id);
      onChange?.(segments[clickedIdx].id);
    } else {
      p.sx.target = 1.03;
      p.sy.target = 0.98;
    }
    p.lift.target = prefersReducedMotion() ? 1 : 1.09;
    updateGlow(e.clientX, e.clientY);
    kick();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    if (!p.dragging || e.pointerId !== p.pointerId) return;

    const maxOffset = (segments.length - 1) * p.segW;
    const rawX = p.dragStartThumbX + (e.clientX - p.dragStartX);
    let clampedX = rawX;
    if (rawX < 0) {
      clampedX = rubberband(rawX, 26, 0.55);
    } else if (rawX > maxOffset) {
      clampedX = maxOffset + rubberband(rawX - maxOffset, 26, 0.55);
    }
    p.x.target = clampedX;

    // 速度驱动面积守恒果冻拉伸
    const dt = Math.max(8, e.timeStamp - p.lastMoveTs);
    const vx = (e.clientX - p.lastClientX) / dt;
    p.lastClientX = e.clientX;
    p.lastMoveTs = e.timeStamp;

    if (!prefersReducedMotion()) {
      const warp = computeVelocityWarp(vx, 0, { speedRef: 1.25, maxStretch: 0.16 });
      p.sx.target = warp.sx;
      p.sy.target = warp.sy;
    }

    updateGlow(e.clientX, e.clientY);
    kick();
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    if (!p.dragging || e.pointerId !== p.pointerId) return;
    p.dragging = false;
    p.releaseGuard?.();
    p.releaseGuard = undefined;
    setIsHolding(false);
    thumbRef.current?.removeAttribute('data-md3e-pressed');

    const snappedIdx = clamp(Math.round(p.x.target / p.segW), 0, segments.length - 1);
    p.sx.target = 1;
    p.sy.target = 1;
    p.lift.target = 1;
    selectIndex(snappedIdx);

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const activeSeg = segments[activeIdx] ?? segments[0];
  const isMatte = material === 'matte';

  return (
    <div className="space-y-3" data-md3e-skip-taffy="1">
      <div
        ref={trackRef}
        role="tablist"
        aria-label="流体磁吸分段透镜胶囊"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className="relative flex w-full items-center rounded-full p-1 select-none cursor-grab active:cursor-grabbing"
        style={{
          touchAction: 'none',
          /* §59：轨道改成扁平凹槽（liqui.design Tabs：「The indicator is the
             glass, the strip is not」）。原先的 backdrop-filter:blur(12px)
             会另起一个 backdrop root，把小胶囊与页面下方的实时内容隔开，
             小胶囊只能折射一层被模糊的轨道底 —— 折射无意义。 */
          backgroundColor: isMatte
            ? theme.surfaceContainerHigh
            : hexWithAlpha(theme.surfaceContainerHighest, theme.isDark ? 0.22 : 0.28),
          border: `1px solid ${hexWithAlpha(theme.outlineVariant, theme.isDark ? 0.38 : 0.55)}`,
        }}
      >
        {/* 流体液态玻璃活跃滑块 */}
        <div
          ref={thumbRef}
          aria-hidden="true"
          data-md3e-press-glow="1"
          /* §61：玻璃必须压在文字之上（z-30 > 文字 z-10），这样文字/图标
             才被画进小胶囊的 backdrop root，成为「它下面的内容」被真实折射。
             旧版文字 z-20 盖在玻璃 z-10 上，过文字时看不到任何折射。 */
          className="pointer-events-none z-30 rounded-full"
          style={{
            position: 'absolute',
            top: 4,
            bottom: 4,
            left: 4,
            transformOrigin: 'center',
            willChange: 'transform',
          }}
        >
          <GlassSurface
            tier="control"
            material={isMatte ? 'matte' : material}
            theme={theme}
            dessert={dessert}
            radius={999}
            corner="round"
            /* §63 用户「字被一整个的拉伸」根因修复：
               旧 convex 全孔径剖面 + bezel16(短边36的89%) + 三通道色散树
               (14.73/16.36/18 三份文字叠加) + scale 42.55 越半径，
               实测位移图中心幅值/环带 = 0.2047、折射面积 85.9%；
               其它控件是 rim 单通道、0.044~0.061、约 72%。
               统一走 EDGE_REFRACTION 契约：rim + 单通道 + 短边派生，
               中心恒清透，只在边缘环带折射下方文字。 */
            profile={EDGE_REFRACTION.profile}
            finish={isHolding ? 'prism' : 'classic'}
            bezel={PILL_EDGE.bezel}
            refractionStrength={PILL_EDGE.refraction}
            frost={0.04}
            dispersion={EDGE_REFRACTION.dispersion}
            /* §61：折射只在按压/拖动时出现，且折射的就是**它下方的实时内容**
               （文字与图标层已移到小胶囊之下，属于同一 backdrop root）。
               松手 `refraction='never'` → GlassSurface 回退成扁平主题底色 +
               单层描边，无 url(#)、无糖浆层、无投影光晕，效果彻底取消。 */
            refraction={isHolding && !isMatte ? 'always' : 'never'}
            /* §62 折射层级真因：玻璃层是 pointer-events:none，收不到任何
               pointerdown，GlassSurface 的 active 永远为 false → 按下时只有
               糖浆/阴影变化，`data-md3e-glass-state` 恒为 resting，文字从未
               被 url(#) 折射（真 Chrome 截图像素差实测 0）。用外部 pressed
               显式驱动 triggerPress → acquireLens → layer.active 挂真位移图；
               松手 refraction='never' 立刻回扁平，符合裁决 pressOnly。 */
            pressed={isHolding && !isMatte}
            restingRefraction={false}
            surfaceTint={hexWithAlpha(
              material === 'dessert' ? theme.primaryContainer : theme.surface,
              theme.isDark ? 0.3 : 0.4,
            )}
            className="h-full w-full"
            style={{
              /* GlassSurface 在 `refraction='never'` 时会给 host 上不透明内容底色；
                 这里必须压回半透明，否则玻璃盖住文字 → 静止态整段文字消失。 */
              backgroundColor: isHolding
                ? 'transparent'
                : hexWithAlpha(theme.primaryContainer, theme.isDark ? 0.3 : 0.44),
              boxShadow: isHolding
                ? `0 10px 24px ${hexWithAlpha('#000000', 0.28)}, 0 2px 6px ${hexWithAlpha(theme.primary, 0.22)}`
                : 'none',
              border: `1px solid ${hexWithAlpha('#ffffff', theme.isDark ? 0.26 : 0.58)}`,
              transition: 'box-shadow 180ms ease, border-color 180ms ease, background-color 180ms ease',
            }}
          >
            <div className="h-full w-full" />
          </GlassSurface>
        </div>

        {/* 分段文字与图标层 */}
        {segments.map((seg, i) => {
          const selected = i === activeIdx;
          return (
            <button
              key={seg.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={(e) => {
                // 键盘或辅助点击直达对应分段
                if (e.detail === 0) selectIndex(i);
              }}
              className="relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-full py-2.5 px-2 text-xs font-semibold transition-colors"
              style={{
                color: selected
                  ? isMatte
                    ? theme.onPrimaryContainer
                    : theme.onSurface
                  : theme.onSurfaceVariant,
                opacity: selected ? 1 : 0.78,
              }}
            >
              {seg.icon}
              <span className="whitespace-nowrap">{seg.label}</span>
            </button>
          );
        })}
      </div>

      <div
        className="flex flex-wrap items-center justify-between gap-2 text-xs px-1"
        style={{ color: theme.onSurfaceVariant }}
      >
        <span>
          当前活跃透镜：<strong style={{ color: theme.onSurface }}>{activeSeg.label}</strong> · {activeSeg.caption}
        </span>
        <span className="font-mono text-[11px] tabular-nums">
          {isHolding ? '抬升拖拽中 · 折射增强 + 速度形变' : '点击或按住透镜左右拖动，松手弹簧吸附落位'}
        </span>
      </div>
    </div>
  );
};
