"use client";
/**
 * M3Primitives —— 统一 Material 3 Expressive 原生组件库
 * ============================================================================
 * 彻底替代浏览器默认 <select>、<input type="text">、<input type="checkbox">、
 * 普通 <button> 等原生表单元素，全链路接入：
 *  - AospRippleSurface（WebGL2 / CSS 状态层涟漪）
 *  - M3_SPRING_STANDARD_FAST（圆角形变弹簧 k=1400, ζ=0.9）
 *  - OvershootInterpolator（下拉箭头 180° 过冲旋转）
 *  - MdcCheckboxAvd（MDC-Android 1.14.0 真实六迁移路径 AVD）
 *  - GlassSurface（与 Matte / Liquid / Dessert 三态材质无缝融合）
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { hexToRgbaWave, hexWithAlpha, type M3ThemeTokens } from '../../aosp/dynamicColor';
import type { AospRippleEngineMode } from '../../aosp/RippleEngine';
import { M3_SPRING_STANDARD_FAST, stepSpring, type SpringState } from '../../aosp/spring';
import { GlassPortalBoundary, GlassSurface } from '../../glass/GlassSurface';
import { EDGE_REFRACTION, edgeOptics } from '../../glass/edgeRefraction';
import { useGlassControlStyle } from '../../glass/glassControlStyles';
import type { GlassMaterial } from '../../glass/dessertTheme';
import { Check, ChevronDown, X } from '../../icons';
import { AospRippleSurface } from '../AospRippleSurface';
import { MdcCheckboxAvd } from '../MdcCheckboxAvd';
import { SHADOW, SHAPE, TYPE } from '../m3GalleryShared';

function useCornerSpring(targetRadius: number): number {
  const [radius, setRadius] = useState(targetRadius);
  const stateRef = useRef<SpringState>({ value: targetRadius, velocity: 0, target: targetRadius });
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    stateRef.current.target = targetRadius;
    if (rafRef.current !== null) return;
    let last = 0;
    const tick = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      const running = stepSpring(stateRef.current, dt, M3_SPRING_STANDARD_FAST);
      setRadius(stateRef.current.value);
      if (running) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        setRadius(stateRef.current.target);
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [targetRadius]);

  return radius;
}

function overshoot(t: number, tension = 1.0): number {
  const u = t - 1;
  return u * u * ((tension + 1) * u + tension) + 1;
}

function useChevronOvershoot(open: boolean): number {
  const [deg, setDeg] = useState(open ? 180 : 0);
  const degRef = useRef(open ? 180 : 0);

  useEffect(() => {
    const from = degRef.current;
    const to = open ? 180 : 0;
    if (Math.abs(from - to) < 0.5) {
      setDeg(to);
      degRef.current = to;
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 200);
      const v = from + (to - from) * overshoot(t, 1.0);
      degRef.current = v;
      setDeg(v);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open]);

  return deg;
}

/* ---------------------------------------------------------------------------
 * 1. M3Button —— Expressive 弹簧圆角 + 真实涟漪按钮
 * ------------------------------------------------------------------------- */
export interface M3ButtonProps {
  theme: M3ThemeTokens;
  children: React.ReactNode;
  onClick?: () => void;
  variant?: 'filled' | 'tonal' | 'outlined' | 'text' | 'elevated';
  size?: 's' | 'm';
  icon?: React.ReactNode;
  checked?: boolean;
  disabled?: boolean;
  rippleMode?: AospRippleEngineMode;
  ariaLabel?: string;
  className?: string;
  style?: React.CSSProperties;
}

