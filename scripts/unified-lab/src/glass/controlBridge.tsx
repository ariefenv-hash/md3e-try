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
 * 4. 仅在按压期间启用指尖跟随微光（`--md3e-lg-x/y` + `data-md3e-pressed="1"`），
 *    松手后完全淡出至 opacity 0；并启用 `guardSelection` 避免误选文本。
 * 【折射卡没修复】释放时回写静态 `var(...)` 基线而非删除内联属性（删了会永久变 none，
 *    React 不会补回）；静默期按控件而非全局；cap 满做 LRU 驱逐 + 静默期后重试；
 *    名额变动后 reassert 一次其余 lens；弹簧 finish 加幂等守卫避免二次归还槽位。
 *
 * 【D 层诚实标注】D 层 Web 光学材质增强，不是 AOSP 17 真值；
 * 契约唯一可查由 scripts/verify-fusion.mjs 静态断言两侧一致。
 * 静止态不渲染任何全屏滤镜层（零 url 折射、零活跃 lens）。
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  let root: HTMLElement | null = el;
  for (let i = 0; i < 2 && root; i++) root = root.parentElement;
  const scope = root ?? el;
  const sel = `[style*="${CONTROL_GLASS_TRANSIENT_VAR}"]`;
  for (const n of Array.from(scope.querySelectorAll<HTMLElement>(sel)).slice(0, 2)) {
    if (!out.includes(n)) out.push(n);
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
  lastFilterId: string;
  appearance: DessertAppearance | null;
  blurPx: number;
  mode: GlassMaterial;
  isDark: boolean;
  activeCount: number;
  engine: string;
  quality: string;
}

const BridgeContext = React.createContext<ControlGlassBridgeValue | null>(null);

export function useControlGlassBridge(): ControlGlassBridgeValue | null {
  return React.useContext(BridgeContext);
}

function findControl(el: EventTarget | null): HTMLElement | null {
  if (!(el instanceof HTMLElement)) return null;
  return el.closest(`[style*="${CONTROL_GLASS_ATTR}"]`) as HTMLElement | null;
}

function shouldSkipTaffy(el: HTMLElement | null, target: EventTarget | null): boolean {
  if (!el) return true;
  if (editsText(target)) return true;
  if (el.closest('[data-md3e-skip-taffy="1"]')) return true;
  return false;
}

