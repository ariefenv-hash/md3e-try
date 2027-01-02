"use client";
/**
 * Material 3 Expressive Nested (Grouped) Menu / Segmented List Item —— Web 忠实转译
 *
 * 真源（**锁定 Compose Material 3 1.5.0 稳定版 GA**，第 62 轮 R62 第 3 项）：
 *  - `docs/reference/m3e-official/ga15__SegmentedMenuTokens.kt` (VERSION 24.1.2)
 *  - 展开件 `compose-material3-1.5.0-full-sources/commonMain/androidx/compose/material3/
 *    {Menu.kt, MenuDefaults.kt, ListItem.kt}` 与
 *    `.../tokens/{StandardMenuTokens,VibrantMenuTokens,MenuTokens,ShapeTokens}.kt`
 *    （`full-unpacked-MANIFEST.tsv` 索引定位，本体在离线归档盘）
 *
 * 【逐值清单 · SegmentedMenuTokens.kt】
 *  ActiveContainerShape=24dp、ContainerElevation=Level2、ContainerShape=CornerLarge(16)、
 *  GroupContainerColor=SurfaceContainerLow、GroupPadding=4dp、GroupShape=CornerSmall(8)、
 *  HorizontalContainer{Top,Bottom}Space=8dp、HorizontalSegmentedGap=2dp、
 *  HorizontalIconOnlySegmentedGap=4dp、HorizontalItemBetweenSpace=12dp、
 *  HorizontalItem{Leading,Trailing}Space=12dp、HorizontalItem{Top,Bottom}Space=6dp、
 *  HorizontalItem{Selected,Focused,Hovered,Pressed}Shape=CornerFull / CornerMedium(12)、
 *  HorizontalIconOnlyItem{...}Space=16dp、Item=44dp、ItemBetweenSpace=12dp、
 *  Item{Top,Bottom}Space=8dp、Item{Leading,Trailing}Space=16dp、
 *  Item{Leading,Trailing}IconSize=20dp、ItemShape=CornerExtraSmall(4)、
 *  ItemSelectedShape=CornerMedium(12)、Item{First,Last}ChildShape=CornerMedium(12)、
 *  ItemFirstChildInnerCornerCornerSize=CornerExtraSmall(4)、
 *  ItemFocusIndicatorColor=Secondary、ItemLabelTextFont=BodyLarge、
 *  ItemSupportingTextFont=BodyMedium、ItemTrailingSupportingTextFont=LabelSmall、
 *  SegmentedGap=2dp、InactiveContainerShape=CornerSmall(8)。
 *  形状数值来自 `ShapeTokens.kt` L38-81：ExtraSmall=4 / Small=8 / Medium=12 /
 *  Large=16 / Full=CircleShape / None=RectangleShape。
 *
 * 【逐值清单 · MenuDefaults.kt / Menu.kt】
 *  TonalElevation=Level0、ShadowElevation=MenuTokens.ContainerElevation=Level2；
 *  GroupSpacing=SegmentedGap=2dp、HorizontalDividerPadding=12dp×2dp、
 *  DropdownMenuGroupLabelHorizontalPadding=start12/end4、
 *  DropdownMenuGroupContentPadding=vertical GroupVerticalPadding、
 *  SelectableItemVerticalPadding=12dp、DropdownMenuItemHorizontalPadding=12dp；
 *  `leadingGroupShape` 上 16 / 下 8、`trailingGroupShape` 上 8 / 下 16、
 *  `leadingItemShape` 上 12 / 下 4、`trailingItemShape` 上 4 / 下 12（均 RoundedCornerShape）；
 *  `DropdownMenuGroup` L294 `morphSpec = MotionSchemeKeyTokens.FastSpatial.value<Float>()`
 *  → 分组形状按 hover/交互 morph，本实现用 `stepSpring` 同物理引擎逐帧驱动圆角；
 *  Menu.kt L2060 `minHeight = SegmentedMenuTokens.Item`（44dp）。
 *
 * 【两套官方颜色口径（Standard / Vibrant，不混称）】
 *  StandardMenuTokens：ContainerColor=SurfaceContainerLow、ItemContainerColor=SurfaceContainerLow、
 *    ItemSelectedContainerColor=TertiaryContainer、ButtonIconIconColor=OnSurfaceVariant、
 *    ButtonSelectedIconIconColor=OnTertiaryContainer、IconButtonSelectedContainerColor=TertiaryContainer。
 *  VibrantMenuTokens：ContainerColor=TertiaryContainer、ItemColor=TertiaryContainer、
 *    ItemLabelTextColor=OnTertiaryContainer、ButtonSelectedIconIconColor=OnTertiary、
 *    IconButtonSelectedContainerColor=Tertiary。
 *  全部经 `buildM3Theme` 派生的 `M3ThemeTokens` 角色取值，未写死任何截图色。
 *
 * 【A 层边界】几何 / 形状 / 颜色 / FastSpatial 弹簧均有官方行号可查，属 A 层真源移植；
 * `docs/设计纪律增补.md` 的十项标准、`<300ms`、禁 ease-in 只管 B 层自加动画，不适用。
 *
 * 【Web 适配（如实登记）】
 *  ① Compose `RoundedCornerShape` 的逐角圆角映射为 CSS 四角 border-*-radius（同数值）；
 *     `rememberAnimatedShape` 的 morph 用弹簧插值四角数值，未复刻 Shape 的 Cubic 路径插值。
 *  ② `Surface` 的 tonal elevation (Level0) 与 shadow elevation (Level2) 以 CSS box-shadow
 *     表达，沿用项目既有 Web 适配口径。
 *  ③ `DropdownMenuGroupLabel` / `HorizontalDivider` / overflow 滚动与 `Popup` 定位链未纳入，
 *     演示为内联分组容器，属范围裁剪。
 *  ④ CircleShape（CornerFull）以 9999px 圆角表达，属既有 Web 适配口径。
 *
 * 零 `@material/web`、零官方 Web Components、零 CDN 运行时、零 npm 图标包。
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { M3ThemeTokens } from '../aosp/dynamicColor';
import { M3_SPRING_EXPRESSIVE_FAST, stepSpring, type SpringConfig, type SpringState } from '../aosp/spring';
import { ChevronDown, ChevronRight, ContentCopy, MoreVertical, Share2, Star } from '../icons';

/** ShapeTokens.kt L38-81 逐值 */
export const M3_MENU_SHAPE_VALUES = {
  extraSmall: 4, small: 8, medium: 12, large: 16, largeIncreased: 20,
  extraLarge: 28, extraExtraLarge: 48, none: 0,
} as const;

