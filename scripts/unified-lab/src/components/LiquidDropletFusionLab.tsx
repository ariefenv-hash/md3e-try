"use client";
/**
 * LiquidDropletFusionLab —— iOS 26 GlassEffectContainer × MD3e 统一液态吸附与形变融合实验室
 * ============================================================================
 * 整合重构原本割裂的两套实验室，并全面修正远端 misuse 问题：
 *  1. 全部切换器、参数滑块、模式开关均使用纯正 MD3e 原生控件（零浏览器默认 <button> tabs）；
 *  2. 模式一（drag-fusion）：支持「自由表面张力滞回吸附（1.02×融合 / 1.30×断开）」与 Apple 官方
 *     「Eraser ↔ Pencil 橡皮筋限定位移回弹（rubberClamp2 + DRAG_SETTLE_MS=380ms）」双模式切换；
 *  3. 模式二（fab-morph）：真正的 `glassEffectID` 液态萌发——点击 FAB 时，动作项由 FAB 中心原点
 *     `(x0, y0)` 按 `M3_SPRING_EXPRESSIVE_FAST` 弹簧流出、拉出连续光学脐带颈部并平滑收断；
 *  4. 模式三（toolbar-group）：Apple `ToolbarItemGroup` + `ToolbarSpacer(.fixed)` 分组与间隔联动；
 *  5. 模式四（button-group）：M3 Expressive Connected Button Group 与 `glassEffectUnion` 单一胶囊融合。
 *  6. 全流程采用 `GlassFieldScope` 命令式 `syncNow(true)` + `bridge` 融合区边界淡出，成员节点零内轮廓接缝。
 *  7. §60：触发距离按真源档位彻底纠正（见 glass/fusionStandards.ts）——
 *     spacing 是边到边间隙，默认 8；接通 ≈ spacing/2；捕获 = spacing；
 *     颈部窗口/半径/捕获全部由同一尺度派生，删除 1.65× / 1.15× / 20-7-4.5 演示放大档。
 */
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { hexToRgbaWave, hexWithAlpha, type M3ThemeTokens } from '../aosp/dynamicColor';
import { M3_SPRING_EXPRESSIVE_FAST, stepSpring, type SpringState } from '../aosp/spring';
import type { DessertOptions, GlassMaterial } from '../glass/dessertTheme';
import {
  DRAG_SETTLE_EASE,
  DRAG_SETTLE_MS,
  DRAG_TENSION,
  dragTravelLimit,
  rubberClamp2,
} from '../glass/dragPhysics';
import {
  CONNECT_STRETCH,
  SNAP_STRETCH,
  TensionHysteresis,
  clamp,
  computeMagneticPull,
  computeVelocityWarp,
  dropletStretch,
  guardSelection,
  resolveContentSeparation,
} from '../glass/fluidPhysics';
import { GlassFieldScope, useGlassFieldActions } from '../glass/GlassFieldScope';
import { FUSION_STANDARD, fusionParamsFor, fusionTierLabel } from '../glass/fusionStandards';
import { prefersReducedMotion } from '../glass/liquidGlassKernel';
import { FusionPhaseState } from '../glass/fusionState';
import { MOTION_FIELD_MS } from '../glass/motionTransitions';
import { UNION_PULSE, UnionPulse, PULSE_CLARITY_DELAY_MS, PULSE_TIERS,
  type PulseTierId } from '../glass/unionPulse';
import {
  AlignLeft,
  Archive,
  Bookmark,
  Check,
  Edit3,
  Eraser,
  Heart,
  Plus,
  RotateCcw,
  Share2,
  Sliders,
} from '../icons';
import { AospExpressiveSlider } from './AospExpressiveSlider';
import { AospExpressiveSwitch } from './AospExpressiveSwitch';
import type { LabConfigState } from './InteractiveLab';
import { M3Button, M3SegmentedGroup, type M3SegmentOption } from './m3/M3Primitives';

export type FusionPatternId = 'drag-fusion' | 'fab-morph' | 'toolbar-group' | 'button-group';
type DragSubMode = 'free-tension' | 'rubber-band';

const PATTERN_OPTIONS: M3SegmentOption<FusionPatternId>[] = [
  { value: 'drag-fusion', label: '自由吸附 / 橡皮擦↔铅笔' },
  { value: 'fab-morph', label: 'FAB 液态萌发' },
  { value: 'toolbar-group', label: 'ToolbarItemGroup' },
  { value: 'button-group', label: '连通按钮组' },
];

const DRAG_SUBMODE_OPTIONS: M3SegmentOption<DragSubMode>[] = [
  { value: 'free-tension', label: '自由表面张力（滞回停驻）' },
  { value: 'rubber-band', label: '橡皮擦 ↔ 铅笔（松手回弹）' },
];

/* ---------------------------------------------------------------------------
 * §61 固定展示组件的手指拖拽桥
 * ============================================================================
 * 用户诉求：「在所有的展示吸附态的，请查看一下他们的对于触控的设置，
 * 以保证对于那些固定的组件，手指拖拽也能够对对应的小组件进行移动，
 * 以查看吸附效果」。
 *
 * ToolbarItemGroup / 连通按钮组 / FAB 萌发的成员此前只有 onClick，
 * 是「固定组件」，手指按住无法移动，自然也看不到颈部随间距生长的吸附。
 * 这里给它们补一套纯 Pointer Events 自管拖拽：
 *  - 成员自身 `touch-action:none` + `data-md3e-drag-host="1"`，
 *    让 longDragGuard 对 touchstart preventDefault 放行（否则 >1s 被 Chrome
 *    长按手势抢断），且**只在成员上**生效，容器外的 M3Button 合成 click 不被吞；
 *  - 位移写 transform（getBoundingClientRect 逐帧反映），再 syncNow(true)
 *    让玻璃场与成员同帧，松手 settle 收尾、位置停驻便于观察融合态；
 *  - 位移 <6px 视为点击，自行调用原 onClick（不依赖合成 click）。
 * ------------------------------------------------------------------------- */
interface FixedDragState {
  el: HTMLButtonElement;
  pointerId: number;
  x0: number;
  y0: number;
  bx: number;
  by: number;
  dx: number;
  dy: number;
  moved: number;
  raf: number;
}

function useFixedMemberDrag(actions: ReturnType<typeof useGlassFieldActions>) {
  const st = useRef<FixedDragState | null>(null);
  return useCallback((onTap?: () => void) => {
    const end = (e: React.PointerEvent<HTMLButtonElement>, cancel: boolean) => {
      const s = st.current;
      if (!s || s.pointerId !== e.pointerId) return;
      st.current = null;
      if (s.raf) cancelAnimationFrame(s.raf);
      s.el.dataset.md3eDragX = String(s.dx);
      s.el.dataset.md3eDragY = String(s.dy);
      s.el.style.transform = `translate3d(${s.dx.toFixed(2)}px, ${s.dy.toFixed(2)}px, 0)`;
      actions.syncNow(true);
      actions.settle();
      try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
      if (!cancel && s.moved < 6) onTap?.();
    };
    return {
      'data-md3e-drag-host': '1',
      onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
        const el = e.currentTarget;
        st.current = {
          el, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY,
          bx: Number(el.dataset.md3eDragX || 0),
          by: Number(el.dataset.md3eDragY || 0),
          dx: 0, dy: 0, moved: 0, raf: 0,
        };
        try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      },
      onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
        const s = st.current;
        if (!s || s.pointerId !== e.pointerId) return;
        s.dx = e.clientX - s.x0 + s.bx;
        s.dy = e.clientY - s.y0 + s.by;
        s.moved = Math.max(s.moved, Math.hypot(e.clientX - s.x0, e.clientY - s.y0));
        if (s.raf) return;
        s.raf = requestAnimationFrame(() => {
          s.raf = 0;
          s.el.style.transform = `translate3d(${s.dx.toFixed(2)}px, ${s.dy.toFixed(2)}px, 0)`;
          actions.syncNow(true);
        });
      },
      onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => end(e, false),
      onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => end(e, true),
    };
  }, [actions]);
}

