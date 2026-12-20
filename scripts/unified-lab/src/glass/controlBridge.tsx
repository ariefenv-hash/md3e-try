"use client";
/**
 * controlBridge —— 组件本体接通「共享折射场」的控制桥（P1）
 * ============================================================================
 * 【为什么需要】glassControlStyles 之前给每个本体各叠一层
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
 * 【三态观感】
 *  静止：本体半透明糖色 + 小面积 blur + inset 糖霜高光边（HCT 派生），
 *        边缘折射质感由 GlassSurface 既有静态烘焙高光位图提供，零 url(#) 活跃。
 *  交互：委托把该本体的 blur 升级为 `blur + url(#小位图)`，模糊与边缘折射
 *        在同一滤镜串里一次完成，最多 3 个；命令式只写 CSS 变量，不 setState。
 *
 * 【色源纪律】糖色只读 resolveDessertAppearance(theme, …) → M3ThemeTokens /
 * HCT 10 变体；零 CSS 渐变、零硬编码糖果色 HEX；高光只用 box-shadow: inset。
 * 与 drop-in/glass/controlBridge.ts 为「契约唯一、两侧同构」的对称薄层，
 * 由 scripts/verify-fusion.mjs 静态断言契约一致。
 *
 * 【D 层诚实标注】D 层 Web 光学材质增强，不是 AOSP 17 真值，
 * 也不使用 iOS 私有 API；cap = 3 与档位几何属 C 层实现假设。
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
  bakeDisplacementMap,
  ensureGlassFilter,
  GLASS_TIERS,
  prefersReducedMotion,
  prefersReducedTransparency,
  releaseGlassFilter,
  setGlassPerfPolicy,
  type GlassComponentSpec,
} from './liquidGlassKernel';
import { useLiquidGlassScope } from './LiquidGlassScope';

/** 与 drop-in/glass/controlBridge.ts 共用的唯一契约（由 verify-fusion 断言一致） */
export const CONTROL_GLASS_ATTR = '--md3e-control-glass';
export const CONTROL_GLASS_ACTIVE_VAR = '--md3e-control-glass-active';
export const CONTROL_LENS_CAP = 3;
export const CONTROL_FIELD_ATTR = 'data-md3e-control-glass-field';

// 模块求值期即收敛 GlassSurface 的静止活跃透镜预算（早于任何子 effect 的 acquireLens），
// 避免原包 refraction='always' 在首屏抢占全部名额；桥另用独立 cap 3，两层预算清晰。
setGlassPerfPolicy({ activeLensCap: CONTROL_LENS_CAP });

/** 本体的独立活跃透镜预算：不与 GlassSurface 共用名额，静态 cap 3 */
const activeControlLenses = new Set<string>();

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
  /** 尺寸 → filterId：同尺寸本体共享同一张位移图与同一棵 filter 树 */
  const filterIds = useRef(new Map<string, string>());
  const activeEls = useRef(new Map<string, HTMLElement>());
  const [lastFilterId, setLastFilterId] = useState('');
  const [activeCount, setActiveCount] = useState(0);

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

  /** 按本体尺寸取共享 filterId：位移图小、同尺寸命中缓存，绝不烘焙全屏位图 */
  const filterIdFor = useCallback((el: HTMLElement): string => {
    const w = Math.max(2, Math.round(el.offsetWidth));
    const h = Math.max(2, Math.round(el.offsetHeight));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const key = `${w}x${h}@${dpr}`;
    const hit = filterIds.current.get(key);
    if (hit) return hit;
    const spec: GlassComponentSpec = {
      name: 'ControlGlassBridge', tier: 'control', ...GLASS_TIERS.control,
      appearanceKey: appearance?.cacheKey,
      refractionScale: appearance?.refractionScale ?? opts.thickness,
      frostScale: appearance?.frostScale ?? opts.frost,
    };
    const map = bakeDisplacementMap(w, h, dpr, spec);
    const id = ensureGlassFilter(spec, map);
    if (id) filterIds.current.set(key, id);
    return id;
  }, [appearance?.cacheKey, opts.thickness, opts.frost]);

  const activate = useCallback((el: HTMLElement | null) => {
    if (!el || mode === 'matte' || prefersReducedTransparency()) return;
    const token = `cb-${el.dataset.md3eControlToken || (el.dataset.md3eControlToken = String(++tokenSeq))}`;
    if (activeEls.current.has(token)) return;
    if (activeControlLenses.size >= CONTROL_LENS_CAP) return;   // 独立上限 3，超出安全降级
    const id = filterIdFor(el);
    if (!id) return;
    activeControlLenses.add(token);
    el.style.setProperty(
      CONTROL_GLASS_ACTIVE_VAR,
      `blur(${blurPx}px) saturate(1.28) url(#${id})`,
    );
    activeEls.current.set(token, el);
    setLastFilterId(id);
    setActiveCount(activeControlLenses.size);
  }, [mode, blurPx, filterIdFor]);

  const deactivate = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const token = el.dataset.md3eControlToken;
    if (!token) return;
    const key = `cb-${token}`;
    if (!activeEls.current.has(key)) return;
    el.style.removeProperty(CONTROL_GLASS_ACTIVE_VAR);
    activeEls.current.delete(key);
    activeControlLenses.delete(key);
    setActiveCount(activeControlLenses.size);
  }, []);

  /** 视口裁剪：离屏成员归还名额，避免滚屏时 lens 泄漏 */
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) deactivate(e.target as HTMLElement);
      }
    }, { rootMargin: '120px' });
    const mo = new MutationObserver(() => {
      for (const el of hostRef.current?.querySelectorAll(`[style*="${CONTROL_GLASS_ATTR}"]`) ?? []) {
        io.observe(el);
      }
    });
    if (hostRef.current) mo.observe(hostRef.current, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, [deactivate]);

  /** 卸载：清空变量、归还名额、释放按尺寸共享的 filter 引用 */
  useEffect(() => () => {
    for (const el of activeEls.current.values()) el.style.removeProperty(CONTROL_GLASS_ACTIVE_VAR);
    for (const t of [...activeEls.current.keys()]) activeControlLenses.delete(t);
    activeEls.current.clear();
    for (const id of filterIds.current.values()) releaseGlassFilter(id);
    filterIds.current.clear();
  }, []);

  const value = useMemo<ControlGlassBridgeValue>(() => ({
    lastFilterId, appearance, blurPx, mode,
    isDark: theme?.isDark ?? false, activeCount,
  }), [lastFilterId, appearance, blurPx, mode, theme?.isDark, activeCount]);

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
        style={{ position: 'relative', isolation: 'isolate' }}
        onPointerOverCapture={(e) => activate(findControl(e.target))}
        onPointerOutCapture={(e) => {
          const el = findControl(e.target);
          if (el && !el.contains(e.relatedTarget as Node | null)) deactivate(el);
        }}
        onPointerDownCapture={(e) => activate(findControl(e.target))}
        onPointerUpCapture={(e) => deactivate(findControl(e.target))}
        onPointerCancelCapture={(e) => deactivate(findControl(e.target))}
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
