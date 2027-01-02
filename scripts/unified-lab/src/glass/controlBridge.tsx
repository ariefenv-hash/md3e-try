"use client";
/**
 * controlBridge —— 组件本体接通「共享折射场」的控制桥（P1 + P2 + iOS 26 物理增强）
 * ============================================================================
 * 1. 按需分配共享光学折射场（cap=3 + 弹簧槽位 SPRING_SLOT_CAP=4）：
 *    静止态保持轻量语义半透/模糊（避免远端 100+ 常驻 SVG filter 拖垮帧率与层次混淆）；
 *    仅在悬停/聚焦/按压交互期注入向心 Snell 位移图（url(#id)）。
 * 2. 瞬态玻璃拇指（Switch / Slider Clear Drop）：
 *    静止呈 Crisp MD3e 实体拇指；按压时退去实心白底为高通透折射液滴（--md3e-transient-drop-scale），
 *    按拇指实际尺寸烘焙专属边缘环带位移图（支持 Expressive 形状变化自动重绑），松手复位。
 * 3. iOS 26 跟随手感与果冻形变：
 *    - 轨道类（Switch/Slider/Segmented）跳过整体偏移（防止与拇指位移动画撕裂）；
 *    - 连通按钮组内嵌项（role="radio"）走对称微胀（symmetric: true）；
 *    - 独立悬浮按钮 / Chip / FAB 保留克制的跟随手指微倾 + 面积守恒太妃糖拉伸（lean=5px）。
 * 4. 可观测状态以 DOM data-* 命令式同步（Zero per-frame React re-renders）。
 * 5. §38 回归修复：**松手 ≠ 离开控件**。抬手 / 取消 / blur 一律走
 *    `deactivateIfIdle`，只要仍处于 hover 或焦点在控件内就保留 hover 折射；
 *    异步 `finish()` 再回到 hover 透镜，且带幂等重激活兜底。
 *    旧 bug「只有点击才有折射」源于无条件 deactivate 删掉 hover 记录，
 *    finish() 恢复不到 → clearLens → 鼠标不动就再无 pointerover 可重新激活。
 */
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import type { M3ThemeTokens } from '../aosp/dynamicColor';
import {
  flexBehavior, makeChannel, retarget, stepInteractionChannel,
  type InteractionChannel,
} from './interactionSpring';
import {
  clampDessertOptions,
  resolveDessertAppearance,
  type DessertAppearance,
  type DessertOptions,
  type GlassMaterial,
} from './dessertTheme';
import { computeTaffyPress, editsText, guardSelection } from './fluidPhysics';
import {
  acquireSpringSlot,
  bakeDisplacementMap,
  ensureGlassFilter,
  GLASS_TIERS,
  prefersReducedMotion,
  prefersReducedTransparency,
  releaseGlassFilter,
  releaseSpringSlot,
  setGlassPerfPolicy,
  supportsBackdropRefraction,
  type BakedMap,
  type GlassComponentSpec,
} from './liquidGlassKernel';
import { CONTROL_THUMB_GLASS_SCALE, PLAYBACK_THUMB_GLASS_SCALE, SLIDER_THUMB_GLASS_SCALE } from './motionTransitions';
import { FLAT_TRACK_BACKDROP, PRESS_SATURATE } from './refractionLayering';
import { EDGE_REFRACTION, edgeOptics } from './edgeRefraction';
import { createOpticalSpring, type OpticalSpringHandle } from './opticsSpring';
import { installLongDragGuard } from '../lib/longDragGuard';
import { clearAllPressGlow, clearOrphanFollowGlow, releasePressGlow, updatePressGlow } from '../lib/pressGlow';

export const CONTROL_GLASS_ATTR = '--md3e-control-glass';
export const CONTROL_GLASS_ACTIVE_VAR = '--md3e-control-glass-active';
export const CONTROL_GLASS_REST_VAR = '--md3e-control-glass-resting';
export const CONTROL_GLASS_TRANSIENT_VAR = '--md3e-control-glass-transient';
export const CONTROL_GLASS_TRANSIENT_REST = 'none';
export const CONTROL_TRANSIENT_DROP_VAR = '--md3e-transient-drop-scale';
export const CONTROL_LENS_CAP = 3;
export const CONTROL_FIELD_ATTR = 'data-md3e-control-glass-field';
export const CONTROL_SILENCE_MS = 64;
export const CONTROL_ENGINE_DOM = 'dom';
export const CONTROL_ENGINE_REFRACT = 'refract';
export const CONTROL_ENGINE_COPY = 'copy-refract';
export const CONTROL_QUALITY_FULL = 'full';
export const CONTROL_QUALITY_FROSTED = 'frosted';
export const CONTROL_WARP_PREFIX = '--md3e-warp-';

setGlassPerfPolicy({ activeLensCap: CONTROL_LENS_CAP });

const activeControlLenses = new Set<string>();
let tokenSeq = 0;

interface SizedEntry {
  id: string;
  map: BakedMap;
  spec: GlassComponentSpec;
}

interface PressEntry {
  slotId: string;
  spring: OpticalSpringHandle;
  el: HTMLElement;
  extras: HTMLElement[];
  dropRo?: ResizeObserver;
  timer?: ReturnType<typeof setTimeout>;
}

interface TaffyState {
  el: HTMLElement;
  sx: InteractionChannel;
  sy: InteractionChannel;
  tx: InteractionChannel;
  ty: InteractionChannel;
  active: boolean;
  startX: number;
  startY: number;
  width: number;
  height: number;
  pointerType: string;
  symmetric: boolean;
  raf: number;
  lastTs: number;
  releaseGuard?: () => void;
}

export interface ControlGlassBridgeValue {
  appearance: DessertAppearance | null;
  blurPx: number;
  mode: GlassMaterial;
  isDark: boolean;
  engine: string;
}

const BridgeContext = React.createContext<ControlGlassBridgeValue | null>(null);

export function useControlGlassBridge(): ControlGlassBridgeValue | null {
  return React.useContext(BridgeContext);
}

/** 命中点常为按钮内部 <svg>/<path>，使用 Element.closest 防止 SVGElement 丢失释放链 */
function findControl(el: EventTarget | null): HTMLElement | null {
  if (!(el instanceof Element)) return null;
  return el.closest(`[style*="${CONTROL_GLASS_ATTR}"]`) as HTMLElement | null;
}

function isTransientControl(el: HTMLElement): boolean {
  return el.style.getPropertyValue(CONTROL_GLASS_TRANSIENT_VAR).trim() === '1';
}

