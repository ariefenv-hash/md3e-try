"use client";
/**
 * controlBridge —— 组件本体接通「共享折射场」的控制桥（P1 + P2 + iOS 26 物理增强）
 * ============================================================================
 * 1. 按元素尺寸从 kernel 共享注册表取向心 Snell 位移图与 filter 树：
 *    静止态为小面积纯 blur（零 url 折射），交互态注入共享 filterId（cap=3）。
 * 2. 按压弹性：借独立弹簧槽位池（SPRING_SLOT_CAP=4），避免同尺寸兄弟串味；
 *    `createOpticalSpring` 驱动 M3_SPRING_EXPRESSIVE_FAST +28% scale 脉冲。
 * 3. iOS 26 跟随手感与果冻形变（长按 / 按压拖动）：
 *    结合 `computeTaffyPress` + `stepSpring(M3_SPRING_EXPRESSIVE_FAST)`，
 *    写入 `--md3e-pull-x/y` 与 `--md3e-warp-sx/sy`（CSS Transforms Level 2，
 *    松手回弹收敛后彻底清除属性，确保静止态 0px 几何偏移）。
 * 4. 按压期只标记 `data-md3e-pressed="1"` 语义状态（§28 已去指尖跟随白光）；
 *    并启用 `guardSelection` 避免误选文本。
 * 【折射卡没修复】释放时回写静态 `var(...)` 基线而非删除内联属性（删了会永久变 none，
 *    React 不会补回）；静默期按控件而非全局；cap 满做 LRU 驱逐 + 静默期后重试；
 *    名额变动后 reassert 一次其余 lens；弹簧 finish 加幂等守卫避免二次归还槽位。
 *
 * 【D 层诚实标注】D 层 Web 光学材质增强，不是 AOSP 17 真值；
 * 契约唯一可查由 scripts/verify-fusion.mjs 静态断言两侧一致。
 * 静止态不渲染任何全屏滤镜层（零 url 折射、零活跃 lens）。
 */
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import type { M3ThemeTokens } from '../aosp/dynamicColor';
import { M3_SPRING_EXPRESSIVE_FAST, stepSpring, type SpringState } from '../aosp/spring';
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
import { createOpticalSpring, type OpticalSpringHandle } from './opticsSpring';

export const CONTROL_GLASS_ATTR = '--md3e-control-glass';
export const CONTROL_GLASS_ACTIVE_VAR = '--md3e-control-glass-active';
export const CONTROL_LENS_CAP = 3;
export const CONTROL_FIELD_ATTR = 'data-md3e-control-glass-field';
export const CONTROL_SILENCE_MS = 80;
export const CONTROL_ENGINE_DOM = 'dom';
export const CONTROL_ENGINE_REFRACT = 'refract';
export const CONTROL_ENGINE_COPY = 'copy-refract';
export const CONTROL_QUALITY_FULL = 'full';
export const CONTROL_QUALITY_FROSTED = 'frosted';
export const CONTROL_WARP_PREFIX = '--md3e-warp-';
/** P5+ 瞬态控件（iOS 26 开关小球 / 滑块拇指）：静止扁平，仅按压才升起液态玻璃。
 *  代码级依据见 docs/GLASS-LAB.md §20；属 D 层 Web 等价实现，非 AOSP 真值。 */
export const CONTROL_GLASS_TRANSIENT_VAR = '--md3e-control-glass-transient';
export const CONTROL_GLASS_TRANSIENT_REST = 'none';
/** 本体控件静止常驻折射：桥按尺寸把共享 filterId 写进该 CSS 变量，
 *  React 重渲只写 var(...) 表达式，不会冲掉命令式注入的真实折射。 */
export const CONTROL_GLASS_REST_VAR = '--md3e-control-glass-resting';
/** 瞬态元件按压放大量（iOS 26 / bilalgursen Switch lensScale / g1455 kGlassDropScale） */
export const CONTROL_TRANSIENT_DROP_SCALE = 1.55;
/** 瞬态 clear drop 放大倍率用 CSS 变量传递，避免独立 scale 属性与
 *  AospExpressiveSwitch 的 transform 平移组合时把小球顶上去（见 §25） */
export const CONTROL_TRANSIENT_DROP_VAR = '--md3e-transient-drop-scale';
/** 瞬态 clear drop 的环带折射倍率（g1455 kGlassDropOptics 等价：中心不位移、仅边缘弯折） */
export const CONTROL_TRANSIENT_DROP_REFRACTION = 8;

function isTransientControl(el: HTMLElement | null): boolean {
  return Boolean(el && el.style.getPropertyValue(CONTROL_GLASS_TRANSIENT_VAR) === '1');
}

/**
 * 一次按压手势要联动升起的瞬态拇指。拇指本身常是 `pointer-events-none`
 * （AospExpressiveSwitch / AospExpressiveSlider 的 handle），事件命中的是轨道或根，
 * 故从命中点向上两层、再向下查瞬态标记，最多 2 个，避免全页扫描。
 * 代码级依据：iOS 26 的 UISwitch/UISlider 拇指只在手指按下/拖拽时升起为 clear glass。
 */