export const M3Button: React.FC<M3ButtonProps> = ({
  theme,
  children,
  onClick,
  variant = 'tonal',
  size = 'm',
  icon,
  checked = false,
  disabled = false,
  rippleMode = 'framework',
  ariaLabel,
  className = '',
  style,
}) => {
  const glass = useGlassControlStyle(theme);
  const [pressed, setPressed] = useState(false);
  const restRadius = checked ? SHAPE.medium : 22;
  const targetRadius = pressed ? SHAPE.small : restRadius;
  const animatedRadius = useCornerSpring(targetRadius);

  const glassStyle: React.CSSProperties =
    variant === 'filled'
      ? glass.surfaceTint(theme.primary, glass.isDessert ? 0.78 : 0.68, 0.52)
      : variant === 'tonal'
        ? glass.surfaceTint(theme.secondaryContainer, glass.isDessert ? 0.56 : 0.44, 0.46)
        : variant === 'elevated'
          ? glass.surfaceTint(theme.surfaceContainerLow, 0.44, 0.48)
          : variant === 'outlined'
            ? glass.frostedTrack(theme.surface, glass.isDark ? 0.22 : 0.28)
            : { backgroundColor: 'transparent' };

  const fg =
    variant === 'filled'
      ? glass.surfaceTintForeground(theme.primary, theme.onPrimary, theme.onSurface)
      : variant === 'tonal'
        ? theme.onSecondaryContainer
        : variant === 'outlined' && glass.isGlass
          ? theme.onSurface
          : theme.primary;

  const wave = hexToRgbaWave(variant === 'filled' ? theme.onPrimary : theme.primary, 0.2);

  return (
    <AospRippleSurface
      mode={rippleMode}
      color={wave}
      sparkleColor={{ r: 1, g: 1, b: 1, a: 0.28 }}
      hasMask
      maskRadius={animatedRadius}
      disabled={disabled}
      ariaLabel={ariaLabel}
      onClick={onClick}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 select-none transition-shadow ${
        size === 's' ? 'h-9 px-3.5 text-xs' : 'h-10 px-4 text-xs'
      } ${className}`}
      style={{
        ...glassStyle,
        color: fg,
        borderRadius: `${animatedRadius}px`,
        border:
          variant === 'outlined'
            ? `1px solid ${glass.isGlass ? hexWithAlpha(theme.outline, 0.52) : theme.outline}`
            : undefined,
        boxShadow:
          variant === 'elevated'
            ? glassStyle.boxShadow ?? SHADOW.level1
            : glass.isGlass && variant !== 'text'
              ? glassStyle.boxShadow
              : undefined,
        fontWeight: 500,
        opacity: disabled ? 0.38 : 1,
        ...style,
      }}
    >
      {icon && <span className="inline-flex shrink-0 items-center">{icon}</span>}
      <span>{children}</span>
    </AospRippleSurface>
  );
};

/* ---------------------------------------------------------------------------
 * 2. M3SegmentedGroup —— Material 3 Expressive Connected Button Group
 * ------------------------------------------------------------------------- */
export interface M3SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
}

export interface M3SegmentedGroupProps<T extends string> {
  theme: M3ThemeTokens;
  options: M3SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  rippleMode?: AospRippleEngineMode;
  ariaLabel?: string;
  compact?: boolean;
}

function SegmentButton<T extends string>({
  opt,
  selected,
  isFirst,
  isLast,
  theme,
  rippleMode,
  compact,
  onSelect,
}: {
  opt: M3SegmentOption<T>;
  selected: boolean;
  isFirst: boolean;
  isLast: boolean;
  theme: M3ThemeTokens;
  rippleMode: AospRippleEngineMode;
  compact?: boolean;
  onSelect: () => void;
}) {
  const glass = useGlassControlStyle(theme);
  const [pressed, setPressed] = useState(false);
  const innerTarget = selected ? 20 : pressed ? 10 : 6;
  const innerR = useCornerSpring(innerTarget);

  const tl = isFirst ? 22 : innerR;
  const bl = isFirst ? 22 : innerR;
  const tr = isLast ? 22 : innerR;
  const br = isLast ? 22 : innerR;
  const borderRadius = `${tl}px ${tr}px ${br}px ${bl}px`;

  const glassStyle = selected
    ? glass.surfaceTint(theme.primary, glass.isDessert ? 0.8 : 0.7, 0.54)
    : glass.frostedTrack(theme.surfaceContainerHigh, glass.isDark ? 0.36 : 0.42);
  const fg = selected
    ? glass.surfaceTintForeground(theme.primary, theme.onPrimary, theme.onSurface)
    : theme.onSurface;
  const wave = hexToRgbaWave(selected ? theme.onPrimary : theme.primary, 0.22);

  return (
    <AospRippleSurface
      mode={rippleMode}
      color={wave}
      sparkleColor={{ r: 1, g: 1, b: 1, a: 0.24 }}
      hasMask
      maskRadius={selected ? 20 : 8}
      role="radio"
      ariaChecked={selected}
      onClick={onSelect}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 select-none transition-colors ${
        compact ? 'h-9 px-3 text-xs' : 'h-10 px-4 text-xs'
      }`}
      style={{
        ...glassStyle,
        color: fg,
        borderRadius,
        fontWeight: selected ? 600 : 500,
      }}
    >
      {opt.icon ? (
        <span className="inline-flex shrink-0 items-center">{opt.icon}</span>
      ) : selected ? (
        <Check className="h-3.5 w-3.5 shrink-0" />
      ) : null}
      <span>{opt.label}</span>
    </AospRippleSurface>
  );
}

