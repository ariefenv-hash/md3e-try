"use client";
/**
 * M3 Expressive Toolbars · 悬浮工具栏 / 停靠工具栏（第 55 轮 · A 层真源移植）
 * ============================================================
 * 【真源通道：全部镜像 / 源码仓，绝不使用官方 Web 版】
 *  ① 腾讯云 Maven 镜像 `material-1.14.0.aar`（2,741,429 B，
 *     sha256 19e8fab43df6870f8e4322059624384be0279da56dc910529ff591dc674008cd）：
 *     · res/values/values.xml —— Base.Widget.Material3.FloatingToolbar /
 *       Base.Widget.Material3.DockedToolbar / Widget.Material3.FloatingToolbar(.Vibrant) /
 *       Widget.Material3.DockedToolbar(.Vibrant) / ThemeOverlay.Material3.*Toolbar* /
 *       ShapeAppearance.M3.Comp.Toolbar.* / m3_comp_toolbar_* dimen + macro
 *     · res/color/m3_{standard,vibrant}_toolbar_*_selector.xml、
 *       m3_floating_toolbar_vibrant_icon_button_*_selector.xml
 *  ② jsdelivr 源码镜像 `cdn.jsdelivr.net/gh/androidx/androidx@androidx-main/...`
 *     （与官方 GitHub 副本逐字节一致，本轮复证）：
 *     · compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/
 *       tokens/FloatingToolbarTokens.kt / FloatingToolbarFabTokens.kt
 *     · .../androidx/compose/material3/FloatingToolbar.kt（object FloatingToolbarDefaults）
 *     · samples 的 HorizontalFloatingToolbarWithFabSample /
 *       CenteredHorizontalFloatingToolbarWithFabSample
 *  ③ 官方源码仓副本（上一轮已落 docs/reference/m3e-official/，Apache-2.0）：
 *     Jetcaster Home.kt `PillToolbar`、MDC catalog `cat_floating_toolbar_fragment.xml`。
 *
 *  ⛔ 本文件没有、也不会使用 @material/web、m3.material.io 的 Web Components、
 *     md3.io 的网页实现或任何 CDN 运行时。所有形状/颜色/动效由本机源码真值
 *     与宿主 `buildM3Theme` 派生的 M3ThemeTokens 现场生成。
 *
 * 【逐值口径】两套官方实现并列，注释分别标注，不混称：
 *  · MDC-Android 1.14.0（AAR）：floating 高 64dp、竖向宽 64dp、padding 8dp、
 *    elevation @dimen/m3_sys_elevation_level3、Corner.Full；docked 高 64dp、
 *    padding 16dp、Corner.None、backgroundTint ?attr/colorSurfaceContainer；
 *    standard 容器 ?attr/colorSurfaceContainer / 内容 ?attr/colorOnSurfaceVariant；
 *    vibrant 容器 ?attr/colorPrimaryContainer / 内容 ?attr/colorOnPrimaryContainer；
 *    选中按钮容器 standard=SecondaryContainer、vibrant=SurfaceContainer；
 *    pressed 状态层 alpha=0.1（m3_*_toolbar_*_ripple_color_selector.xml）。
 *  · Compose Material3（androidx-main）：ContainerBetweenSpace=Space50(4dp)、
 *    ScreenOffset=HorizontalContainerExternalSpace=Space200(16dp)、
 *    VerticalContainerExternalSpace=Space300(24dp)、ScrollDistanceThreshold=40dp、
 *    ContainerExpandedElevation=Level0（带 FAB 时 Level1，源码带 TODO read from token）、
 *    ContainerSize=64dp、ContentPadding 四边 8dp、animationSpec=FastSpatial；
 *    FAB 56dp / icon 24dp / CornerLarge / BetweenSpace=Space100(8dp)、
 *    Medium FAB 80dp / icon 28dp；standard FAB=PrimaryContainer、
 *    vibrant FAB=TertiaryContainer（defaultFloatingToolbar*Colors，FloatingToolbar.kt L1111-1138）。
 *  · 动效按 Expressive 方案 FastSpatial = spring(800, 0.6)
 *    （ExpressiveMotionTokens.kt L28-29 → aosp/spring.ts 的 M3_SPRING_EXPRESSIVE_FAST），
 *    用 stepSpring 逐帧驱动，可从当前值改道（interrupt 语义），非 CSS @keyframes 重启。
 *
 * 【Web 适配标注】CSS box-shadow 代 Android elevation（SHADOW 同源 m3_sys_elevation_*）；
 *  `visibility:hidden` 随弹簧收尾切换，保证收起后不留在 tab 顺序里；
 *  prefers-reduced-motion 保留 opacity/color、去掉位移。
 * ============================================================
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { M3ThemeTokens } from '../aosp/dynamicColor';
import { M3_SPRING_EXPRESSIVE_FAST, stepSpring, type SpringConfig, type SpringState } from '../aosp/spring';
import { SHADOW, SHAPE, STATE_LAYER, TYPE } from './m3GalleryShared';
import {
  Bold, Edit3, Italic, Mail, MoreVertical, Palette, Plus, Star, Underline,
} from '../icons';

/** 逐值真值表（供宿主与静态自检共同读取，注释即出处） */
export const M3_TOOLBAR_TOKENS = {
  // MDC-Android 1.14.0 AAR · res/values/values.xml
  floatingHorizontalHeight: 64,      // m3_comp_toolbar_floating_horizontal_container_height
  floatingVerticalWidth: 64,         // m3_comp_toolbar_floating_vertical_container_width
  floatingPadding: 8,                // m3_comp_toolbar_floating_container_{leading,trailing}_space
  dockedHeight: 64,                  // m3_comp_toolbar_docked_container_height
  dockedPadding: 16,                 // m3_comp_toolbar_docked_container_{leading,trailing}_space
  minHeight: 64,                     // m3_floatingtoolbar_min_height
  minWidth: 64,                      // m3_floatingtoolbar_min_width
  // androidx-main · FloatingToolbarTokens.kt / FloatingToolbarFabTokens.kt / FloatingToolbar.kt
  betweenSpace: 4,                   // ContainerBetweenSpace = MeasurementTokens.Space50
  screenOffset: 16,                  // HorizontalContainerExternalSpace = Space200
  verticalExternalSpace: 24,         // VerticalContainerExternalSpace = Space300
  scrollDistanceThreshold: 40,       // FloatingToolbarDefaults.ScrollDistanceThreshold
  containerSize: 64,                 // FloatingToolbarDefaults.ContainerSize
  fabSize: 56,                       // FloatingToolbarFabTokens.ContainerHeight/Width
  fabIconSize: 24,                   // FloatingToolbarFabTokens.IconSize
  fabMediumSize: 80,                 // FloatingToolbarFabTokens.MediumContainer*
  fabMediumIconSize: 28,
  fabBetweenSpace: 8,                // FloatingToolbarFabTokens.BetweenSpace = Space100
  touchTarget: 48,                   // 「All elements need a minimum 48x48dp target area」
  stateHover: STATE_LAYER.hover,     // m3_sys_state_hover_state_layer_opacity = 0.08
  statePressed: 0.1,                 // m3_*_toolbar_*_ripple_color_selector.xml android:alpha="0.1"
  fastSpatial: M3_SPRING_EXPRESSIVE_FAST,
} as const;