/** 把不透明扁平底色命令式换成同色半透明糖浆（与 lensThumb 按压态 0.46 同口径），
 *  零硬编码色值、零渐变；松手由 restoreTransientBody 逐字回写。 */
function toTranslucent(bg: string, alpha = 0.46): string | null {
  const m = bg.trim().match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
  if (m) return `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${alpha})`;
  const h = bg.trim().match(/^#([0-9a-f]{6})$/i);
  if (h) {
    const v = parseInt(h[1], 16);
    return `rgba(${(v >> 16) & 255}, ${(v >> 8) & 255}, ${v & 255}, ${alpha})`;
  }
  return null;
}

function setTransientBody(t: HTMLElement): void {
  // computed 兜底：部分主题下 React 不写内联 background-color（走 class/令牌）
  const src = t.style.backgroundColor || getComputedStyle(t).backgroundColor;
  if (t.dataset.md3eTransientRestBg === undefined) t.dataset.md3eTransientRestBg = t.style.backgroundColor;
  const translucent = toTranslucent(src);
  if (translucent) t.style.backgroundColor = translucent;
}

function restoreTransientBody(t: HTMLElement): void {
  if (t.dataset.md3eTransientRestBg === undefined) return;
  const v = t.dataset.md3eTransientRestBg;
  if (v) t.style.backgroundColor = v;
  else t.style.removeProperty('background-color');
  delete t.dataset.md3eTransientRestBg;
}

function transientTargets(el: HTMLElement): HTMLElement[] {
  const out: HTMLElement[] = [];
  if (isTransientControl(el)) out.push(el);
  const sel = `[style*="${CONTROL_GLASS_TRANSIENT_VAR}"]`;
  // 【§27】命中点收敛到 role=slider 宿主后，拇指是宿主的**子元素**；
  // 旧实现固定「向上两层再向下查」会跳过宿主本身，把拇指整个漏掉
  // （express 视图按压无 clear drop）。改为从 el 自身起逐级向下，最多 3 层、
  // 2 个目标，命中半边 / 宿主 / 拇指本体都能联动。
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
  /** 同一按压手势里联动升起的瞬态拇指（开关小球 / 滑块拇指） */
  extras: HTMLElement[];
  /** 按压期监听拇指自身 Expressive 形变，尺寸变了就地换专属位移图 */
  dropRo?: ResizeObserver;
  timer?: ReturnType<typeof setTimeout>;
}

interface TaffyState {
  el: HTMLElement;
  sx: SpringState;
  sy: SpringState;
  tx: SpringState;
  ty: SpringState;
  active: boolean;
  startX: number;
  startY: number;
  width: number;
  height: number;
  pointerType: string;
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
  /** 可观测状态（lastFilterId / activeCount / quality）不进 React context：
   *  它们每次 hover / press 都变，若放 value 会让消费 useControlGlassBridge 的
   *  全部控件与背景板容器一起重渲，进而触发 GlassFieldScope.build →
   *  rebindGlassFilter → setFilterScale，表现为「点一下组件，背景板折射率跟着变」。
   *  改由 syncDebug 命令式写 host 的 data-* 属性（与 nordify §9 "No framework
   *  re-render per frame" 同源），闸门 / 运行时仍按属性断言，语义不变。 */
}

const BridgeContext = React.createContext<ControlGlassBridgeValue | null>(null);

export function useControlGlassBridge(): ControlGlassBridgeValue | null {
  return React.useContext(BridgeContext);
}

function findControl(el: EventTarget | null): HTMLElement | null {
  // 【§28 全组件实测修复】命中点常是按钮内的 SVG 图标（SVGElement 不是 HTMLElement），
  // 旧判断会让 press/deactivate 整条链返回 null，名额与形变卡在按压态。
  if (!(el instanceof Element)) return null;
  return el.closest(`[style*="${CONTROL_GLASS_ATTR}"]`) as HTMLElement | null;
}

function shouldSkipTaffy(el: HTMLElement | null, target: EventTarget | null): boolean {
  if (!el) return true;
  if (editsText(target)) return true;
  if (el.closest('[data-md3e-skip-taffy="1"]')) return true;
  // 轨道型控件（开关 / 滑块 / 分段 / 进度）：MD3 的拖拽是「拇指沿轨道移动」，
  // 控件本体不做液滴拉伸。iOS 26 的一端钉住一端跟手形变照搬过来会与组件自身
  // 的 thumb 位置驱动打架，视觉上就是一端偏移、另一端不动的撕裂。
  if (isTrackControl(el)) return true;
  return false;
}

/** 含 role=switch/slider 或瞬态玻璃拇指的控件即轨道型，整体不参与形变 */
function isTrackControl(el: HTMLElement): boolean {
  if (el.matches('[role="switch"],[role="slider"],[data-md3e-track-control="1"]')) return true;
  return Boolean(el.querySelector('[role="switch"],[role="slider"],[style*="--md3e-control-glass-transient"]'));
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
  const appearance = useMemo(
    () => resolveDessertAppearance(theme, mode, 'control', opts),
    [theme, mode, opts],
  );
  const frostScale = Math.max(0.25, Math.min(1.6, opts.frost));
  const blurPx = Math.round((mode === 'dessert' ? 12 : 10) * frostScale);

  /** 尺寸 → 共享 filterId / 位图 / 规格：同尺寸本体共用，零重复烘焙 */
  const entries = useRef(new Map<string, SizedEntry>());
  /** 瞬态 clear drop 按拇指自身尺寸共享的专属位移图（区别于命中根的共享 entry） */
  const dropEntries = useRef(new Map<string, SizedEntry>());
  const restingRef = useRef(new WeakSet<HTMLElement>());
  const activeEls = useRef(new Map<string, { el: HTMLElement; filterId: string }>());
  const pressed = useRef(new Map<string, PressEntry>());
  const taffyMap = useRef(new Map<HTMLElement, TaffyState>());
  const activeDragRef = useRef<{ el: HTMLElement; pointerId: number } | null>(null);
  const silenceRef = useRef(0);                       // 保留作契约观测，不再作全局闸门
  const silenceByToken = useRef(new Map<string, number>());
  const lastUsed = useRef(new Map<string, number>());
  const activateRef = useRef<(el: HTMLElement | null) => void>(() => {});
  /** 【§28】同一手势的 down 命中宿主：up/cancel 的 target 可能变成内部 SVG 图标，
   *  只靠 findControl(target) 会漏释放名额（cap 滞留）。 */
  const lastDownEl = useRef<HTMLElement | null>(null);

  const debugRef = useRef({ lastFilterId: '', activeCount: 0, quality: CONTROL_QUALITY_FULL });
  const syncDebug = useCallback(() => {
    const h = hostRef.current;
    if (!h) return;
    const d = debugRef.current;
    h.setAttribute('data-md3e-control-glass-shared-filter', d.lastFilterId);
    h.setAttribute('data-md3e-control-glass-active', String(d.activeCount));
    h.setAttribute('data-md3e-control-glass-quality', d.quality);
  }, []);
  const setDebugFilter = useCallback((id: string) => {
    if (debugRef.current.lastFilterId === id) return;
    debugRef.current.lastFilterId = id;
    syncDebug();
  }, [syncDebug]);
  const setDebugCount = useCallback((n: number) => {
    if (debugRef.current.activeCount === n) return;
    debugRef.current.activeCount = n;
    syncDebug();
  }, [syncDebug]);
  useEffect(() => { syncDebug(); }, [syncDebug]);

  const engine = useMemo(() => {
    if (mode === 'matte') return CONTROL_ENGINE_DOM;
    return supportsBackdropRefraction ? CONTROL_ENGINE_REFRACT : CONTROL_ENGINE_COPY;
  }, [mode]);

  const markQuality = useCallback((q: string) => {
    if (debugRef.current.quality === q) return;
    debugRef.current.quality = q;
    syncDebug();
  }, [syncDebug]);

  const syncSpringAttr = useCallback(() => {
    hostRef.current?.setAttribute('data-md3e-control-glass-spring', String(pressed.current.size));
  }, []);

  // 【§28 全组件实测修复】基线必须含 REST 层：旧短链回落后，被 hover/press 过的
  // 控件松手会掉到「纯 blur 毛玻璃」，与常驻折射契约冲突（用户所述普通毛玻璃残留）。
  const blurRest = `blur(${Math.max(4, Math.round(blurPx * 0.6))}px) saturate(1.28)`;
  const restValue = `var(${CONTROL_GLASS_REST_VAR}, var(${CONTROL_GLASS_ACTIVE_VAR}, ${blurRest}))`;

  const setLens = useCallback(
    (el: HTMLElement, id: string) => {
      // 首次覆盖前留存组件自身的静态 var(...) 基线，释放时逐字回写，绝不删属性。
      if (!el.dataset.md3eControlGlassRest) {
        el.dataset.md3eControlGlassRest =
          el.style.getPropertyValue('backdrop-filter') || restValue;
      }
      const v = `blur(${Math.max(4, Math.round(blurPx * 0.6))}px) saturate(1.28) url(#${id})`;
      el.style.setProperty('backdrop-filter', v);
      el.style.setProperty('-webkit-backdrop-filter', v);
    },
    [blurPx, restValue],
  );

  const clearLens = useCallback((el: HTMLElement) => {
    // 基线优先取 React 写的 var(...) 表达式；静止常驻折射由 CSS 变量注入，重渲不丢
    const v = el.dataset.md3eControlGlassRest || restValue;
    el.style.setProperty('backdrop-filter', v);
    el.style.setProperty('-webkit-backdrop-filter', v);
    delete el.dataset.md3eControlGlassRest;
  }, [restValue]);

  /** 瞬态 clear drop：按拇指自身 CSS 尺寸烘焙边缘环带位移图（无 tint / 无 blur / 中心不位移） */
  const dropEntryFor = useCallback(
    (el: HTMLElement): SizedEntry | null => {
      // 用布局盒而非 getBoundingClientRect：后者含组件自身按压形变 / transform，
      // 会让环带位移图比真实边缘短一截，放大后露出无折射的边圈。
      const w = Math.max(2, Math.round(el.offsetWidth));
      const h = Math.max(2, Math.round(el.offsetHeight));
      // 细条滑块拇指（宽 4dp）也要有专属 clear drop，不能回落到 blur 弹簧镜
      if (w < 3 || h < 3) return null;
      const dpr = Math.min(2, Math.max(1, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1));
      const key = `drop:${w}x${h}@${dpr}|${appearance?.cacheKey ?? 'liquid'}`;
      const hit = dropEntries.current.get(key);
      if (hit) return hit;
      const spec: GlassComponentSpec = {
        name: 'TransientDrop',
        tier: 'control',
        ...GLASS_TIERS.control,
        bezel: Math.max(4, Math.min(14, Math.round(Math.min(w, h) * 0.34))),
        radius: Math.min(999, Math.round(Math.min(w, h) / 2)),
        refraction: CONTROL_TRANSIENT_DROP_REFRACTION,
        frost: 0,
        dispersion: (appearance?.refractionScale ?? opts.thickness) > 0 ? 0.04 : 0,
        appearanceKey: `drop:${appearance?.cacheKey ?? 'liquid'}`,
      };
      const map = bakeDisplacementMap(w, h, dpr, spec);
      if (!map.url) return null;
      const id = ensureGlassFilter(spec, map);
      if (!id) return null;
      const entry = { id, map, spec };
      dropEntries.current.set(key, entry);
      return entry;
    },
    [appearance?.cacheKey, appearance?.refractionScale, opts.thickness],
  );

  /** clear drop 折射：仅 url(#环带位移图)，不叠 blur（iOS 26 按住小球是 clear 玻璃） */
  const setDropLens = useCallback((el: HTMLElement, id: string) => {
    if (!el.dataset.md3eControlGlassRest) {
      el.dataset.md3eControlGlassRest =
        el.style.getPropertyValue('backdrop-filter') || CONTROL_GLASS_TRANSIENT_REST;
    }
    const v = `saturate(1.22) url(#${id})`;
    el.style.setProperty('backdrop-filter', v);
    el.style.setProperty('-webkit-backdrop-filter', v);
    el.style.setProperty(CONTROL_TRANSIENT_DROP_VAR, String(CONTROL_TRANSIENT_DROP_SCALE));
    el.dataset.md3eTransientDropId = id;
  }, []);

  /** 名额变动后对其余持有者做一次轻量重断言：任何外部覆盖导致的「旁边折射卡没」自愈 */
  const reassertLenses = useCallback(() => {
    for (const [token, rec] of activeEls.current.entries()) {
      if (pressed.current.has(token)) continue;      // 弹簧槽位由 press 自己管
      const cur = rec.el.style.getPropertyValue('backdrop-filter');
      if (!cur.includes(`url(#${rec.filterId})`)) setLens(rec.el, rec.filterId);
    }
  }, [setLens]);

  const entryFor = useCallback(
    (el: HTMLElement): SizedEntry | null => {
      const r = el.getBoundingClientRect();
      const w = Math.max(2, Math.round(r.width));
      const h = Math.max(2, Math.round(r.height));
      if (w < 8 || h < 8) return null;
      const dpr = Math.min(2, Math.max(1, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1));
      const bezel = Math.max(6, Math.min(18, Math.round(Math.min(w, h) * 0.28)));
      const rad = Math.min(999, Math.round(Math.min(w, h) / 2));
      const key = `${w}x${h}@${dpr}|${bezel}|${appearance?.cacheKey ?? 'liquid'}|${opts.thickness.toFixed(2)}`;
      const hit = entries.current.get(key);
      if (hit) return hit;

      const base = GLASS_TIERS.control;
      const spec: GlassComponentSpec = {
        name: 'ControlBridge',
        tier: 'control',
        ...base,
        bezel,
        radius: rad,
        dispersion: opts.dispersion * 0.45,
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
    [appearance?.cacheKey, appearance?.frostScale, appearance?.refractionScale, opts.dispersion, opts.frost, opts.thickness],
  );

  /**
   * 静止常驻折射：给每个非瞬态本体控件按尺寸注入同一共享 filterId。
   * 只写 CSS 变量（--md3e-control-glass-resting），不占 acquireLens 交互名额；
   * 同尺寸共用一张位图 / 一棵 filter 树，零重复烘焙。
   */
  const restingSigRef = useRef('');
  const ensureRestingRefraction = useCallback(() => {
    const host = hostRef.current;
    if (!host || mode === 'matte' || !supportsBackdropRefraction) return;
    const sig = `${mode}|${appearance?.cacheKey ?? 'liquid'}|${opts.thickness.toFixed(2)}|${blurPx}`;
    if (restingSigRef.current !== sig) {
      // 主题 / 甜度 / 厚度换档：撤旧常驻折射并释放旧共享树，
      // 否则连续切换会让 <filter> DOM 按外观档位线性膨胀（折射卡没 + 性能崩）。
      const old = Array.from(host.querySelectorAll(`[data-md3e-control-glass-resting]`)) as HTMLElement[];
      for (const el of old) {
        el.style.removeProperty(CONTROL_GLASS_REST_VAR);
        delete el.dataset.md3eControlGlassResting;
      }
      restingRef.current = new WeakSet<HTMLElement>();
      const inUse = new Set<string>([...activeEls.current.values()].map((r) => r.filterId));
      for (const p of pressed.current.values()) inUse.add(p.slotId);
      // 按压中正在用的 clear drop 位移图不能被换档释放
      const dropInUse = Array.from(host.querySelectorAll('[data-md3e-transient-drop-id]')) as HTMLElement[];
      for (const el of dropInUse) {
        if (el.dataset.md3eTransientDropId) inUse.add(el.dataset.md3eTransientDropId);
      }
      for (const [k, e] of entries.current) {
        if (inUse.has(e.id)) continue;
        releaseGlassFilter(e.id);
        entries.current.delete(k);
      }
      for (const [k, e] of dropEntries.current) {
        if (inUse.has(e.id)) continue;
        releaseGlassFilter(e.id);
        dropEntries.current.delete(k);
      }
      restingSigRef.current = sig;
    }
    const nodes = Array.from(host.querySelectorAll(`[style*="${CONTROL_GLASS_ATTR}"]`)) as HTMLElement[];
    for (const el of nodes) {
      if (restingRef.current.has(el)) continue;
      if (isTransientControl(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) {
        // 零宽/零高容器（响应式收起态）不烘焙位图，也不能回落到 blur 毛玻璃基线；
        // 写 none 且不进 WeakSet，尺寸恢复后下一轮 scan 会正常注入折射。
        el.style.setProperty(CONTROL_GLASS_REST_VAR, 'none');
        continue;
      }
      restingRef.current.add(el);
      const entry = entryFor(el);
      if (!entry) continue;
      const v = `blur(${Math.max(1, Math.round(blurPx * 0.22))}px) saturate(1.28) url(#${entry.id})`;
      el.style.setProperty(CONTROL_GLASS_REST_VAR, v);
      el.dataset.md3eControlGlassResting = entry.id;
    }
    // 一级菜单按视图卸载组件后，旧视图占用的常驻折射树要即时归还，
    // 否则「切换组件省性能」只省了 DOM、没省 filter 树。
    const used = new Set<string>([...activeEls.current.values()].map((r) => r.filterId));
    for (const p of pressed.current.values()) used.add(p.slotId);
    for (const el of Array.from(host.querySelectorAll('[data-md3e-control-glass-resting]')) as HTMLElement[]) {
      if (el.dataset.md3eControlGlassResting) used.add(el.dataset.md3eControlGlassResting);
    }
    for (const el of Array.from(host.querySelectorAll('[data-md3e-transient-drop-id]')) as HTMLElement[]) {
      if (el.dataset.md3eTransientDropId) used.add(el.dataset.md3eTransientDropId);
    }
    for (const [k, e] of entries.current) {
      if (used.has(e.id)) continue;
      releaseGlassFilter(e.id);
      entries.current.delete(k);
    }
    for (const [k, e] of dropEntries.current) {
      if (used.has(e.id)) continue;
      releaseGlassFilter(e.id);
      dropEntries.current.delete(k);
    }
  }, [mode, appearance?.cacheKey, opts.thickness, blurPx, entryFor]);

  const activate = useCallback(
    (el: HTMLElement | null) => {
      if (!el || mode === 'matte' || prefersReducedTransparency()) return;
      // 瞬态控件：hover / focus 不升玻璃，只有 press 路径才让液态玻璃重现。
      if (isTransientControl(el)) return;
      el.dataset.md3eControlGlassIntent = '1';      // 标记「指针/焦点仍在此」，供延迟重试判定
      const token = `cb-${el.dataset.md3eControlToken || (el.dataset.md3eControlToken = String(++tokenSeq))}`;
      if (activeEls.current.has(token)) return;

      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const last = silenceByToken.current.get(token) ?? -Infinity;
      const retry = () => {
        // 静默期 / 名额满时登记一次延迟重试，避免「鼠标停在这里却永远拿不到折射」
        setTimeout(() => {
          if (!el.isConnected || el.dataset.md3eControlGlassIntent !== '1') return;
          activateRef.current(el);
        }, CONTROL_SILENCE_MS + 1);
      };
      // 静默期只防同一控件的高频重复 enter，不再跨控件误伤
      if (now - last < CONTROL_SILENCE_MS) { retry(); return; }
      if (!supportsBackdropRefraction) { markQuality(CONTROL_QUALITY_FROSTED); return; }
      if (activeControlLenses.size >= CONTROL_LENS_CAP) {
        // LRU 驱逐：优先回收「既未悬停也未按压」的最久未使用名额，防止滞留名额堵死旁边控件
        const victim = [...activeEls.current.entries()]
          .filter(([k, rec]) => !pressed.current.has(k) && !rec.el.matches(':hover'))
          .sort((a, b) => (lastUsed.current.get(a[0]) ?? 0) - (lastUsed.current.get(b[0]) ?? 0))[0];
        if (!victim) { retry(); markQuality(CONTROL_QUALITY_FROSTED); return; }
        deactivateRef.current(victim[1].el);
      }
      const entry = entryFor(el);
      if (!entry) return;
      silenceRef.current = now;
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
    [mode, entryFor, setLens, markQuality, reassertLenses],
  );

  const deactivateRef = useRef<(el: HTMLElement | null) => void>(() => {});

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
    [clearLens, markQuality, reassertLenses],
  );
  deactivateRef.current = deactivate;
  activateRef.current = activate;

  const pressRef = useRef<(el: HTMLElement | null) => void>(() => {});

  const press = useCallback(
    (el: HTMLElement | null) => {
      if (!el || mode === 'matte' || prefersReducedTransparency()) return;
      const token = `cb-${el.dataset.md3eControlToken || (el.dataset.md3eControlToken = String(++tokenSeq))}`;
      if (pressed.current.has(token) || !supportsBackdropRefraction) return;
      const entry = entryFor(el);
      if (!entry) return;
      const slotId = acquireSpringSlot(entry.spec, entry.map);
      if (!slotId) {
        // 【§28 全组件实测】软合成/高负载下 4 个槽位可能被上一手势的 720ms 兜底
        // 短暂占满；旧实现静默 return，这次按压就完全没折射（时序敏感卡没）。
        // 手势仍在进行时延迟重试一次，自愈而不抢已释放的名额。
        if (el.isConnected && (el.hasAttribute('data-md3e-pressed') || activeDragRef.current?.el === el)) {
          setTimeout(() => pressRef.current(el), 90);
        }
        return;
      }
      // 命中点恰是瞬态拇指本体时走 clear drop，而不是给小球灌一层 blur 弹簧镜
      if (isTransientControl(el)) {
        const d = dropEntryFor(el);
        if (d) setDropLens(el, d.id);
        setTransientBody(el);
      } else {
        setLens(el, slotId);
      }
      setDebugFilter(slotId);
      const spring = createOpticalSpring(
        slotId,
        entry.spec.refraction * (entry.spec.refractionScale ?? 1),
      );
      if (!prefersReducedMotion()) spring.press();
      // 同一弹簧槽位 / 同一张共享位移图联动瞬态拇指：按压才升起液态玻璃
      // 若事件直接命中瞬态拇指本体，也要把白底退去为糖浆色。
      if (isTransientControl(el)) setTransientBody(el);
      const extras = transientTargets(el).filter((t) => t !== el);
      for (const t of extras) {
        const drop = dropEntryFor(t);
        if (drop) setDropLens(t, drop.id);   // 按小球自身尺寸的边缘环带折射 + 1.55× 放大
        else setLens(t, slotId);              // 尺寸过小则回落共享槽位
        setTransientBody(t);
      }
      // 组件自身 Expressive 形变会把拇指从 24 → 28dp：位移图必须跟着重绑，
      // 否则放大后边缘会露出一圈无折射的空白（用户所述「边缘应有一层折射」）。
      const dropRo = extras.length && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            for (const t of extras) {
              const drop = dropEntryFor(t);
              if (drop && t.dataset.md3eTransientDropId !== drop.id) setDropLens(t, drop.id);
            }
          })
        : undefined;
      if (dropRo) for (const t of extras) dropRo.observe(t);
      pressed.current.set(token, { slotId, spring, el, extras, dropRo });
      syncSpringAttr();
    },
    [mode, entryFor, setLens, syncSpringAttr],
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
      syncSpringAttr();
      if (p.timer) clearTimeout(p.timer);
      let finished = false;
      const finish = () => {
        if (finished) return;                 // spring.release 与 720ms 兜底会双触发
        finished = true;
        if (p.timer) clearTimeout(p.timer);
        p.dropRo?.disconnect();
        p.spring.stop();
        releaseSpringSlot(p.slotId);
        // 若指针仍悬停在控件上且仍持有共享名额，恢复共享滤镜而非清空导致 cap 泄漏
        const hovered = activeEls.current.get(key);
        if (hovered && hovered.el === el && !isTransientControl(el)) {
          setLens(el, hovered.filterId);
        } else {
          clearLens(el);
        }
        // 瞬态拇指按压结束一律熄灭：回写静态 none 基线与扁平底色
        if (isTransientControl(p.el)) {
          clearLens(p.el);
          p.el.style.removeProperty(CONTROL_TRANSIENT_DROP_VAR); p.el.style.removeProperty('scale');
          delete p.el.dataset.md3eTransientDropId;
          restoreTransientBody(p.el);
        }
        for (const t of p.extras) {
          clearLens(t);
          t.style.removeProperty(CONTROL_TRANSIENT_DROP_VAR); t.style.removeProperty('scale');
          delete t.dataset.md3eTransientDropId;
          restoreTransientBody(t);
        }
      };
      p.spring.release(finish);
      p.timer = setTimeout(finish, 720);
    },
    [clearLens, setLens, syncSpringAttr],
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
    // 【§28】headless 软合成 / 低帧率下 stepSpring 收敛可能超过 1s，
    // 形变残留 data-md3e-warping；松开后累计 1200ms 强制收敛清零（几何仍回 0）。
    const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const tick = (now: number) => {
      const dt = st.lastTs ? Math.min(0.032, (now - st.lastTs) / 1000) : 1 / 60;
      st.lastTs = now;
      const rSx = stepSpring(st.sx, dt, M3_SPRING_EXPRESSIVE_FAST, 0.0015);
      const rSy = stepSpring(st.sy, dt, M3_SPRING_EXPRESSIVE_FAST, 0.0015);
      const rTx = stepSpring(st.tx, dt, M3_SPRING_EXPRESSIVE_FAST, 0.05);
      const rTy = stepSpring(st.ty, dt, M3_SPRING_EXPRESSIVE_FAST, 0.05);

      st.el.setAttribute('data-md3e-warping', '1');
      st.el.style.setProperty('--md3e-warp-sx', st.sx.value.toFixed(4));
      st.el.style.setProperty('--md3e-warp-sy', st.sy.value.toFixed(4));
      st.el.style.setProperty('--md3e-pull-x', `${st.tx.value.toFixed(2)}px`);
      st.el.style.setProperty('--md3e-pull-y', `${st.ty.value.toFixed(2)}px`);

      const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
      if (!st.active && (!rSx && !rSy && !rTx && !rTy || elapsed > 1200)) {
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

  /**
   * 【§28 零伪高光收官】删除指尖跟随径向白光：CSS 规则与 press-glow 标记已全部移除，
   * 玻璃边缘的亮度变化只由 feDisplacementMap 真实折射 + saturate 提供。
   * 这里仅保留 data-md3e-pressed 语义状态（供无障碍/回归脚本观测按压期），
   * 不再写 --md3e-lg-x/y 与任何渐变坐标。
   */
  const updatePointerGlow = useCallback((el: HTMLElement) => {
    el.setAttribute('data-md3e-pressed', '1');
  }, []);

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

      let st = taffyMap.current.get(el);
      if (!st) {
        st = {
          el,
          sx: { value: 1, velocity: 0, target: 1 },
          sy: { value: 1, velocity: 0, target: 1 },
          tx: { value: 0, velocity: 0, target: 0 },
          ty: { value: 0, velocity: 0, target: 0 },
          active: true,
          startX: clientX,
          startY: clientY,
          width: rect.width,
          height: rect.height,
          pointerType,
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
      }

      st.releaseGuard?.();
      st.releaseGuard = guardSelection(el);

      // MD3 对称按压层：两轴同值 + 零方向位移（不再照搬液滴拉伸）
      const press = computeTaffyPress(0, 0, st.width, st.height, pointerType, {
        stretch: 0.22, lean: 7, grow: true, symmetric: true,
      });
      st.sx.target = press.sx;
      st.sy.target = press.sy;
      st.tx.target = 0;
      st.ty.target = 0;

      activeDragRef.current = { el, pointerId };
      updatePointerGlow(el);
      kickTaffy(st);
    },
    [mode, kickTaffy, updatePointerGlow],
  );

  const moveTaffy = useCallback(
    (clientX: number, clientY: number) => {
      const drag = activeDragRef.current;
      if (!drag) return;
      const st = taffyMap.current.get(drag.el);
      if (!st || !st.active) return;

      const dx = clientX - st.startX;
      const dy = clientY - st.startY;
      const press = computeTaffyPress(dx, dy, st.width, st.height, st.pointerType, {
        stretch: 0.24, lean: 8, grow: true, symmetric: true,
      });
      st.sx.target = press.sx;
      st.sy.target = press.sy;
      st.tx.target = 0;
      st.ty.target = 0;

      updatePointerGlow(drag.el);
      kickTaffy(st);
    },
    [kickTaffy, updatePointerGlow],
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
      st.sx.target = 1;
      st.sy.target = 1;
      st.tx.target = 0;
      st.ty.target = 0;
      kickTaffy(st);
    },
    [kickTaffy],
  );

  // 窗口级监听：按住拖动超出按钮边界时仍保持弹性跟手，松开即刻回弹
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
        releasePress(el);
        deactivate(el);
        releaseTaffy(el);
        return;
      }
      // 【§28 全组件实测修复】startTaffy 被跳过（SVG 命中 / 轨道 / 编辑态）时
      // activeDragRef 为空，旧实现直接 return，press 弹簧槽位会滞留。
      for (const p of pressed.current.values()) releasePress(p.el);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onEnd, { passive: true });
    window.addEventListener('pointercancel', onEnd, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, [moveTaffy, releasePress, deactivate, releaseTaffy]);

  // 切回 matte 时立刻清空所有活跃折射、弹簧槽位与果冻形变
  useEffect(() => {
    if (mode !== 'matte') return;
    for (const [token, rec] of activeEls.current.entries()) {
      clearLens(rec.el);
      rec.el.style.removeProperty(CONTROL_TRANSIENT_DROP_VAR); rec.el.style.removeProperty('scale');
      activeControlLenses.delete(token);
    }
    activeEls.current.clear();
    // matte：撤掉静止常驻折射，回落扁平语义色
    if (hostRef.current) {
      const resting = Array.from(hostRef.current.querySelectorAll(
        `[data-md3e-control-glass-resting]`)) as HTMLElement[];
      for (const el of resting) {
        el.style.removeProperty(CONTROL_GLASS_REST_VAR);
        delete el.dataset.md3eControlGlassResting;
      }
      restingRef.current = new WeakSet<HTMLElement>();
    }
    for (const p of pressed.current.values()) {
      if (p.timer) clearTimeout(p.timer);
      p.dropRo?.disconnect();
      p.spring.stop();
      releaseSpringSlot(p.slotId);
      clearLens(p.el);
      for (const t of p.extras) { clearLens(t); t.style.removeProperty(CONTROL_TRANSIENT_DROP_VAR); t.style.removeProperty('scale'); delete t.dataset.md3eTransientDropId; }
    }
    pressed.current.clear();
    stopAllTaffy();
    syncSpringAttr();
    setDebugCount(0);
    setDebugFilter('');
    markQuality(CONTROL_QUALITY_FULL);
  }, [mode, clearLens, markQuality, syncSpringAttr, stopAllTaffy]);

  // 视口裁剪：离屏成员归还名额，WeakSet 防止重复 observe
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
      for (const el of Array.from(nodes) as Element[]) {
        if (!observed.has(el)) {
          observed.add(el);
          io.observe(el);
        }
      }
      ensureRestingRefraction();
    };
    ensureRestingRefraction();
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(hostRef.current, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [deactivate, releasePress, stopTaffy, ensureRestingRefraction]);

  // 卸载清理
  useEffect(
    () => () => {
      for (const [t, rec] of activeEls.current.entries()) {
        clearLens(rec.el);
        activeControlLenses.delete(t);
      }
      activeEls.current.clear();
      for (const p of pressed.current.values()) {
        if (p.timer) clearTimeout(p.timer);
        p.spring.stop();
        p.dropRo?.disconnect();
        releaseSpringSlot(p.slotId);
        clearLens(p.el);
        for (const t of p.extras) { clearLens(t); t.style.removeProperty(CONTROL_TRANSIENT_DROP_VAR); t.style.removeProperty('scale'); delete t.dataset.md3eTransientDropId; }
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
      isDark: theme?.isDark ?? false,
      engine,
    }),
    [appearance, blurPx, mode, theme?.isDark, engine],
  );

  const reducedMotion = typeof window !== 'undefined' && prefersReducedMotion();

  return (
    <BridgeContext.Provider value={value}>
      <div
        ref={hostRef}
        {...{ [CONTROL_FIELD_ATTR]: 'container' }}
        data-md3e-control-glass-cap={CONTROL_LENS_CAP}
        data-md3e-control-glass-mode={mode}
        data-md3e-control-glass-motion={reducedMotion ? 'reduced' : 'full'}
        data-md3e-control-glass-engine={engine}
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
          if (el) startTaffy(el, e.clientX, e.clientY, e.pointerId, e.pointerType, e.target);
        }}
        onPointerMoveCapture={(e) => {
          if (!e.buttons) return;
          if (activeDragRef.current) moveTaffy(e.clientX, e.clientY);
        }}
        onPointerUpCapture={(e) => {
          const el = findControl(e.target) ?? lastDownEl.current;
          lastDownEl.current = null;
          releasePress(el);
          deactivate(el);
          releaseTaffy(el);
        }}
        onPointerCancelCapture={(e) => {
          const el = findControl(e.target) ?? lastDownEl.current;
          lastDownEl.current = null;
          releasePress(el);
          deactivate(el);
          releaseTaffy(el);
        }}
        onFocusCapture={(e) => activate(findControl(e.target))}
        onBlurCapture={(e) => deactivate(findControl(e.target))}
      >
        <div style={{ position: 'relative', zIndex: 1 }}>{children}</div>
      </div>
    </BridgeContext.Provider>
  );
};
