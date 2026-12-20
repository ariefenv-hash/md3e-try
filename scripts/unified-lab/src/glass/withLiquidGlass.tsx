"use client";
/**
 * withLiquidGlass —— 高阶包装器（保留原组件 props 与 AOSP 源码取值，叠加真实光学折射）
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { M3ThemeTokens } from '../aosp/dynamicColor';
import {
  clampDessertOptions,
  resolveDessertAppearance,
  type DessertOptions,
  type GlassMaterial,
} from './dessertTheme';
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
  releaseLens,
  releaseSpringSlot,
  schedulePrewarm,
  type BakedMap,
  type GlassComponentSpec,
  type GlassSurfaceLook,
} from './liquidGlassKernel';
import { useLiquidGlassScope } from './LiquidGlassScope';
import { createOpticalSpring, type OpticalSpringHandle } from './opticsSpring';

export interface GlassifiedProps {
  glassOff?: boolean;
  glassSpec?: Partial<GlassComponentSpec>;
  glassMaterial?: GlassMaterial;
  glassTheme?: M3ThemeTokens;
  glassDessert?: Partial<DessertOptions>;
  /** always = 静止也保持边缘折射；interactive = 仅悬停/按压时开启 */
  glassAlwaysRefract?: boolean;
  className?: string;
}

let tokenSeq = 0;

