"use client";
/**
 * LiquidDropletFusionLab —— 可拖拽液态水滴吸附融合实验室（smin + 滞回状态机）
 * ============================================================================
 * 1. 三个可自由拖拽的液态玻璃水滴（A / B / C）共享 GlassFieldScope（live 模式），
 *    在拖动期间以 rAF 节流原位重绑同一棵向心 Snell feDisplacementMap filter 树与
 *    smin 抗锯齿轮廓遮罩，实现真实 60fps 光学颈部融合。
 * 2. 结合 `fluidPhysics.ts`（参照 runvendo/fluidkit `tension.ts`）：
 *    - 靠近时触发柔和磁吸牵引（computeMagneticPull）；
 *    - 接触阈值 CONNECT_STRETCH = 1.02 融合桥接，伴随轻微弹性融合脉冲；
 *    - 拉扯阈值 SNAP_STRETCH = 1.30 弹性断开，伴随果冻回弹振荡（stepSpring）。
 * 3. 全量参数控制使用原生 MD3e 组件（AospExpressiveSlider / AospExpressiveSwitch / M3Button）。
 */
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { hexToRgbaWave, hexWithAlpha, type M3ThemeTokens } from '../aosp/dynamicColor';
import { M3_SPRING_EXPRESSIVE_FAST, stepSpring, type SpringState } from '../aosp/spring';
import type { DessertOptions, GlassMaterial } from '../glass/dessertTheme';
import {
  CONNECT_STRETCH,
  SNAP_STRETCH,
  TensionHysteresis,
  clamp,
  computeMagneticPull,
  computeVelocityWarp,
  dropletStretch,
  guardSelection,
} from '../glass/fluidPhysics';
import { GlassFieldScope, useGlassFieldActions } from '../glass/GlassFieldScope';
import { prefersReducedMotion } from '../glass/liquidGlassKernel';
import { RotateCcw } from '../icons';
import { AospExpressiveSlider } from './AospExpressiveSlider';
import { AospExpressiveSwitch } from './AospExpressiveSwitch';
import type { LabConfigState } from './InteractiveLab';
import { M3Button } from './m3/M3Primitives';

interface DropletDef {
  id: string;
  label: string;
  sublabel: string;
  radius: number;
  initX: number;
  initY: number;
}

const DROPLETS: DropletDef[] = [
  { id: 'drop-a', label: 'A', sublabel: '主液滴', radius: 42, initX: 165, initY: 112 },
  { id: 'drop-b', label: 'B', sublabel: '磁吸核', radius: 38, initX: 256, initY: 112 },
  { id: 'drop-c', label: 'C', sublabel: '卫星滴', radius: 34, initX: 356, initY: 112 },
];

interface DropletSpring {
  x: SpringState;
  y: SpringState;
  sx: SpringState;
  sy: SpringState;
}

function makeSprings(def: DropletDef): DropletSpring {
  return {
    x: { value: def.initX, velocity: 0, target: def.initX },
    y: { value: def.initY, velocity: 0, target: def.initY },
    sx: { value: 1, velocity: 0, target: 1 },
    sy: { value: 1, velocity: 0, target: 1 },
  };
}

interface FusionFieldInnerProps {
  theme: M3ThemeTokens;
  material: GlassMaterial;
  spacing: number;
  magnetEnabled: boolean;
  magnetStrength: number;
  onStatusChange: (status: { connectedPairs: number; phase: string }) => void;
  resetSignal: number;
}