/**
 * 系统窗口 inset 边距默认值（第 56 轮镜像 sources.jar 补证）。
 * 真源：MDC-Android 1.14.0 `FloatingToolbarLayout.java` 构造段的
 * `R.styleable.FloatingToolbar_margin{Left,Right,Top,Bottom}SystemWindowInsets`
 * 默认值，以及 `lib/java/.../floatingtoolbar/res/values/styles.xml` 的
 * `Base.Widget.Material3.FloatingToolbar`（左/右/底 true，顶 false），
 * Java 注释原文：「Top-aligned floating toolbars are not recommended, so a top
 * inset margin is turned off by default」。
 * Web 对应 `env(safe-area-inset-*)`；仅作为宿主可选取值，不改变演示默认几何。
 */
export const M3_TOOLBAR_SYSTEM_INSETS = {
  left: true, right: true, bottom: true, top: false,
  /** FloatingToolbarLayout.java：insets 取 systemBars | displayCutout | ime */
  insetTypes: ['systemBars', 'displayCutout', 'ime'] as const,
  source: 'FloatingToolbarLayout.java (material-1.14.0-sources.jar) + floatingtoolbar/res/values/styles.xml',
} as const;

export type ToolbarVariant = 'standard' | 'vibrant';
export type ToolbarOrientation = 'horizontal' | 'vertical';
export type ToolbarElevationSource = 'mdc' | 'compose';

