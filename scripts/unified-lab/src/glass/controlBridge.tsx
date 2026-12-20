"use client";
/**
 * controlBridge —— 组件本体接通「共享折射场」的控制桥（P1 + P2）
 * ============================================================================
 * 【P1 为什么需要】glassControlStyles 之前给每个本体各叠一层
 * `blur() saturate()`，而 feDisplacementMap 位移图归外层 GlassSurface 独占 ——
 * 两套语言各管一层，正是「各自为政」的病灶。
 *
 * 【折射性能：实测后的架构定稿】26+ 组件全上折射**不能**用一张全屏位移图：
 * 真 Chrome 软合成实测，全屏 `backdrop-filter: url(#…)` 从 16.7ms 掉到
 * 166~398ms；引用全屏大位图的局部滤镜掉到 548ms。而
 *   · 96 个小面积纯 blur        → 16.7ms（所有本体静止即有玻璃模糊）
 *   · 3 个小尺寸位图 url(#…)    → 33.3ms（交互态折射，限流 3）
 * 故本桥**不烘焙全屏位图、不渲染全屏层**，改为按元素尺寸从 kernel 的
 * 共享注册表取位移图与 filter 树：同尺寸本体共用同一张图、同一棵树，
 * 零重复烘焙；活跃折射成员独立预算 cap=3，离屏由 IntersectionObserver 归还。
 *
 * 【P2 增量（按官方语义 + C 层成本模型）】
 *  ① 按压弹性：pointerdown 借内核 `acquireSpringSlot` 独立槽位（避免同尺寸
 *     共享树串味），`createOpticalSpring` 用 M3_SPRING_EXPRESSIVE_FAST 把
 *     displacement scale 弹向 +28%（原包常量），松手回弹归还槽位。
 *     reduced-motion 跳过脉冲；槽位池 cap 4 与 control lens cap 3 分开计数。
 *  ② 速度形变：拖拽矢量 → 命令式写 `--md3e-warp-*` 到本体（不写 filter scale，
 *     避免与弹簧脉冲重复建模）；`--md3e-warp-edge` 由本体 inset 高光边消费，
 *     形成「边缘折射增厚」的视觉等价，收敛即停 rAF、清空变量。
 *  ③ 三模式分流 + 预算：supportsBackdropRefraction 决定 dom / refract / 副本回落；
 *     80ms 静默期 + `data-md3e-control-glass-quality` 超预算降档为 frosted；
 *     morph apart/together、glassEffectUnion、spacing 反应范围由既有
 *     GlassFieldScope / containerField 负责，桥不重复实现第二条场管线。
 *
 * 【色源纪律】糖色只读 resolveDessertAppearance(theme, …) → M3ThemeTokens /
 * HCT 10 变体；零 CSS 渐变、零硬编码糖果色 HEX；高光只用 box-shadow: inset。
 * 与 drop-in/glass/controlBridge.ts 为「契约唯一、两侧同构」的对称薄层，
 * 由 scripts/verify-fusion.mjs 静态断言契约一致。
 *
 * 【D 层诚实标注】D 层 Web 光学材质增强，不是 AOSP 17 真值，
 * 也不使用 iOS 私有 API；cap = 3、80ms 静默期、+28% 均属 C 层实现假设或原包常量，
 * 不是 Apple 官方数值。
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { M3ThemeTokens } from '../aosp/dynamicColor';
import {
  clampDessertOptions,
  resolveDessertAppearance,
  type DessertAppearance,
  type DessertOptions,
  type GlassMaterial,
} from './dessertTheme';
import {
  acquireSpringSlot,
  bakeDisplacementMap,
  createMotionWarpBridge,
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
import { useLiquidGlassScope } from './LiquidGlassScope';

/** 与 drop-in/glass/controlBridge.ts 共用的唯一契约（由 verify-fusion 断言一致） */
export const CONTROL_GLASS_ATTR = '--md3e-control-glass';
export const CONTROL_GLASS_ACTIVE_VAR = '--md3e-control-glass-active';
export const CONTROL_LENS_CAP = 3;
export const CONTROL_FIELD_ATTR = 'data-md3e-control-glass-field';