/* ---------------------------------------------------------------------------
 * 子场景 A1：自由表面张力液滴吸附（Eraser / Pencil / Sliders）
 * ------------------------------------------------------------------------- */
interface DropletDef {
  id: string;
  label: string;
  sublabel: string;
  icon: 'eraser' | 'pencil' | 'sliders';
  radius: number;
  initX: number;
  initY: number;
}

const FREE_DROPLETS: DropletDef[] = [
  { id: 'drop-a', label: 'A', sublabel: '橡皮擦', icon: 'eraser', radius: 42, initX: 140, initY: 112 },
  { id: 'drop-b', label: 'B', sublabel: '铅笔', icon: 'pencil', radius: 40, initX: 256, initY: 112 },
  { id: 'drop-c', label: 'C', sublabel: '参数核', icon: 'sliders', radius: 34, initX: 372, initY: 112 },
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

function renderDropletIcon(icon: DropletDef['icon']) {
  if (icon === 'eraser') return <Eraser size={18} aria-hidden="true" />;
  if (icon === 'pencil') return <Edit3 size={18} aria-hidden="true" />;
  return <Sliders size={18} aria-hidden="true" />;
}

const FreeTensionDroplets: React.FC<{
  theme: M3ThemeTokens;
  material: GlassMaterial;
  spacing: number;
  magnetEnabled: boolean;
  magnetStrength: number;
  onStatusChange: (status: { connectedPairs: number; phase: string }) => void;
  resetSignal: number;
}> = ({ theme, material, spacing, magnetEnabled, magnetStrength, onStatusChange, resetSignal }) => {
  const actions = useGlassFieldActions();
  const scopePrefix = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const nodeRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const springsRef = useRef<Record<string, DropletSpring>>({});
  const tensionRef = useRef(new TensionHysteresis());
  /* §75 P2 裁决 ①：四相状态机，把 TensionHysteresis 的 connect/snap 事件
     与 neckWaist(stretch) 的连续颈宽接进场层（撤 NECK_ONSET 阶跃）。 */
  const fusionStateRef = useRef(new FusionPhaseState());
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
  const lastTsRef = useRef(0);
  const lastReportedRef = useRef('');

  if (Object.keys(springsRef.current).length === 0) {
    for (const d of FREE_DROPLETS) springsRef.current[d.id] = makeSprings(d);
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
      let nearestSumR = 1;
      let tensionEvent: 'none' | 'connect' | 'snap' = 'none';
      for (let i = 0; i < FREE_DROPLETS.length; i++) {
        for (let j = i + 1; j < FREE_DROPLETS.length; j++) {
          const da = FREE_DROPLETS[i];
          const db = FREE_DROPLETS[j];
          const sa = springsRef.current[da.id];
          const sb = springsRef.current[db.id];
          const st = dropletStretch(sa.x.value, sa.y.value, da.radius, sb.x.value, sb.y.value, db.radius);
          if (st < nearestStretch) {
            nearestStretch = st;
            nearestSumR = da.radius + db.radius;
          }
          const res = tensionRef.current.update(da.id, db.id, st);
          /* 多对并存时取强事件：断开优先于相接，避免同帧互相抵消 */
          if (res.event === 'snap') tensionEvent = 'snap';
          else if (res.event === 'connect' && tensionEvent !== 'snap') tensionEvent = 'connect';

          if (allowImpulse && !prefersReducedMotion() && res.event !== 'none') {
            const dx = sb.x.value - sa.x.value;
            const dy = sb.y.value - sa.y.value;
            const horizontal = Math.abs(dx) >= Math.abs(dy);
            if (res.event === 'connect') {
              const boostX = horizontal ? 1.14 : 0.91;
              const boostY = horizontal ? 0.91 : 1.14;
              sa.sx.value = boostX;
              sa.sy.value = boostY;
              sb.sx.value = boostX;
              sb.sy.value = boostY;
              sa.sx.target = 1;
              sa.sy.target = 1;
              sb.sx.target = 1;
              sb.sy.target = 1;
            } else if (res.event === 'snap') {
              const recoilX = horizontal ? 0.85 : 1.16;
              const recoilY = horizontal ? 1.16 : 0.85;
              sa.sx.velocity += (recoilX - sa.sx.value) * 24;
              sa.sy.velocity += (recoilY - sa.sy.value) * 24;
              sb.sx.velocity += (recoilX - sb.sx.value) * 24;
              sb.sy.velocity += (recoilY - sb.sy.value) * 24;
            }
          }
        }
      }

      /* §75 P2：每帧把四相状态机的连续 bond 写到场景根节点（CSS 变量由
         GlassFieldScope 的 host computed style 继承读取），并留 data 属性供验收。
         bond=0 时场层等价于旧「未达到 onset」，无硬阈值跳变、无位图降采样。 */
      const snapState = fusionStateRef.current.update(nearestStretch, tensionEvent, performance.now());
      const lab = containerRef.current?.closest<HTMLElement>('[data-md3e-field-pulse]');
      const fieldHost = containerRef.current?.closest<HTMLElement>('[data-md3e-glass-field="container"]');
      /* 变量只写场宿主 inline（GlassFieldScope 亦只读 inline），杜绝跨场景残留串味。 */
      /* 只在值变化时写：同值 setProperty/setAttribute 每帧触发样式失效，
         实测会拖慢交互帧，令 §45 ① 同帧采样与 ② 曲线颈窗口双双错位。 */
      const bondText = snapState.bond.toFixed(3);
      /* 静止且未相接时**删除变量**：让场层完全回到旧口径，首屏与切场景后
         都不留任何连续分支痕迹；只在真正有液桥/冷却/合体相位时接线。 */
      if (fieldHost) {
        if (snapState.phase === 'still' && snapState.bond === 0) {
          if (fieldHost.style.getPropertyValue('--md3e-field-pulse-bond') !== '')
            fieldHost.style.removeProperty('--md3e-field-pulse-bond');
        } else if (fieldHost.style.getPropertyValue('--md3e-field-pulse-bond') !== bondText) {
          fieldHost.style.setProperty('--md3e-field-pulse-bond', bondText);
        }
      }
      if (lab && lab.getAttribute('data-md3e-field-fusion-bond') !== bondText) {
        lab.setAttribute('data-md3e-field-fusion-phase', snapState.phase);
        lab.setAttribute('data-md3e-field-fusion-bond', bondText);
      }

      const count = tensionRef.current.connectedCount();
      if (count > 0 && nearestStretch >= 1.14) {
        reportStatus(count, `颈部黏连牵拉 (${nearestStretch.toFixed(2)}× / ${SNAP_STRETCH}× 断开)`);
      } else if (count > 0) {
        reportStatus(count, `已融合滞留 (松手保持位置 · 拉远至 ${SNAP_STRETCH}× 分离)`);
      } else if (nearestStretch <= 1.45) {
        const px = Math.max(0, (nearestStretch - CONNECT_STRETCH) * nearestSumR);
        reportStatus(0, `临界点前 ${px.toFixed(1)}px · 再靠近即融合 (≤ ${CONNECT_STRETCH}×)`);
      } else {
        const px = Math.max(0, (nearestStretch - CONNECT_STRETCH) * nearestSumR);
        reportStatus(0, `独立浮游 · 距临界 ${px.toFixed(1)}px，拖近任意液滴`);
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

      const activeId = dragRef.current?.id ?? null;
      const pullTargets: Record<string, { dx: number; dy: number }> = {};
      for (const d of FREE_DROPLETS) pullTargets[d.id] = { dx: 0, dy: 0 };

      if (magnetEnabled && activeId) {
        const activeDef = FREE_DROPLETS.find((d) => d.id === activeId);
        const activeSp = activeDef ? springsRef.current[activeDef.id] : null;
        if (activeDef && activeSp) {
          /* §60：真源 morph.ts:406 的 maxDistance = spacing，无自造放大系数。
             旧写法 max(28, spacing×1.65) 在 spacing=40 时达 66px，
             正是「离得很远就被吸住」的长尾来源。 */
          const captureRange = fusionParamsFor(spacing).captureRange;
          for (const other of FREE_DROPLETS) {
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
      for (const d of FREE_DROPLETS) {
        const sp = springsRef.current[d.id];
        if (d.id !== activeId) {
          const homeX = clamp(sp.x.target, d.radius + 10, maxW - d.radius - 10);
          const homeY = clamp(sp.y.target, d.radius + 10, maxH - d.radius - 10);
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
        /* §43：不再此处写图标 DOM。图标位置与场滤镜 href / 遮罩一起，
           在 syncNow 的 onCommit 中于同一 JS 任务末尾提交，杜绝分层时差。 */
      }

      /* §54 内容分离：拖动/磁吸/复位共用一条位置级约束，任意时刻
         图标与文字标签都不会叠压。活动液滴严格跟手，其余让位并停在新
         home（清掉相向速度），避免弹簧持续拉回重叠位置产生拉锯。
         必须在 predicted 几何与 syncNow 之前完成 → 图标、场、内容同帧。 */
      const bodies = FREE_DROPLETS.map((d) => {
        const sp = springsRef.current[d.id];
        return { id: d.id, x: sp.x.value, y: sp.y.value, radius: d.radius };
      });
      if (resolveContentSeparation(bodies, activeId, { w: maxW, h: maxH })) {
        for (let i = 0; i < FREE_DROPLETS.length; i++) {
          const d = FREE_DROPLETS[i];
          const sp = springsRef.current[d.id];
          sp.x.value = bodies[i].x;
          sp.y.value = bodies[i].y;
          if (d.id !== activeId) {
            /* 被挤开的液滴停在新位置，不再被旧 home 拉回 */
            sp.x.target = bodies[i].x;
            sp.y.target = bodies[i].y;
            sp.x.velocity *= 0.3;
            sp.y.velocity *= 0.3;
          }
        }
      }

      for (const d of FREE_DROPLETS) {
        const sp = springsRef.current[d.id];
        maxResidual = Math.max(
          maxResidual,
          Math.abs(sp.x.value - sp.x.target) + Math.abs(sp.x.velocity),
          Math.abs(sp.y.value - sp.y.target) + Math.abs(sp.y.velocity),
          Math.abs(sp.sx.value - sp.sx.target) + Math.abs(sp.sx.velocity),
          Math.abs(sp.sy.value - sp.sy.target) + Math.abs(sp.sy.velocity),
        );
      }

      evaluateTension(true);
      /* §43 整体同帧：位移图按「即将提交」的预测几何烘焙，
         href / 同步遮罩写完后，同一 JS 任务末尾再写图标 DOM。
         拖拽与松手全过程都走这一条链，图标与底板始终一体。 */
      const predicted = FREE_DROPLETS.map((d) => {
        const sp = springsRef.current[d.id];
        const w = 2 * d.radius * sp.sx.value;
        const h = 2 * d.radius * sp.sy.value;
        return { x: sp.x.value - w / 2, y: sp.y.value - h / 2, w, h, radius: Math.min(w, h) / 2 };
      });
      actions.syncNow(true, () => {
        for (const d of FREE_DROPLETS) applyNodeStyle(d);
      }, predicted);

      stillRef.current = !dragRef.current && maxResidual < 0.2 ? stillRef.current + 1 : 0;
      if (stillRef.current >= 8) {
        for (const d of FREE_DROPLETS) {
          const sp = springsRef.current[d.id];
          sp.x.value = sp.x.target;
          sp.y.value = sp.y.target;
          sp.sx.value = sp.sx.target;
          sp.sy.value = sp.sy.target;
          sp.x.velocity = 0;
          sp.y.velocity = 0;
          sp.sx.velocity = 0;
          sp.sy.velocity = 0;
          applyNodeStyle(d);
        }
        stillRef.current = 0;
        rafRef.current = 0;
        lastTsRef.current = 0;
        actions.settle();
      } else if (moving || dragRef.current) {
        rafRef.current = requestAnimationFrame(stepAll);
      } else {
        rafRef.current = 0;
        lastTsRef.current = 0;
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

  const layoutInitial = useCallback(
    (animate: boolean) => {
      const box = containerRef.current;
      const w = box?.clientWidth ?? 520;
      const h = box?.clientHeight ?? 224;
      const cx = w / 2;
      const cy = h / 2;
      /* §40：复位必须落在「恰好触发吸附的临界点」上。
         旧 spread 取 82~126px（随容器宽度），A-B 中心距常达 126px，
         stretch=126/82=1.54，离 CONNECT_STRETCH=1.02 差 42px，
         拖很久才看得到颈部。改由半径和直接派生：
         spread=(rA+rB)*CONNECT_STRETCH*1.06 ≈ 88.6px → stretch 1.08，
         距临界仅 5px，轻推即黏连，吸附全过程清晰可见。 */
      const criticalSpan = FREE_DROPLETS[0].radius + FREE_DROPLETS[1].radius;
      const spread = criticalSpan * CONNECT_STRETCH * 1.06;
      const positions = [
        { x: cx - spread, y: cy },
        { x: cx, y: cy },
        { x: cx + spread, y: cy },
      ];
      FREE_DROPLETS.forEach((d, idx) => {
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
      actions.syncMembers(false);
      if (animate) kick();
    },
    [actions, applyNodeStyle, evaluateTension, kick],
  );

  useEffect(() => {
    FREE_DROPLETS.forEach((d) => {
      const el = nodeRefs.current[d.id];
      if (el) actions.registerMember(`${scopePrefix}-${d.id}`, el);
    });
    layoutInitial(false);
    const box = containerRef.current;
    const ro =
      box && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (!dragRef.current) actions.syncMembers(false);
          })
        : null;
    if (ro && box) ro.observe(box);

    return () => {
      ro?.disconnect();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      dragRef.current?.releaseGuard?.();
      FREE_DROPLETS.forEach((d) => actions.unregisterMember(`${scopePrefix}-${d.id}`));
    };
  }, [actions, scopePrefix, layoutInitial]);

  useEffect(() => {
    if (resetSignal > 0) layoutInitial(true);
  }, [resetSignal, layoutInitial]);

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
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic pointer safe */
    }
    if (!prefersReducedMotion()) {
      sp.sx.target = 1.09;
      sp.sy.target = 1.09;
    }
    nodeRefs.current[d.id]?.setAttribute('data-md3e-pressed', '1');
    kick();
  };

  const onDropMove = (d: DropletDef) => (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const box = containerRef.current;
    if (!drag || drag.id !== d.id || drag.pointerId !== e.pointerId || !box) return;
    const rect = box.getBoundingClientRect();
    const sp = springsRef.current[d.id];

    sp.x.target = clamp(e.clientX - rect.left + drag.offsetX, d.radius + 8, rect.width - d.radius - 8);
    sp.y.target = clamp(e.clientY - rect.top + drag.offsetY, d.radius + 8, rect.height - d.radius - 8);

    const dt = Math.max(8, e.timeStamp - drag.lastTs);
    const vx = (e.clientX - drag.lastX) / dt;
    const vy = (e.clientY - drag.lastY) / dt;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.lastTs = e.timeStamp;

    if (!prefersReducedMotion()) {
      const warp = computeVelocityWarp(vx, vy, { speedRef: 1.1, maxStretch: 0.2 });
      sp.sx.target = warp.sx * 1.06;
      sp.sy.target = warp.sy * 1.06;
    }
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
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    actions.settle();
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
      {FREE_DROPLETS.map((d) => (
        <div
          key={d.id}
          ref={(el) => {
            nodeRefs.current[d.id] = el;
          }}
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
            // 玻璃态下节点本身保持全透明无边框：唯一轮廓与光学折射全部交由容器 smin 合并场统一呈现
            backgroundColor: isGlass ? 'transparent' : theme.primaryContainer,
            color: isGlass ? (theme.isDark ? '#ffffff' : '#0f172a') : theme.onPrimaryContainer,
            border: isGlass ? '0px solid transparent' : `1px solid ${theme.outlineVariant}`,
            boxShadow: isGlass ? 'none' : '0 4px 12px rgba(0,0,0,0.12)',
            textShadow: isGlass
              ? theme.isDark
                ? '0 1px 4px rgba(0,0,0,0.65)'
                : '0 1px 3px rgba(255,255,255,0.85)'
              : undefined,
            transformOrigin: 'center',
            willChange: 'transform, left, top',
          }}
        >
          <span className="pointer-events-none flex items-center justify-center">
            {renderDropletIcon(d.icon)}
          </span>
          <span className="text-[10px] font-semibold mt-0.5 pointer-events-none">{d.sublabel}</span>
        </div>
      ))}
    </div>
  );
};

/* ---------------------------------------------------------------------------
 * 子场景 A2：Apple 官方 Eraser ↔ Pencil 固定位置橡皮筋临时拖拽（松手即弹回）
 * ------------------------------------------------------------------------- */
const RubberBandEraserPencil: React.FC<{
  theme: M3ThemeTokens;
  material: GlassMaterial;
  spacing: number;
  onStatusChange: (status: { connectedPairs: number; phase: string }) => void;
}> = ({ theme, material, spacing, onStatusChange }) => {
  const actions = useGlassFieldActions();
  const scopePrefix = useId();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const gesture = useRef<{ id: string; x: number; y: number } | null>(null);
  const pending = useRef<{ dx: number; dy: number } | null>(null);
  const rafRef = useRef(0);
  const settleRaf = useRef(0);
  // §34 两个固定圆形组件：初始边缘间隙 = GAP − 72 = 38px（离得较近、但各自独立）
  const GAP = 110;
  const NECK_WINDOW = 12;
  const DIAMETER = 72;
  const INITIAL_EDGE_GAP = GAP - DIAMETER;
  // 橡皮筋以「边缘间隙」为可用行程，留 2px 不重叠余量：渐近上限 36px，
  // 最小中心距恒 74px、最小边缘间隙 2px —— 拉伸有上限且两圆永不穿模。
  const LIMIT = dragTravelLimit(INITIAL_EDGE_GAP, 2);

  useEffect(() => {
    for (const id of ['eraser', 'pencil']) {
      const el = refs.current[id];
      if (el) actions.registerMember(`${scopePrefix}-${id}`, el);
    }
    onStatusChange({ connectedPairs: 0, phase: '固定基准位 · 两圆各自独立（无颈部）' });
    return () => {
      for (const id of ['eraser', 'pencil']) actions.unregisterMember(`${scopePrefix}-${id}`);
    };
  }, [actions, scopePrefix, onStatusChange]);

  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (settleRaf.current) cancelAnimationFrame(settleRaf.current);
    },
    [],
  );

  const pump = () => {
    rafRef.current = 0;
    const g = gesture.current;
    const p = pending.current;
    if (!g || !p) return;
    const el = refs.current[g.id];
    if (!el) return;
    el.style.transform = `translate3d(${p.dx.toFixed(2)}px, ${p.dy.toFixed(2)}px, 0)`;
    actions.syncNow(true);
    // §34 用真实 DOM 位置量边缘间隙，与 buildNeckPlan 的 SDF 边界扫描同口径；
    // 不依赖拖拽方向符号推导，斜向/上下拖拽同样成立。
    const a = refs.current.eraser, b = refs.current.pencil;
    let edgeGap = INITIAL_EDGE_GAP;
    if (a && b) {
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const centerGap = Math.hypot(
        (rb.x + rb.width / 2) - (ra.x + ra.width / 2),
        (rb.y + rb.height / 2) - (ra.y + ra.height / 2),
      );
      edgeGap = Math.max(0, centerGap - DIAMETER);
    }
    const near = edgeGap <= NECK_WINDOW;
    onStatusChange({
      connectedPairs: near ? 1 : 0,
      phase: near
        ? `接近融合中 · 细颈 ≤2.5px（间隙 ${edgeGap.toFixed(1)}px ≤ ${NECK_WINDOW}px）`
        : `各维持各的样式 · 向四周拖拽靠近另一圆（间隙 ${edgeGap.toFixed(1)}px）`,
    });
  };

  const onMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const g = gesture.current;
    if (!g) return;
    const { dx, dy } = rubberClamp2(e.clientX - g.x, e.clientY - g.y, LIMIT, 4, DRAG_TENSION);
    pending.current = { dx, dy };
    if (!rafRef.current) rafRef.current = requestAnimationFrame(pump);
  };

  const end = (cancelled: boolean) => {
    const g = gesture.current;
    if (!g) return;
    gesture.current = null;
    pending.current = null;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (settleRaf.current) {
      cancelAnimationFrame(settleRaf.current);
      settleRaf.current = 0;
    }
    const el = refs.current[g.id];
    if (!el) return;
    el.style.transition = `transform ${DRAG_SETTLE_MS}ms ${DRAG_SETTLE_EASE}`;
    el.style.transform = 'translate3d(0px, 0px, 0px)';
    onStatusChange({
      connectedPairs: 0,
      phase: cancelled ? '手势取消 · 临界阻尼归位' : '松手 · 380ms 临界阻尼回原位（无过冲）',
    });
    const started = performance.now();
    const tick = () => {
      actions.syncNow(true);
      if (performance.now() - started < DRAG_SETTLE_MS) {
        settleRaf.current = requestAnimationFrame(tick);
      } else {
        settleRaf.current = 0;
        el.style.transition = 'none';
        actions.settle();
      }
    };
    settleRaf.current = requestAnimationFrame(tick);
  };

  const isGlass = material !== 'matte';
  const items = [
    { id: 'eraser', label: '橡皮擦', icon: <Eraser size={20} aria-hidden="true" />, offset: -GAP / 2 },
    { id: 'pencil', label: '铅笔', icon: <Edit3 size={20} aria-hidden="true" />, offset: GAP / 2 },
  ];

  return (
    <div
      ref={hostRef}
      data-md3e-skip-taffy="1"
      className="relative flex h-[224px] w-full items-center justify-center select-none"
      style={{ touchAction: 'none' }}
    >
      {items.map((it) => (
        <button
          key={it.id}
          ref={(el) => {
            refs.current[it.id] = el;
          }}
          type="button"
          aria-label={it.label}
          onPointerDown={(e) => {
            gesture.current = { id: it.id, x: e.clientX, y: e.clientY };
            pending.current = { dx: 0, dy: 0 };
            if (settleRaf.current) {
              cancelAnimationFrame(settleRaf.current);
              settleRaf.current = 0;
            }
            const el = e.currentTarget;
            el.style.transition = 'none';
            el.style.transform = 'translate3d(0px, 0px, 0px)';
            try {
              el.setPointerCapture?.(e.pointerId);
            } catch {
              /* ignore */
            }
          }}
          onPointerMove={onMove}
          onPointerUp={() => end(false)}
          onPointerCancel={() => end(true)}
          className="absolute z-10 flex flex-col items-center justify-center rounded-full cursor-grab active:cursor-grabbing"
          style={{
            left: `calc(50% + ${it.offset - 36}px)`,
            top: 'calc(50% - 36px)',
            width: 72,
            height: 72,
            backgroundColor: isGlass ? 'transparent' : theme.primaryContainer,
            color: isGlass ? (theme.isDark ? '#ffffff' : '#0f172a') : theme.onPrimaryContainer,
            border: isGlass ? '0px solid transparent' : `1px solid ${theme.outlineVariant}`,
            touchAction: 'none',
          }}
        >
          {it.icon}
          <span className="mt-0.5 text-[10px] font-semibold">{it.label}</span>
        </button>
      ))}
    </div>
  );
};

/* ---------------------------------------------------------------------------
 * 子场景 B：FAB → 菜单液态萌发（真正从母液滴中心 (x0,y0) 弹簧流出 · glassEffectID）
 * ------------------------------------------------------------------------- */
const FabMorphScene: React.FC<{
  theme: M3ThemeTokens;
  material: GlassMaterial;
  onStatusChange: (status: { connectedPairs: number; phase: string }) => void;
}> = ({ theme, material, onStatusChange }) => {
  const actions = useGlassFieldActions();
  const prefix = useId();
  const fabRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [expanded, setExpanded] = useState(false);

  const MENU_ITEMS = useMemo(
    () => [
      { id: 'act-edit', label: '编辑', dx: 82, icon: <Edit3 size={16} aria-hidden="true" /> },
      { id: 'act-share', label: '分享', dx: 162, icon: <Share2 size={16} aria-hidden="true" /> },
      { id: 'act-archive', label: '归档', dx: 242, icon: <Archive size={16} aria-hidden="true" /> },
    ],
    [],
  );

  // 每个菜单项的 X 坐标与缩放直接从 FAB 原点 (0, scale=0.25) 按弹簧长出来
  const xSprings = useRef<SpringState[]>(MENU_ITEMS.map(() => ({ value: 0, velocity: 0, target: 0 })));
  const sSprings = useRef<SpringState[]>(MENU_ITEMS.map(() => ({ value: 0.25, velocity: 0, target: 0.25 })));
  const rafRef = useRef(0);
  /* §61：菜单胶囊的拖拽偏移叠加在弹簧 transform 之上（不抢 rAF 写入权），
     让固定组件也能用手指推近/拉远看颈部生长；由 kickRef 重启收敛后的 tick。 */
  const dragOffsets = useRef<number[][]>(MENU_ITEMS.map(() => [0, 0]));
  const dragRef = useRef<{
    i: number; pointerId: number; x0: number; y0: number;
    bx: number; by: number; dx: number; dy: number; moved: number;
  } | null>(null);
  const kickRef = useRef<() => void>(() => {});

  useEffect(() => {
    const fab = fabRef.current;
    if (fab) actions.registerMember(`${prefix}-fab`, fab);
    MENU_ITEMS.forEach((it, i) => {
      const el = itemRefs.current[i];
      if (el) actions.registerMember(`${prefix}-${it.id}`, el);
    });
    return () => {
      actions.unregisterMember(`${prefix}-fab`);
      MENU_ITEMS.forEach((it) => actions.unregisterMember(`${prefix}-${it.id}`));
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [actions, prefix, MENU_ITEMS]);

  useEffect(() => {
    MENU_ITEMS.forEach((it, i) => {
      xSprings.current[i].target = expanded ? it.dx : 0;
      sSprings.current[i].target = expanded ? 1 : 0.25;
    });
    onStatusChange({
      connectedPairs: expanded ? 3 : 0,
      phase: expanded
        ? 'glassEffectID 萌发完成 · 菜单胶囊从 FAB 液滴分蘖而出'
        : '单一 FAB 待命 · 点击展开看动作从气泡内部流出',
    });

    let last = 0;
    /* §61：收起时旧的透明度完全由 scale 派生（sc 从 1 掉到 0.28 才归零），
       而 x 弹簧同时把三个胶囊拉回 FAB 原点 → 在「还没消失、已经重叠」的
       极短间隙里能看见三个小组件互相叠压。改为收起期加一段更快的独立淡出，
       在几何收敛之前就把它们隐去；展开期仍按 scale 从母液滴里长出来。 */
    const COLLAPSE_FADE_MS = 150;
    const collapseStart = expanded ? 0 : performance.now();
    const tick = (now: number) => {
      const dt = last ? Math.min(0.032, (now - last) / 1000) : 1 / 60;
      last = now;
      const collapseFade = expanded
        ? 1
        : clamp(1 - (now - collapseStart) / COLLAPSE_FADE_MS, 0, 1);
      let moving = false;
      MENU_ITEMS.forEach((_, i) => {
        const rx = stepSpring(xSprings.current[i], dt, M3_SPRING_EXPRESSIVE_FAST, 0.25);
        const rs = stepSpring(sSprings.current[i], dt, M3_SPRING_EXPRESSIVE_FAST, 0.005);
        if (rx || rs || collapseFade > 0) moving = true;
        const el = itemRefs.current[i];
        if (el) {
          const x = xSprings.current[i].value;
          const off = dragOffsets.current[i] ?? [0, 0];
          const sc = clamp(sSprings.current[i].value, 0.25, 1.12);
          el.style.transform = `translate3d(${(x + off[0]).toFixed(2)}px, ${off[1].toFixed(2)}px, 0) scale(${sc.toFixed(3)})`;
          const grown = clamp((sc - 0.28) / 0.65, 0, 1);
          el.style.opacity = (grown * collapseFade).toFixed(2);
          el.style.pointerEvents = expanded && sc > 0.65 ? 'auto' : 'none';
        }
      });
      actions.syncNow(true);
      if (moving || dragRef.current) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = 0;
        actions.settle();
      }
    };
    /* 弹簧收敛后 tick 会停；拖拽 move 通过它按需重启，不打断既有 rAF */
    kickRef.current = () => {
      if (!rafRef.current) rafRef.current = requestAnimationFrame(tick);
    };
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(tick);
  }, [expanded, actions, MENU_ITEMS, onStatusChange]);

  const isGlass = material !== 'matte';

  const dragHandlers = (i: number) => {
    const end = (e: React.PointerEvent<HTMLButtonElement>, cancel: boolean) => {
      const s = dragRef.current;
      if (!s || s.i !== i || s.pointerId !== e.pointerId) return;
      dragRef.current = null;
      dragOffsets.current[i] = [s.dx, s.dy];
      kickRef.current();
      actions.settle();
      try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
      if (!cancel && s.moved < 6) setExpanded(false);
    };
    return {
      'data-md3e-drag-host': '1',
      onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
        const off = dragOffsets.current[i] ?? [0, 0];
        dragRef.current = {
          i, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY,
          bx: off[0], by: off[1], dx: off[0], dy: off[1], moved: 0,
        };
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      },
      onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
        const s = dragRef.current;
        if (!s || s.i !== i || s.pointerId !== e.pointerId) return;
        s.dx = e.clientX - s.x0 + s.bx;
        s.dy = e.clientY - s.y0 + s.by;
        s.moved = Math.max(s.moved, Math.hypot(e.clientX - s.x0, e.clientY - s.y0));
        dragOffsets.current[i] = [s.dx, s.dy];
        kickRef.current();
      },
      onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => end(e, false),
      onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => end(e, true),
    };
  };

  return (
    <div
      data-md3e-skip-taffy="1"
      className="relative flex h-[224px] w-full items-center justify-center select-none overflow-x-auto"
    >
      <div className="relative h-14 w-[340px] shrink-0">
        {MENU_ITEMS.map((it, i) => (
          <button
            key={it.id}
            ref={(el) => {
              itemRefs.current[i] = el;
            }}
            type="button"
            tabIndex={expanded ? 0 : -1}
            {...dragHandlers(i)}
            className="absolute left-3 top-2 z-10 inline-flex h-10 w-[72px] items-center justify-center gap-1 rounded-full text-xs font-semibold cursor-grab active:cursor-grabbing"
            style={{
              backgroundColor: isGlass ? 'transparent' : theme.secondaryContainer,
              color: isGlass ? (theme.isDark ? '#ffffff' : '#0f172a') : theme.onSecondaryContainer,
              border: isGlass ? '0px solid transparent' : `1px solid ${theme.outlineVariant}`,
              transformOrigin: 'center',
              opacity: 0,
              touchAction: 'none',
            }}
          >
            {it.icon}
            <span>{it.label}</span>
          </button>
        ))}

        <button
          ref={fabRef}
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? '收起液态 FAB 菜单' : '展开液态 FAB 菜单'}
          onClick={() => setExpanded((v) => !v)}
          className="absolute left-3 top-0.5 z-20 flex h-[52px] w-[52px] items-center justify-center rounded-full cursor-pointer"
          style={{
            backgroundColor: isGlass ? 'transparent' : theme.primary,
            color: isGlass ? (theme.isDark ? '#ffffff' : '#0f172a') : theme.onPrimary,
            border: isGlass ? '0px solid transparent' : `1px solid ${theme.outlineVariant}`,
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              transform: `rotate(${expanded ? 45 : 0}deg)`,
              transition: `transform ${MOTION_FIELD_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
            }}
          >
            <Plus size={22} aria-hidden="true" />
          </span>
        </button>
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------------------
 * 子场景 C：ToolbarItemGroup + ToolbarSpacer 逻辑分组玻璃融合
 * ------------------------------------------------------------------------- */
const ToolbarGroupScene: React.FC<{
  theme: M3ThemeTokens;
  material: GlassMaterial;
  spacing: number;
  union: boolean;
  onStatusChange: (status: { connectedPairs: number; phase: string }) => void;
}> = ({ theme, material, spacing, union, onStatusChange }) => {
  const actions = useGlassFieldActions();
  const bindDrag = useFixedMemberDrag(actions);
  const prefix = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [compactGap, setCompactGap] = useState(false);
  /* §60：窄档间隙由 spacing/2（真源「half of it」）派生，宽档 56px 表示远离；
     不再用固定的 14px 配自造的 1.15 放大系数。 */
  const groupGap = compactGap ? Math.max(4, Math.round(spacing / 2)) : 56;

  const TOOLS = useMemo(
    () => [
      { id: 'fav', label: '收藏', icon: <Heart size={18} aria-hidden="true" /> },
      { id: 'share', label: '分享', icon: <Share2 size={18} aria-hidden="true" /> },
      { id: 'mark', label: '书签', icon: <Bookmark size={18} aria-hidden="true" /> },
      { id: 'tune', label: '调参', icon: <Sliders size={18} aria-hidden="true" /> },
    ],
    [],
  );

  useEffect(() => {
    TOOLS.forEach((t, i) => {
      const el = refs.current[i];
      if (el) actions.registerMember(`${prefix}-${t.id}`, el);
    });
    return () => {
      TOOLS.forEach((t) => actions.unregisterMember(`${prefix}-${t.id}`));
    };
  }, [actions, prefix, TOOLS]);

  useEffect(() => {
    const gap = groupGap;
    const fusedAcross = union || gap <= spacing;
    onStatusChange({
      connectedPairs: fusedAcross ? 3 : 2,
      phase: fusedAcross
        ? `ToolbarSpacer 收窄至 ${gap}px（≈spacing/2）→ 两组互融为单一玻璃条`
        : `两组各自组内融合（间距 ${gap}px > spacing ${spacing}px）`,
    });
    const started = performance.now();
    let raf = 0;
    const pump = () => {
      actions.syncNow(true);
      if (performance.now() - started < MOTION_FIELD_MS) {
        raf = requestAnimationFrame(pump);
      } else {
        actions.settle();
      }
    };
    raf = requestAnimationFrame(pump);
    return () => cancelAnimationFrame(raf);
  }, [compactGap, spacing, union, actions, onStatusChange]);

  const isGlass = material !== 'matte';

  return (
    <div
      data-md3e-skip-taffy="1"
      className="flex h-[224px] w-full flex-col items-center justify-center gap-5 select-none"
    >
      <div className="flex items-center">
        {TOOLS.map((t, i) => (
          <React.Fragment key={t.id}>
            {i === 2 && (
              <div
                aria-hidden="true"
                style={{
                  width: groupGap,
                  transition: `width ${MOTION_FIELD_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
                }}
              />
            )}
            <button
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              aria-label={t.label}
              {...bindDrag(() => setCompactGap((v) => !v))}
              className={`z-10 flex h-11 w-11 items-center justify-center rounded-full cursor-grab active:cursor-grabbing ${
                i === 0 || i === 2 ? '' : 'ml-1.5'
              }`}
              style={{
                backgroundColor: isGlass ? 'transparent' : theme.secondaryContainer,
                color: isGlass ? (theme.isDark ? '#ffffff' : '#0f172a') : theme.onSecondaryContainer,
                border: isGlass ? '0px solid transparent' : `1px solid ${theme.outlineVariant}`,
                touchAction: 'none',
              }}
            >
              {t.icon}
            </button>
          </React.Fragment>
        ))}
      </div>

      <M3Button
        theme={theme}
        variant="outlined"
        size="s"
        onClick={() => setCompactGap((v) => !v)}
      >
        {compactGap ? '拉开 ToolbarSpacer（两组独立）' : '收窄 ToolbarSpacer（两组互融）'}
      </M3Button>
    </div>
  );
};

