"use client";
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Heart,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from '../icons';
import { hexToRgbaWave, hexWithAlpha, M3ThemeTokens } from '../aosp/dynamicColor';
import {
  M3_SPRING_EXPRESSIVE_FAST,
  M3_SPRING_STANDARD_FAST,
  SpringState,
  stepSpring,
} from '../aosp/spring';
import { GlassSurface } from '../glass/GlassSurface';
import { useGlassControlStyle } from '../glass/glassControlStyles';
import { AospRippleSurface } from './AospRippleSurface';
import { LabConfigState } from './InteractiveLab';
import { M3SegmentedGroup } from './m3/M3Primitives';

interface RowSqueezeGalleryProps {
  isDark: boolean;
  config: LabConfigState;
  theme: M3ThemeTokens;
}

type SpringPresetKey = 'expressive' | 'standard';

export const RowSqueezeGallery: React.FC<RowSqueezeGalleryProps> = ({
  isDark,
  config,
  theme,
}) => {
  const glass = useGlassControlStyle(theme);
  const [springPreset, setSpringPreset] = useState<SpringPresetKey>('expressive');
  const [bounceAmplitudeDp, setBounceAmplitudeDp] = useState<number>(8);

  const [groupSelectedIdx, setGroupSelectedIdx] = useState<number>(1);
  const [groupPressedIdx, setGroupPressedIdx] = useState<number | null>(null);
  const [groupPlaying, setGroupPlaying] = useState<boolean>(false);
  const [groupLiked, setGroupLiked] = useState<boolean>(false);
  const [groupIncreases, setGroupIncreases] = useState<number[]>([0, 0, 0, 0]);
  const groupRowRef = useRef<HTMLDivElement>(null);

  const groupSpringsRef = useRef<SpringState[]>(
    [0, 1, 2, 3].map(() => ({ value: 0, velocity: 0, target: 0 }))
  );

  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  const springConfig =
    springPreset === 'expressive'
      ? M3_SPRING_EXPRESSIVE_FAST
      : M3_SPRING_STANDARD_FAST;
  const springConfigRef = useRef(springConfig);
  const speedRef = useRef(config.speedMultiplier);

  useEffect(() => {
    springConfigRef.current = springConfig;
    speedRef.current = config.speedMultiplier;
  });

  const runSpringLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const tick = (now: number) => {
      const dt =
        ((now - lastTimeRef.current) / 1000) * Math.max(0.15, speedRef.current);
      lastTimeRef.current = now;
      const cfg = springConfigRef.current;

      let anyActive = false;

      for (let i = 0; i < groupSpringsRef.current.length; i++) {
        if (stepSpring(groupSpringsRef.current[i], dt, cfg)) anyActive = true;
      }

      setGroupIncreases(groupSpringsRef.current.map((s) => s.value));

      if (anyActive) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleGroupPressDown = (index: number) => {
    setGroupPressedIdx(index);
    const rowWidth = groupRowRef.current?.getBoundingClientRect().width ?? 520;
    const baseBtnWidth = (rowWidth - 8 * 3) / 4;
    const rawIncrease = baseBtnWidth * 0.15 * (bounceAmplitudeDp / 8);
    const maxSafeSingleEdge = baseBtnWidth * 0.25;
    const isEdge = index === 0 || index === 3;
    const singleEdgeIncrease = Math.min(rawIncrease * 0.5, maxSafeSingleEdge);
    const targetIncrease = isEdge ? singleEdgeIncrease : singleEdgeIncrease * 2;

    groupSpringsRef.current.forEach((s, i) => {
      s.target = i === index ? targetIncrease : 0;
    });
    runSpringLoop();
  };

  const handleGroupPressRelease = (index: number, commitClick: boolean) => {
    setGroupPressedIdx((cur) => (cur === index ? null : cur));
    groupSpringsRef.current[index].target = 0;
    runSpringLoop();
    if (commitClick) {
      setGroupSelectedIdx(index);
      if (index === 1) setGroupPlaying((p) => !p);
      if (index === 3) setGroupLiked((l) => !l);
    }
  };

  const handleGroupKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleGroupPressDown(index);
      window.setTimeout(() => handleGroupPressRelease(index, true), 120);
    }
  };

  const waveColor = hexToRgbaWave(
    theme.primary,
    Math.max(isDark ? 0.24 : 0.22, config.waveAlpha)
  );
  const filledWave = { r: 1, g: 1, b: 1, a: 0.28 };
  const sparkleColor = { r: 1, g: 1, b: 1, a: config.sparkleAlpha };

  const computeGroupDeltas = (increases: number[]) => {
    const decreases = increases.map(() => 0);
    for (let i = 0; i < increases.length; i++) {
      const inc = increases[i];
      if (Math.abs(inc) < 0.01) continue;
      const hasPrev = i > 0;
      const hasNext = i < increases.length - 1;
      if (!hasPrev && hasNext) {
        decreases[i + 1] += inc;
      } else if (hasPrev && !hasNext) {
        decreases[i - 1] += inc;
      } else if (hasPrev && hasNext) {
        decreases[i - 1] += inc * 0.5;
        decreases[i + 1] += inc * 0.5;
      }
    }
    return increases.map((inc, i) => inc - decreases[i]);
  };

  const groupDeltas = computeGroupDeltas(groupIncreases);

  const groupButtons = [
    { label: '上一首', icon: SkipBack },
    { label: groupPlaying ? '暂停' : '播放', icon: groupPlaying ? Pause : Play },
    { label: '下一首', icon: SkipForward },
    { label: groupLiked ? '已喜欢' : '喜欢', icon: Heart },
  ];

  return (
    <GlassSurface tier="card" theme={theme} radius={16} refraction="never" className="p-5 shadow-xs space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b pb-4" style={{ borderColor: hexWithAlpha(theme.outlineVariant, glass.isGlass ? 0.5 : 1) }}>
        <div>
          <h3 className="text-base font-semibold" style={{ color: theme.onSurface }}>
            ButtonGroup 整排联动挤压 (Bounceable 机制 &amp; MaterialButtonGroup)
          </h3>
          <p className="mt-1 text-xs" style={{ color: theme.onSurfaceVariant }}>
            移植自 AOSP <code className="font-mono">Bounceable.kt</code> /{' '}
            <code className="font-mono">BounceableTileViewModel.kt</code> 与 MDC{' '}
            <code className="font-mono">MaterialButtonGroup.java</code>：点击或按住任一按钮，整排总宽保持守恒，当前项横向扩张并将形变实时挤压给左右相邻按钮。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 w-full lg:w-auto">
          <M3SegmentedGroup
            theme={theme}
            ariaLabel="弹簧规格"
            rippleMode={config.mode}
            compact
            value={springPreset}
            onChange={setSpringPreset}
            options={[
              { value: 'expressive', label: 'Expressive (800)' },
              { value: 'standard', label: 'Standard (1400)' },
            ]}
          />
          <M3SegmentedGroup
            theme={theme}
            ariaLabel="挤压幅度"
            rippleMode={config.mode}
            compact
            value={String(bounceAmplitudeDp)}
            onChange={(v) => setBounceAmplitudeDp(Number(v))}
            options={[
              { value: '8', label: '8dp (AOSP)' },
              { value: '14', label: '14dp (增强)' },
            ]}
          />
        </div>
      </div>

        <div
          className="flex flex-col justify-between gap-4 rounded-xl border p-4"
          style={{
            ...(glass.isGlass
              ? glass.frostedTrack(theme.surfaceContainerLow, 0.34)
              : { backgroundColor: theme.surfaceContainerLowest }),
            borderColor: theme.outlineVariant,
          }}
        >
          <div>
            <div className="text-xs font-medium" style={{ color: theme.onSurface }}>
              MDC MaterialButtonGroup 按下整排挤压（Bounceable 宽度守恒）
            </div>
            <p className="mt-1 text-xs leading-relaxed" style={{ color: theme.onSurfaceVariant }}>
              对应 <code className="font-mono">m3_button_group_child_size_change.xml</code>（
              <code className="font-mono">widthChange=&quot;15%&quot;</code>）与{' '}
              <code className="font-mono">calculateEffectiveWidthChangeMax()</code>：中间按钮向两侧扩张，首尾按钮仅向内侧半幅扩张，确保邻接按钮受力一致且不被过度挤压。
            </p>
          </div>

          <div className="space-y-2.5 py-2">
            <div ref={groupRowRef} className="flex w-full items-center gap-2">
              {groupButtons.map((btn, i) => {
                const Icon = btn.icon;
                const pressed = groupPressedIdx === i;
                const selected = groupSelectedIdx === i;
                const deltaPx = groupDeltas[i];
                const radiusPx = pressed ? 10 : selected ? 14 : 24;

                return (
                  <div
                    key={btn.label}
                    onPointerDown={() => handleGroupPressDown(i)}
                    onPointerUp={() => handleGroupPressRelease(i, true)}
                    onPointerCancel={() => handleGroupPressRelease(i, false)}
                    onPointerLeave={() => {
                      if (groupPressedIdx === i) handleGroupPressRelease(i, false);
                    }}
                    onKeyDown={(e) => handleGroupKeyDown(e, i)}
                    style={{
                      flex: '0 0 auto',
                      width: `calc((100% - 24px) / 4 + ${deltaPx.toFixed(2)}px)`,
                    }}
                    className="min-w-0 h-12"
                  >
                    <AospRippleSurface
                      role="button"
                      tabIndex={0}
                      ariaLabel={btn.label}
                      ariaPressed={selected}
                      mode={config.mode}
                      color={selected ? filledWave : waveColor}
                      sparkleColor={sparkleColor}
                      sparkleStrength={config.sparkleStrength}
                      distortionStrength={config.distortionStrength}
                      systemUiShape={config.systemUiShape}
                      speedMultiplier={config.speedMultiplier}
                      densityScale={config.densityScale}
                      maskRadius={radiusPx}
                      style={{
                        borderRadius: `${radiusPx}px`,
                        ...(selected
                          ? (glass.isGlass ? glass.surfaceTint(theme.primary, 0.78, 0.56) : { backgroundColor: theme.primary })
                          : (glass.isGlass ? glass.surfaceTint(theme.surfaceContainerHigh, 0.44, 0.36) : { backgroundColor: theme.surfaceContainerLow })),
                        color: selected ? theme.onPrimary : theme.onSurface,
                        border: selected ? undefined : `1px solid ${theme.outlineVariant}`,
                      }}
                      className="flex h-12 w-full items-center justify-center px-2 text-xs font-medium transition-[background-color,border-radius] duration-150 ease-[cubic-bezier(0.2,0,0,1)]"
                    >
                      <div className="flex h-12 items-center justify-center gap-1.5 whitespace-nowrap overflow-hidden">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            i === 3 && groupLiked ? 'fill-current' : ''
                          }`}
                        />
                        <span className="truncate">{btn.label}</span>
                      </div>
                    </AospRippleSurface>
                  </div>
                );
              })}
            </div>

            <div className="flex w-full gap-2 text-center font-mono text-[11px] tabular-nums" style={{ color: theme.onSurfaceVariant }}>
              {groupDeltas.map((d, idx) => (
                <div
                  key={idx}
                  style={{
                    flex: '0 0 auto',
                    width: `calc((100% - 24px) / 4 + ${d.toFixed(2)}px)`,
                  }}
                >
                  {d >= 0 ? `+${d.toFixed(1)}` : d.toFixed(1)}px
                </div>
              ))}
            </div>
          </div>

          <div className="text-[11px] font-mono" style={{ color: theme.onSurfaceVariant }}>
            提示：长按中间按钮 vs 首尾按钮，观察双侧与单侧挤压及圆角形变
          </div>
        </div>
    </GlassSurface>
  );
};