/** P2 新增契约（两侧同构，由 verify-fusion 断言一致） */
export const CONTROL_SILENCE_MS = 80;
export const CONTROL_ENGINE_DOM = 'dom';
export const CONTROL_ENGINE_REFRACT = 'refract';
export const CONTROL_ENGINE_COPY = 'copy-refract';
export const CONTROL_QUALITY_FULL = 'full';
export const CONTROL_QUALITY_FROSTED = 'frosted';
export const CONTROL_WARP_PREFIX = '--md3e-warp-';

// 模块求值期即收敛 GlassSurface 的静止活跃透镜预算（早于任何子 effect 的 acquireLens），
// 避免原包 refraction='always' 在首屏抢占全部名额；桥另用独立 cap 3，两层预算清晰。
setGlassPerfPolicy({ activeLensCap: CONTROL_LENS_CAP });

/** 本体的独立活跃透镜预算：不与 GlassSurface 共用名额，静态 cap 3 */
const activeControlLenses = new Set<string>();

interface SizedEntry { id: string; map: BakedMap; spec: GlassComponentSpec }
interface PressEntry { slotId: string; spring: OpticalSpringHandle; el: HTMLElement; timer?: ReturnType<typeof setTimeout> }

export interface ControlGlassBridgeValue {
  /** 最近一次交互取用的共享 filter id（同尺寸本体复用，非全屏唯一树） */
  lastFilterId: string;
  /** 一次解析的外观（M3 HCT 令牌派生） */
  appearance: DessertAppearance | null;
  blurPx: number;
  mode: GlassMaterial;
  isDark: boolean;
  /** 活跃成员数（调试/闸门用，非每帧） */
  activeCount: number;
  /** P2：当前引擎分流与画质档位 */
  engine: string;
  quality: string;
}

const BridgeContext = React.createContext<ControlGlassBridgeValue | null>(null);
export function useControlGlassBridge(): ControlGlassBridgeValue | null {
  return React.useContext(BridgeContext);
}

/** 委托命中的本体元素：带 CSS 自定义属性标记的内联样式 */
function findControl(el: EventTarget | null): HTMLElement | null {
  if (!(el instanceof HTMLElement)) return null;
  return el.closest(`[style*="${CONTROL_GLASS_ATTR}"]`) as HTMLElement | null;
}

export interface ControlGlassBridgeProps {
  children: React.ReactNode;
  theme?: M3ThemeTokens;
  material: GlassMaterial;
  dessert?: Partial<DessertOptions>;
}