function isTrackControl(el: HTMLElement): boolean {
  if (el.matches('[role="switch"],[role="slider"],[data-md3e-track-control="1"]')) return true;
  return Boolean(
    el.querySelector('[role="switch"],[role="slider"],[style*="--md3e-control-glass-transient"]'),
  );
}

/** 开关宿主自身绝不挂 backdrop-filter（否则会成 Backdrop Root 截断子代小球对真实背景的折射），
 *  所有轨道级的 blur / saturate / url(#) 统一落到预置于小球之前的兄弟轨道层。 */
function trackSurfaceFor(el: HTMLElement): HTMLElement {
  if (el.getAttribute('role') === 'switch') {
    return el.querySelector<HTMLElement>('[data-md3e-switch-track="1"]') ?? el;
  }
  return el;
}

function isGroupedButton(el: HTMLElement): boolean {
  return el.getAttribute('role') === 'radio' || Boolean(el.closest('[role="radiogroup"]'));
}

function shouldSkipTaffy(el: HTMLElement | null, target: EventTarget | null): boolean {
  if (!el) return true;
  if (editsText(target)) return true;
  if (el.closest('[data-md3e-skip-taffy="1"]')) return true;
  if (isTrackControl(el)) return true;
  return false;
}

function toTranslucent(bg: string, alpha = 0.28): string | null {
  const rgbaMatch = bg.trim().match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbaMatch) {
    return `rgba(${rgbaMatch[1]}, ${rgbaMatch[2]}, ${rgbaMatch[3]}, ${alpha})`;
  }
  const h = bg.trim().match(/^#([0-9a-f]{6})$/i);
  if (h) {
    const v = parseInt(h[1], 16);
    return `rgba(${(v >> 16) & 255}, ${(v >> 8) & 255}, ${v & 255}, ${alpha})`;
  }
  return null;
}

function setTransientBody(t: HTMLElement, mode: GlassMaterial, isDark: boolean): void {
  const src = t.style.backgroundColor || getComputedStyle(t).backgroundColor;
  if (t.dataset.md3eTransientRestBg === undefined) {
    t.dataset.md3eTransientRestBg = t.style.backgroundColor;
  }
  if (t.dataset.md3eTransientRestBorder === undefined) {
    t.dataset.md3eTransientRestBorder = t.style.border;
  }
  if (t.dataset.md3eTransientRestShadow === undefined) {
    t.dataset.md3eTransientRestShadow = t.style.boxShadow;
  }
  /* §73 默认值校准（用户「底色有点重导致很难看到折射」）：
     真 Chrome A/B 六组实测，底色 0.16→0.08 让拇指中心亮度 151.3→142.7、
     下方棋盘对比度 std 62.4→66.8（白雾减半、纹理更清透）；
     同时环带差分 65.95→80.15、环带/中心 2.07→3.19。
     只改透光度，不动形状轴（§71 正圆）与 EDGE 契约。 */
  const alpha = mode === 'liquid' ? 0.04 : 0.08;
  const translucent = toTranslucent(src, alpha);
  if (translucent) t.style.backgroundColor = translucent;
  t.style.border = `1px solid ${isDark ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.68)'}`;
  /* §47：方向性投影（向下 4px）是轮廓外一圈方位不均的第二来源。
     参考实现虽有方向性高光，但那由受控的 specular 层承担，投影本身
     应是接触阴影。改为无偏移的对称接触影，让轮廓外亮度只由轮廓决定。 */
  /* §73：接触影同步收轻，避免轮廓外一圈灰雾压住折射光带 */
  t.style.boxShadow = isDark
    ? '0 0 6px 1px rgba(0,0,0,0.20)'
    : '0 0 6px 1px rgba(0,0,0,0.06)';
}

function restoreTransientBody(t: HTMLElement): void {
  if (t.dataset.md3eTransientRestBg !== undefined) {
    const v = t.dataset.md3eTransientRestBg;
    if (v) t.style.backgroundColor = v;
    else t.style.removeProperty('background-color');
    delete t.dataset.md3eTransientRestBg;
  }
  if (t.dataset.md3eTransientRestBorder !== undefined) {
    const b = t.dataset.md3eTransientRestBorder;
    if (b) t.style.border = b;
    else t.style.removeProperty('border');
    delete t.dataset.md3eTransientRestBorder;
  }
  if (t.dataset.md3eTransientRestShadow !== undefined) {
    const s = t.dataset.md3eTransientRestShadow;
    if (s) t.style.boxShadow = s;
    else t.style.removeProperty('box-shadow');
    delete t.dataset.md3eTransientRestShadow;
  }
}

function transientTargets(el: HTMLElement): HTMLElement[] {
  const out: HTMLElement[] = [];
  if (isTransientControl(el)) out.push(el);
  const sel = `[style*="${CONTROL_GLASS_TRANSIENT_VAR}"]`;
  let scope: HTMLElement | null = el;
  for (let i = 0; i < 3 && scope && out.length < 2; i++) {
    for (const n of Array.from(scope.querySelectorAll<HTMLElement>(sel))) {
      if (!out.includes(n)) out.push(n);
      if (out.length >= 2) break;
    }
    scope = scope.parentElement;
  }
  return out.slice(0, 2);
}

function clearTaffyVars(el: HTMLElement): void {
  el.style.removeProperty('--md3e-pull-x');
  el.style.removeProperty('--md3e-pull-y');
  el.style.removeProperty('--md3e-warp-sx');
  el.style.removeProperty('--md3e-warp-sy');
  el.removeAttribute('data-md3e-warping');
  el.removeAttribute('data-md3e-pressed');
}

export interface ControlGlassBridgeProps {
  children: React.ReactNode;
  theme?: M3ThemeTokens;
  material: GlassMaterial;
  dessert?: Partial<DessertOptions>;
}