/** SegmentedMenuTokens.kt (1.5.0 GA, VERSION 24.1.2) 逐值 */
export const M3_SEGMENTED_MENU_TOKENS = {
  activeContainerShape: 24,
  containerShape: M3_MENU_SHAPE_VALUES.large,       // CornerLarge=16
  groupPadding: 4,
  groupShape: M3_MENU_SHAPE_VALUES.small,           // CornerSmall=8
  inactiveContainerShape: M3_MENU_SHAPE_VALUES.small,
  horizontalContainerTopSpace: 8,
  horizontalContainerBottomSpace: 8,
  horizontalSegmentedGap: 2,
  horizontalIconOnlySegmentedGap: 4,
  horizontalItemBetweenSpace: 12,
  horizontalItemLeadingSpace: 12,
  horizontalItemTrailingSpace: 12,
  horizontalItemTopSpace: 6,
  horizontalItemBottomSpace: 6,
  horizontalIconOnlyItemLeadingSpace: 16,
  horizontalIconOnlyItemTrailingSpace: 16,
  horizontalIconOnlyItemTopSpace: 16,
  horizontalIconOnlyItemBottomSpace: 16,
  item: 44,
  itemBetweenSpace: 12,
  itemTopSpace: 8,
  itemBottomSpace: 8,
  itemLeadingSpace: 16,
  itemTrailingSpace: 16,
  itemLeadingIconSize: 20,
  itemTrailingIconSize: 20,
  itemShape: M3_MENU_SHAPE_VALUES.extraSmall,       // CornerExtraSmall=4
  itemSelectedShape: M3_MENU_SHAPE_VALUES.medium,   // CornerMedium=12
  itemFirstChildShape: M3_MENU_SHAPE_VALUES.medium,
  itemLastChildShape: M3_MENU_SHAPE_VALUES.medium,
  itemFirstChildInnerCorner: M3_MENU_SHAPE_VALUES.extraSmall,
  itemLastChildInnerCorner: M3_MENU_SHAPE_VALUES.extraSmall,
  segmentedGap: 2,
  containerElevation: 3,                            // ElevationTokens.Level2 → 3dp（Web 阴影适配）
  groupSpacing: 2,                                  // MenuDefaults.GroupSpacing
  dividerPaddingHorizontal: 12,                     // MenuDefaults.HorizontalDividerPadding
  dividerPaddingVertical: 2,
  groupLabelPaddingStart: 12,
  groupLabelPaddingEnd: 4,
  menuItemHorizontalPadding: 12,
  selectableItemVerticalPadding: 12,
  tonalElevation: 0,                                // MenuDefaults.TonalElevation = Level0
  shadowElevation: 3,                               // MenuTokens.ContainerElevation = Level2
  itemLabelTextFont: 'BodyLarge',
  itemSupportingTextFont: 'BodyMedium',
  itemTrailingSupportingTextFont: 'LabelSmall',
  itemFocusIndicatorColor: 'Secondary',
  groupContainerColor: 'SurfaceContainerLow',
} as const;