const FusionFieldInner: React.FC<FusionFieldInnerProps> = ({
  theme,
  material,
  spacing,
  magnetEnabled,
  magnetStrength,
  onStatusChange,
  resetSignal,
}) => {
  const actions = useGlassFieldActions();
  const scopePrefix = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const nodeRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const springsRef = useRef<Record<string, DropletSpring>>({});
  const tensionRef = useRef(new TensionHysteresis());
  const dragRef = useRef<{
    id: string;
    pointerId: number;
    offsetX: number;
    offsetY: number;
    lastX: number;
    lastY: number;
    lastTs: number;
    releaseGuard?: () => void;
  } | null>(null);
  const rafRef = useRef(0);
  const stillRef = useRef(0);
  const reboundRef = useRef(0);
  const lastTsRef = useRef(0);
  const lastReportedRef = useRef('');

  // 初始化弹簧字典
  if (Object.keys(springsRef.current).length === 0) {
    for (const d of DROPLETS) {
      springsRef.current[d.id] = makeSprings(d);
    }
  }

  const applyNodeStyle = useCallback((d: DropletDef) => {
    const el = nodeRefs.current[d.id];
    const sp = springsRef.current[d.id];
    if (!el || !sp) return;
    el.style.left = `${(sp.x.value - d.radius).toFixed(2)}px`;
    el.style.top = `${(sp.y.value - d.radius).toFixed(2)}px`;
    el.style.transform = `scale(${sp.sx.value.toFixed(4)}, ${sp.sy.value.toFixed(4)})`;
  }, []);

  const reportStatus = useCallback(
    (connectedPairs: number, phase: string) => {
      const key = `${connectedPairs}|${phase}`;
      if (key === lastReportedRef.current) return;
      lastReportedRef.current = key;
      onStatusChange({ connectedPairs, phase });
    },
    [onStatusChange],
  );

  const evaluateTension = useCallback(
    (allowImpulse: boolean) => {
      let nearestStretch = Infinity;
      for (let i = 0; i < DROPLETS.length; i++) {
        for (let j = i + 1; j < DROPLETS.length; j++) {
          const da = DROPLETS[i];
          const db = DROPLETS[j];
          const sa = springsRef.current[da.id];
          const sb = springsRef.current[db.id];
          const st = dropletStretch(sa.x.value, sa.y.value, da.radius, sb.x.value, sb.y.value, db.radius);
          nearestStretch = Math.min(nearestStretch, st);
          const res = tensionRef.current.update(da.id, db.id, st);

          if (allowImpulse && !prefersReducedMotion() && res.event !== 'none') {
            const dx = sb.x.value - sa.x.value;
            const dy = sb.y.value - sa.y.value;
            const horizontal = Math.abs(dx) >= Math.abs(dy);
            if (res.event === 'connect') {
              // 融合瞬间产生轻柔的向内吸收膨胀
              const boostX = horizontal ? 1.16 : 0.9;
              const boostY = horizontal ? 0.9 : 1.16;
              sa.sx.value = boostX;
              sa.sy.value = boostY;
              sb.sx.value = boostX;
              sb.sy.value = boostY;
              sa.sx.target = 1;
              sa.sy.target = 1;
              sb.sx.target = 1;
              sb.sy.target = 1;
            } else if (res.event === 'snap') {
              // 断开瞬间产生明显的果冻回弹（回缩拉弹）
              const recoilX = horizontal ? 0.84 : 1.18;
              const recoilY = horizontal ? 1.18 : 0.84;
              sa.sx.velocity += (recoilX - sa.sx.value) * 26;
              sa.sy.velocity += (recoilY - sa.sy.value) * 26;
              sb.sx.velocity += (recoilX - sb.sx.value) * 26;
              sb.sy.velocity += (recoilY - sb.sy.value) * 26;
            }
          }
        }
      }

      const count = tensionRef.current.connectedCount();
      if (count > 0 && nearestStretch >= 1.14) {
        reportStatus(count, `颈部牵拉 (${nearestStretch.toFixed(2)}× / ${SNAP_STRETCH}× 断开)`);
      } else if (count > 0) {
        reportStatus(count, `已吸附融合 (滞回维持 ≤ ${SNAP_STRETCH}×)`);
      } else if (nearestStretch <= 1.45) {
        reportStatus(0, `进入磁吸圈 (≤ ${CONNECT_STRETCH}× 融合)`);
      } else {
        reportStatus(0, '独立浮游 · 拖动任意水滴靠近');
      }
    },
    [reportStatus],
  );

  const stepAll = useCallback(
    (now: number) => {
      const dt = lastTsRef.current ? Math.min(0.032, (now - lastTsRef.current) / 1000) : 1 / 60;
      lastTsRef.current = now;
      const box = containerRef.current;
      const maxW = box?.clientWidth ?? 520;
      const maxH = box?.clientHeight ?? 224;

      // 磁吸力叠加在非拖拽的邻居水滴目标上，让水滴靠近时仿佛有表面张力互相靠近
      const activeId = dragRef.current?.id ?? null;
      const pullTargets: Record<string, { dx: number; dy: number }> = {};
      for (const d of DROPLETS) pullTargets[d.id] = { dx: 0, dy: 0 };

      if (magnetEnabled && activeId) {
        const activeDef = DROPLETS.find((d) => d.id === activeId);
        const activeSp = activeDef ? springsRef.current[activeDef.id] : null;
        if (activeDef && activeSp) {
          const captureRange = Math.max(26, spacing * 1.65);
          for (const other of DROPLETS) {
            if (other.id === activeDef.id) continue;
            const otherSp = springsRef.current[other.id];
            const connected = tensionRef.current.isConnected(activeDef.id, other.id);
            const pull = computeMagneticPull(
              otherSp.x.value,
              otherSp.y.value,
              other.radius,
              activeSp.x.value,
              activeSp.y.value,
              activeDef.radius,
              captureRange,
              connected,
              magnetStrength,
            );
            pullTargets[other.id].dx += pull.px;
            pullTargets[other.id].dy += pull.py;
          }
        }
      }

      let moving = false;
      let maxResidual = 0;
      for (const d of DROPLETS) {
        const sp = springsRef.current[d.id];
        if (d.id !== activeId) {
          const homeX = clamp(sp.x.target, d.radius + 10, maxW - d.radius - 10);
          const homeY = clamp(sp.y.target, d.radius + 10, maxH - d.radius - 10);
          // 临时把磁吸偏移施加在目标点上，拖拽结束后自动弹回原位
          const savedTx = sp.x.target;
          const savedTy = sp.y.target;
          sp.x.target = clamp(homeX + pullTargets[d.id].dx, d.radius + 8, maxW - d.radius - 8);
          sp.y.target = clamp(homeY + pullTargets[d.id].dy, d.radius + 8, maxH - d.radius - 8);
          const rx = stepSpring(sp.x, dt, M3_SPRING_EXPRESSIVE_FAST, 0.08);
          const ry = stepSpring(sp.y, dt, M3_SPRING_EXPRESSIVE_FAST, 0.08);
          sp.x.target = savedTx;
          sp.y.target = savedTy;
          if (rx || ry) moving = true;
        } else {
          if (stepSpring(sp.x, dt, M3_SPRING_EXPRESSIVE_FAST, 0.08)) moving = true;
          if (stepSpring(sp.y, dt, M3_SPRING_EXPRESSIVE_FAST, 0.08)) moving = true;
        }
        const rsx = stepSpring(sp.sx, dt, M3_SPRING_EXPRESSIVE_FAST, 0.002);
        const rsy = stepSpring(sp.sy, dt, M3_SPRING_EXPRESSIVE_FAST, 0.002);
        if (rsx || rsy) moving = true;
        applyNodeStyle(d);
        maxResidual = Math.max(maxResidual,
          Math.abs(sp.x.value - sp.x.target) + Math.abs(sp.x.velocity),
          Math.abs(sp.y.value - sp.y.target) + Math.abs(sp.y.velocity),
          Math.abs(sp.sx.value - sp.sx.target) + Math.abs(sp.sx.velocity),
          Math.abs(sp.sy.value - sp.sy.target) + Math.abs(sp.sy.velocity));
      }

      evaluateTension(true);
      // 拖拽与回弹期同步走降质；静态同步会被 settle() 的 final 覆盖
      actions.syncMembers(true);

      // 收敛守卫：渐近弹簧若长期只剩亚像素残余，强制落位并掐断常驻 rAF，
      // 否则静止后仍会每帧 syncMembers + 重烘焙（隐性 CPU 常驻消耗）。
      // 松手后的回弹循环设硬上限：无论弹簧是否渐近收敛，都在有限帧内落位并精修，
      // 杜绝「吸附态滞回抖动 → rAF 常驻 → 每帧 interactive 烘焙覆盖 final」。
      reboundRef.current = dragRef.current ? 0 : reboundRef.current + 1;
      const forceSettle = reboundRef.current >= 12;
      stillRef.current = !dragRef.current && maxResidual < 0.2 ? stillRef.current + 1 : 0;
      if (forceSettle || stillRef.current >= 8) {
        for (const d of DROPLETS) {
          const sp = springsRef.current[d.id];
          for (const k of ['x', 'y', 'sx', 'sy'] as const) {
            sp[k].value = sp[k].target;
            sp[k].velocity = 0;
          }
          applyNodeStyle(d);
        }
        stillRef.current = 0;
        reboundRef.current = 0;
        rafRef.current = 0;
        lastTsRef.current = 0;
        actions.settle();
      } else if (moving || dragRef.current) {
        rafRef.current = requestAnimationFrame(stepAll);
      } else {
        rafRef.current = 0;
        lastTsRef.current = 0;
        // 弹簧收敛 / 拖拽 rAF 循环终止：一次性精修回 final 质量
        actions.settle();
      }
    },
    [actions, applyNodeStyle, evaluateTension, magnetEnabled, magnetStrength, spacing],
  );

  const kick = useCallback(() => {
    if (!rafRef.current) {
      lastTsRef.current = 0;
      rafRef.current = requestAnimationFrame(stepAll);
    }
  }, [stepAll]);

  // 居中排列水滴（初次挂载与点击重置）
  const layoutInitial = useCallback(
    (animate: boolean) => {
      const box = containerRef.current;
      const w = box?.clientWidth ?? 520;
      const h = box?.clientHeight ?? 224;
      const cx = w / 2;
      const cy = h / 2;
      const spread = Math.min(118, Math.max(76, w * 0.21));
      const positions = [
        { x: cx - spread, y: cy },
        { x: cx, y: cy },
        { x: cx + spread, y: cy },
      ];
      DROPLETS.forEach((d, idx) => {
        const sp = springsRef.current[d.id];
        sp.x.target = positions[idx].x;
        sp.y.target = positions[idx].y;
        sp.sx.target = 1;
        sp.sy.target = 1;
        if (!animate || prefersReducedMotion()) {
          sp.x.value = positions[idx].x;
          sp.y.value = positions[idx].y;
          sp.x.velocity = 0;
          sp.y.velocity = 0;
          sp.sx.value = 1;
          sp.sy.value = 1;
          applyNodeStyle(d);
        }
      });
      tensionRef.current.clear();
      evaluateTension(false);
      actions.syncMembers();
      if (animate) kick();
    },
    [actions, applyNodeStyle, evaluateTension, kick],
  );

  useEffect(() => {
    DROPLETS.forEach((d) => {
      const el = nodeRefs.current[d.id];
      if (el) actions.registerMember(`${scopePrefix}-${d.id}`, el);
    });
    layoutInitial(false);
    const box = containerRef.current;
    const ro = box && typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          if (!dragRef.current) actions.syncMembers();
        })
      : null;
    if (ro && box) ro.observe(box);

    return () => {
      ro?.disconnect();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      dragRef.current?.releaseGuard?.();
      DROPLETS.forEach((d) => actions.unregisterMember(`${scopePrefix}-${d.id}`));
    };
  }, [actions, scopePrefix, layoutInitial]);

  useEffect(() => {
    if (resetSignal > 0) layoutInitial(true);
  }, [resetSignal, layoutInitial]);

  const updateDropGlow = (el: HTMLDivElement | null, clientX: number, clientY: number) => {
    if (!el) return;
    // 玻璃材质下成员只是「形状注册 + 命中区」，光学由 smin 合并层统一渲染；
    // 再叠成员内部径向白光会让融合颈部两侧亮度不一致（用户所指小偏差）。
    if (material !== 'matte') return;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    const px = clamp(((clientX - r.left) / r.width) * 100, 0, 100);
    const py = clamp(((clientY - r.top) / r.height) * 100, 0, 100);
    el.setAttribute('data-md3e-press-glow', '1');
    el.setAttribute('data-md3e-pressed', '1');
    el.style.setProperty('--md3e-lg-x', `${px.toFixed(1)}%`);
    el.style.setProperty('--md3e-lg-y', `${py.toFixed(1)}%`);
  };

  const onDropDown = (d: DropletDef) => (e: React.PointerEvent<HTMLDivElement>) => {
    const box = containerRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const sp = springsRef.current[d.id];
    const pointerX = e.clientX - rect.left;
    const pointerY = e.clientY - rect.top;

    dragRef.current = {
      id: d.id,
      pointerId: e.pointerId,
      offsetX: sp.x.value - pointerX,
      offsetY: sp.y.value - pointerY,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTs: e.timeStamp,
      releaseGuard: guardSelection(box),
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!prefersReducedMotion()) {
      sp.sx.target = 1.1;
      sp.sy.target = 1.1;
    }
    updateDropGlow(nodeRefs.current[d.id], e.clientX, e.clientY);
    kick();
  };

  const onDropMove = (d: DropletDef) => (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const box = containerRef.current;
    if (!drag || drag.id !== d.id || drag.pointerId !== e.pointerId || !box) return;
    const rect = box.getBoundingClientRect();
    const sp = springsRef.current[d.id];

    const nx = clamp(e.clientX - rect.left + drag.offsetX, d.radius + 8, rect.width - d.radius - 8);
    const ny = clamp(e.clientY - rect.top + drag.offsetY, d.radius + 8, rect.height - d.radius - 8);
    sp.x.target = nx;
    sp.y.target = ny;

    const dt = Math.max(8, e.timeStamp - drag.lastTs);
    const vx = (e.clientX - drag.lastX) / dt;
    const vy = (e.clientY - drag.lastY) / dt;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.lastTs = e.timeStamp;

    if (!prefersReducedMotion()) {
      const warp = computeVelocityWarp(vx, vy, { speedRef: 1.1, maxStretch: 0.22 });
      sp.sx.target = warp.sx * 1.07;
      sp.sy.target = warp.sy * 1.07;
    }

    updateDropGlow(nodeRefs.current[d.id], e.clientX, e.clientY);
    kick();
  };

  const onDropEnd = (d: DropletDef) => (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== d.id || drag.pointerId !== e.pointerId) return;
    drag.releaseGuard?.();
    dragRef.current = null;
    const sp = springsRef.current[d.id];
    sp.sx.target = 1;
    sp.sy.target = 1;
    nodeRefs.current[d.id]?.removeAttribute('data-md3e-pressed');
    // 松手即精修；若随后还有回弹，循环终止时会再 settle（指纹去重）
    actions.settle();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    kick();
  };

  const isGlass = material !== 'matte';

  return (
    <div
      ref={containerRef}
      data-md3e-skip-taffy="1"
      className="relative h-[224px] w-full select-none"
      style={{ touchAction: 'none' }}
    >
      {DROPLETS.map((d) => (
        <div
          key={d.id}
          ref={(el) => {
            nodeRefs.current[d.id] = el;
          }}
          data-md3e-press-glow={isGlass ? undefined : '1'}
          onPointerDown={onDropDown(d)}
          onPointerMove={onDropMove(d)}
          onPointerUp={onDropEnd(d)}
          onPointerCancel={onDropEnd(d)}
          className="absolute z-10 flex flex-col items-center justify-center rounded-full cursor-grab active:cursor-grabbing"
          style={{
            width: d.radius * 2,
            height: d.radius * 2,
            left: d.initX - d.radius,
            top: d.initY - d.radius,
            // 吸附融合时成员各自的圆形边框 / 投影 / 糖浆底会穿过 smin 颈部，
            // 形成「边缘仍在 + 模糊不一致」的接缝。玻璃态全部撤掉：
            // 唯一可见轮廓与 blur/refraction/tint 均由容器合并层提供。
            backgroundColor: isGlass ? 'transparent' : theme.primaryContainer,
            color: isGlass ? (theme.isDark ? '#ffffff' : '#0f172a') : theme.onPrimaryContainer,
            border: isGlass
              ? '0px solid transparent'
              : `1px solid ${theme.outlineVariant}`,
            boxShadow: isGlass
              ? 'none'
              : '0 4px 12px rgba(0,0,0,0.12)',
            textShadow: isGlass
              ? theme.isDark
                ? '0 1px 3px rgba(0,0,0,0.6)'
                : '0 1px 2px rgba(255,255,255,0.8)'
              : undefined,
            transformOrigin: 'center',
            willChange: 'transform, left, top',
          }}
        >
          <span className="font-display text-base font-bold leading-none pointer-events-none">
            {d.label}
          </span>
          <span className="text-[10px] font-medium opacity-80 mt-0.5 pointer-events-none">
            {d.sublabel}
          </span>
        </div>
      ))}
    </div>
  );
};

