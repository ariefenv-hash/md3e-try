"use client";
/**
 * GlassSurface —— 液态玻璃原生容器基元
 * ============================================================================
 * 结合真实 Snell 定律曲面位移图 + 法线高光边双图（明/暗）+ M3_SPRING_EXPRESSIVE_FAST
 * 按压折射脉冲 + Safari/Firefox 副本折射兜底。
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type { M3ThemeTokens } from '../aosp/dynamicColor';
import {
  clampDessertOptions,
  resolveDessertAppearance,
  type DessertOptions,
  type GlassMaterial,
  type GlassTier,
} from './dessertTheme';
import {
  acquireLens,
  acquireSpringSlot,
  bakeDisplacementMap,
  ensureGlassFilter,
  GLASS_TIERS,
  getGlassPerfPolicy,
  glassSurfaceStyle,
  prefersReducedMotion,
  prefersReducedTransparency,
  releaseGlassFilter,
  releaseLens,
  releaseSpringSlot,
  schedulePrewarm,
  supportsBackdropRefraction,
  type BakedMap,
  type GlassComponentSpec,
  type GlassFinish,
  type GlassProfile,
  type GlassSurfaceLook,
} from './liquidGlassKernel';
import { useLiquidGlassScope } from './LiquidGlassScope';
import { createOpticalSpring, type OpticalSpringHandle } from './opticsSpring';

const NestedGlassContext = createContext(false);

/**
 * §64 Portal 边界：createPortal 把 DOM 搬到 document.body，但 React context
 * 仍沿组件树继承 —— 父级 GlassSurface 的 NestedGlassContext.Provider(true)
 * 会误让弹出层被判成「嵌套玻璃」，从而禁用 §39 的静止常驻边缘折射
 * （restingFilterId 条件 `(!isNested || restingRefraction)` 不满足），
 * 表现为「展开后是扁平的，要悬停/点击才挂 url(#)」。
 * 该 Provider 不产生 DOM，只在 portal 边界把嵌套语义重置为 DOM 实况。
 */
export function GlassPortalBoundary({ children }: { children: React.ReactNode }): React.ReactElement {
  return <NestedGlassContext.Provider value={false}>{children}</NestedGlassContext.Provider>;
}

export type RefractionSchedule = 'always' | 'interactive' | 'never';

export interface GlassSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  tier?: GlassTier;
  material?: GlassMaterial;
  theme?: M3ThemeTokens;
  dessert?: Partial<DessertOptions>;
  radius?: number;
  bezel?: number;
  refractionStrength?: number;
  frost?: number;
  dispersion?: number;
  /** 物理折射率 n_d（默认 1.50） */
  ior?: number;
  /** 非对称 Cauchy R/G/B 通道缩放倍率 */
  channelScales?: [number, number, number];
  profile?: GlassProfile;
  corner?: 'squircle' | 'round';
  finish?: GlassFinish;
  /** 'always' 允许静态预烘焙位移图；'interactive' 仅悬停/聚焦/按压折射；'never' 仅磨砂 */
  refraction?: RefractionSchedule;
  /** 点击/按压时触发 M3_SPRING_EXPRESSIVE_FAST 折射果冻脉冲 */
  springPress?: boolean;
  /** 外部强制按压状态 */
  pressed?: boolean;
  /** 内部内容容器额外 className */
  contentClassName?: string;
  /** 折射完成之后再叠加于玻璃层上的可读性半透底色（不会遮挡 backdrop-filter 采样） */
  surfaceTint?: string;
  /** §59：即便嵌在外层 GlassSurface 内也保持常驻 url(#) 折射。
      用于「指示器才是透镜」这类必须由下层内容实时折射的小胶囊。 */
  restingRefraction?: boolean;
}

let surfaceTokenSeq = 0;