export function M3SegmentedGroup<T extends string>({
  theme,
  options,
  value,
  onChange,
  rippleMode = 'framework',
  ariaLabel,
  compact = false,
}: M3SegmentedGroupProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="inline-flex flex-wrap items-center"
      style={{ gap: '2px' }}
    >
      {options.map((opt, idx) => (
        <SegmentButton
          key={opt.value}
          opt={opt}
          selected={opt.value === value}
          isFirst={idx === 0}
          isLast={idx === options.length - 1}
          theme={theme}
          rippleMode={rippleMode}
          compact={compact}
          onSelect={() => onChange(opt.value)}
        />
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * 3. M3ExposedSelect —— Material 3 Expressive 暴露式下拉菜单（零原生 <select>）
 * ------------------------------------------------------------------------- */
export interface M3SelectOption<T extends string> {
  value: T;
  label: string;
  note?: string;
}

export interface M3ExposedSelectProps<T extends string> {
  theme: M3ThemeTokens;
  label: string;
  value: T;
  options: M3SelectOption<T>[];
  onChange: (value: T) => void;
  material?: GlassMaterial;
  rippleMode?: AospRippleEngineMode;
  className?: string;
  minWidth?: number;
}

export function M3ExposedSelect<T extends string>({
  theme,
  label,
  value,
  options,
  onChange,
  material = 'dessert',
  rippleMode = 'framework',
  className = '',
  minWidth = 176,
}: M3ExposedSelectProps<T>) {
  const glass = useGlassControlStyle(theme);
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const selected = options.find((o) => o.value === value) ?? options[0];
  const chevronDeg = useChevronOvershoot(open);
  const triggerRadius = useCornerSpring(open ? 12 : 16);

  useEffect(() => {
    if (!open) return;
    const updatePos = () => {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const width = Math.max(rect.width, minWidth);
      const maxLeft = Math.max(12, window.innerWidth - width - 12);
      const left = Math.min(rect.left, maxLeft);
      const estHeight = Math.min(320, options.length * 46 + 16);
      const openUp = rect.bottom + estHeight > window.innerHeight - 16 && rect.top > estHeight;
      const top = openUp ? rect.top - estHeight - 6 : rect.bottom + 6;
      setMenuPos({ top: Math.max(8, top), left, width });
    };
    updatePos();
    const onOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onOutside);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      window.removeEventListener('pointerdown', onOutside);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [open, minWidth, options.length]);

  const triggerGlass = glass.frostedTrack(theme.surfaceContainerHigh, glass.isDark ? 0.36 : 0.44);
  /* §64：菜单短边 = 宽度与估算高度取小（与 updatePos 的 estHeight 同口径），
     派生出的 bezel / refraction 在展开期间保持稳定，不随 ResizeObserver 抖动。 */
  const popupEdge = edgeOptics(
    Math.min(menuPos?.width ?? minWidth, Math.min(320, options.length * 46 + 16)),
  );

  return (
    <div ref={triggerRef} className={`relative inline-block ${className}`} style={{ minWidth }}>
      <AospRippleSurface
        mode={rippleMode}
        color={hexToRgbaWave(theme.primary, 0.16)}
        sparkleColor={{ r: 1, g: 1, b: 1, a: 0.2 }}
        hasMask
        maskRadius={triggerRadius}
        role="button"
        ariaExpanded={open}
        ariaLabel={label}
        onClick={() => setOpen((v) => !v)}
        className="flex h-11 w-full items-center justify-between gap-2.5 px-3.5 text-left select-none transition-colors"
        style={{
          ...triggerGlass,
          color: theme.onSurface,
          borderRadius: `${triggerRadius}px`,
          border: `1.5px solid ${
            open
              ? theme.primary
              : glass.isGlass
                ? hexWithAlpha(theme.outlineVariant, 0.65)
                : theme.outlineVariant
          }`,
        }}
      >
        <div className="min-w-0 flex-1">
          <div
            className="truncate leading-none"
            style={{ fontSize: 10, color: open ? theme.primary : theme.onSurfaceVariant, fontWeight: 600 }}
          >
            {label}
          </div>
          <div className="mt-0.5 truncate text-xs font-medium leading-tight">{selected?.label}</div>
        </div>
        <span
          className="inline-flex shrink-0 items-center justify-center"
          style={{
            color: open ? theme.primary : theme.onSurfaceVariant,
            transform: `rotate(${chevronDeg}deg)`,
          }}
        >
          <ChevronDown className="h-4 w-4" />
        </span>
      </AospRippleSurface>

      {open &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          /* §64：portal 到 body 后 DOM 上并不嵌套在任何 GlassSurface 内，
             重置 React 嵌套语义，让展开静止态即拿到 §39 常驻 url(#) 折射。 */
          <GlassPortalBoundary>
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: menuPos.top,
              left: menuPos.left,
              width: menuPos.width,
              zIndex: 80,
            }}
          >
            <GlassSurface
              tier="card"
              material={material}
              theme={theme}
              radius={SHAPE.large}
              /* §64 展开容器收敛到统一边缘契约：旧 tier=card 默认 squircle
                 全孔径剖面 + dispersion 0.10 三通道树（实测 scales
                 28.98/32.2/35.42，按下抬升到 47.33），选项文字整片弯折；
                 改 rim 单通道 + 按短边派生，中心清透、只在边缘折射。 */
              profile={EDGE_REFRACTION.profile}
              dispersion={EDGE_REFRACTION.dispersion}
              bezel={popupEdge.bezel}
              refractionStrength={popupEdge.refraction}
              refraction="always"
              frost={0.32}
              surfaceTint={hexWithAlpha(theme.surfaceContainer, theme.isDark ? 0.66 : 0.72)}
              style={{
                boxShadow: SHADOW.level2,
              }}
            >
              <div
                role="listbox"
                aria-label={label}
                className="max-h-72 overflow-y-auto py-1.5"
              >
                {options.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <AospRippleSurface
                      key={opt.value}
                      mode={rippleMode}
                      color={hexToRgbaWave(theme.primary, 0.18)}
                      sparkleColor={{ r: 1, g: 1, b: 1, a: 0.22 }}
                      role="option"
                      ariaSelected={isSelected}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3.5 py-1.5 text-left transition-colors"
                      style={{
                        backgroundColor: isSelected
                          ? hexWithAlpha(theme.secondaryContainer, 0.88)
                          : 'transparent',
                        color: isSelected ? theme.onSecondaryContainer : theme.onSurface,
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium">{opt.label}</div>
                        {opt.note && (
                          <div
                            className="truncate text-[10px]"
                            style={{ color: theme.onSurfaceVariant }}
                          >
                            {opt.note}
                          </div>
                        )}
                      </div>
                      {isSelected && (
                        <Check className="h-4 w-4 shrink-0" style={{ color: theme.primary }} />
                      )}
                    </AospRippleSurface>
                  );
                })}
              </div>
            </GlassSurface>
          </div>
          </GlassPortalBoundary>,
          document.body,
        )}
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * 4. M3TextField —— MDC-Android 1.14.0 文本域（Outlined / Filled）
 * ------------------------------------------------------------------------- */
export interface M3TextFieldProps {
  theme: M3ThemeTokens;
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  leadingIcon?: React.ReactNode;
  variant?: 'outlined' | 'filled';
  className?: string;
}

export const M3TextField: React.FC<M3TextFieldProps> = ({
  theme,
  value,
  onChange,
  label,
  placeholder,
  leadingIcon,
  variant = 'outlined',
  className = '',
}) => {
  const glass = useGlassControlStyle(theme);
  const [focused, setFocused] = useState(false);

  const baseHex = variant === 'filled' ? theme.surfaceContainerHighest : theme.surfaceContainerLowest;
  const fieldGlass = glass.frostedTrack(baseHex, glass.isDark ? 0.34 : 0.44);

  return (
    <div
      className={`relative flex items-center gap-2.5 transition-colors ${className}`}
      style={{
        height: label ? 50 : 42,
        paddingLeft: leadingIcon ? 12 : 14,
        paddingRight: value ? 8 : 14,
        ...fieldGlass,
        borderRadius: variant === 'filled' ? '12px 12px 4px 4px' : '12px',
        border:
          variant === 'outlined'
            ? `${focused ? 2 : 1}px solid ${focused ? theme.primary : theme.outlineVariant}`
            : undefined,
        borderBottom:
          variant === 'filled'
            ? `${focused ? 2 : 1}px solid ${focused ? theme.primary : theme.outline}`
            : undefined,
      }}
    >
      {leadingIcon && (
        <span
          className="inline-flex shrink-0 items-center"
          style={{ color: focused ? theme.primary : theme.onSurfaceVariant }}
        >
          {leadingIcon}
        </span>
      )}
      <div className="min-w-0 flex-1">
        {label && (
          <div
            className="truncate leading-none"
            style={{
              fontSize: 10,
              fontWeight: 600,
              color: focused ? theme.primary : theme.onSurfaceVariant,
            }}
          >
            {label}
          </div>
        )}
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          className="w-full bg-transparent text-xs outline-none placeholder:opacity-60"
          style={{
            color: theme.onSurface,
            marginTop: label ? 2 : 0,
          }}
        />
      </div>
      {value && (
        <AospRippleSurface
          mode="framework"
          color={hexToRgbaWave(theme.primary, 0.16)}
          sparkleColor={{ r: 1, g: 1, b: 1, a: 0.2 }}
          hasMask
          maskRadius={14}
          centered
          ariaLabel="清除输入"
          onClick={() => onChange('')}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
          style={{ color: theme.onSurfaceVariant }}
        >
          <X className="h-3.5 w-3.5" />
        </AospRippleSurface>
      )}
    </div>
  );
};

/* ---------------------------------------------------------------------------
 * 5. M3CheckboxRow —— 使用 MdcCheckboxAvd 替代原生 <input type="checkbox">
 * ------------------------------------------------------------------------- */
export interface M3CheckboxRowProps {
  theme: M3ThemeTokens;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  rippleMode?: AospRippleEngineMode;
  className?: string;
}

export const M3CheckboxRow: React.FC<M3CheckboxRowProps> = ({
  theme,
  checked,
  onChange,
  label,
  rippleMode = 'framework',
  className = '',
}) => {
  return (
    <div
      role="checkbox"
      aria-checked={checked}
      tabIndex={0}
      onClick={() => onChange(!checked)}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          onChange(!checked);
        }
      }}
      className={`inline-flex cursor-pointer items-center gap-1.5 select-none ${className}`}
      style={{ color: theme.onSurface }}
    >
      <AospRippleSurface
        mode={rippleMode}
        color={hexToRgbaWave(theme.primary, 0.16)}
        sparkleColor={{ r: 1, g: 1, b: 1, a: 0.2 }}
        hasMask
        maskRadius={20}
        centered
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
      >
        <MdcCheckboxAvd
          state={checked ? 'checked' : 'unchecked'}
          size={28}
          boxColor={theme.primary}
          iconColor={theme.onPrimary}
          outlineColor={theme.onSurfaceVariant}
          ariaLabel={label}
        />
      </AospRippleSurface>
      <span style={TYPE.bodySmall} className="whitespace-nowrap">
        {label}
      </span>
    </div>
  );
};