/** 颜色角色 → CSS 变量（MDC macro + Compose defaults，分别标注来源） */
export function toolbarColorVars(theme: M3ThemeTokens, variant: ToolbarVariant): React.CSSProperties {
  const standard = variant === 'standard';
  return {
    // MDC AAR m3_comp_toolbar_{standard,vibrant}_container_color / *_icon_color
    '--m3ft-container': standard ? theme.surfaceContainer : theme.primaryContainer,
    '--m3ft-content': standard ? theme.onSurfaceVariant : theme.onPrimaryContainer,
    // MDC AAR m3_comp_toolbar_{standard,vibrant}_selected_button_container_color
    '--m3ft-selected-container': standard ? theme.secondaryContainer : theme.surfaceContainer,
    '--m3ft-selected-content': standard ? theme.onSecondaryContainer : theme.onSurface,
    // Compose defaultFloatingToolbar{Standard,Vibrant}Colors · FAB 角色
    '--m3ft-fab-container': standard ? theme.primaryContainer : theme.tertiaryContainer,
    '--m3ft-fab-content': standard ? theme.onPrimaryContainer : theme.onTertiaryContainer,
    '--m3ft-docked-container': theme.surfaceContainer,
    '--m3ft-state-layer': standard ? theme.onSurfaceVariant : theme.onPrimaryContainer,
  } as React.CSSProperties;
}

/** 组件自带样式（固定一次注入；不依赖 Tailwind / 外部 CDN） */
export const M3_TOOLBAR_CSS = `
.m3ft-root{display:flex;align-items:center;box-sizing:border-box;height:64px;padding:8px;gap:4px;
  /* 官方 inset 默认值：左/右/底取安全区，顶关闭（FloatingToolbarLayout.java）。
     仅对 data-insets="true" 生效，宿主显式选用，不改变默认几何。 */
  --m3ft-inset-l:env(safe-area-inset-left,0px);--m3ft-inset-r:env(safe-area-inset-right,0px);
  --m3ft-inset-b:env(safe-area-inset-bottom,0px);
  border-radius:9999px;background:var(--m3ft-container);color:var(--m3ft-content);
  box-shadow:var(--m3ft-shadow);position:relative;z-index:1;isolation:isolate;
  font-family:inherit;transition:none}
.m3ft-root[data-orientation="vertical"]{flex-direction:column;width:64px;height:auto}
.m3ft-root[data-insets="true"]{
  margin-left:var(--m3ft-inset-l);margin-right:var(--m3ft-inset-r);
  margin-bottom:var(--m3ft-inset-b)}
.m3ft-actions{display:flex;align-items:center;gap:4px;min-width:0}
.m3ft-root[data-orientation="vertical"] .m3ft-actions{flex-direction:column}
.m3ft-collapse{display:flex;align-items:center;gap:8px;
  transform:translateY(calc(var(--m3ft-collapse,0) * 120%));
  opacity:calc(1 - var(--m3ft-collapse,0));
  visibility:var(--m3ft-visibility,visible)}
.m3ft-root[data-orientation="vertical"] .m3ft-collapse{flex-direction:column}
.m3ft-action{position:relative;display:inline-flex;align-items:center;justify-content:center;
  line-height:1;width:48px;height:48px;min-width:48px;min-height:48px;padding:0;border:0;
  border-radius:9999px;background:transparent;color:inherit;cursor:pointer;flex-shrink:0;
  -webkit-tap-highlight-color:transparent;font-family:inherit}
.m3ft-action::after{content:"";position:absolute;inset:0;border-radius:9999px;
  background:var(--m3ft-state-layer);opacity:0;pointer-events:none;transition:opacity 120ms ease-out}
@media (hover:hover) and (pointer:fine){.m3ft-action:hover::after{opacity:0.08}}
.m3ft-action:active::after{opacity:0.1}
.m3ft-action[aria-pressed="true"]{background:var(--m3ft-selected-container);color:var(--m3ft-selected-content)}
.m3ft-action:focus-visible{outline:2px solid var(--m3ft-content);outline-offset:-4px}
.m3ft-action[disabled]{opacity:0.38;cursor:default}
.m3ft-fab{display:inline-flex;align-items:center;justify-content:center;line-height:1;
  width:56px;height:56px;flex-shrink:0;border:0;border-radius:16px;
  background:var(--m3ft-fab-container);color:var(--m3ft-fab-content);cursor:pointer;
  box-shadow:${SHADOW.level1};position:relative;font-family:inherit}
.m3ft-fab::after{content:"";position:absolute;inset:0;border-radius:16px;
  background:currentColor;opacity:0;pointer-events:none;transition:opacity 120ms ease-out}
@media (hover:hover) and (pointer:fine){.m3ft-fab:hover::after{opacity:0.08}}
.m3ft-fab:active::after{opacity:0.1}
.m3ft-docked{display:flex;align-items:center;box-sizing:border-box;height:64px;padding:0 16px;
  gap:4px;border-radius:${SHAPE.none}px;background:var(--m3ft-docked-container);
  color:var(--m3ft-content);width:100%;font-family:inherit}
.m3ft-menu{position:absolute;bottom:calc(100% + 8px);right:0;min-width:180px;
  background:var(--m3ft-container);color:var(--m3ft-content);border-radius:16px;
  box-shadow:${SHADOW.level2};padding:8px;display:flex;flex-direction:column;gap:2px;z-index:2}
.m3ft-menu-item{display:flex;align-items:center;gap:12px;height:48px;padding:0 12px;border:0;
  border-radius:9999px;background:transparent;color:inherit;text-align:left;cursor:pointer;
  font-size:${TYPE.bodyMedium.fontSize}px;line-height:${TYPE.bodyMedium.lineHeight};font-family:inherit}
.m3ft-menu-item:hover{background:var(--m3ft-selected-container)}
@media (prefers-reduced-motion:reduce){
  .m3ft-collapse{transform:none}
  .m3ft-action::after,.m3ft-fab::after{transition:none}
}
`;