function clearTaffyVars(el: HTMLElement): void {
  el.style.removeProperty('--md3e-pull-x');
  el.style.removeProperty('--md3e-pull-y');
  el.style.removeProperty('--md3e-warp-sx');
  el.style.removeProperty('--md3e-warp-sy');
  el.style.removeProperty('--md3e-lg-x');
  el.style.removeProperty('--md3e-lg-y');
  el.removeAttribute('data-md3e-warping');
  el.removeAttribute('data-md3e-pressed');
  el.removeAttribute('data-md3e-press-glow');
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
  const activeEls = useRef(new Map<string, { el: HTMLElement; filterId: string }>());
  const pressed = useRef(new Map<string, PressEntry>());
  const taffyMap = useRef(new Map<HTMLElement, TaffyState>());
  const activeDragRef = useRef<{ el: HTMLElement; pointerId: number } | null>(null);
  const silenceRef = useRef(0);                       // 保留作契约观测，不再作全局闸门
  const silenceByToken = useRef(new Map<string, number>());
  const lastUsed = useRef(new Map<string, number>());
  const activateRef = useRef<(el: HTMLElement | null) => void>(() => {});

  const [lastFilterId, setLastFilterId] = useState('');
  const [activeCount, setActiveCount] = useState(0);
  const [quality, setQuality] = useState(CONTROL_QUALITY_FULL);

  const engine = useMemo(() => {
    if (mode === 'matte') return CONTROL_ENGINE_DOM;
    return supportsBackdropRefraction ? CONTROL_ENGINE_REFRACT : CONTROL_ENGINE_COPY;
  }, [mode]);

  const markQuality = useCallback((q: string) => {
    setQuality((prev) => (prev === q ? prev : q));
  }, []);

  const syncSpringAttr = useCallback(() => {
    hostRef.current?.setAttribute('data-md3e-control-glass-spring', String(pressed.current.size));
  }, []);

  const restValue = `var(${CONTROL_GLASS_ACTIVE_VAR}, blur(${Math.max(4, Math.round(blurPx * 0.6))}px) saturate(1.28))`;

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
    const v = el.dataset.md3eControlGlassRest || restValue;
    el.style.setProperty('backdrop-filter', v);
    el.style.setProperty('-webkit-backdrop-filter', v);
    delete el.dataset.md3eControlGlassRest;
  }, [restValue]);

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
      setLastFilterId(entry.id);
      setActiveCount(activeControlLenses.size);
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
      setActiveCount(activeControlLenses.size);
      if (activeControlLenses.size === 0) markQuality(CONTROL_QUALITY_FULL);
      reassertLenses();
    },
    [clearLens, markQuality, reassertLenses],
  );
  deactivateRef.current = deactivate;
  activateRef.current = activate;

  const press = useCallback(
    (el: HTMLElement | null) => {
      if (!el || mode === 'matte' || prefersReducedTransparency()) return;
      const token = `cb-${el.dataset.md3eControlToken || (el.dataset.md3eControlToken = String(++tokenSeq))}`;
      if (pressed.current.has(token) || !supportsBackdropRefraction) return;
      const entry = entryFor(el);
      if (!entry) return;
      const slotId = acquireSpringSlot(entry.spec, entry.map);
      if (!slotId) return;
      setLens(el, slotId);
      setLastFilterId(slotId);
      const spring = createOpticalSpring(
        slotId,
        entry.spec.refraction * (entry.spec.refractionScale ?? 1),
      );
      if (!prefersReducedMotion()) spring.press();
      // 同一弹簧槽位 / 同一张共享位移图联动瞬态拇指：按压才升起液态玻璃
      // 若事件直接命中瞬态拇指本体，也要把白底退去为糖浆色。
      if (isTransientControl(el)) setTransientBody(el);
      const extras = transientTargets(el).filter((t) => t !== el);
      for (const t of extras) { setLens(t, slotId); setTransientBody(t); }
      pressed.current.set(token, { slotId, spring, el, extras });
      syncSpringAttr();
    },
    [mode, entryFor, setLens, syncSpringAttr],
  );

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
        if (isTransientControl(p.el)) restoreTransientBody(p.el);
        for (const t of p.extras) { clearLens(t); restoreTransientBody(t); }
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

      if (!st.active && !rSx && !rSy && !rTx && !rTy) {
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

  const updatePointerGlow = useCallback((el: HTMLElement, clientX: number, clientY: number) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return;
    const px = Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100));
    const py = Math.max(0, Math.min(100, ((clientY - r.top) / r.height) * 100));
    el.setAttribute('data-md3e-press-glow', '1');
    el.setAttribute('data-md3e-pressed', '1');
    el.style.setProperty('--md3e-lg-x', `${px.toFixed(1)}%`);
    el.style.setProperty('--md3e-lg-y', `${py.toFixed(1)}%`);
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

      const taffy = computeTaffyPress(0, 0, st.width, st.height, pointerType, {
        stretch: 0.22,
        lean: 7,
        grow: true,
      });
      st.sx.target = taffy.sx;
      st.sy.target = taffy.sy;
      st.tx.target = 0;
      st.ty.target = 0;

      activeDragRef.current = { el, pointerId };
      updatePointerGlow(el, clientX, clientY);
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
      const taffy = computeTaffyPress(dx, dy, st.width, st.height, st.pointerType, {
        stretch: 0.24,
        lean: 8,
        grow: true,
      });
      st.sx.target = taffy.sx;
      st.sy.target = taffy.sy;
      st.tx.target = taffy.tx;
      st.ty.target = taffy.ty;

      updatePointerGlow(drag.el, clientX, clientY);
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
      if (!drag || e.pointerId !== drag.pointerId) return;
      const el = drag.el;
      releasePress(el);
      deactivate(el);
      releaseTaffy(el);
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
      activeControlLenses.delete(token);
    }
    activeEls.current.clear();
    for (const p of pressed.current.values()) {
      if (p.timer) clearTimeout(p.timer);
      p.spring.stop();
      releaseSpringSlot(p.slotId);
      clearLens(p.el);
      for (const t of p.extras) clearLens(t);
    }
    pressed.current.clear();
    stopAllTaffy();
    syncSpringAttr();
    setActiveCount(0);
    setLastFilterId('');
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
    };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(hostRef.current, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [deactivate, releasePress, stopTaffy]);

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
        releaseSpringSlot(p.slotId);
        clearLens(p.el);
        for (const t of p.extras) clearLens(t);
      }
      pressed.current.clear();
      stopAllTaffy();
      for (const e of entries.current.values()) releaseGlassFilter(e.id);
      entries.current.clear();
    },
    [clearLens, stopAllTaffy],
  );

  const value = useMemo<ControlGlassBridgeValue>(
    () => ({
      lastFilterId,
      appearance,
      blurPx,
      mode,
      isDark: theme?.isDark ?? false,
      activeCount,
      engine,
      quality,
    }),
    [lastFilterId, appearance, blurPx, mode, theme?.isDark, activeCount, engine, quality],
  );

  const reducedMotion = typeof window !== 'undefined' && prefersReducedMotion();

  return (
    <BridgeContext.Provider value={value}>
      <div
        ref={hostRef}
        {...{ [CONTROL_FIELD_ATTR]: 'container' }}
        data-md3e-control-glass-shared-filter={lastFilterId || undefined}
        data-md3e-control-glass-active={activeCount}
        data-md3e-control-glass-cap={CONTROL_LENS_CAP}
        data-md3e-control-glass-mode={mode}
        data-md3e-control-glass-motion={reducedMotion ? 'reduced' : 'full'}
        data-md3e-control-glass-engine={engine}
        data-md3e-control-glass-quality={quality}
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
          activate(el);
          press(el);
          if (el) startTaffy(el, e.clientX, e.clientY, e.pointerId, e.pointerType, e.target);
        }}
        onPointerMoveCapture={(e) => {
          if (!e.buttons) return;
          if (activeDragRef.current) moveTaffy(e.clientX, e.clientY);
        }}
        onPointerUpCapture={(e) => {
          const el = findControl(e.target);
          releasePress(el);
          deactivate(el);
          releaseTaffy(el);
        }}
        onPointerCancelCapture={(e) => {
          const el = findControl(e.target);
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
