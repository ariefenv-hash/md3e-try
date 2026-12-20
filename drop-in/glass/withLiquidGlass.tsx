"use client";
/**
 * withLiquidGlass —— 给任意 drop-in 组件套一层液态/甜品玻璃（不改组件本体）
 * ============================================================================
 * 设计取舍：实验田第 33 轮纪律是「每组件一条权威实现线」。玻璃属于**外层材质**，
 * 因此用 HOC 并列包装，而不是把 26 个组件文件各改一遍造成第二份实现。
 * 原组件 props / 真源取值 / 动画全部原样透传。
 *
 * 【Step 2 三态材质】matte（等同 glassOff，AOSP 17 原貌对照）/ liquid（Step 1
 * 中性液态玻璃，向后兼容）/ dessert（D 层 Web 光学材质增强：糖浆染色体 +
 * 同色系糖霜 inset 高光边）。支持单实例 glassMaterial 与 LiquidGlassScope 作用域级继承。
 * 甜品全部色相只读派生自 M3ThemeTokens，无 theme 时诚实回落 liquid，不造色。
 *
 * 【性能（严禁降采样）】
 *   · 位移图按 ResizeObserver 读到的真实 CSS 尺寸 × devicePixelRatio 全分辨率烘焙；
 *   · 同尺寸同档位同口味共享一张图与一个 filter id（文档级注册表 + LRU 缓存）；
 *   · 静止态 zero backdrop-filter，只有烘焙高光变量，且无 rAF 空转；
 *   · 仅 pointerenter / focusin / pointerdown 时 acquireLens 进入折射态，
 *     且全局 activeLensCap 限流，超出配额回落到静止外观（视觉不塌陷）；
 *   · IntersectionObserver 在离屏时释放 filter 引用（不缩小位图）；
 *   · 状态只在「静止 ↔ 折射」切换时 setState，弹簧循环绝不 setState。
 * 【Step 3 槽位池】按压时从固定上限 3 的独立 <filter> 槽位池借 1 个，重绑共享
 *   缓存位图（零重复烘焙）后只改该槽位 scale；回弹归还，池满安全降级静态树。
 * 【几何零偏移】包装层无 border / padding / margin；糖霜边一律 box-shadow: inset。
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { M3ThemeTokens } from '../aosp/dynamicColor';
import {
  clampDessertOptions,
  resolveDessertAppearance,
  type DessertOptions,
  type GlassMaterial,
} from './dessertTheme';
import { useLiquidGlassScope } from './LiquidGlassScope';
import {
  acquireLens,
  acquireSpringSlot,
  bakeDisplacementMap,
  ensureGlassFilter,
  getGlassPerfPolicy,
  glassSurfaceStyle,
  prefersReducedMotion,
  prefersReducedTransparency,
  releaseGlassFilter,
  releaseSpringSlot,
  releaseLens,
  schedulePrewarm,
  type GlassComponentSpec,
  type GlassSurfaceLook,
} from './liquidGlassKernel';
import { createOpticalSpring, type OpticalSpringHandle } from './opticsSpring';
import { useGlassFieldActions, useGlassFieldState } from './GlassFieldScope';
import { createMotionWarp, type MotionWarpHandle } from './motionWarp';

export interface GlassifiedProps {
  /** 显式关闭该实例的玻璃（等同 matte，用于 A/B 对照或性能兜底） */
  glassOff?: boolean;
  /** 覆盖档位几何（不影响其他实例） */
  glassSpec?: Partial<GlassComponentSpec>;
  /** 单实例三态材质，未给则继承 LiquidGlassScope */
  glassMaterial?: GlassMaterial;
  /** 单实例只读主题令牌（甜品色相来源），未给则继承作用域 */
  glassTheme?: M3ThemeTokens;
  /** 单实例甜度/厚度/霜度覆盖 */
  glassDessert?: Partial<DessertOptions>;
}

let tokenSeq = 0;