export interface M3ToolbarActionItem {
  /** 稳定 id */
  id: string;
  /** 无障碍名与溢出菜单文案（对应 app:layout_overflowText） */
  label: string;
  /** 官方 Material Symbols 内联图标（24dp 图标盒） */
  icon?: React.ReactNode;
  /** checkable：选中态走 selected_* 色（MDC selector 的 state_checked） */
  checkable?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
}

export interface M3ToolbarActionProps extends M3ToolbarActionItem {
  pressed?: boolean;
  onToggle?: () => void;
}

/** 单个操作：48dp 触控目标 + 24dp 官方图标 + 选中/状态层（MDC selector 逐值） */
export function M3ToolbarAction({ label, icon, checkable, disabled, pressed, onToggle, onSelect }: M3ToolbarActionProps) {
  return (
    <button
      type="button"
      className="m3ft-action"
      aria-label={label}
      title={label}
      disabled={disabled}
      aria-pressed={checkable ? !!pressed : undefined}
      onClick={() => { if (checkable) onToggle?.(); else onSelect?.(); }}
    >
      {icon}
    </button>
  );
}

export interface M3FloatingToolbarProps {
  theme: M3ThemeTokens;
  variant?: ToolbarVariant;
  orientation?: ToolbarOrientation;
  expanded?: boolean;
  /** 带 FAB 时按 Compose 的 ContainerExpandedElevationWithFab=Level1；MDC 口径恒 Level3 */
  elevationSource?: ToolbarElevationSource;
  actions: M3ToolbarActionItem[];
  /** 默认显示的最大动作数，其余进溢出菜单（对应 OverflowLinearLayout） */
  maxVisibleActions?: number;
  checkedIds?: string[];
  onToggleAction?: (id: string) => void;
  /** 配套 FAB：传 ReactNode 即启用（FloatingToolbarSamples.kt L614/L804） */
  floatingActionButton?: React.ReactNode;
  /** 滚动折叠：累计 40dp 触发（floatingToolbarVerticalNestedScroll / exitAlwaysScrollBehavior） */
  scrollContainer?: HTMLElement | null;
  onExpandedChange?: (expanded: boolean) => void;
  /** 弹簧配置，默认 Expressive FastSpatial = 800/0.6（animationSpec 同款） */
  spring?: SpringConfig;
  className?: string;
  style?: React.CSSProperties;
  ariaLabel?: string;
}

/**
 * HorizontalFloatingToolbar / VerticalFloatingToolbar 的 Web 移植。
 * 折叠弹簧由 rAF 逐帧驱动，可从当前值改道（连点 / 中途反向不重启）。
 */