export interface LiquidDropletFusionLabProps {
  theme: M3ThemeTokens;
  config: LabConfigState;
  material: GlassMaterial;
  dessert: DessertOptions;
  blurPx: number;
  backdropVisual: React.ReactNode;
}

export const LiquidDropletFusionLab: React.FC<LiquidDropletFusionLabProps> = ({
  theme,
  config,
  material,
  dessert,
  blurPx,
  backdropVisual,
}) => {
  const [spacing, setSpacing] = useState(32);
  const [union, setUnion] = useState(false);
  const [magnetEnabled, setMagnetEnabled] = useState(true);
  const [magnetStrength, setMagnetStrength] = useState(0.9);
  const [resetSignal, setResetSignal] = useState(0);
  const [status, setStatus] = useState({ connectedPairs: 0, phase: '独立浮游 · 拖动任意水滴靠近' });

  const wave = hexToRgbaWave(theme.primary, 0.24);
  const sparkle = { r: 1, g: 1, b: 1, a: config.sparkleAlpha };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold" style={{ color: theme.onSurface }}>
            液态水滴吸附融合实验室（smin 平滑并集 + 滞回状态机）
          </h3>
          <p className="text-sm leading-relaxed font-medium" style={{ color: theme.onSurfaceVariant }}>
            拖动任意水滴靠近彼此：进入磁吸范围后自动产生轻柔吸附牵引，接触（≤{CONNECT_STRETCH}×）即融合出折射颈部，拉远至 ≥{SNAP_STRETCH}× 时弹性断开并触发果冻回弹。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <AospExpressiveSwitch
              checked={magnetEnabled}
              onChange={setMagnetEnabled}
              ariaLabel="水滴磁吸牵引开关"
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
            <span className="text-sm font-semibold whitespace-nowrap" style={{ color: theme.onSurface }}>
              磁吸牵引
            </span>
          </div>

          <div className="flex items-center gap-2">
            <AospExpressiveSwitch
              checked={union}
              onChange={setUnion}
              ariaLabel="glassEffectUnion 强制融合开关"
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
            <span className="text-sm font-semibold whitespace-nowrap" style={{ color: theme.onSurface }}>
              glassEffectUnion
            </span>
          </div>

          <M3Button
            theme={theme}
            variant="outlined"
            size="s"
            rippleMode={config.mode}
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => setResetSignal((n) => n + 1)}
          >
            复位水滴
          </M3Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2">
        <AospExpressiveSlider
          size="xs"
          emphasis
          label="融合反应范围 spacing (k = 2×spacing)"
          value={spacing}
          min={8}
          max={72}
          step={2}
          unit="px"
          accentHex={theme.primary}
          theme={theme}
          mode={config.mode}
          waveColor={wave}
          sparkleColor={sparkle}
          onChange={setSpacing}
        />
        <AospExpressiveSlider
          size="xs"
          emphasis
          label="水滴磁吸强度"
          value={magnetStrength}
          min={0}
          max={1.6}
          step={0.1}
          formatValue={(v) => `${v.toFixed(1)}×`}
          accentHex={theme.primary}
          theme={theme}
          mode={config.mode}
          waveColor={wave}
          sparkleColor={sparkle}
          onChange={setMagnetStrength}
        />
      </div>

      <div
        className="relative overflow-hidden rounded-2xl border"
        style={{ borderColor: theme.outlineVariant }}
      >
        <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
          {backdropVisual}
        </div>
        <GlassFieldScope
          live
          spacing={spacing}
          union={union}
          tier="control"
          bezel={18}
          refractionStrength={Math.round(28 * dessert.thickness)}
          dispersion={dessert.dispersion}
          renderFieldLayer={material !== 'matte'}
          fieldTint={hexWithAlpha(
            theme.primaryContainer,
            material === 'dessert' ? 0.34 : 0.18,
          )}
          fieldBlurPx={Math.max(2, Math.round(blurPx * 0.24))}
          appearanceKey={`${material}-${theme.variant}-${theme.isDark ? 'd' : 'l'}`}
          className="relative z-10 w-full"
        >
          <FusionFieldInner
            theme={theme}
            material={material}
            spacing={spacing}
            magnetEnabled={magnetEnabled}
            magnetStrength={magnetStrength}
            onStatusChange={setStatus}
            resetSignal={resetSignal}
          />
        </GlassFieldScope>
      </div>

      <div
        className="flex flex-wrap items-center justify-between gap-2 text-sm px-1"
        style={{ color: theme.onSurface }}
      >
        <span className="font-medium">
          当前桥接：<strong
            className="font-mono tabular-nums font-bold rounded-md px-1.5 py-0.5"
            style={{ color: theme.onPrimary, backgroundColor: theme.primary }}
          >{status.connectedPairs} 对</strong> · {status.phase}
        </span>
        <span className="font-mono text-[13px] font-semibold tabular-nums" style={{ color: theme.onSurfaceVariant }}>
          smin k={spacing * 2}px · connect {CONNECT_STRETCH}× / snap {SNAP_STRETCH}×
        </span>
      </div>
    </div>
  );
};