/* ---------------------------------------------------------------------------
 * 子场景 D：MD3e 连通按钮组 × glassEffectUnion
 * ------------------------------------------------------------------------- */
const ConnectedButtonGroupScene: React.FC<{
  theme: M3ThemeTokens;
  material: GlassMaterial;
  spacing: number;
  union: boolean;
  onStatusChange: (status: { connectedPairs: number; phase: string }) => void;
}> = ({ theme, material, spacing, union, onStatusChange }) => {
  const actions = useGlassFieldActions();
  const bindDrag = useFixedMemberDrag(actions);
  const prefix = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const [selected, setSelected] = useState(0);
  const [showThird, setShowThird] = useState(true);

  const ITEMS = useMemo(
    () => [
      { id: 'grid', label: '网格', icon: <AlignLeft size={16} aria-hidden="true" /> },
      { id: 'list', label: '列表', icon: <Sliders size={16} aria-hidden="true" /> },
      ...(showThird ? [{ id: 'cols', label: '分栏', icon: <Bookmark size={16} aria-hidden="true" /> }] : []),
    ],
    [showThird],
  );

  useEffect(() => {
    ITEMS.forEach((it, i) => {
      const el = refs.current[i];
      if (el) actions.registerMember(`${prefix}-${it.id}`, el);
    });
    return () => {
      ITEMS.forEach((it) => actions.unregisterMember(`${prefix}-${it.id}`));
    };
  }, [actions, prefix, ITEMS]);

  /* §45：新增项从「与前一项重叠」的位置展开 —— 用 WAAPI 直接驱动几何，
     getBoundingClientRect() 能逐帧读到中间值，smin 合并场随之自然长颈、
     再随间距拉开 pinch off（苹果：merge 不是独立动画，是场的几何属性）。 */
  useEffect(() => {
    const el = refs.current[ITEMS.length - 1];
    if (!el || ITEMS.length < 2 || typeof el.animate !== 'function') return;
    const anim = el.animate(
      [
        { transform: 'translateX(-26px) scale(0.72)', marginLeft: '-26px', opacity: 0.4 },
        { transform: 'none', marginLeft: '0px', opacity: 1 },
      ],
      { duration: MOTION_FIELD_MS, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
    return () => anim.cancel();
  }, [ITEMS.length]);

  useEffect(() => {
    /* §60：按真源语义复算。项间实际边到边间隙 = gap-2 = 8px；
       官方措辞「spacing 越大，混合开始得越早」，接通间隙约 spacing/2。
       旧判据 spacing>=12 是自造阈值，且文案没写清口径。 */
    const ITEM_GAP = 8;
    const fused = union || ITEM_GAP <= spacing;
    onStatusChange({
      connectedPairs: fused ? ITEMS.length - 1 : 0,
      phase: fused
        ? `glassEffectUnion / 边间隙 ${ITEM_GAP}px ≤ spacing ${spacing}px：相邻项合成单一连续玻璃胶囊`
        : `spacing ${spacing}px 过小：边间隙 ${ITEM_GAP}px 尚未进入混合范围（官方：spacing 越大越早开始混合）`,
    });
    /* §45：不再只做一次静态烘焙。苹果的 merge 没有独立动画，是距离场的
       几何属性；让成员位置/尺寸真实过渡，颈部随场自然生长并 pinch off。
       pump 每帧同步场（§44 成员级组合，零整场重烘焙），稳定后 settle。 */
    const started = performance.now();
    let raf = 0;
    const pump = () => {
      actions.syncNow(true);
      if (performance.now() - started < MOTION_FIELD_MS) {
        raf = requestAnimationFrame(pump);
      } else {
        actions.settle();
      }
    };
    raf = requestAnimationFrame(pump);
    return () => cancelAnimationFrame(raf);
  }, [ITEMS.length, spacing, union, actions, onStatusChange]);

  const isGlass = material !== 'matte';

  return (
    <div
      data-md3e-skip-taffy="1"
      className="flex h-[224px] w-full flex-col items-center justify-center gap-5 select-none"
    >
      <div className="flex items-center gap-2">
        {ITEMS.map((it, i) => {
          const active = i === selected;
          return (
            <button
              key={it.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={active}
              {...bindDrag(() => setSelected(i))}
              className="z-10 inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-xs font-semibold cursor-grab active:cursor-grabbing"
              style={{
                backgroundColor: isGlass
                  ? 'transparent'
                  : active
                    ? theme.primaryContainer
                    : theme.surfaceContainerHigh,
                color: isGlass ? (theme.isDark ? '#ffffff' : '#0f172a') : theme.onSurface,
                border: isGlass ? '0px solid transparent' : `1px solid ${theme.outlineVariant}`,
                touchAction: 'none',
              }}
            >
              {active ? <Check size={15} aria-hidden="true" /> : it.icon}
              <span>{it.label}</span>
            </button>
          );
        })}
      </div>

      <M3Button
        theme={theme}
        variant="outlined"
        size="s"
        onClick={() => setShowThird((v) => !v)}
      >
        {showThird ? '收起第 3 项（缩回两项）' : '展开第 3 项（液态并入）'}
      </M3Button>
    </div>
  );
};

/* ---------------------------------------------------------------------------
 * 对外导出：统一后的 iOS 26 GlassEffectContainer × MD3e 实验台
 * ------------------------------------------------------------------------- */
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
  const [pattern, setPattern] = useState<FusionPatternId>('drag-fusion');
  /* §40：默认落在「恰好临界点」的自由表面张力模式。
     rubber-band 是 §34 的 110px 固定基准位对照场景（离临界 38px），
     保留为可切换项，不改其 GAP / LIMIT 等已取证参数。 */
  const [dragSubMode, setDragSubMode] = useState<DragSubMode>('free-tension');
  /* §60：默认落在真源「工具栏控件档」12px（`toolbar.tsx:11` BAR.smoothness），
     不再是自造的 18px / 40px 演示放大档。全部吸附参数由同一 spacing 派生。 */
  const [spacing, setSpacing] = useState(FUSION_STANDARD.controlSpacing);
  const fusion = fusionParamsFor(spacing);
  const isFreeTension = pattern === 'drag-fusion' && dragSubMode === 'free-tension';
  const isRubber = pattern === 'drag-fusion' && dragSubMode === 'rubber-band';
  const [union, setUnion] = useState(false);
  const [magnetEnabled, setMagnetEnabled] = useState(true);
  const [magnetStrength, setMagnetStrength] = useState(0.9);
  const [resetSignal, setResetSignal] = useState(0);
  const [status, setStatus] = useState({ connectedPairs: 0, phase: '独立浮游 · 拖动任意工具液滴靠近' });

  /* §62 吸附态液态玻璃应用能力：UnionPulse 此前定义了却零消费。
     参考仓 menuMorph.ts UNION=20 → menu.tsx live.gaussian = p.union →
     glassGPU.js gaussianRadius：液滴感是「融合瞬间的材质软化脉冲」，
     不是常驻玻璃。相接/展开时 go(true)，分离/收拢时 go(false)，
     rAF 把瞬时值写成两个 CSS 变量（GlassFieldScope 的玻璃层直接消费），
     静止 settled 后停 rAF、变量归零 → 零常驻开销、零位图降采样。 */
  const labRef = useRef<HTMLDivElement | null>(null);
  const pulseRef = useRef(new UnionPulse());
  const pulseRafRef = useRef(0);
  const connectedRef = useRef(0);
  const clarityAtRef = useRef(0);
  const pumpPulse = useCallback(() => {
    const p = pulseRef.current;
    const now = performance.now();
    const v = p.value(now);
    const node = labRef.current;
    if (node) {
      const aperture = p.aperture(now);
      /* §67：内容清晰恢复滞后形状 ≈100ms（13.70→13.80 的 3 帧），
         由第二条延迟通道承担，脉冲结束无条件归零。 */
      const clarity = now >= clarityAtRef.current ? 1 : 0;
      const sep = p.separation(now);
      node.style.setProperty('--md3e-field-pulse-blur', `${Math.min(3.2, v * 0.16).toFixed(2)}px`);
      node.style.setProperty('--md3e-field-pulse-sat', Math.min(0.44, v * 0.022).toFixed(3));
      node.style.setProperty('--md3e-field-pulse-aperture', aperture.toFixed(3));
      node.style.setProperty('--md3e-field-pulse-aperture-px', `${(aperture * 2).toFixed(2)}px`);
      node.style.setProperty('--md3e-field-pulse-clarity', String(clarity));
      node.style.setProperty('--md3e-field-pulse-separation', sep.toFixed(3));
      node.setAttribute('data-md3e-field-pulse', v.toFixed(2));
      node.setAttribute('data-md3e-field-pulse-tier', p.activeTier);
      node.setAttribute('data-md3e-field-pulse-aperture', aperture.toFixed(3));
      node.setAttribute('data-md3e-field-pulse-clarity', String(clarity));
      node.setAttribute('data-md3e-field-pulse-separation', sep.toFixed(3));
      const host = node.querySelector('[data-md3e-glass-field="container"]');
      host?.setAttribute('data-md3e-field-gaussian-live', v.toFixed(2));
      host?.setAttribute('data-md3e-field-pulse-aperture', aperture.toFixed(3));
      host?.setAttribute('data-md3e-field-pulse-separation', sep.toFixed(3));
      /* §67 接线：把分离度同时写到场宿主 inline，保证 build() 读同帧值 */
      host?.style.setProperty('--md3e-field-pulse-separation', sep.toFixed(3));
      /* §74 映色增益由 GlassFieldScope.syncField 统一驱动（读本 rAF 写下的
         pulse 变量 + 交互帧标记），此处不重复写 SVG 属性，避免双写错拍。 */
      if (sep >= 1) p.go(false, now); // 断裂后无回弹：一次性收回脉冲
    }
    /* §67：断开事件只把弹簧收回（pulse 早已 settled），若按旧条件 rAF 会在
       一帧后停摆，sep 卡在中途（实测 0.853）→ 颈永远收不到断裂。分离窗口
       内必须维持 rAF，直到 sep 单调到 1 才归静止零开销。 */
    const separating = p.activeTier === 'fusion' && p.separation(now) < 1;
    if (!p.settled || v > 0 || separating) pulseRafRef.current = requestAnimationFrame(pumpPulse);
    else {
      /* 稳定态：全部脉冲变量归零（静止零开销、零漂移） */
      for (const k of ['--md3e-field-pulse-blur', '--md3e-field-pulse-sat',
        '--md3e-field-pulse-aperture', '--md3e-field-pulse-aperture-px',
        '--md3e-field-pulse-clarity', '--md3e-field-pulse-separation']) {
        const zero = k.endsWith('-px') ? '0px' : '0';
        node?.style.setProperty(k, zero);
        const h = node?.querySelector<HTMLElement>('[data-md3e-glass-field="container"]');
        if (h) h.style.setProperty('--md3e-field-pulse-separation', zero);
      }
      pulseRafRef.current = 0;
    }
  }, []);
  const firePulse = useCallback((on: boolean, tier: PulseTierId = 'control') => {
    const now = performance.now();
    if (on) {
      pulseRef.current.goTier(tier, now);
      /* 内容清晰恢复滞后：脉冲触发后 ≥100ms 才允许内容层恢复清晰 */
      clarityAtRef.current = now + PULSE_CLARITY_DELAY_MS;
    } else {
      pulseRef.current.go(false, now);
    }
    if (!pulseRafRef.current) pulseRafRef.current = requestAnimationFrame(pumpPulse);
  }, [pumpPulse]);
  useEffect(() => () => { if (pulseRafRef.current) cancelAnimationFrame(pulseRafRef.current); }, []);

  const wave = hexToRgbaWave(theme.primary, 0.24);
  const sparkle = { r: 1, g: 1, b: 1, a: config.sparkleAlpha };
  const handleStatusChange = useCallback((next: { connectedPairs: number; phase: string }) => {
    const prev = connectedRef.current;
    connectedRef.current = next.connectedPairs;
    if (next.connectedPairs > prev) firePulse(true, 'fusion');
    else if (prev > 0 && next.connectedPairs === 0) {
      /* §67：断开事件才是颈收细→断裂的起点（340ms 单调、无回弹） */
      pulseRef.current.beginSeparation(performance.now());
      firePulse(false);
    }
    setStatus(next);
  }, [firePulse]);

  return (
    <div ref={labRef} className="space-y-4" data-md3e-field-pulse="0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 max-w-2xl">
          <h3 className="font-display text-base font-semibold" style={{ color: theme.onSurface }}>
            GlassEffectContainer(spacing:) · 相邻玻璃融合实验室
          </h3>
          <p className="text-xs leading-relaxed" style={{ color: theme.onSurfaceVariant }}>
            spacing 是成员<strong>面对面边缘间隙</strong>（CSS px），不是中心距；真源默认 8，
            约在<strong>一半（4px）</strong>才真正接通。平滑宽度、形变最大距离与捕获范围
            共用这一尺度，成员保持硬并集、只在极近处长出局部颈部。
          </p>
          <p className="text-[11px] leading-relaxed font-mono" style={{ color: theme.onSurfaceVariant }}>
            档位 {fusion.spacing}px → 接通 ≈{fusion.neckWindow}px · 捕获 {fusion.captureRange}px · 颈 ≤{fusion.neckRadius.toFixed(1)}px
            <br />
            {fusionTierLabel(spacing)}
          </p>
        </div>

        <M3SegmentedGroup
          theme={theme}
          ariaLabel="选择液态吸附模式"
          options={PATTERN_OPTIONS}
          value={pattern}
          onChange={setPattern}
          rippleMode={config.mode}
          compact
        />
      </div>

      {/* 参数控制栏（全量 MD3e 控件，按当前场景按需显示） */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {pattern === 'drag-fusion' ? (
          <M3SegmentedGroup
            theme={theme}
            ariaLabel="拖拽吸附策略切换"
            options={DRAG_SUBMODE_OPTIONS}
            value={dragSubMode}
            onChange={setDragSubMode}
            rippleMode={config.mode}
            compact
          />
        ) : (
          <span className="text-xs font-medium" style={{ color: theme.onSurfaceVariant }}>
            {pattern === 'fab-morph'
              ? '点击左侧 + 按钮观察动作胶囊从 FAB 液滴原点生长萌发'
              : pattern === 'toolbar-group'
                ? '调节 spacing 与 ToolbarSpacer 体验分组自动融合与分隔'
                : '调节 spacing 与 glassEffectUnion 体验连接按钮组的单一连续胶囊'}
          </span>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {pattern === 'drag-fusion' && dragSubMode === 'free-tension' && (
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
              <span className="text-xs font-medium whitespace-nowrap" style={{ color: theme.onSurface }}>
                表面张力磁吸
              </span>
            </div>
          )}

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
            <span className="text-xs font-medium whitespace-nowrap" style={{ color: theme.onSurface }}>
              glassEffectUnion
            </span>
          </div>

          {pattern === 'drag-fusion' && dragSubMode === 'free-tension' && (
            <M3Button
              theme={theme}
              variant="outlined"
              size="s"
              rippleMode={config.mode}
              icon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => setResetSignal((n) => n + 1)}
            >
              复位液滴
            </M3Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2">
        <AospExpressiveSlider
          size="xs"
          compact
          label="spacing · 面对面边缘间隙（真源 0/6/8/12/48）"
          value={spacing}
          min={FUSION_STANDARD.offSpacing}
          max={FUSION_STANDARD.demoSpacing}
          step={2}
          unit="px"
          accentHex={theme.primary}
          theme={theme}
          mode={config.mode}
          waveColor={wave}
          sparkleColor={sparkle}
          onChange={setSpacing}
        />
        {/* §60 精简：旧版在非自由吸附模式把磁吸强度滑块改标签伪装成
            「折射位移放大系数 (thickness)」，但绑定的仍是 magnetStrength，
            既不控制厚度也无人使用。只在真正生效的场景显示。 */}
        {isFreeTension && (
          <AospExpressiveSlider
            size="xs"
            compact
            label="表面张力磁吸强度"
            value={magnetStrength}
            min={0.2}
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
        )}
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
          /* §45：§44 成员级折射组合覆盖全部真实交互场景。
             仅保留 §34 rubber-band 对照场景走原位图口径（验收取样依赖 data:image/png）。 */
          syncMaskDuringDrag={pattern !== 'drag-fusion' || dragSubMode === 'free-tension'}
          spacing={spacing}
          union={union}
          restrained={pattern === 'drag-fusion' && dragSubMode === 'rubber-band'}
          /* §60：删除自由吸附的演示放大档（20 / 7 / 4.5），颈部预算全部由
             spacing/2 与恒定 2.5px 上限派生；仅 §34 rubber-band 对照场景
             显式回抄已取证的 12px / 2.5px，避免污染历史几何回归。 */
          neckWindow={isRubber ? 12 : fusion.neckWindow}
          neckRadius={isRubber ? 2.5 : fusion.neckRadius}
          /* §61：局部 C1 融合扩展到**所有展示吸附态**的场景。
             旧口径只在自由吸附开启，导致 ToolbarItemGroup / 连通按钮组 /
             FAB 萌发仍用「各成员独立 bezel 静图 + 直棒颈图」，相接处各自
             留一圈边缘折射、看起来还有缝隙（用户："不能够真正融为一体"）。
             §34 rubber-band 对照场景仍保持原取证口径（joinK=0 / merge=false）。 */
          neckJoinK={isRubber ? 0 : fusion.neckJoinK}
          neckMerge={!isRubber}
          tier="control"
          bezel={18}
          refractionStrength={Math.round(28 * dessert.thickness)}
          dispersion={dessert.dispersion}
          renderFieldLayer={material !== 'matte'}
          fieldTint={hexWithAlpha(
            theme.primaryContainer,
            material === 'dessert' ? 0.36 : 0.2,
          )}
          fieldBlurPx={Math.max(2, Math.round(blurPx * 0.24))}
          appearanceKey={`${pattern}-${dragSubMode}-${material}-${theme.variant}-${theme.isDark ? 'd' : 'l'}`}
          className="relative z-10 w-full"
        >
          {pattern === 'drag-fusion' && dragSubMode === 'free-tension' && (
            <FreeTensionDroplets
              theme={theme}
              material={material}
              spacing={spacing}
              magnetEnabled={magnetEnabled}
              magnetStrength={magnetStrength}
              onStatusChange={handleStatusChange}
              resetSignal={resetSignal}
            />
          )}
          {pattern === 'drag-fusion' && dragSubMode === 'rubber-band' && (
            <RubberBandEraserPencil
              theme={theme}
              material={material}
              spacing={spacing}
              onStatusChange={handleStatusChange}
            />
          )}
          {pattern === 'fab-morph' && (
            <FabMorphScene
              theme={theme}
              material={material}
              onStatusChange={handleStatusChange}
            />
          )}
          {pattern === 'toolbar-group' && (
            <ToolbarGroupScene
              theme={theme}
              material={material}
              spacing={spacing}
              union={union}
              onStatusChange={handleStatusChange}
            />
          )}
          {pattern === 'button-group' && (
            <ConnectedButtonGroupScene
              theme={theme}
              material={material}
              spacing={spacing}
              union={union}
              onStatusChange={handleStatusChange}
            />
          )}
        </GlassFieldScope>
      </div>

      <div
        className="flex flex-wrap items-center justify-between gap-2 text-xs px-1"
        style={{ color: theme.onSurfaceVariant }}
      >
        <span>
          当前桥接：<strong style={{ color: theme.onSurface }}>{status.connectedPairs} 处</strong> · {status.phase}
        </span>
        <span className="font-mono text-[11px] tabular-nums">
          {isRubber
            ? '§34 对照基准：硬并集 + 细颈 ≤2.5px · window 12px · syncNow 同帧'
            : `spacing=${fusion.spacing}px · join≈${fusion.neckWindow}px · capture=${fusion.captureRange}px · 硬并集 + 局部颈 · syncNow 同帧`}
        </span>
      </div>
    </div>
  );
};