/** Standard / Vibrant 角色口径（StandardMenuTokens.kt / VibrantMenuTokens.kt，逐值列名） */
export const M3_MENU_ROLE_TOKENS = {
  standard: {
    containerColor: 'SurfaceContainerLow',
    itemContainerColor: 'SurfaceContainerLow',
    itemSelectedContainerColor: 'TertiaryContainer',
    buttonIconIconColor: 'OnSurfaceVariant',
    buttonSelectedIconIconColor: 'OnTertiaryContainer',
    iconButtonSelectedContainerColor: 'TertiaryContainer',
    itemLabelTextColor: 'OnSurface',
    itemLeadingIconColor: 'OnSurfaceVariant',
    source: 'StandardMenuTokens.kt (compose-material3-1.5.0-full-sources)',
  },
  vibrant: {
    containerColor: 'TertiaryContainer',
    itemColor: 'TertiaryContainer',
    buttonSelectedIconIconColor: 'OnTertiary',
    iconButtonSelectedContainerColor: 'Tertiary',
    itemLabelTextColor: 'OnTertiaryContainer',
    itemLeadingIconColor: 'OnTertiaryContainer',
    source: 'VibrantMenuTokens.kt (compose-material3-1.5.0-full-sources)',
  },
} as const;

export type MenuColorVariant = 'standard' | 'vibrant';
export const M3_MENU_FAST_SPATIAL: SpringConfig = M3_SPRING_EXPRESSIVE_FAST; // 800 / 0.6

const SHADOW_L2 = '0 2px 6px rgba(0,0,0,0.16), 0 2px 10px rgba(0,0,0,0.10)';
const spring = (target: number): SpringState => ({ value: target, velocity: 0, target });
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** MenuDefaults.leadingGroupShape / trailingGroupShape / middleGroupShape 的逐角数值 */
export function menuGroupCorners(index: number, count: number): [number, number, number, number] {
  const S = M3_MENU_SHAPE_VALUES;
  if (count === 1) return [S.large, S.large, S.large, S.large]; // standaloneGroupShape = ContainerShape
  if (index === 0) return [S.large, S.large, S.small, S.small];
  if (index === count - 1) return [S.small, S.small, S.large, S.large];
  return [S.small, S.small, S.small, S.small]; // middleGroupShape = GroupShape
}
/** MenuDefaults.leadingItemShape / middleItemShape / trailingItemShape */
export function menuItemCorners(index: number, count: number, selected: boolean): [number, number, number, number] {
  const S = M3_MENU_SHAPE_VALUES;
  if (selected) return [S.medium, S.medium, S.medium, S.medium]; // ItemSelectedShape = CornerMedium
  if (count === 1) return [S.extraSmall, S.extraSmall, S.extraSmall, S.extraSmall];
  if (index === 0) return [S.medium, S.medium, S.extraSmall, S.extraSmall];
  if (index === count - 1) return [S.extraSmall, S.extraSmall, S.medium, S.medium];
  return [S.extraSmall, S.extraSmall, S.extraSmall, S.extraSmall]; // ItemShape = CornerExtraSmall
}
const radiusCSS = (c: [number, number, number, number]) =>
  `${c[0]}px ${c[1]}px ${c[2]}px ${c[3]}px`;

export interface M3MenuItemSpec {
  key: string;
  label: string;
  supportingText?: string;
  trailingText?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}
export interface M3MenuGroupSpec {
  key: string;
  label?: string;
  items: M3MenuItemSpec[];
}

export interface M3NestedMenuProps {
  theme: M3ThemeTokens;
  groups: M3MenuGroupSpec[];
  variant?: MenuColorVariant;
  selectedKey?: string | null;
  onSelect?: (key: string) => void;
  ariaLabel?: string;
  className?: string;
}