export function withLiquidGlass<P extends object>(
  Component: React.ComponentType<P>,
  baseSpec: GlassComponentSpec,
): React.FC<P & GlassifiedProps> {
  const displayName = Component.displayName || Component.name || baseSpec.name;
  const Wrapped: React.FC<P & GlassifiedProps> = (props) => {
    const { glassOff, glassSpec, glassMaterial, glassTheme, glassDessert, ...rest } = props as P & GlassifiedProps;
    const scope = useLiquidGlassScope();
    // T0：容器级单一共享位移场。处于 GlassFieldScope 内时，成员不再各自建树，
    // 只读容器下发的唯一 filterId / 位图；拖拽期间冻结合并场、只做速度形变。
    const fieldActions = useGlassFieldActions();
    const fieldState = useGlassFieldState();
    const theme = glassTheme ?? scope.theme;
    const opts = { ...(scope.dessert ?? {}), ...(glassDessert ?? {}) } as Partial<DessertOptions>;
    const clamped = clampDessertOptions(opts);

    // 无障碍：prefers-reduced-transparency 自动退化为 matte（等同 glassOff）
    const reducedTransparency = typeof window !== 'undefined' && prefersReducedTransparency();
    let mode: GlassMaterial = glassOff || reducedTransparency ? 'matte' : (glassMaterial ?? scope.material ?? 'liquid');
    // 甜品模式缺主题令牌时诚实回落到中性液态玻璃，绝不硬编码糖果色
    if (mode === 'dessert' && !theme) mode = 'liquid';

    const inField = Boolean(fieldState && mode !== 'matte');
    const appearance = resolveDessertAppearance(theme, mode, baseSpec.tier, clamped);
    const spec: GlassComponentSpec = {
      ...baseSpec,
      ...glassSpec,
      appearanceKey: appearance?.cacheKey,
      refractionScale: appearance?.refractionScale,
      frostScale: appearance?.frostScale,
    };
    const look: GlassSurfaceLook = {
      mode,
      syrup: appearance?.syrup,
      rimShadow: appearance?.rimShadow,
      frost: appearance?.frostScale,
    };

    const hostRef = useRef<HTMLDivElement | null>(null);
    const tokenRef = useRef(`lens-${++tokenSeq}`);
    const filterRef = useRef('');
    const springRef = useRef<OpticalSpringHandle | null>(null);
    const mapRef = useRef<ReturnType<typeof bakeDisplacementMap> | null>(null);
    const slotIdRef = useRef('');
    const visibleRef = useRef(true);
    const [active, setActive] = useState(false);
    const [ready, setReady] = useState(false);
    const [slotId, setSlotId] = useState('');
    const layerRef = useRef<HTMLDivElement | null>(null);
    const warpRef = useRef<MotionWarpHandle | null>(null);

    // ① 尺寸测量 → 全分辨率烘焙 → 共享 filter（idle 预烘焙，不占交互关键路径）
    useEffect(() => {
      if (mode === 'matte') return;              // 零滤镜零染色，原貌对照
      if (inField) return;                       // 容器内由容器场统一供图
      const host = hostRef.current;
      if (!host) return;
      let cancelled = false;
      const build = () => {
        if (cancelled) return;
        const rect = host.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2) return;
        const dpr = window.devicePixelRatio || 1;
        // 关键：dpr 原样传入（含 3× 移动设备），不做任何 0.5 / 0.75 降采样
        const map = bakeDisplacementMap(rect.width, rect.height, dpr, spec);
        mapRef.current = map;                  // 槽位重绑用同一份共享缓存位图
        const id = ensureGlassFilter(spec, map);
        if (filterRef.current === id) {
          releaseGlassFilter(id);       // 抵消本次重复注册，保持单实例仅 1 个 ref
        } else {
          if (filterRef.current) releaseGlassFilter(filterRef.current);
          filterRef.current = id;
        }
        springRef.current = createOpticalSpring(id, spec.refraction * (spec.refractionScale ?? 1));
        setReady(true);
      };
      schedulePrewarm(build);
      const ro = new ResizeObserver(() => { if (!cancelled) schedulePrewarm(build); });
      ro.observe(host);
      return () => {
        cancelled = true;
        ro.disconnect();
        springRef.current?.stop();
        springRef.current = null;
        if (slotIdRef.current) { releaseSpringSlot(slotIdRef.current); slotIdRef.current = ''; }
        if (!inField && filterRef.current) { releaseGlassFilter(filterRef.current); filterRef.current = ''; }
        releaseLens(tokenRef.current);
        setReady(false);
      };
    }, [mode, inField, spec.appearanceKey, spec.bezel, spec.refraction, spec.frost, spec.specular,
        spec.radius, spec.refractionScale, spec.frostScale]);

    // ①-b 容器级共享场：注册成员 + 只读容器下发的唯一 filterId / 位图（非每帧）
    useEffect(() => {
      if (!inField) return;
      const host = hostRef.current;
      const layer = layerRef.current;
      if (!host) return;
      warpRef.current = createMotionWarp(layer);
      fieldActions.registerMember(tokenRef.current, host);
      return () => {
        fieldActions.unregisterMember(tokenRef.current);
        warpRef.current?.stop();
        warpRef.current = null;
        springRef.current?.stop();
        springRef.current = null;
        if (slotIdRef.current) { releaseSpringSlot(slotIdRef.current); slotIdRef.current = ''; }
        releaseLens(tokenRef.current);   // 容器树为容器独占引用，成员不释放
        setReady(false);
      };
    }, [inField, fieldActions]);

    useEffect(() => {
      if (!inField || !fieldState?.filterId || !fieldState.map) return;
      filterRef.current = fieldState.filterId;
      mapRef.current = fieldState.map;
      springRef.current = createOpticalSpring(filterRef.current,
        spec.refraction * (spec.refractionScale ?? 1));
      setReady(true);
    }, [inField, fieldState?.filterId, fieldState?.map?.url,
        spec.refraction, spec.refractionScale]);

    // ② 视口裁剪：离屏只卸引用，不缩小或重建位图
    useEffect(() => {
      if (mode === 'matte' || !getGlassPerfPolicy().viewportCulling) return;
      const host = hostRef.current;
      if (!host || typeof IntersectionObserver === 'undefined') return;
      const io = new IntersectionObserver(([e]) => {
        visibleRef.current = e.isIntersecting;
        if (!e.isIntersecting) {
          springRef.current?.stop();
          if (slotIdRef.current) { releaseSpringSlot(slotIdRef.current); slotIdRef.current = ''; }
          setSlotId('');
          releaseLens(tokenRef.current);
          setActive(false);
        }
      }, { rootMargin: '120px' });
      io.observe(host);
      return () => io.disconnect();
    }, [mode]);

    const isOnScreen = useCallback((): boolean => {
      const r = hostRef.current?.getBoundingClientRect();
      if (!r || r.width < 1 || r.height < 1) return false;
      const m = 120; // 与 IntersectionObserver rootMargin 同口径
      return r.bottom > -m && r.top < (typeof window !== 'undefined' ? window.innerHeight : 1e9) + m;
    }, []);
    const tryEnter = useCallback((): boolean => {
      // IO 负责主动释放离屏 lens；进入时用实时几何判定，避免回调时序竞态误伤
      if (mode === 'matte' || !ready || !isOnScreen() || !filterRef.current) return false;
      if (!acquireLens(tokenRef.current)) return false;
      setActive(true);                                      // 仅状态切换时 setState
      return true;
    }, [mode, ready]);
    const enter = useCallback(() => { tryEnter(); }, [tryEnter]);
    const leave = useCallback(() => {
      releaseLens(tokenRef.current);
      setActive(false);                                     // 一次性 setState，非每帧
    }, []);

    // 归还槽位并切回静态树（或随 leave() 卸载 backdrop-filter: none）
    const finishRelease = useCallback(() => {
      if (slotIdRef.current) { releaseSpringSlot(slotIdRef.current); slotIdRef.current = ''; }
      setSlotId('');
      leave();
    }, [leave]);

    const press = useCallback(() => {
      // 弹簧仅在 acquireLens 成功且非 matte 时生效；rAF 循环只写 SVG 属性
      if (!tryEnter()) return;
      if (prefersReducedMotion()) return;       // 无障碍：跳过脉冲，不借槽
      const map = mapRef.current;
      const id = map ? acquireSpringSlot(spec, map) : '';
      if (!id) return;                          // 池满：安全降级到共享静态树 hover 态
      slotIdRef.current = id;
      setSlotId(id);                            // 一次性 setState（交互切换，非每帧）
      springRef.current?.stop();
      springRef.current = createOpticalSpring(id);
      springRef.current.press();
    }, [tryEnter, spec]);

    const releaseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const release = useCallback(() => {
      warpRef.current?.settle();
      if (inField) fieldActions.syncMembers();  // 松手后重建合并场，非每帧
      const spring = springRef.current;
      if (spring && mode !== 'matte' && slotIdRef.current) {
        spring.release(finishRelease);         // settle 后归还槽位并释放 lens
        // 保底：重组件低帧率下弹簧可能迟迟不 settle，一次性兜底释放，绝不每帧 setState
        if (releaseTimer.current) clearTimeout(releaseTimer.current);
        releaseTimer.current = setTimeout(() => { spring.stop(); finishRelease(); }, 700);
      } else finishRelease();
    }, [mode, finishRelease, inField, fieldActions]);

    const style = glassSurfaceStyle(spec, slotId || filterRef.current, look);

    return (
      <div
        ref={hostRef}
        data-md3e-glass={displayName}
        data-md3e-glass-tier={spec.tier}
        data-md3e-glass-mode={mode}
        data-md3e-glass-flavor={appearance?.flavor}
        data-md3e-glass-state={active ? 'refracting' : 'resting'}
        data-md3e-glass-ready={ready ? '1' : '0'}
        data-md3e-glass-filter={slotId || filterRef.current || undefined}
        data-md3e-glass-spring-slot={slotId || undefined}
        style={style.host}
        onPointerEnter={enter}
        onPointerDown={press}
        onPointerMove={(e) => warpRef.current?.sample(e.clientX, e.clientY, e.timeStamp)}
        onFocusCapture={enter}
        onPointerLeave={release}
        onPointerUp={release}
        onPointerCancel={release}
        onBlurCapture={release}
      >
        <Component {...(rest as P)} />
        <div
          ref={layerRef}
          aria-hidden="true"
          data-md3e-glass-layer={active ? 'refracting' : 'resting'}
          style={{ ...style.layer.rest, ...(active ? style.layer.active : {}) }}
        />
      </div>
    );
  };
  Wrapped.displayName = `LiquidGlass(${displayName})`;
  return Wrapped;
}