export function M3FloatingToolbar({
  theme, variant = 'standard', orientation = 'horizontal', expanded = true,
  elevationSource = 'mdc', actions, maxVisibleActions = actions.length,
  checkedIds = [], onToggleAction, floatingActionButton, scrollContainer,
  onExpandedChange, spring = M3_SPRING_EXPRESSIVE_FAST, className, style, ariaLabel,
}: M3FloatingToolbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [pressedMap, setPressedMap] = useState<Record<string, boolean>>({});
  const [collapse, setCollapse] = useState(expanded ? 0 : 1);
  const stateRef = useRef<SpringState>({ value: collapse, velocity: 0, target: collapse });
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef<number>(0);

  // 弹簧只从当前值改道，不重置 value/velocity（可打断）
  const animateTo = useCallback((target: number) => {
    stateRef.current.target = target;
    if (rafRef.current !== null) return;
    lastRef.current = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastRef.current) / 1000;
      lastRef.current = now;
      const running = stepSpring(stateRef.current, dt, spring);
      setCollapse(stateRef.current.value);
      if (running) rafRef.current = requestAnimationFrame(tick);
      else { rafRef.current = null; setCollapse(stateRef.current.value); }
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [spring]);

  useEffect(() => { animateTo(expanded ? 0 : 1); }, [expanded, animateTo]);
  useEffect(() => () => { if (rafRef.current !== null) cancelAnimationFrame(rafRef.current); }, []);

  // exitAlwaysScrollBehavior：内容上拉立即收起、下拉立即展开，阈值 40dp
  useEffect(() => {
    if (!scrollContainer) return;
    let last = scrollContainer.scrollTop;
    let offset = 0;
    const onScroll = () => {
      const delta = scrollContainer.scrollTop - last;
      last = scrollContainer.scrollTop;
      if (Math.sign(delta) !== Math.sign(offset)) offset = 0; // 反向立即清零，对应从当前值改道
      offset += delta;
      if (Math.abs(offset) < M3_TOOLBAR_TOKENS.scrollDistanceThreshold) return;
      onExpandedChange?.(delta < 0); // 内容下拉 → 展开；上拉 → 收起
      offset = 0;
    };
    scrollContainer.addEventListener('scroll', onScroll, { passive: true });
    return () => scrollContainer.removeEventListener('scroll', onScroll);
  }, [scrollContainer, onExpandedChange]);

  const vars = useMemo(() => ({
    ...toolbarColorVars(theme, variant),
    '--m3ft-shadow': elevationSource === 'mdc' ? SHADOW.level3
      : (floatingActionButton ? SHADOW.level1 : SHADOW.level0),
    '--m3ft-collapse': String(collapse),
    '--m3ft-visibility': collapse > 0.98 ? 'hidden' : 'visible',
  } as React.CSSProperties), [theme, variant, elevationSource, floatingActionButton, collapse]);

  const visible = actions.slice(0, Math.max(0, maxVisibleActions));
  const overflowed = actions.slice(Math.max(0, maxVisibleActions));
  const checked = (id: string) => checkedIds.includes(id) || !!pressedMap[id];
  const toggle = (id: string) => {
    setPressedMap((m) => ({ ...m, [id]: !checked(id) }));
    onToggleAction?.(id);
  };
  const renderAction = (a: M3ToolbarActionItem) => (
    <M3ToolbarAction key={a.id} {...a} pressed={checked(a.id)} onToggle={() => toggle(a.id)} />
  );

  return (
    <div
      className={`m3ft-root${className ? ' ' + className : ''}`}
      data-orientation={orientation}
      data-variant={variant}
      data-elevation-source={elevationSource}
      role="toolbar"
      aria-label={ariaLabel || '悬浮工具栏'}
      aria-orientation={orientation}
      style={{ ...vars, ...style }}
    >
      <style>{M3_TOOLBAR_CSS}</style>
      <div className="m3ft-collapse">
        <div className="m3ft-actions">{visible.map(renderAction)}</div>
        {overflowed.length > 0 && (
          <>
            <M3ToolbarAction id="__overflow" label="更多操作" icon={<MoreVertical size={24} />}
              onSelect={() => setMenuOpen((o) => !o)} />
            {menuOpen && (
              <div className="m3ft-menu" role="menu" aria-label="溢出菜单">
                {overflowed.map((a) => (
                  <button key={a.id} type="button" className="m3ft-menu-item" role="menuitem"
                    onClick={() => { setMenuOpen(false); if (a.checkable) toggle(a.id); else a.onSelect?.(); }}>
                    {a.icon}{a.label}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        {floatingActionButton && <div style={{ marginInlineStart: M3_TOOLBAR_TOKENS.fabBetweenSpace }}>{floatingActionButton}</div>}
      </div>
    </div>
  );
}

export interface M3DockedToolbarProps {
  theme: M3ThemeTokens;
  variant?: ToolbarVariant;
  actions: M3ToolbarActionItem[];
  checkedIds?: string[];
  onToggleAction?: (id: string) => void;
  /** 头部导航按钮（对应 docked toolbar 的 leading slot） */
  leading?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

/** Docked toolbar：取代 bottom app bar 的短工具栏（MDC Base.Widget.Material3.DockedToolbar） */
export function M3DockedToolbar({
  theme, variant = 'standard', actions, checkedIds = [], onToggleAction, leading, className, style,
}: M3DockedToolbarProps) {
  const [pressedMap, setPressedMap] = useState<Record<string, boolean>>({});
  const vars = useMemo(() => ({
    ...toolbarColorVars(theme, variant),
    '--m3ft-content': variant === 'standard' ? theme.onSurfaceVariant : theme.onPrimaryContainer,
  } as React.CSSProperties), [theme, variant]);
  const checked = (id: string) => checkedIds.includes(id) || !!pressedMap[id];
  return (
    <div className={`m3ft-docked${className ? ' ' + className : ''}`} role="toolbar"
      aria-label="停靠工具栏" aria-orientation="horizontal" style={{ ...vars, ...style }}>
      <style>{M3_TOOLBAR_CSS}</style>
      {leading}
      <div className="m3ft-actions">
        {actions.map((a) => (
          <M3ToolbarAction key={a.id} {...a} pressed={checked(a.id)}
            onToggle={() => { setPressedMap((m) => ({ ...m, [a.id]: !checked(a.id) })); onToggleAction?.(a.id); }} />
        ))}
      </div>
    </div>
  );
}

export interface M3ToolbarFabProps {
  theme: M3ThemeTokens;
  variant?: ToolbarVariant;
  icon?: React.ReactNode;
  label?: string;
  onClick?: () => void;
}

/** FloatingToolbarDefaults.{Standard,Vibrant}FloatingActionButton（56dp / CornerLarge / 24dp icon） */
export function M3ToolbarFab({ theme, variant = 'standard', icon, label = '新建', onClick }: M3ToolbarFabProps) {
  return (
    <button type="button" className="m3ft-fab" aria-label={label} title={label} onClick={onClick}
      style={toolbarColorVars(theme, variant)}>
      <style>{M3_TOOLBAR_CSS}</style>
      {icon}
    </button>
  );
}

/** 演示动作集：全部取 icons 模块已内联的官方 Material Symbols（24dp 图标盒） */
export const M3_TOOLBAR_DEMO_ACTIONS: M3ToolbarActionItem[] = [
  { id: 'add_emoji', label: '添加表情', icon: <Plus size={24} />, checkable: true },
  { id: 'comment', label: '评论', icon: <Mail size={24} />, checkable: true },
  { id: 'location', label: '位置', icon: <Star size={24} />, checkable: true },
  { id: 'grid', label: '网格视图', icon: <Palette size={24} />, checkable: true },
  { id: 'bold', label: '加粗', icon: <Bold size={24} />, checkable: true },
  { id: 'italic', label: '斜体', icon: <Italic size={24} />, checkable: true },
  { id: 'underline', label: '下划线', icon: <Underline size={24} />, checkable: true },
];

/**
 * 官方示范复原：宣传片那一幕（底部胶囊 + 圆角方 FAB）、
 * Jetcaster PillToolbar 的「取代 tab」用法、standard/vibrant、横/竖、折叠、停靠栏。
 */
export function M3ExpressiveToolbarsGallery({ theme }: { theme: M3ThemeTokens }) {
  const [variant, setVariant] = useState<ToolbarVariant>('vibrant');
  const [orientation, setOrientation] = useState<ToolbarOrientation>('horizontal');
  const [expanded, setExpanded] = useState(true);
  const [elevationSource, setElevationSource] = useState<ToolbarElevationSource>('mdc');
  const [checkedIds, setCheckedIds] = useState<string[]>(['add_emoji']);
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  const toggle = (id: string) => setCheckedIds((ids) => ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  const demoStyle: React.CSSProperties = { position: 'absolute', bottom: 16, left: 16, right: 16, zIndex: 1 };

  return (
    <div data-testid="toolbars-gallery" style={{ display: 'grid', gap: 20 }}>
      <style>{M3_TOOLBAR_CSS}</style>

      {/* ① 宣传片那一幕：vibrant 胶囊 + CornerLarge FAB（铅笔） */}
      <section data-testid="scene-restore" aria-label="悬浮工具栏复原演示"
        style={{ position: 'relative', height: 220, borderRadius: 16, overflow: 'hidden',
                 background: theme.surfaceContainerLow, padding: 16, boxSizing: 'border-box' }}>
        <p style={{ margin: 0, ...TYPE.bodyMedium, color: theme.onSurfaceVariant }}>
          Care tips · 悬浮工具栏 + FAB（vibrant 配色）
        </p>
        <div style={demoStyle}>
          <M3FloatingToolbar theme={theme} variant="vibrant" ariaLabel="复原演示工具栏"
            actions={M3_TOOLBAR_DEMO_ACTIONS.slice(0, 4)} maxVisibleActions={4}
            checkedIds={checkedIds} onToggleAction={toggle}
            floatingActionButton={
              <M3ToolbarFab theme={theme} variant="vibrant" icon={<Edit3 size={24} />}
                label="编辑" onClick={() => setExpanded((e) => !e)} />
            }
            style={{ position: 'absolute', bottom: 0, left: '50%', transform: 'translateX(-50%)' }} />
        </div>
      </section>

      {/* ② 配置台：standard/vibrant、横/竖、折叠、高程口径、滚动折叠 */}
      <section data-testid="toolbar-config" aria-label="工具栏配置演示"
        style={{ display: 'grid', gap: 12, padding: 16, borderRadius: 16,
                 background: theme.surfaceContainerLowest, boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" data-testid="variant-toggle" className="m3ft-menu-item"
            style={{ width: 'auto', background: theme.secondaryContainer, color: theme.onSecondaryContainer }}
            onClick={() => setVariant((v) => v === 'standard' ? 'vibrant' : 'standard')}>
            配色：{variant === 'standard' ? 'standard' : 'vibrant'}
          </button>
          <button type="button" data-testid="orientation-toggle" className="m3ft-menu-item"
            style={{ width: 'auto', background: theme.secondaryContainer, color: theme.onSecondaryContainer }}
            onClick={() => setOrientation((o) => o === 'horizontal' ? 'vertical' : 'horizontal')}>
            方向：{orientation}
          </button>
          <button type="button" data-testid="expanded-toggle" className="m3ft-menu-item"
            style={{ width: 'auto', background: theme.secondaryContainer, color: theme.onSecondaryContainer }}
            onClick={() => setExpanded((e) => !e)}>
            展开：{String(expanded)}
          </button>
          <button type="button" data-testid="elevation-toggle" className="m3ft-menu-item"
            style={{ width: 'auto', background: theme.secondaryContainer, color: theme.onSecondaryContainer }}
            onClick={() => setElevationSource((s) => s === 'mdc' ? 'compose' : 'mdc')}>
            高程口径：{elevationSource}
          </button>
        </div>
        <div ref={setScrollEl} data-testid="scroll-host"
          style={{ height: 160, overflowY: 'auto', borderRadius: 12, background: theme.surface,
                   padding: 12, boxSizing: 'border-box' }}>
          {Array.from({ length: 30 }, (_, i) => (
            <p key={i} style={{ ...TYPE.bodyMedium, margin: '0 0 8px', color: theme.onSurfaceVariant }}>
              滚动内容第 {i + 1} 行 · 累计 40dp 触发折叠
            </p>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <M3FloatingToolbar theme={theme} variant={variant}
            orientation={orientation} expanded={expanded} elevationSource={elevationSource}
            actions={M3_TOOLBAR_DEMO_ACTIONS} maxVisibleActions={4}
            checkedIds={checkedIds} onToggleAction={toggle} scrollContainer={scrollEl}
            onExpandedChange={setExpanded} ariaLabel="配置演示工具栏" />
        </div>
      </section>

      {/* ③ 停靠工具栏：取代 bottom app bar */}
      <section data-testid="docked-demo" aria-label="停靠工具栏演示">
        <M3DockedToolbar theme={theme} variant={variant} actions={M3_TOOLBAR_DEMO_ACTIONS.slice(0, 4)}
          checkedIds={checkedIds} onToggleAction={toggle} />
      </section>
    </div>
  );
}