/** 分组菜单（Nested / Grouped Menu）+ 分段列表项；内联容器，不做 Popup 定位链 */
export const M3NestedMenu: React.FC<M3NestedMenuProps> = ({
  theme, groups, variant = 'standard', selectedKey = null, onSelect, ariaLabel = '分组菜单', className = '',
}) => {
  const n = groups.length;
  // 分组形态 morph：Menu.kt L294 FastSpatial，逐组一个弹簧（hover → inactiveShape）
  const morphRef = useRef<SpringState[]>(groups.map(() => spring(0)));
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef(0);
  const [, force] = useState(0);

  const tick = useCallback((now: number) => {
    const dt = Math.min((now - (lastRef.current || now)) / 1000, 0.032);
    lastRef.current = now;
    let active = false;
    for (const s of morphRef.current) if (stepSpring(s, dt, M3_MENU_FAST_SPATIAL, 0.005)) active = true;
    force((v) => v + 1);
    rafRef.current = active ? requestAnimationFrame(tick) : null;
  }, []);
  const kick = useCallback(() => {
    if (rafRef.current === null) { lastRef.current = 0; rafRef.current = requestAnimationFrame(tick); }
  }, [tick]);
  useEffect(() => () => { if (rafRef.current !== null) cancelAnimationFrame(rafRef.current); }, []);

  const roles = M3_MENU_ROLE_TOKENS[variant];
  const containerColor = variant === 'standard' ? theme.surfaceContainerLow : theme.tertiaryContainer;
  const labelColor = variant === 'standard' ? theme.onSurface : theme.onTertiaryContainer;
  const iconColor = variant === 'standard' ? theme.onSurfaceVariant : theme.onTertiaryContainer;
  const selectedContainer = theme.tertiaryContainer;
  const selectedContent = theme.onTertiaryContainer;

  return (
    <div
      role="menu" aria-label={ariaLabel} aria-orientation="vertical"
      className={`select-none ${className}`}
      data-m3menu="" data-m3menu-variant={variant}
      style={{ display: 'inline-flex', flexDirection: 'column',
               gap: `${M3_SEGMENTED_MENU_TOKENS.groupSpacing}px`,
               padding: `${M3_SEGMENTED_MENU_TOKENS.groupPadding}px`,
               background: containerColor, color: labelColor,
               borderRadius: `${M3_SEGMENTED_MENU_TOKENS.containerShape}px`,
               boxShadow: SHADOW_L2, boxSizing: 'border-box', width: 280 }}
    >
      {groups.map((g, gi) => {
        const base = menuGroupCorners(gi, n);
        const inactive = menuGroupCorners(gi, n).map(() => M3_MENU_SHAPE_VALUES.small) as [number, number, number, number];
        const t = clamp01(morphRef.current[gi]?.value ?? 0);
        const corners = base.map((b, i) => b + (inactive[i] - b) * t) as [number, number, number, number];
        return (
          <div key={g.key} role="group" aria-label={g.label || g.key}
            data-m3menu-group={g.key} data-m3menu-morph={t.toFixed(3)}
            onPointerEnter={() => { morphRef.current[gi].target = 1; kick(); }}
            onPointerLeave={() => { morphRef.current[gi].target = 0; kick(); }}
            style={{ borderRadius: radiusCSS(corners), background: containerColor,
                     paddingTop: `${M3_SEGMENTED_MENU_TOKENS.horizontalContainerTopSpace}px`,
                     paddingBottom: `${M3_SEGMENTED_MENU_TOKENS.horizontalContainerBottomSpace}px`,
                     boxSizing: 'border-box', overflow: 'hidden' }}>
            {g.label && (
              <div data-m3menu-group-label="" style={{ paddingLeft: M3_SEGMENTED_MENU_TOKENS.groupLabelPaddingStart,
                paddingRight: M3_SEGMENTED_MENU_TOKENS.groupLabelPaddingEnd,
                fontSize: 11, lineHeight: '16px', color: iconColor, marginBottom: 2 }}>
                {g.label}
              </div>
            )}
            {g.items.map((it, ii) => {
              const selected = it.key === selectedKey;
              const c = menuItemCorners(ii, g.items.length, selected);
              return (
                <button key={it.key} type="button" role="menuitem"
                  aria-disabled={it.disabled || undefined} aria-checked={selected}
                  data-m3menu-item={it.key} data-m3menu-selected={String(selected)}
                  onClick={() => { if (!it.disabled) onSelect?.(it.key); }}
                  style={{
                    display: 'flex', alignItems: 'center', boxSizing: 'border-box',
                    width: '100%', minHeight: M3_SEGMENTED_MENU_TOKENS.item,
                    borderRadius: radiusCSS(c),
                    background: selected ? selectedContainer : 'transparent',
                    color: selected ? selectedContent : labelColor,
                    border: 'none', cursor: it.disabled ? 'default' : 'pointer',
                    opacity: it.disabled ? 0.38 : 1,
                    paddingLeft: M3_SEGMENTED_MENU_TOKENS.itemLeadingSpace,
                    paddingRight: M3_SEGMENTED_MENU_TOKENS.itemTrailingSpace,
                    paddingTop: M3_SEGMENTED_MENU_TOKENS.itemTopSpace,
                    paddingBottom: M3_SEGMENTED_MENU_TOKENS.itemBottomSpace,
                    gap: M3_SEGMENTED_MENU_TOKENS.itemBetweenSpace,
                    fontSize: 16, lineHeight: '24px', textAlign: 'left', fontFamily: 'inherit',
                  }}>
                  <span style={{ width: M3_SEGMENTED_MENU_TOKENS.itemLeadingIconSize,
                                 height: M3_SEGMENTED_MENU_TOKENS.itemLeadingIconSize,
                                 display: 'inline-flex', flex: 'none', color: selected ? selectedContent : iconColor }}>
                    {it.icon}
                  </span>
                  <span style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                    <span>{it.label}</span>
                    {it.supportingText && (
                      <span style={{ fontSize: 14, lineHeight: '20px', opacity: 0.8 }}>{it.supportingText}</span>
                    )}
                  </span>
                  {it.trailingText && (
                    <span style={{ fontSize: 11, lineHeight: '16px', opacity: 0.8 }}>{it.trailingText}</span>
                  )}
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

const DEMO_GROUPS: M3MenuGroupSpec[] = [
  { key: 'edit', label: '编辑', items: [
    { key: 'copy', label: '复制', supportingText: '复制到剪贴板', trailingText: 'Ctrl+C', icon: <ContentCopy size={20} aria-hidden="true" /> },
    { key: 'share', label: '分享', trailingText: 'Ctrl+S', icon: <Share2 size={20} aria-hidden="true" /> },
  ] },
  { key: 'organize', label: '整理', items: [
    { key: 'star', label: '收藏', icon: <Star size={20} aria-hidden="true" /> },
    { key: 'more', label: '更多', disabled: true, icon: <MoreVertical size={20} aria-hidden="true" /> },
  ] },
  { key: 'view', items: [
    { key: 'expand', label: '展开全部', icon: <ChevronRight size={20} aria-hidden="true" /> },
    { key: 'collapse', label: '收起全部', icon: <ChevronDown size={20} aria-hidden="true" /> },
  ] },
];

/** 演示廊：Standard / Vibrant 切换、分组形态 morph、选中态、键盘可达 */
export const M3NestedMenuGallery: React.FC<{ theme: M3ThemeTokens }> = ({ theme }) => {
  const [variant, setVariant] = useState<MenuColorVariant>('standard');
  const [selected, setSelected] = useState<string | null>('copy');
  return (
    <div className="rounded-xl border p-6" style={{ borderColor: theme.outlineVariant }}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold" style={{ color: theme.onSurface }}>
          Nested Menu · Segmented List Item
        </h3>
        <span className="font-mono text-[10px]" style={{ color: theme.onSurfaceVariant }}>
          Compose Material 3 1.5.0 GA · SegmentedMenuTokens 24.1.2 · Standard / Vibrant
        </span>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <button type="button" data-testid="menu-variant-toggle"
          onClick={() => setVariant((v) => v === 'standard' ? 'vibrant' : 'standard')}
          style={{ background: theme.secondaryContainer, color: theme.onSecondaryContainer,
                   border: 'none', borderRadius: 9999, padding: '8px 16px', cursor: 'pointer' }}>
          配色：{variant}
        </button>
        <span data-testid="menu-selected" className="text-[11px]" style={{ color: theme.onSurfaceVariant }}>
          已选：{selected ?? '—'}
        </span>
      </div>
      <div className="mt-4 flex justify-center rounded-lg py-10"
        style={{ backgroundColor: theme.surfaceContainerLow }}>
        <M3NestedMenu theme={theme} groups={DEMO_GROUPS} variant={variant}
          selectedKey={selected} onSelect={setSelected} />
      </div>
      <p className="mt-3 text-[11px] leading-relaxed" style={{ color: theme.onSurfaceVariant }}>
        分组间距 2dp、容器圆角 16dp、组圆角 8dp（首/尾组上 16/下 8 与反向）、
        列表项 44dp 高、图标 20dp、左右 16dp、间距 12dp、选中圆角 12dp。
        悬停分组触发 FastSpatial (800/0.6) 形态 morph，可中途反向；
        Standard 与 Vibrant 容器色分别取 SurfaceContainerLow 与 TertiaryContainer 派生角色。
      </p>
    </div>
  );
};