export const ControlGlassBridge: React.FC<ControlGlassBridgeProps> = ({
  children, theme, material, dessert,
}) => {
  const scope = useLiquidGlassScope();
  const hostRef = useRef<HTMLDivElement | null>(null);
  /** 尺寸 → 共享 filterId / 位图 / 规格：同尺寸本体共用，零重复烘焙 */
  const entries = useRef(new Map<string, SizedEntry>());
  const activeEls = useRef(new Map<string, HTMLElement>());
  const pressed = useRef(new Map<string, PressEntry>());
  const silenceRef = useRef(0);
  const warpRef = useRef<ReturnType<typeof createMotionWarpBridge> | null>(null);
  const [lastFilterId, setLastFilterId] = useState('');
  const [activeCount, setActiveCount] = useState(0);
  const [quality, setQuality] = useState(CONTROL_QUALITY_FULL);
  const qualityRef = useRef(CONTROL_QUALITY_FULL);
  const markQuality = useCallback((q: string) => {
    if (qualityRef.current === q) return;
    qualityRef.current = q;
    setQuality(q);
  }, []);

  const opts = clampDessertOptions({ ...(scope.dessert ?? {}), ...(dessert ?? {}) });
  const reduced = typeof window !== 'undefined' && prefersReducedTransparency();
  const mode: GlassMaterial = reduced
    ? 'matte'
    : material === 'dessert' && !theme
      ? 'liquid'
      : material;
  const appearance = useMemo(
    () => (theme && mode !== 'matte'
      ? resolveDessertAppearance(theme, mode, 'control', opts)
      : null),
    [theme, mode, opts.sweetness, opts.thickness, opts.frost, opts.dispersion],
  );
  const blurPx = Math.max(4, Math.round(6 * (appearance?.frostScale ?? opts.frost)));

  /** P2 三模式分流决策表：Chromium 原生 url(#…)；Safari/Firefox 由 GlassSurface 副本折射 */
  const engine = supportsBackdropRefraction ? CONTROL_ENGINE_REFRACT : CONTROL_ENGINE_COPY;

  /** 按本体尺寸取共享 entry：位移图小、同尺寸命中缓存，绝不烘焙全屏位图 */
  const entryFor = useCallback((el: HTMLElement): SizedEntry | null => {
    const w = Math.max(2, Math.round(el.offsetWidth));
    const h = Math.max(2, Math.round(el.offsetHeight));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const key = `${w}x${h}@${dpr}`;
    const hit = entries.current.get(key);
    if (hit) return hit;
    const spec: GlassComponentSpec = {
      name: 'ControlGlassBridge', tier: 'control', ...GLASS_TIERS.control,
      appearanceKey: appearance?.cacheKey,
      refractionScale: appearance?.refractionScale ?? opts.thickness,
      frostScale: appearance?.frostScale ?? opts.frost,
    };
    const map = bakeDisplacementMap(w, h, dpr, spec);
    const id = ensureGlassFilter(spec, map);
    if (!id) return null;
    const entry = { id, map, spec };
    entries.current.set(key, entry);
    return entry;
  }, [appearance?.cacheKey, opts.thickness, opts.frost]);

  /** 命令式直接写 backdrop-filter 属性：避免 CSS 变量继承让父级激活时
   *  后代本体被动折射（cap 才能严格等于实际滤镜执行数）。清除后回落到
   *  glassControlStyles 内联的 var(..., 静止小 blur) 基线。 */
  const setLens = useCallback((el: HTMLElement, id: string) => {
    const v = `blur(${blurPx}px) saturate(1.28) url(#${id})`;
    el.style.setProperty('backdrop-filter', v);
    el.style.setProperty('-webkit-backdrop-filter', v);
  }, [blurPx]);
  const clearLens = useCallback((el: HTMLElement) => {
    el.style.removeProperty('backdrop-filter');
    el.style.removeProperty('-webkit-backdrop-filter');
  }, []);

  const activate = useCallback((el: HTMLElement | null) => {
    if (!el || mode === 'matte' || prefersReducedTransparency()) return;
    const token = `cb-${el.dataset.md3eControlToken || (el.dataset.md3eControlToken = String(++tokenSeq))}`;
    if (activeEls.current.has(token)) return;
    // P2 预算 / 静默期 / 降档：超预算或 80ms 内高频切换一律 frosted（纯色+inset+小 blur），不抛错
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const throttled = now - silenceRef.current < CONTROL_SILENCE_MS;
    if (activeControlLenses.size >= CONTROL_LENS_CAP || throttled || !supportsBackdropRefraction) {
      markQuality(CONTROL_QUALITY_FROSTED);
      return;
    }
    const entry = entryFor(el);
    if (!entry) return;
    silenceRef.current = now;
    activeControlLenses.add(token);
    setLens(el, entry.id);
    activeEls.current.set(token, el);
    setLastFilterId(entry.id);
    setActiveCount(activeControlLenses.size);
    markQuality(CONTROL_QUALITY_FULL);
  }, [mode, entryFor, setLens, markQuality]);

  const deactivate = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const token = el.dataset.md3eControlToken;
    if (!token) return;
    const key = `cb-${token}`;
    if (!activeEls.current.has(key)) return;
    clearLens(el);
    activeEls.current.delete(key);
    activeControlLenses.delete(key);
    setActiveCount(activeControlLenses.size);
    if (activeControlLenses.size === 0) markQuality(CONTROL_QUALITY_FULL);
  }, []);

  /** P2 按压弹性：借独立弹簧槽位，避免同尺寸共享树 scale 串味 */
  const press = useCallback((el: HTMLElement | null) => {
    if (!el || mode === 'matte' || prefersReducedTransparency()) return;
    const token = `cb-${el.dataset.md3eControlToken || (el.dataset.md3eControlToken = String(++tokenSeq))}`;
    if (pressed.current.has(token) || !supportsBackdropRefraction) return;
    const entry = entryFor(el);
    if (!entry) return;
    const slotId = acquireSpringSlot(entry.spec, entry.map);
    if (!slotId) return;                          // 槽位池满 → 安全降级，不抛错
    setLens(el, slotId);
    setLastFilterId(slotId);
    const spring = createOpticalSpring(slotId, entry.spec.refraction * (entry.spec.refractionScale ?? 1));
    if (!prefersReducedMotion()) spring.press(); // +28% 脉冲；reduced-motion 跳过
    pressed.current.set(token, { slotId, spring, el });
  }, [mode, entryFor, setLens]);

  const releasePress = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const token = el.dataset.md3eControlToken;
    if (!token) return;
    const key = `cb-${token}`;
    const p = pressed.current.get(key);
    if (!p) return;
    pressed.current.delete(key);
    if (p.timer) clearTimeout(p.timer);
    const finish = () => {
      p.spring.stop();
      releaseSpringSlot(p.slotId);
      clearLens(el);
      // 松手后回到静止小 blur（不强行续折射），与 P1 静止零 url 契约一致
    };
    p.spring.release(finish);
    p.timer = setTimeout(finish, 720);           // 与 GlassSurface 同规格兜底
  }, [clearLens]);

  /** P2 速度形变：只写 --md3e-warp-* 变量，不写 filter scale（不与弹簧脉冲抢写） */
  const warp = useCallback((el: HTMLElement | null, x: number, y: number, t: number) => {
    if (!el || mode === 'matte' || prefersReducedMotion()) return;
    if (!warpRef.current) warpRef.current = createMotionWarpBridge();
    warpRef.current.sample(el, x, y, t);
  }, [mode]);
  const settleWarp = useCallback((el: HTMLElement | null) => {
    if (el) warpRef.current?.settle(el);
  }, []);

  /** 视口裁剪：离屏成员归还名额，避免滚屏时 lens 泄漏 */
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) {
          const el = e.target as HTMLElement;
          deactivate(el);
          releasePress(el);
          settleWarp(el);
        }
      }
    }, { rootMargin: '120px' });
    const mo = new MutationObserver(() => {
      const nodes: Element[] = hostRef.current
        ? Array.from(hostRef.current.querySelectorAll(`[style*="${CONTROL_GLASS_ATTR}"]`))
        : [];
      for (const el of nodes) io.observe(el);
    });
    if (hostRef.current) mo.observe(hostRef.current, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, [deactivate, releasePress, settleWarp]);

  /** 卸载：清空变量、归还名额与槽位、释放按尺寸共享的 filter 引用 */
  useEffect(() => () => {
    for (const el of activeEls.current.values()) clearLens(el);
    for (const t of [...activeEls.current.keys()]) activeControlLenses.delete(t);
    activeEls.current.clear();
    for (const p of pressed.current.values()) {
      if (p.timer) clearTimeout(p.timer);
      p.spring.stop();
      releaseSpringSlot(p.slotId);
      clearLens(p.el);
    }
    pressed.current.clear();
    warpRef.current?.destroy();
    warpRef.current = null;
    for (const e of entries.current.values()) releaseGlassFilter(e.id);
    entries.current.clear();
  }, []);

  const value = useMemo<ControlGlassBridgeValue>(() => ({
    lastFilterId, appearance, blurPx, mode,
    isDark: theme?.isDark ?? false, activeCount, engine, quality,
  }), [lastFilterId, appearance, blurPx, mode, theme?.isDark, activeCount, engine, quality]);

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
        data-md3e-control-glass-spring={pressed.current.size}
        style={{ position: 'relative', isolation: 'isolate' }}
        onPointerOverCapture={(e) => activate(findControl(e.target))}
        onPointerOutCapture={(e) => {
          const el = findControl(e.target);
          if (el && !el.contains(e.relatedTarget as Node | null)) deactivate(el);
        }}
        onPointerDownCapture={(e) => { const el = findControl(e.target); activate(el); press(el);
          warp(el, e.clientX, e.clientY, e.timeStamp); }}
        onPointerMoveCapture={(e) => { if (e.buttons) warp(findControl(e.target), e.clientX, e.clientY, e.timeStamp); }}
        onPointerUpCapture={(e) => { const el = findControl(e.target); releasePress(el); deactivate(el); settleWarp(el); }}
        onPointerCancelCapture={(e) => { const el = findControl(e.target); releasePress(el); deactivate(el); settleWarp(el); }}
        onFocusCapture={(e) => activate(findControl(e.target))}
        onBlurCapture={(e) => deactivate(findControl(e.target))}
      >
        {/* 静止态不渲染任何全屏滤镜层：96 个本体的小面积 blur 由样式本身提供，
            边缘折射由 inset 糖霜高光边与 GlassSurface 静态烘焙高光位图提供。 */}
        <div style={{ position: 'relative', zIndex: 1 }}>{children}</div>
      </div>
    </BridgeContext.Provider>
  );
};

let tokenSeq = 0;