/* ---------------------------------------------------------------------------
 * 6. M3FilterChip —— MD3 Expressive 可选标签芯片
 * ------------------------------------------------------------------------- */
export interface M3FilterChipProps {
  theme: M3ThemeTokens;
  selected: boolean;
  onClick: () => void;
  label: string;
  icon?: React.ReactNode;
  rippleMode?: AospRippleEngineMode;
}

export const M3FilterChip: React.FC<M3FilterChipProps> = ({
  theme,
  selected,
  onClick,
  label,
  icon,
  rippleMode = 'framework',
}) => {
  const glass = useGlassControlStyle(theme);
  const [pressed, setPressed] = useState(false);
  const targetR = pressed ? 6 : selected ? 18 : 8;
  const r = useCornerSpring(targetR);

  const chipStyle = selected
    ? glass.surfaceTint(theme.secondaryContainer, glass.isDessert ? 0.64 : 0.52, 0.48)
    : glass.frostedTrack(theme.surface, glass.isDark ? 0.22 : 0.28);

  return (
    <AospRippleSurface
      mode={rippleMode}
      color={hexToRgbaWave(theme.primary, 0.18)}
      sparkleColor={{ r: 1, g: 1, b: 1, a: 0.22 }}
      hasMask
      maskRadius={r}
      role="button"
      ariaPressed={selected}
      onClick={onClick}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      className="inline-flex h-8 items-center gap-1.5 px-3 text-xs font-medium whitespace-nowrap shrink-0 select-none transition-colors"
      style={{
        borderRadius: `${r}px`,
        ...(glass.isGlass
          ? chipStyle
          : {
              backgroundColor: selected ? theme.secondaryContainer : 'transparent',
            }),
        color: selected ? theme.onSecondaryContainer : theme.onSurfaceVariant,
        border: selected
          ? `1px solid ${glass.isGlass ? 'rgba(255,255,255,0.35)' : 'transparent'}`
          : `1px solid ${glass.isGlass ? hexWithAlpha(theme.outlineVariant, 0.65) : theme.outlineVariant}`,
      }}
    >
      {selected ? (
        <Check className="h-3.5 w-3.5 shrink-0" style={{ color: theme.primary }} />
      ) : icon ? (
        <span className="inline-flex shrink-0 items-center">{icon}</span>
      ) : null}
      <span>{label}</span>
    </AospRippleSurface>
  );
};