export function withLiquidGlass<P extends object>(
  Component: React.ComponentType<P>,
  baseSpec: GlassComponentSpec,
): React.FC<P & GlassifiedProps> {
  const displayName = Component.displayName || Component.name || baseSpec.name;

  const Wrapped: React.FC<P & GlassifiedProps> = (props) => {
    const {
      glassOff,
      glassSpec,
      glassMaterial,
      glassTheme,
      glassDessert,
      glassAlwaysRefract = false,
      className = '',
      ...rest
    } = props as P & GlassifiedProps;

    const scope = useLiquidGlassScope();
    const theme = glassTheme ?? scope.theme;
    const opts = clampDessertOptions({ ...(scope.dessert ?? {}), ...(glassDessert ?? {}) });

    const reducedTransparency = typeof window !== 'undefined' && prefersReducedTransparency();
    let mode: GlassMaterial =
      glassOff || reducedTransparency ? 'matte' : glassMaterial ?? scope.material ?? 'dessert';
    if (mode === 'dessert' && !theme) mode = 'liquid';

    const appearance = resolveDessertAppearance(theme, mode, baseSpec.tier, opts);
    const spec: GlassComponentSpec = {
      ...baseSpec,
      ...glassSpec,
      dispersion:
        glassSpec?.dispersion !== undefined
          ? glassSpec.dispersion
          : mode === 'matte'
            ? 0
            : appearance?.dispersion ?? opts.dispersion ?? baseSpec.dispersion ?? 0,
      appearanceKey: appearance?.cacheKey,
      refractionScale: appearance?.refractionScale ?? opts.thickness,
      frostScale: appearance?.frostScale ?? opts.frost,
    };
    const look: GlassSurfaceLook = {
      mode,
      syrup: appearance?.syrup,
      rimShadow: appearance?.rimShadow,
      frost: appearance?.frostScale ?? opts.frost,
    };

    const hostRef = useRef<HTMLDivElement | null>(null);
    const tokenRef = useRef(`lens-${++tokenSeq}`);
    const filterRef = useRef('');
    const springRef = useRef<OpticalSpringHandle | null>(null);
    const mapRef = useRef<BakedMap | null>(null);
    const slotIdRef = useRef('');
    const releaseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [active, setActive] = useState(false);
    const [ready, setReady] = useState(false);
    const [slotId, setSlotId] = useState('');
    const [bakedMap, setBakedMap] = useState<BakedMap | null>(null);

    useEffect(() => {
      if (mode === 'matte') {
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

        if (glassAlwaysRefract && acquireLens(tokenRef.current)) {
          setActive(true);
        }
      };

      if (glassAlwaysRefract) build();
      else schedulePrewarm(build);

      const ro = new ResizeObserver(() => {
        if (!cancelled) build();
      });
      ro.observe(host);

      return () => {
        cancelled = true;
        ro.disconnect();
        if (releaseTimer.current) clearTimeout(releaseTimer.current);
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
      glassAlwaysRefract,
      spec.bezel,
      spec.refraction,
      spec.refractionScale,
      spec.radius,
      spec.dispersion,
      spec.specular,
    ]);

    useEffect(() => {
      if (mode === 'matte' || !getGlassPerfPolicy().viewportCulling) return;
      const host = hostRef.current;
      if (!host || typeof IntersectionObserver === 'undefined') return;
      const io = new IntersectionObserver(
        ([e]) => {
          if (e.isIntersecting) {
            if (glassAlwaysRefract && ready && filterRef.current && acquireLens(tokenRef.current)) {
              setActive(true);
            }
          } else {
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
    }, [mode, glassAlwaysRefract, ready]);

    const enter = useCallback(() => {
      if (mode === 'matte' || !ready || !filterRef.current) return;
      if (acquireLens(tokenRef.current)) setActive(true);
    }, [mode, ready]);

    const finishRelease = useCallback(() => {
      if (slotIdRef.current) {
        releaseSpringSlot(slotIdRef.current);
        slotIdRef.current = '';
      }
      setSlotId('');
      if (!glassAlwaysRefract) {
        releaseLens(tokenRef.current);
        setActive(false);
      }
    }, [glassAlwaysRefract]);

    const press = useCallback(() => {
      if (mode === 'matte' || !ready || !filterRef.current) return;
      if (!acquireLens(tokenRef.current)) return;
      setActive(true);
      if (prefersReducedMotion()) return;
      const map = mapRef.current;
      const id = map ? acquireSpringSlot(spec, map) : '';
      if (!id) return;
      slotIdRef.current = id;
      setSlotId(id);
      springRef.current?.stop();
      springRef.current = createOpticalSpring(id);
      springRef.current.press();
    }, [mode, ready, spec]);

    const release = useCallback(() => {
      const spring = springRef.current;
      if (spring && mode !== 'matte' && slotIdRef.current) {
        spring.release(finishRelease);
        if (releaseTimer.current) clearTimeout(releaseTimer.current);
        releaseTimer.current = setTimeout(() => {
          spring.stop();
          finishRelease();
        }, 700);
      } else {
        finishRelease();
      }
    }, [mode, finishRelease]);

    const currentFilterId = slotId || filterRef.current;
    const style = glassSurfaceStyle(
      spec,
      currentFilterId,
      look,
      bakedMap?.effectiveRadius ?? spec.radius,
    );
    const isDarkTheme = theme?.isDark ?? false;

    return (
      <div
        ref={hostRef}
        data-md3e-glass={displayName}
        data-md3e-glass-tier={spec.tier}
        data-md3e-glass-mode={mode}
        data-md3e-glass-state={active ? 'refracting' : 'resting'}
        className={`overflow-hidden ${className}`}
        style={style.host}
        onPointerEnter={enter}
        onPointerDown={press}
        onFocusCapture={enter}
        onPointerLeave={release}
        onPointerUp={release}
        onPointerCancel={release}
        onBlurCapture={release}
      >
        <div className="relative z-0">
          <Component {...(rest as P)} />
        </div>
        {mode !== 'matte' && (
          <div
            aria-hidden="true"
            data-md3e-glass-layer={active ? 'refracting' : 'resting'}
            style={{ ...style.layer.rest, ...(active ? style.layer.active : {}), zIndex: 2 }}
          />
        )}
        {mode !== 'matte' && bakedMap && spec.specular > 0 && (
          <>
            {bakedMap.specularLightUrl && (
              <span
                aria-hidden="true"
                className="md3e-glass-specular md3e-glass-specular--light"
                style={{
                  backgroundImage: `url(${bakedMap.specularLightUrl})`,
                  opacity: isDarkTheme ? 0 : spec.specular * 0.75,
                  zIndex: 3,
                }}
              />
            )}
            {bakedMap.specularDarkUrl && (
              <span
                aria-hidden="true"
                className="md3e-glass-specular md3e-glass-specular--dark"
                style={{
                  backgroundImage: `url(${bakedMap.specularDarkUrl})`,
                  opacity: isDarkTheme ? spec.specular * 0.75 : 0,
                  zIndex: 3,
                }}
              />
            )}
          </>
        )}
      </div>
    );
  };

  Wrapped.displayName = `LiquidGlass(${displayName})`;
  return Wrapped;
}