export const ControlGlassBridge: React.FC<ControlGlassBridgeProps> = ({
  children,
  theme,
  material,
  dessert,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const opts = useMemo(() => clampDessertOptions(dessert), [dessert]);
  const mode: GlassMaterial =
    typeof window !== 'undefined' && prefersReducedTransparency() ? 'matte' : material;
  const isDark = theme?.isDark ?? false;
  const appearance = useMemo(
    () => resolveDessertAppearance(theme, mode, 'control', opts),
    [theme, mode, opts],
  );
  const frostScale = Math.max(0.25, Math.min(1.6, opts.frost));
  const blurPx = Math.round((mode === 'dessert' ? 12 : 10) * frostScale);

  const entries = useRef(new Map<string, SizedEntry>());
  const dropEntries = useRef(new Map<string, SizedEntry>());
  const activeEls = useRef(new Map<string, { el: HTMLElement; filterId: string }>());
  const pressed = useRef(new Map<string, PressEntry>());
  const taffyMap = useRef(new Map<HTMLElement, TaffyState>());
  const activeDragRef = useRef<{ el: HTMLElement; pointerId: number } | null>(null);
  const lastDownEl = useRef<HTMLElement | null>(null);
  const silenceByToken = useRef(new Map<string, number>());
  const lastUsed = useRef(new Map<string, number>());
  const activateRef = useRef<(el: HTMLElement | null) => void>(() => {});
  const deactivateRef = useRef<(el: HTMLElement | null) => void>(() => {});
  const pressRef = useRef<(el: HTMLElement | null) => void>(() => {});

  const debugRef = useRef({ lastFilterId: '', activeCount: 0, quality: CONTROL_QUALITY_FULL });

  const syncDebug = useCallback(() => {
    const h = hostRef.current;
    if (!h) return;
    const d = debugRef.current;
    if (d.lastFilterId) h.setAttribute('data-md3e-control-glass-shared-filter', d.lastFilterId);
    else h.removeAttribute('data-md3e-control-glass-shared-filter');
    h.setAttribute('data-md3e-control-glass-active', String(d.activeCount));
    h.setAttribute('data-md3e-control-glass-quality', d.quality);
  }, []);

  const setDebugFilter = useCallback(
    (id: string) => {
      if (debugRef.current.lastFilterId === id) return;
      debugRef.current.lastFilterId = id;
      syncDebug();
    },
    [syncDebug],
  );

  const setDebugCount = useCallback(
    (n: number) => {
      if (debugRef.current.activeCount === n) return;
      debugRef.current.activeCount = n;
      syncDebug();
    },
    [syncDebug],
  );

  const markQuality = useCallback(
    (q: string) => {
      if (debugRef.current.quality === q) return;
      debugRef.current.quality = q;
      syncDebug();
    },
    [syncDebug],
  );

  useEffect(() => {
    syncDebug();
  }, [syncDebug]);

  const engine = useMemo(() => {
    if (mode === 'matte') return CONTROL_ENGINE_DOM;
    return supportsBackdropRefraction ? CONTROL_ENGINE_REFRACT : CONTROL_ENGINE_COPY;
  }, [mode]);

  const syncSpringAttr = useCallback(() => {
    hostRef.current?.setAttribute('data-md3e-control-glass-spring', String(pressed.current.size));
  }, []);

  const setLens = useCallback(
    (el: HTMLElement, id: string) => {
      const target = trackSurfaceFor(el);
      const v = `blur(${Math.max(4, Math.round(blurPx * 0.55))}px) saturate(1.32) url(#${id})`;
      target.style.setProperty(CONTROL_GLASS_ACTIVE_VAR, v);
      target.style.setProperty('backdrop-filter', v);
      target.style.setProperty('-webkit-backdrop-filter', v);
    },
    [blurPx],
  );

  /* §45：轨道根在按压期间不得再挂带 blur(5px) 的弹簧折射层。
     开关轨道本身位于 [data-md3e-switch-track="1"] 兄弟层，不包裹小球，
     既保持轨道压平的 single saturate(1.18) 视觉，又不建立阻断真实背景的 Backdrop Root。 */
  const setFlatLens = useCallback((el: HTMLElement) => {
    const target = trackSurfaceFor(el);
    const v = 'saturate(1.18)';
    target.dataset.md3eTrackEdgeKeep = '1';
    target.style.setProperty(CONTROL_GLASS_ACTIVE_VAR, FLAT_TRACK_BACKDROP);
    target.style.setProperty('backdrop-filter', v);
    target.style.setProperty('-webkit-backdrop-filter', v);
  }, []);

  const setDropLens = useCallback((el: HTMLElement, id: string) => {
    const old = el.dataset.md3eTransientDropId;
    if (old && old !== id) releaseGlassFilter(old);
    /* 取消此前对开关小球的 blur(0.25px) 前置模糊：前置模糊会把背景与边界线糊开，
       反倒抹掉弯月环带原本清晰的折射畸变。单通道直入 feDisplacementMap 保持锐利弯折。 */
    const v = `saturate(${PRESS_SATURATE}) url(#${id})`;
    el.style.setProperty('backdrop-filter', v);
    el.style.setProperty('-webkit-backdrop-filter', v);
    el.style.setProperty(
      CONTROL_TRANSIENT_DROP_VAR,
      String(el.dataset.md3ePlaybackThumb === '1'
        ? PLAYBACK_THUMB_GLASS_SCALE
        /* §74：普通滑块拇指专属拓展倍率；判定口径与 dropEntryFor 的
           isSliderThumb 一致（非竖柄、非开关、属 slider 轨道控件）。 */
        : (el.dataset.md3ePlaybackThumb !== '1'
            && !el.closest('[role="switch"]')
            && Boolean(el.closest('[role="slider"],[data-md3e-track-control="1"]'))
            && isTransientControl(el))
          ? SLIDER_THUMB_GLASS_SCALE
          : CONTROL_THUMB_GLASS_SCALE),
    );
    el.dataset.md3eTransientDropId = id;
  }, []);

  const clearLens = useCallback((el: HTMLElement) => {
    const dropId = el.dataset.md3eTransientDropId;
    if (dropId) releaseGlassFilter(dropId);
    el.style.removeProperty(CONTROL_GLASS_ACTIVE_VAR);
    el.style.removeProperty(CONTROL_TRANSIENT_DROP_VAR);
    delete el.dataset.md3eTrackEdgeKeep;
    delete el.dataset.md3eTransientDropId;
    if (el.getAttribute('role') === 'switch') {
      const trackSurface = trackSurfaceFor(el);
      if (trackSurface !== el) {
        trackSurface.style.removeProperty(CONTROL_GLASS_ACTIVE_VAR);
        trackSurface.style.removeProperty('backdrop-filter');
        trackSurface.style.removeProperty('-webkit-backdrop-filter');
        delete trackSurface.dataset.md3eTrackEdgeKeep;
      }
    }
    if (isTransientControl(el)) {
      el.style.setProperty('backdrop-filter', CONTROL_GLASS_TRANSIENT_REST);
      el.style.setProperty('-webkit-backdrop-filter', CONTROL_GLASS_TRANSIENT_REST);
      restoreTransientBody(el);
    } else if (el.getAttribute('role') === 'switch') {
      el.style.setProperty('backdrop-filter', 'none');
      el.style.setProperty('-webkit-backdrop-filter', 'none');
    } else {
      el.style.removeProperty('backdrop-filter');
      el.style.removeProperty('-webkit-backdrop-filter');
    }
  }, []);

  const entryFor = useCallback(
    (el: HTMLElement): SizedEntry | null => {
      const r = el.getBoundingClientRect();
      const w = Math.max(2, Math.round(r.width));
      const h = Math.max(2, Math.round(r.height));
      if (w < 8 || h < 8) return null;
      const dpr = Math.min(2, Math.max(1, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1));
      const bezel = Math.max(6, Math.min(18, Math.round(Math.min(w, h) * 0.28)));
      const rad = Math.min(999, Math.round(Math.min(w, h) / 2));
      const key = `host|${w}x${h}@${dpr}|${edgeOptics(Math.min(w, h)).bezel}|${appearance?.cacheKey ?? 'liquid'}|${opts.thickness.toFixed(2)}`;
      const hit = entries.current.get(key);
      if (hit) return hit;

      const base = GLASS_TIERS.control;
      /* §63 全组件参数微调：宿主级玻璃（hover / 激活时挂到 417×34 等长条上的
         `url(#)` 滤镜）旧用 tier 默认 convex + 0.045 三通道 + refraction 18，
         实测 scale 21.63 > 本地半径 17（越界），且三份波形叠加。
         统一走边缘契约：rim 单通道 + 短边派生 scale，中心内容清透。 */
      const edge = edgeOptics(Math.min(w, h));
      const spec: GlassComponentSpec = {
        name: 'ControlBridge',
        tier: 'control',
        ...base,
        profile: EDGE_REFRACTION.profile,
        bezel: edge.bezel,
        radius: rad,
        refraction: edge.refraction,
        dispersion: EDGE_REFRACTION.dispersion,
        refractionScale: appearance?.refractionScale ?? opts.thickness,
        frostScale: appearance?.frostScale ?? opts.frost,
        appearanceKey: appearance?.cacheKey ?? 'liquid',
      };
      const map = bakeDisplacementMap(w, h, dpr, spec);
      if (!map.url) return null;
      const id = ensureGlassFilter(spec, map);
      if (!id) return null;
      const entry = { id, map, spec };
      entries.current.set(key, entry);
      return entry;
    },
    [
      appearance?.cacheKey,
      appearance?.frostScale,
      appearance?.refractionScale,
      opts.dispersion,
      opts.frost,
      opts.thickness,
    ],
  );

  /** 为 Switch / Slider 的清透放大拇指生成专属凸面光学透镜 */
  const dropEntryFor = useCallback(
    (el: HTMLElement): SizedEntry | null => {
      /* §62 折射不均匀真因：旧代码用 getBoundingClientRect() 读**含 CSS
         transform 放大后**的尺寸（40.6px）烘焙位移图，而 `<filter
         filterUnits="userSpaceOnUse">` 的坐标系是元素**未变换**的本地盒
         （28px）。位图圆心 (20.5,20.5) 与本地盒中心 (14,14) 差 6.5px，
         41×41 位移图只有左上 28×28 落在滤镜区内 → 折射环偏心、方位不均。
         改为按未变换盒烘焙；transform 会把整张滤镜输出等比放大，环带
         比例不变、方位均匀，且烘焙面积从 41² 降到 28²（性能同步改善）。 */
      const localW = el.offsetWidth || (el.getBoundingClientRect().width / (CONTROL_THUMB_GLASS_SCALE || 1));
      const localH = el.offsetHeight || (el.getBoundingClientRect().height / (CONTROL_THUMB_GLASS_SCALE || 1));
      const w = Math.max(8, Math.round(localW));
      const h = Math.max(8, Math.round(localH));
      if (w < 6 || h < 6) return null;
      const dpr = Math.min(2, Math.max(1, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1));
      const short = Math.min(w, h);
      /* §40：小拇指折射必须按自身尺寸归一化。
         旧值 bezel≈short*0.36 但 refraction 恒为 24（ensureGlassFilter 再乘
         refractionScale），对 14px 拇指相当于 24px 位移 = 半径的 3.4 倍，
         采样跑出控件之外，把邻近背景「抽」进来，观感即用户说的「很奇怪」。
         convex 剖面在 t→0 处斜率发散，窄环带上又会叠加阶梯/彩边。
         改用 rim 平滑环剖面 + 尺寸派生 scale，中心保持清透。 */
      /* §65 竖柄专属：用户「折射效果不明显，仍然仅仅是到它的边缘」。
         把 rim 环带略放宽（short×0.42→0.50，14px 竖柄 6→7px），
         中心仍恒 0、单通道、scale ≤ 半径，只是边缘折射带更可辨；
         开关小球 / 滑块拇指的 §40~§46 逐档取证口径一字未动。 */
      const isPlaybackThumb = el.dataset.md3ePlaybackThumb === '1';
      const isSwitchThumb = !isPlaybackThumb
        && Boolean(el.closest('[role="switch"]'))
        && isTransientControl(el);
      const isSliderThumb = !isPlaybackThumb && !isSwitchThumb
        && Boolean(el.closest('[role="slider"],[data-md3e-track-control="1"]'))
        && isTransientControl(el);
      /* §71 用户更正：只是「按下放大之后（开关小球）的折射参数需要调整」，
         不是改成超椭圆/胶囊样式，也不波及竖柄 §65 与滑块拇指 §40~§46 口径。
         故 meniscus 只给开关正圆小球，其余仍是 EDGE 契约的 rim。 */
      const usesMeniscus = isSwitchThumb;
      const bezel = Math.max(
        usesMeniscus ? 4 : 3,
        Math.min(18, Math.round(short * (isPlaybackThumb ? 0.50 : usesMeniscus ? 0.44 : 0.42))),
      );
      /* 开关小球 & 滑块/播放条竖柄弯月折射校准：
         1. 采用平滑 meniscus 剖面（0.5*(1+cos(πt))），替代在边缘 2px 内急剧衰减的 rim；
         2. 补偿 SVG feDisplacementMap 归一化 [-0.5, +0.5] 的 0.5× 系数，配合 cap=1.85*R
            让实际最大单向位移贴近 0.925*R（<R，绝不越界抽外缘），在 18×21 / 18×34 竖柄
            及 28×28 正圆内都能看清清晰弧线折光。 */
      const refraction = usesMeniscus
        ? Math.max(8, Math.min(26, Math.round(short * 0.64)))
        : Math.max(6, Math.min(22, Math.round(short * 0.42)));
      const rad = Math.round(short / 2);
      const kindKey = isPlaybackThumb
        ? 'playback'
        : isSwitchThumb
          ? 'switch-circle'
          : isSliderThumb
            ? 'slider'
            : 'liquid';
      const key = `drop|${w}x${h}@${dpr}|${bezel}|${kindKey}|${appearance?.cacheKey ?? 'liquid'}|${opts.thickness.toFixed(2)}`;
      const hit = dropEntries.current.get(key);
      if (hit) return hit;

      const spec: GlassComponentSpec = {
        name: 'TransientDrop',
        tier: 'control',
        ...GLASS_TIERS.control,
        profile: usesMeniscus ? 'meniscus' : EDGE_REFRACTION.profile,
        corner: 'round',
        finish: 'classic',
        bezel,
        refraction,
        frost: 0.04,
        radius: rad,
        dispersion: 0.02,
        lightDispersion: true,
        refractionScale: appearance?.refractionScale ?? opts.thickness,
        frostScale: 0.15,
        appearanceKey: appearance?.cacheKey ?? 'liquid',
      };
      const map = bakeDisplacementMap(w, h, dpr, spec);
      if (!map.url) return null;
      const id = ensureGlassFilter(spec, map);
      if (!id) return null;
      const entry = { id, map, spec };
      dropEntries.current.set(key, entry);
      return entry;
    },
    [appearance?.cacheKey, appearance?.refractionScale, opts.dispersion, opts.thickness],
  );

  /** 让按压中的槽位与悬停中的滤镜在 React 重渲后保持挂载（仅限活跃交互成员） */
  const reassertLenses = useCallback(() => {
    for (const rec of activeEls.current.values()) {
      setLens(rec.el, rec.filterId);
    }
    for (const p of pressed.current.values()) {
      if (isTrackControl(p.el)) {
        setFlatLens(p.el); // §45：React 重渲后仍保持轨道单层扁平，勿复活 blur 光晕
      } else if (!isTransientControl(p.el)) {
        setLens(p.el, p.slotId);
      } else {
        /* §41：被按下的瞬态控件自身也会因 1.38× 放大改变渲染尺寸，
           旧实现只重算 extras → el 自己的位移图停在放大前的 24px，
           被拉伸到 40.6px 后出现同心环/糊边（用户说的「按下后放大很怪」）。 */
        const drop = dropEntryFor(p.el);
        if (drop) setDropLens(p.el, drop.id);
      }
      for (const t of p.extras) {
        const drop = dropEntryFor(t);
        if (drop) setDropLens(t, drop.id);
        setTransientBody(t, mode, isDark);
      }
    }
  }, [dropEntryFor, isDark, mode, setDropLens, setFlatLens, setLens]);

  const activate = useCallback(
    (el: HTMLElement | null) => {
      if (!el || mode === 'matte' || prefersReducedTransparency()) return;
      if (isTransientControl(el)) return;
      el.dataset.md3eControlGlassIntent = '1';
      const token = `cb-${el.dataset.md3eControlToken || (el.dataset.md3eControlToken = String(++tokenSeq))}`;
      if (activeEls.current.has(token)) return;

      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const last = silenceByToken.current.get(token) ?? -Infinity;
      const retry = () => {
        setTimeout(() => {
          if (!el.isConnected || el.dataset.md3eControlGlassIntent !== '1') return;
          activateRef.current(el);
        }, CONTROL_SILENCE_MS + 1);
      };
      if (now - last < CONTROL_SILENCE_MS) {
        retry();
        return;
      }
      if (!supportsBackdropRefraction) {
        markQuality(CONTROL_QUALITY_FROSTED);
        return;
      }
      if (activeControlLenses.size >= CONTROL_LENS_CAP) {
        const victim = [...activeEls.current.entries()]
          .filter(([k, rec]) => !pressed.current.has(k) && !rec.el.matches(':hover'))
          .sort((a, b) => (lastUsed.current.get(a[0]) ?? 0) - (lastUsed.current.get(b[0]) ?? 0))[0];
        if (!victim) {
          retry();
          markQuality(CONTROL_QUALITY_FROSTED);
          return;
        }
        deactivateRef.current(victim[1].el);
      }

      const entry = entryFor(el);
      if (!entry) return;
      silenceByToken.current.set(token, now);
      lastUsed.current.set(token, now);
      activeControlLenses.add(token);
      setLens(el, entry.id);
      activeEls.current.set(token, { el, filterId: entry.id });
      setDebugFilter(entry.id);
      setDebugCount(activeControlLenses.size);
      markQuality(CONTROL_QUALITY_FULL);
      reassertLenses();
    },
    [entryFor, markQuality, mode, reassertLenses, setDebugCount, setDebugFilter, setLens],
  );

  const deactivate = useCallback(
    (el: HTMLElement | null) => {
      if (!el) return;
      delete el.dataset.md3eControlGlassIntent;
      const token = el.dataset.md3eControlToken;
      if (!token) return;
      const key = `cb-${token}`;
      if (!activeEls.current.has(key)) return;
      if (!pressed.current.has(key)) {
        clearLens(el);
      }
      activeEls.current.delete(key);
      activeControlLenses.delete(key);
      lastUsed.current.delete(key);
      setDebugCount(activeControlLenses.size);
      if (activeControlLenses.size === 0) markQuality(CONTROL_QUALITY_FULL);
      reassertLenses();
    },
    [clearLens, markQuality, reassertLenses, setDebugCount],
  );

  activateRef.current = activate;
  deactivateRef.current = deactivate;

  /**
   * §38 回归修复：松手 ≠ 离开控件。
   * 指针仍悬停或焦点仍在控件内时，交互尚未结束，hover 折射必须保留。
   * 旧 bug「只有点击才有折射」正是无条件 deactivate 删掉了 hover 记录，
   * 而异步 finish() 恢复不到记录 → clearLens → 鼠标不动就再也不会激活。
   */
  const isInteracting = (el: HTMLElement | null): boolean => {
    if (!el || !el.isConnected) return false;
    try {
      return el.matches(':hover') || el.contains(document.activeElement)
        || el.matches(':focus-visible');
    } catch { return false; }
  };

  /** 条件式撤销：仅在真正离开控件时归还 hover 透镜槽位 */
  const deactivateIfIdle = useCallback((el: HTMLElement | null) => {
    if (isInteracting(el)) return;
    deactivate(el);
  }, [deactivate]);

  const press = useCallback(
    (el: HTMLElement | null) => {
      if (!el || mode === 'matte' || prefersReducedTransparency()) return;
      const token = `cb-${el.dataset.md3eControlToken || (el.dataset.md3eControlToken = String(++tokenSeq))}`;
      if (pressed.current.has(token) || !supportsBackdropRefraction) return;
      const entry = entryFor(el);
      if (!entry) return;
      const slotId = acquireSpringSlot(entry.spec, entry.map);
      if (!slotId) {
        if (el.isConnected && (el.hasAttribute('data-md3e-pressed') || activeDragRef.current?.el === el)) {
          setTimeout(() => pressRef.current(el), 90);
        }
        return;
      }

      /* §49：只收集本次按压自身生成的瞬态 drop 滤镜（含 el 自身与 extras）。 */
      const ownDropIds: string[] = [];
      /* §49：每个瞬态水滴的位移 scale 上限 = 自身本地半径（§40 不越界红线）。
         §63 全组件参数微调：宿主弹簧槽位 slotId 原先没有 cap，按压抬升
         ×1.33 后实测 19.86 > 本地半径 16（52×32 长条），属真越界。
         这里把宿主本地半径一并登记进 caps，不改 ids 集合与设计口径。 */
      const dropCapFor = (_targetEl: HTMLElement, d: SizedEntry) =>
        d.spec.profile === 'meniscus'
          ? Math.max(1, d.spec.radius * 1.40)
          : Math.max(1, d.spec.radius);

      const ownDropCaps: Record<string, number> = {
        [slotId]: Math.max(1, entry.spec.radius),
      };
      if (isTransientControl(el)) {
        const d = dropEntryFor(el);
        if (d) { setDropLens(el, d.id); ownDropIds.push(d.id); ownDropCaps[d.id] = dropCapFor(el, d); }
        setTransientBody(el, mode, isDark);
      } else if (isTrackControl(el)) {
        setFlatLens(el);
      } else {
        setLens(el, slotId);
      }
      setDebugFilter(slotId);

      const extras = transientTargets(el).filter((t) => t !== el);
      for (const t of extras) {
        setTransientBody(t, mode, isDark);
        const drop = dropEntryFor(t);
        if (drop) { setDropLens(t, drop.id); ownDropIds.push(drop.id); ownDropCaps[drop.id] = dropCapFor(t, drop); }
        else setLens(t, slotId);
      }

      const spring = createOpticalSpring(
        ownDropIds.length ? [slotId, ...ownDropIds] : slotId,
        entry.spec.refraction * (entry.spec.refractionScale ?? 1),
        ownDropCaps,
      );
      if (!prefersReducedMotion()) spring.press();

      const rebindTargetDrop = (t: HTMLElement) => {
        const prevId = t.dataset.md3eTransientDropId;
        if (!prevId) return;
        const drop = dropEntryFor(t);
        if (drop && prevId !== drop.id) {
          setDropLens(t, drop.id);
          spring.rebind(prevId, drop.id, dropCapFor(t, drop));
        }
      };

      // 拇指 Expressive 形变展开时自动重绑对应尺寸的位移图，并同步 spring 句柄
      const targets = isTransientControl(el) ? [el, ...extras] : extras;
      const dropRo =
        targets.length && typeof ResizeObserver !== 'undefined'
          ? new ResizeObserver(() => {
              for (const t of targets) rebindTargetDrop(t);
            })
          : undefined;
      if (dropRo) {
        for (const t of targets) dropRo.observe(t);
      }
      if (targets.length) {
        requestAnimationFrame(() => {
          for (const t of targets) rebindTargetDrop(t);
        });
      }

      pressed.current.set(token, { slotId, spring, el, extras, dropRo });
      syncSpringAttr();
    },
    [dropEntryFor, entryFor, isDark, mode, setDebugFilter, setDropLens, setFlatLens, setLens, syncSpringAttr],
  );

  pressRef.current = press;

  const releasePress = useCallback(
    (el: HTMLElement | null) => {
      if (!el) return;
      const token = el.dataset.md3eControlToken;
      if (!token) return;
      const key = `cb-${token}`;
      const p = pressed.current.get(key);
      if (!p) return;
      pressed.current.delete(key);
      if (el.dataset.md3eTrackRestBorder !== undefined) {
        const v = el.dataset.md3eTrackRestBorder;
        if (v) el.style.borderColor = v;
        else el.style.removeProperty('border-color');
        delete el.dataset.md3eTrackRestBorder;
      }
      if (el.dataset.md3eTrackRestShadow !== undefined) {
        const v = el.dataset.md3eTrackRestShadow;
        if (v) el.style.boxShadow = v;
        else el.style.removeProperty('box-shadow');
        delete el.dataset.md3eTrackRestShadow;
      }
      syncSpringAttr();
      if (p.timer) clearTimeout(p.timer);
      p.dropRo?.disconnect();

      for (const t of p.extras) {
        clearLens(t);
      }
      if (isTransientControl(el)) {
        clearLens(el);
      }

      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        if (p.timer) clearTimeout(p.timer);
        p.spring.stop();
        releaseSpringSlot(p.slotId);
        const hovered = activeEls.current.get(key);
        if (hovered && hovered.el === el) {
          // §38：松手后仍在 hover/focus → 回到 hover 透镜，而不是清成扁平
          setLens(el, hovered.filterId);
        } else if (isInteracting(el)) {
          // 记录被提前撤销时的兜底：幂等重新激活，恢复 hover 折射
          activateRef.current(el);
          const rec = activeEls.current.get(key);
          if (rec) setLens(el, rec.filterId);
        } else {
          clearLens(el);
        }
        reassertLenses();
      };
      p.spring.release(finish);
      p.timer = setTimeout(finish, 720);
    },
    [clearLens, reassertLenses, setLens, syncSpringAttr],
  );

  const stopTaffy = useCallback((el: HTMLElement) => {
    const st = taffyMap.current.get(el);
    if (!st) return;
    st.active = false;
    if (st.raf) {
      cancelAnimationFrame(st.raf);
      st.raf = 0;
    }
    st.releaseGuard?.();
    st.releaseGuard = undefined;
    taffyMap.current.delete(el);
    clearTaffyVars(el);
  }, []);

  const stopAllTaffy = useCallback(() => {
    for (const el of Array.from(taffyMap.current.keys())) {
      stopTaffy(el);
    }
    activeDragRef.current = null;
  }, [stopTaffy]);

  const kickTaffy = useCallback((st: TaffyState) => {
    if (st.raf) return;
    st.lastTs = 0;
    const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const tick = (now: number) => {
      const dt = st.lastTs ? Math.min(0.032, (now - st.lastTs) / 1000) : 1 / 60;
      st.lastTs = now;
      // §37：Liquid Glass Flex 解析弹簧（按压 tracking / 松手 release 双套行为），
      // 取代旧的 AOSP k=800 ζ=0.6 半隐式欧拉单套积分；解析解无 dt 漂移。
      const rSx = stepInteractionChannel(st.sx, dt);
      const rSy = stepInteractionChannel(st.sy, dt);
      const rTx = stepInteractionChannel(st.tx, dt);
      const rTy = stepInteractionChannel(st.ty, dt);

      st.el.setAttribute('data-md3e-warping', '1');
      st.el.style.setProperty('--md3e-warp-sx', st.sx.value.toFixed(4));
      st.el.style.setProperty('--md3e-warp-sy', st.sy.value.toFixed(4));
      st.el.style.setProperty('--md3e-pull-x', `${st.tx.value.toFixed(2)}px`);
      st.el.style.setProperty('--md3e-pull-y', `${st.ty.value.toFixed(2)}px`);

      const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
      if (!st.active && ((!rSx && !rSy && !rTx && !rTy) || elapsed > 1200)) {
        st.raf = 0;
        st.lastTs = 0;
        taffyMap.current.delete(st.el);
        clearTaffyVars(st.el);
        return;
      }
      st.raf = requestAnimationFrame(tick);
    };
    st.raf = requestAnimationFrame(tick);
  }, []);

  /* §52：旧 updatePointerGlow 把触点归一化成伪元素百分比，按压期控件自身
     有 taffy translate/scale，伪元素随父形变而百分比用变换前 rect 算出，
     真 Chrome 实测光斑中心偏 -2.0px。统一改由 pressGlow 的固定视口层承担，
     覆盖全部控件（含 isTrackControl 的 Switch/Slider），结构上零偏移。 */

  const startTaffy = useCallback(
    (
      el: HTMLElement | null,
      clientX: number,
      clientY: number,
      pointerId: number,
      pointerType: string,
      target: EventTarget | null,
    ) => {
      if (!el || mode === 'matte' || prefersReducedMotion() || shouldSkipTaffy(el, target)) {
        return;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;

      const symmetric = isGroupedButton(el);
      let st = taffyMap.current.get(el);
      // §37：按压期一律用 tracking 行为，松手由 releaseTaffy 换 release 行为
      const tracking = flexBehavior([rect.width, rect.height], true);
      if (!st) {
        st = {
          el,
          sx: makeChannel(1, tracking.response, tracking.damping),
          sy: makeChannel(1, tracking.response, tracking.damping),
          tx: makeChannel(0, tracking.response, tracking.damping),
          ty: makeChannel(0, tracking.response, tracking.damping),
          active: true,
          startX: clientX,
          startY: clientY,
          width: rect.width,
          height: rect.height,
          pointerType,
          symmetric,
          raf: 0,
          lastTs: 0,
        };
        taffyMap.current.set(el, st);
      } else {
        st.active = true;
        st.startX = clientX;
        st.startY = clientY;
        st.width = rect.width;
        st.height = rect.height;
        st.pointerType = pointerType;
        st.symmetric = symmetric;
        for (const c of [st.sx, st.sy, st.tx, st.ty]) {
          c.response = tracking.response;
          c.damping = tracking.damping;
        }
      }

      st.releaseGuard?.();
      st.releaseGuard = guardSelection(el);

      const taffy = computeTaffyPress(0, 0, st.width, st.height, pointerType, {
        stretch: 0.16,
        lean: 5,
        grow: true,
        symmetric,
      });
      st.sx.target = taffy.sx;
      st.sy.target = taffy.sy;
      st.tx.target = 0;
      st.ty.target = 0;

      activeDragRef.current = { el, pointerId };
      kickTaffy(st);
    },
    [mode, kickTaffy],
  );

  const moveTaffy = useCallback(
    (clientX: number, clientY: number) => {
      const drag = activeDragRef.current;
      if (!drag) return;
      const st = taffyMap.current.get(drag.el);
      if (!st || !st.active) return;

      const dx = clientX - st.startX;
      const dy = clientY - st.startY;
      const taffy = computeTaffyPress(dx, dy, st.width, st.height, st.pointerType, {
        stretch: 0.18,
        lean: 5.5,
        grow: true,
        symmetric: st.symmetric,
      });
      st.sx.target = taffy.sx;
      st.sy.target = taffy.sy;
      st.tx.target = taffy.tx;
      st.ty.target = taffy.ty;

      kickTaffy(st);
    },
    [kickTaffy],
  );

  const releaseTaffy = useCallback(
    (el?: HTMLElement | null) => {
      const targetEl = el ?? activeDragRef.current?.el ?? null;
      if (activeDragRef.current && (!el || activeDragRef.current.el === el)) {
        activeDragRef.current = null;
      }
      if (!targetEl) return;
      const st = taffyMap.current.get(targetEl);
      targetEl.removeAttribute('data-md3e-pressed');
      if (!st) return;
      st.active = false;
      st.releaseGuard?.();
      st.releaseGuard = undefined;
      // §37：Flex 静止契约 [1,1,0,0] + release 行为（临界/轻欠阻尼回弹，无过冲环）
      const release = flexBehavior([st.width, st.height], false);
      retarget(st.sx, 1, release);
      retarget(st.sy, 1, release);
      retarget(st.tx, 0, release);
      retarget(st.ty, 0, release);
      kickTaffy(st);
    },
    [kickTaffy],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onMove = (e: PointerEvent) => {
      const drag = activeDragRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;
      moveTaffy(e.clientX, e.clientY);
    };
    const onEnd = (e: PointerEvent) => {
      const drag = activeDragRef.current;
      if (drag && e.pointerId === drag.pointerId) {
        const el = drag.el;
        lastDownEl.current = null;
        releasePress(el);
        deactivateIfIdle(el); // §38：仍在 hover/focus 时保留折射
        releaseTaffy(el);
        releasePressGlow(el);
        return;
      }
      if (lastDownEl.current) {
        releasePress(lastDownEl.current);
        releasePressGlow(lastDownEl.current, e.type === 'pointercancel');
        lastDownEl.current = null;
      }
      for (const p of Array.from(pressed.current.values())) {
        releasePress(p.el);
        releasePressGlow(p.el, e.type === 'pointercancel');
      }
      /* §59：全局 pointer 结束 = 所有按压结束，不允许残留 follow 浮光 */
      clearOrphanFollowGlow();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onEnd, { passive: true });
    window.addEventListener('pointercancel', onEnd, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, [moveTaffy, releasePress, deactivateIfIdle, releaseTaffy]);

  /* §52：仅在真正卸载时清层。放在上面的指针监听 effect 的 cleanup 里，
     松手后状态更新一旦重建 useCallback 就会触发 cleanup，把正在扩散的
     burst 层提前删掉（真 Chrome 实测 250ms 时 null）。 */
  useEffect(() => () => clearAllPressGlow(), []);

  /* §56：真·长按拖拽守卫。Chrome Android 约 500–900ms 的长按默认手势会
     抢走 pointer → pointercancel → lostpointercapture → 拖拽被判松手；
     只有 touchstart preventDefault 能阻止，且必须排除依赖 click 的控件。 */
  useEffect(() => installLongDragGuard(), []);

  useEffect(() => {
    if (mode !== 'matte') return;
    /* §52：切到 matte 不该留下任何跟随/扩散层 */
    clearAllPressGlow();
    for (const [token, rec] of activeEls.current.entries()) {
      clearLens(rec.el);
      activeControlLenses.delete(token);
    }
    activeEls.current.clear();
    for (const p of pressed.current.values()) {
      if (p.timer) clearTimeout(p.timer);
      p.dropRo?.disconnect();
      p.spring.stop();
      releaseSpringSlot(p.slotId);
      clearLens(p.el);
      for (const t of p.extras) clearLens(t);
    }
    pressed.current.clear();
    stopAllTaffy();
    syncSpringAttr();
    setDebugCount(0);
    setDebugFilter('');
    markQuality(CONTROL_QUALITY_FULL);
  }, [mode, clearLens, markQuality, syncSpringAttr, stopAllTaffy, setDebugCount, setDebugFilter]);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !hostRef.current) return;
    const observed = new WeakSet<Element>();
    const io = new IntersectionObserver(
      (list) => {
        for (const e of list) {
          if (!e.isIntersecting) {
            const el = e.target as HTMLElement;
            deactivate(el);
            releasePress(el);
            stopTaffy(el);
          }
        }
      },
      { rootMargin: '120px' },
    );

    const scan = () => {
      if (!hostRef.current) return;
      const nodes = hostRef.current.querySelectorAll(`[style*="${CONTROL_GLASS_ATTR}"]`);
      for (const el of Array.from(nodes)) {
        if (!observed.has(el)) {
          observed.add(el);
          io.observe(el);
        }
      }
      // 卸载已切换的旧视图条目，及时归还 SVG filter 槽位
      const activeIds = new Set<string>();
      for (const r of activeEls.current.values()) activeIds.add(r.filterId);
      for (const p of pressed.current.values()) {
        activeIds.add(p.slotId);
        if (p.el.dataset.md3eTransientDropId) activeIds.add(p.el.dataset.md3eTransientDropId);
        for (const t of p.extras) {
          if (t.dataset.md3eTransientDropId) activeIds.add(t.dataset.md3eTransientDropId);
        }
      }
      for (const [k, e] of entries.current) {
        if (!activeIds.has(e.id)) {
          releaseGlassFilter(e.id);
          entries.current.delete(k);
        }
      }
      for (const [k, e] of dropEntries.current) {
        if (!activeIds.has(e.id)) {
          releaseGlassFilter(e.id);
          dropEntries.current.delete(k);
        }
      }
    };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(hostRef.current, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [deactivate, releasePress, stopTaffy]);

  useEffect(
    () => () => {
      for (const [t, rec] of activeEls.current.entries()) {
        clearLens(rec.el);
        activeControlLenses.delete(t);
      }
      activeEls.current.clear();
      for (const p of pressed.current.values()) {
        if (p.timer) clearTimeout(p.timer);
        p.dropRo?.disconnect();
        p.spring.stop();
        releaseSpringSlot(p.slotId);
        clearLens(p.el);
        for (const t of p.extras) clearLens(t);
      }
      pressed.current.clear();
      stopAllTaffy();
      for (const e of entries.current.values()) releaseGlassFilter(e.id);
      entries.current.clear();
      for (const e of dropEntries.current.values()) releaseGlassFilter(e.id);
      dropEntries.current.clear();
    },
    [clearLens, stopAllTaffy],
  );

  const value = useMemo<ControlGlassBridgeValue>(
    () => ({
      appearance,
      blurPx,
      mode,
      isDark,
      engine,
    }),
    [appearance, blurPx, mode, isDark, engine],
  );

  const reducedMotion = typeof window !== 'undefined' && prefersReducedMotion();

  return (
    <BridgeContext.Provider value={value}>
      <div
        ref={hostRef}
        {...{ [CONTROL_FIELD_ATTR]: 'container' }}
        data-md3e-control-glass-active={0}
        data-md3e-control-glass-cap={CONTROL_LENS_CAP}
        data-md3e-control-glass-mode={mode}
        data-md3e-control-glass-motion={reducedMotion ? 'reduced' : 'full'}
        data-md3e-control-glass-engine={engine}
        data-md3e-control-glass-quality={CONTROL_QUALITY_FULL}
        data-md3e-control-glass-silence={CONTROL_SILENCE_MS}
        data-md3e-control-glass-spring={0}
        style={{ position: 'relative', isolation: 'isolate' }}
        onPointerOverCapture={(e) => activate(findControl(e.target))}
        onPointerOutCapture={(e) => {
          const el = findControl(e.target);
          if (el && !el.contains(e.relatedTarget as Node | null)) deactivate(el);
        }}
        onPointerDownCapture={(e) => {
          const el = findControl(e.target);
          lastDownEl.current = el;
          activate(el);
          press(el);
          /* §52：按下即启动 iOS 指尖跟随光效（所有控件，含轨道类） */
          updatePressGlow(el, e.clientX, e.clientY);
          if (el) startTaffy(el, e.clientX, e.clientY, e.pointerId, e.pointerType, e.target);
        }}
        onPointerMoveCapture={(e) => {
          if (!e.buttons) return;
          /* §52：光效跟随与 taffy 解耦，轨道类控件也能跟手 */
          updatePressGlow(activeDragRef.current?.el ?? lastDownEl.current ?? findControl(e.target), e.clientX, e.clientY);
          if (activeDragRef.current) moveTaffy(e.clientX, e.clientY);
        }}
        onPointerUpCapture={(e) => {
          const el = findControl(e.target) ?? lastDownEl.current;
          lastDownEl.current = null;
          releasePress(el);
          deactivateIfIdle(el); // §38：松手后仍在 hover/focus → 保留折射
          releaseTaffy(el);
          /* §52：同一层从柔光斑化为涟漪星扩散，圆心即最后触点 */
          releasePressGlow(el);
        }}
        onPointerCancelCapture={(e) => {
          const el = findControl(e.target) ?? lastDownEl.current;
          lastDownEl.current = null;
          releasePress(el);
          deactivateIfIdle(el);
          releaseTaffy(el);
          /* §59：pointercancel 旧实现完全没释放光效 → 高光常驻 */
          releasePressGlow(el, true);
          clearOrphanFollowGlow();
        }}
        onFocusCapture={(e) => activate(findControl(e.target))}
        onBlurCapture={(e) => deactivateIfIdle(findControl(e.target))}
      >
        <div style={{ position: 'relative', zIndex: 1 }}>{children}</div>
      </div>
    </BridgeContext.Provider>
  );
};