export const GlassSurface = React.forwardRef<HTMLDivElement, GlassSurfaceProps>(
  function GlassSurface(
    {
      tier = 'card',
      material: ownMaterial,
      theme: ownTheme,
      dessert: ownDessert,
      radius: ownRadius,
      bezel: ownBezel,
      refractionStrength,
      frost: ownFrost,
      dispersion: ownDispersion,
      ior: ownIor,
      channelScales: ownChannelScales,
      profile: ownProfile,
      corner: ownCorner = 'squircle',
      finish: ownFinish = 'classic',
      refraction = 'always',
      springPress = true,
      pressed: externalPressed,
      className = '',
      contentClassName = '',
      surfaceTint,
      restingRefraction = false,
      style,
      children,
      onPointerEnter,
      onPointerDown,
      onPointerLeave,
      onPointerUp,
      onPointerCancel,
      onFocusCapture,
      onBlurCapture,
      ...rest
    },
    forwardedRef,
  ) {
    const scope = useLiquidGlassScope();
    const isNested = useContext(NestedGlassContext);
    const theme = ownTheme ?? scope.theme;
    const opts = clampDessertOptions({ ...(scope.dessert ?? {}), ...(ownDessert ?? {}) });

    const reducedTransparency = typeof window !== 'undefined' && prefersReducedTransparency();
    let mode: GlassMaterial = reducedTransparency
      ? 'matte'
      : ownMaterial ?? scope.material ?? 'dessert';
    if (mode === 'dessert' && !theme) mode = 'liquid';

    const baseTier = GLASS_TIERS[tier];
    const appearance = resolveDessertAppearance(theme, mode, tier, opts);

    const spec: GlassComponentSpec = {
      name: 'GlassSurface',
      tier,
      bezel: ownBezel ?? baseTier.bezel,
      refraction: refractionStrength ?? baseTier.refraction,
      frost: ownFrost ?? baseTier.frost,
      radius: ownRadius ?? baseTier.radius,
      profile: ownProfile ?? baseTier.profile ?? 'squircle',
      corner: ownCorner,
      finish: ownFinish,
      dispersion:
        ownDispersion !== undefined
          ? ownDispersion
          : mode === 'matte'
            ? 0
            : appearance?.dispersion ?? opts.dispersion ?? baseTier.dispersion ?? 0,
      appearanceKey: appearance?.cacheKey,
      refractionScale: appearance?.refractionScale ?? opts.thickness,
      frostScale: appearance?.frostScale ?? opts.frost,
      ior: ownIor,
      channelScales: ownChannelScales,
    };

    const look: GlassSurfaceLook = {
      mode,
      syrup: appearance?.syrup,
      frost: appearance?.frostScale ?? opts.frost,
    };

    const hostRef = useRef<HTMLDivElement | null>(null);
    React.useImperativeHandle(forwardedRef, () => hostRef.current as HTMLDivElement, []);

    const tokenRef = useRef(`gs-${++surfaceTokenSeq}`);
    const filterRef = useRef('');
    const mapRef = useRef<BakedMap | null>(null);
    const springRef = useRef<OpticalSpringHandle | null>(null);
    const slotIdRef = useRef('');
    const releaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [ready, setReady] = useState(false);
    const [active, setActive] = useState(false);
    /** §39：常驻折射只在视口内挂，离屏自动释放，守住静止态性能预算 */
    const [inViewport, setInViewport] = useState(true);
    const [slotId, setSlotId] = useState('');
    const [bakedMap, setBakedMap] = useState<BakedMap | null>(null);
    const [copyBox, setCopyBox] = useState<{ x: number; y: number; w: number; h: number } | null>(
      null,
    );

    const canCopyRefract =
      !supportsBackdropRefraction &&
      !isNested &&
      Boolean(scope.backdropNode) &&
      Boolean(scope.backdropRef.current);

    useEffect(() => {
      if (mode === 'matte' || refraction === 'never') {
        setReady(false);
        return;
      }
      const host = hostRef.current;
      if (!host) return;
      let cancelled = false;

      const build = () => {
        if (cancelled) return;
        const w = host.offsetWidth;
        const h = host.offsetHeight;
        if (w < 4 || h < 4) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const map = bakeDisplacementMap(w, h, dpr, spec);
        mapRef.current = map;
        setBakedMap(map);

        const id = ensureGlassFilter(spec, map);
        if (filterRef.current === id) {
          releaseGlassFilter(id);
        } else {
          if (filterRef.current) releaseGlassFilter(filterRef.current);
          filterRef.current = id;
        }
        springRef.current = createOpticalSpring(
          id,
          spec.refraction * (spec.refractionScale ?? 1),
        );
        setReady(true);
        // §39：always 预烘焙位移图后，静止态即挂真实 url(#) 常驻边缘折射，
        // 但共用同一 filterId、不新增 filter def、不占 acquireLens 交互名额，
        // 且由 IntersectionObserver 做视口裁剪（离屏释放）。
        // pointer enter / down 仍负责更强的弹簧脉冲折射（受 activeLensCap=3 约束）。
      };

      // 预热首帧（只烘焙位移图，不激活静止滤镜）
      if (refraction === 'always') build();
      else schedulePrewarm(build);

      const ro = new ResizeObserver(() => {
        if (!cancelled) build();
      });
      ro.observe(host);

      return () => {
        cancelled = true;
        ro.disconnect();
        if (releaseTimerRef.current) clearTimeout(releaseTimerRef.current);
        springRef.current?.stop();
        springRef.current = null;
        if (slotIdRef.current) {
          releaseSpringSlot(slotIdRef.current);
          slotIdRef.current = '';
        }
        if (filterRef.current) {
          releaseGlassFilter(filterRef.current);
          filterRef.current = '';
        }
        releaseLens(tokenRef.current);
        setReady(false);
      };
    }, [
      mode,
      refraction,
      spec.bezel,
      spec.refraction,
      spec.refractionScale,
      spec.radius,
      spec.profile,
      spec.corner,
      spec.finish,
      spec.dispersion,
      spec.ior,
      spec.channelScales ? spec.channelScales.join(',') : '',
      spec.appearanceKey,
    ]);

    // 视口裁剪：离屏释放配额，进入视口对 always 面板自动激活
    useEffect(() => {
      if (mode === 'matte' || refraction === 'never' || !getGlassPerfPolicy().viewportCulling) {
        return;
      }
      const host = hostRef.current;
      if (!host || typeof IntersectionObserver === 'undefined') return;
      const io = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            // §39：重入视口恢复常驻折射（仍不占交互名额）
            setInViewport(true);
          } else {
            setInViewport(false);
            springRef.current?.stop();
            if (slotIdRef.current) {
              releaseSpringSlot(slotIdRef.current);
              slotIdRef.current = '';
              setSlotId('');
            }
            releaseLens(tokenRef.current);
            setActive(false);
          }
        },
        { rootMargin: '120px' },
      );
      io.observe(host);
      return () => io.disconnect();
    }, [mode, refraction, ready]);

    // Safari/Firefox 副本折射定位同步
    useLayoutEffect(() => {
      if (!canCopyRefract || mode === 'matte' || refraction === 'never') {
        setCopyBox(null);
        return;
      }
      const el = hostRef.current;
      const box = scope.backdropRef.current;
      if (!el || !box || !box.contains(el)) return;

      const measure = () => {
        const er = el.getBoundingClientRect();
        const br = box.getBoundingClientRect();
        setCopyBox({
          x: Math.round(er.left - br.left),
          y: Math.round(er.top - br.top),
          w: Math.round(br.width),
          h: Math.round(br.height),
        });
      };
      measure();
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      ro.observe(box);
      window.addEventListener('scroll', measure, { capture: true, passive: true });
      return () => {
        ro.disconnect();
        window.removeEventListener('scroll', measure, { capture: true });
      };
    }, [canCopyRefract, mode, refraction, scope.revision, scope.backdropRef]);

    const enter = useCallback(() => {
      if (mode === 'matte' || refraction === 'never' || !ready || !filterRef.current) return;
      if (acquireLens(tokenRef.current)) {
        setActive(true);
      }
    }, [mode, refraction, ready]);

    const finishRelease = useCallback(() => {
      if (slotIdRef.current) {
        releaseSpringSlot(slotIdRef.current);
        slotIdRef.current = '';
      }
      setSlotId('');
      releaseLens(tokenRef.current);
      setActive(false);
    }, []);

    const triggerPress = useCallback(() => {
      if (mode === 'matte' || refraction === 'never' || !ready) return;
      if (!acquireLens(tokenRef.current)) return;
      setActive(true);
      if (!springPress || prefersReducedMotion()) return;
      const map = mapRef.current;
      const id = map ? acquireSpringSlot(spec, map) : '';
      if (!id) return;
      slotIdRef.current = id;
      setSlotId(id);
      springRef.current?.stop();
      const cap = Math.max(
        4,
        Math.min(hostRef.current?.offsetWidth ?? 999, hostRef.current?.offsetHeight ?? 999) / 2,
      );
      springRef.current = createOpticalSpring(id, undefined, { [id]: cap });
      springRef.current.press();
    }, [mode, refraction, ready, springPress, spec]);

    const triggerRelease = useCallback(() => {
      const spring = springRef.current;
      if (spring && mode !== 'matte' && slotIdRef.current) {
        spring.release(finishRelease);
        if (releaseTimerRef.current) clearTimeout(releaseTimerRef.current);
        releaseTimerRef.current = setTimeout(() => {
          spring.stop();
          finishRelease();
        }, 720);
      } else {
        finishRelease();
      }
    }, [mode, finishRelease]);

    useEffect(() => {
      if (externalPressed === undefined) return;
      if (externalPressed) triggerPress();
      else triggerRelease();
    }, [externalPressed, triggerPress, triggerRelease]);

    const currentFilterId = slotId || filterRef.current;
    const isRefracting = mode !== 'matte' && refraction !== 'never' && active && Boolean(currentFilterId);
    /** §39：仅光学舞台 always 面在静止态常驻真实 url(#) 边缘折射 */
    const restingFilterId =
      refraction === 'always' && ready && inViewport && !isRefracting
        && (!isNested || restingRefraction)
        ? filterRef.current
        : '';
    const surfaceStyle = glassSurfaceStyle(
      spec,
      currentFilterId,
      look,
      bakedMap?.effectiveRadius ?? spec.radius,
      restingFilterId,
    );

    const blurPx = (spec.frost * 5 * (look.frost ?? 1)).toFixed(2);
    const isContentOnly = mode === 'matte' || refraction === 'never';

    return (
      <div
        ref={hostRef}
        data-md3e-glass="GlassSurface"
        data-md3e-glass-tier={tier}
        data-md3e-glass-mode={mode}
        data-md3e-glass-state={isContentOnly ? 'content' : isRefracting ? 'refracting' : 'resting'}
        data-md3e-glass-filter={currentFilterId || undefined}
        className={`overflow-hidden ${className}`}
        style={{
          ...surfaceStyle.host,
          ...(isContentOnly && theme
            ? {
                backgroundColor:
                  mode === 'matte'
                    ? tier === 'card' || tier === 'control'
                      ? theme.surfaceContainerLow
                      : theme.surfaceContainer
                    : tier === 'card' || tier === 'control'
                      ? `${theme.surfaceContainerLow}e8`
                      : `${theme.surfaceContainer}ee`,
                border: `1px solid ${theme.outlineVariant}`,
              }
            : {}),
          ...style,
        }}
        onPointerEnter={(e) => {
          enter();
          onPointerEnter?.(e);
        }}
        onPointerDown={(e) => {
          triggerPress();
          onPointerDown?.(e);
        }}
        onPointerUp={(e) => {
          triggerRelease();
          onPointerUp?.(e);
        }}
        onPointerLeave={(e) => {
          triggerRelease();
          onPointerLeave?.(e);
        }}
        onPointerCancel={(e) => {
          triggerRelease();
          onPointerCancel?.(e);
        }}
        onFocusCapture={(e) => {
          enter();
          onFocusCapture?.(e);
        }}
        onBlurCapture={(e) => {
          triggerRelease();
          onBlurCapture?.(e);
        }}
        {...rest}
      >
        {/* Safari / Firefox 跨引擎副本折射层 */}
        {canCopyRefract && isRefracting && copyBox && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
            style={{ borderRadius: 'inherit', zIndex: 0 }}
          >
            <div
              style={{
                position: 'absolute',
                inset: 0,
                filter: `url(#${currentFilterId})`,
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  inset: `-${Number(blurPx) * 2}px`,
                  filter: `blur(${blurPx}px) saturate(1.28)`,
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    left: -copyBox.x + Number(blurPx) * 2,
                    top: -copyBox.y + Number(blurPx) * 2,
                    width: copyBox.w,
                    height: copyBox.h,
                  }}
                >
                  {scope.backdropNode}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 玻璃折射 + 糖浆着色层（仅浮动控件与光学舞台，内容卡不叠加模糊避免层叠失焦） */}
        {mode !== 'matte' && refraction !== 'never' && (
          <div
            aria-hidden="true"
            data-md3e-glass-layer={isRefracting ? 'refracting' : 'resting'}
            data-md3e-glass-resting-refraction={restingFilterId ? '1' : undefined}
            style={{
              ...surfaceStyle.layer.rest,
              ...(surfaceTint && mode === 'liquid' ? { backgroundColor: surfaceTint } : {}),
              ...(isRefracting ? surfaceStyle.layer.active : {}),
              zIndex: 1,
            }}
          />
        )}

        <NestedGlassContext.Provider value={true}>
          <div className={`relative z-3 ${contentClassName}`}>{children}</div>
        </NestedGlassContext.Provider>
      </div>
    );
  },
);
