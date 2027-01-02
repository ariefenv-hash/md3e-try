"use client";
/**
 * Material 3 Expressive FloatingActionButtonMenu / ToggleFloatingActionButton —— Web 忠实转译
 *
 * 真源（**锁定 Compose Material 3 1.5.0 稳定版 GA**，第 62 轮 R62 组件轮）：
 *  - `docs/reference/m3e-official/ga15__FloatingActionButtonMenu.kt` (32,091 B, sha256 `526e4a6f…`)
 *  - `docs/reference/m3e-official/ga15__FabMenuBaselineTokens.kt` (2,125 B, `25ff6dd1…`)
 *  - `compose-material3-1.5.0-full-sources/.../tokens/{FabBaselineTokens,FabPrimaryContainerTokens,
 *    StandardMotionTokens,ExpressiveMotionTokens}.kt`（`full-unpacked-MANIFEST.tsv` 索引定位，
 *    展开件本体在离线归档盘）
 *
 * 【逐值清单】
 *  FabMenuBaselineTokens：CloseButtonContainer{Height,Width}=56dp、CornerFull、
 *    CloseButtonIconSize=20dp、CloseButtonBetweenSpace=8dp、CloseButtonContainerElevation=Level3；
 *    ListItemContainerHeight=56dp、CornerFull、ListItemContainerElevation=Level3、
 *    ListItemBetweenSpace=4dp、ListItemIconSize=24dp、ListItemIconLabelSpace=8dp、
 *    ListItemLeadingSpace=ListItemTrailingSpace=24dp。
 *  FloatingActionButtonMenu.kt 私有常量 L714-754：FabInitialSize=FabBaselineTokens.ContainerHeight
 *    (56)、FabInitialCornerRadius=16dp、FabInitialIconSize=24dp、FabFinalSize=56、
 *    FabFinalCornerRadius=56/2=28dp、FabFinalIconSize=20dp、
 *    FabMenuPaddingHorizontal=16dp、FabMenuPaddingBottom=CloseButtonBetweenSpace=8dp、
 *    FabMenuButtonPaddingBottom=16dp、FabMenuItemMinWidth/Height=56、
 *    FabMenuItemContentPadding{Start,End}=24dp、FabMenuItemContentSpacingHorizontal=8dp。
 *  FabPrimaryContainerTokens.ContainerElevation=ElevationTokens.Level3。
 *
 * 【动画（全部可中途改道，使用 `aosp/spring.ts` 的 stepSpring 同一物理引擎）】
 *  - stagger 可见项数：L208 `MotionSchemeKeyTokens.SlowEffects`（800/1.0），
 *    SpringSpec<Int> 另加 visibilityThreshold=1（L209-216）；L253 targetItemCount =
 *    expanded ? itemCount : 0；L283 `itemVisible = index >= itemCount - staggerValue`
 *    → **从最底部一项往上次第出现**，本实现逐式保留。
 *  - 单项宽度：L342 `FastSpatial`（Expressive 800/0.6）；alpha：L343 `FastEffects`
 *    （3800/1.0）；L361/L368 animateTo；L394 sizeIn(minWidth=56, minHeight=56)；
 *    L378 shape=CornerFull；容器色 primaryContainer、内容 contentColorFor → onPrimaryContainer
 *    （L334-336），字型 titleMedium（L410-412）。
 *  - ToggleFAB checkedProgress：L457-461 `FastSpatial`；containerColor lerp
 *    primaryContainer→primary、iconColor lerp onPrimaryContainer→onPrimary（L580-590, L630-636）；
 *    containerSize lerp 56→56、corner lerp 16→28、iconSize lerp 24→20（L594-626）；
 *    contentAlignment 默认 TopEnd，icon 在 50% checked progress 换 Close 造型（L440 注释）。
 *  数值来自 `ExpressiveMotionTokens.kt` L28-33 / `StandardMotionTokens.kt` L26-31：
 *    SpringFastEffects{Stiffness,Damping}=3800/1.0、SpringSlowEffects=800/1.0；
 *    FastSpatial 沿用项目既有 `M3_SPRING_EXPRESSIVE_FAST` (800/0.6)。
 *
 * 【A 层边界】本文件全部几何 / 颜色 / 弹簧取值有官方行号可查，属 A 层真源移植；
 * `docs/设计纪律增补.md` 的十项标准、`<300ms`、禁 ease-in 只管 B 层自加动画，不适用。
 *
 * 【Web 适配（如实登记，不冒充逐值一致）】
 *  ① 【第 66 轮升级，原留口已关闭】颜色 lerp 由 sRGB 通道插值升级为 **Oklab lerp**
 *     （`aosp/oklab.ts::lerpHexOklab`），与 Compose `androidx.compose.ui.graphics.lerp`
 *     / `ColorSpaces.Oklab` 同源；两端角色值不变，中间帧不再发灰/偏紫。
 *     对应 `docs/留口交付清单.md` §2.1 → §7.10（已关闭）。
 *     注：`dynamicColor.ts::linearized` 的 2.2 幂属 ArgbEvaluatorCompat 口径，不复用。
 *  ② Compose 的 `Layout` / `HorizontalRuler` / `MenuItemRuler` / `placeWithLayer` 用
 *     flex 列 + 逐项弹簧值驱动 width/alpha 表达；几何常量逐值保留。
 *  ③ `isTraversalGroup` / `traversalIndex=-0.9` / `onKeyEvent` focusRequester 语义
 *     映射为 role=menu/menuitem + Tab / ArrowDown 焦点接管（Web a11y 适配）。
 *  ④ 高程 Level3 以 CSS box-shadow 表达（源码为 Surface tonal elevation），属既有 Web 适配口径。
 *  ⑤ 未纳入 L219-252 `itemsNeedVerticalScroll` 超高滚动分支与 FabMedium/Large 尺寸重载，
 *     属范围裁剪，非网页端能力限制。
 *
 * 【版本差异登记】`1.6.0-alpha03` 的 `FloatingActionButtonMenu.kt` 为 35,581 B
 * （GA 32,091 B），L219 把 stagger 改名为 `slowEffects`、L323 新增 `targetItemCount < 0`
 * 分支；本组件按 **1.5.0 GA** 口径，引用必须写明版本。
 * 零 `@material/web`、零官方 Web Components、零 CDN 运行时、零 npm 图标包。
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { type M3ThemeTokens } from '../aosp/dynamicColor';
import { lerpHexOklab } from '../aosp/oklab';
import { M3_SPRING_EXPRESSIVE_FAST, stepSpring, type SpringConfig, type SpringState } from '../aosp/spring';
import { CloseSmall, ContentCopy, ContentPaste, Plus, Share2, Star } from '../icons';

/** FabMenuBaselineTokens.kt + FloatingActionButtonMenu.kt L714-754 逐值 */
export const M3_FAB_MENU_TOKENS = {
  closeButtonSize: 56,
  closeButtonCorner: 28, // CornerFull（56/2）
  closeButtonIconSize: 20,
  closeButtonBetweenSpace: 8,
  listItemHeight: 56,
  listItemMinWidth: 56,
  listItemCorner: 28, // CornerFull
  listItemBetweenSpace: 4,
  listItemIconSize: 24,
  listItemIconLabelSpace: 8,
  listItemLeadingSpace: 24,
  listItemTrailingSpace: 24,
  initialFabSize: 56,
  initialFabCorner: 16,
  initialIconSize: 24,
  finalFabSize: 56,
  finalFabCorner: 28,
  finalIconSize: 20,
  paddingHorizontal: 16,
  paddingBottom: 8,
  buttonPaddingBottom: 16,
  elevationLevel3: 6, // ElevationTokens.Level3 → 6dp（CSS 阴影为 Web 适配）
} as const;

/** MotionScheme 1.5.0 GA 弹簧（Expressive 方案） */
export const M3_FAB_MENU_SPRINGS: Record<'fastSpatial' | 'fastEffects' | 'slowEffects', SpringConfig> = {
  fastSpatial: M3_SPRING_EXPRESSIVE_FAST, // ExpressiveMotionTokens.SpringFastSpatial（复用项目既有常量）
  fastEffects: { stiffness: 3800, dampingRatio: 1.0 }, // SpringFastEffects
  slowEffects: { stiffness: 800, dampingRatio: 1.0 }, // SpringSlowEffects
};

const LEVEL3_SHADOW = '0 3px 6px rgba(0,0,0,0.18), 0 3px 12px rgba(0,0,0,0.10)';

/* 第 66 轮：颜色过渡走 `aosp/oklab.ts` 的 Oklab lerp（由 drop-in/index.ts 聚合导出，
   不在本文件重复 re-export，避免 ES module `export *` 同名歧义）。 */
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const spring = (target: number): SpringState => ({ value: target, velocity: 0, target });

export interface M3FabMenuItemSpec {
  key: string;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface M3FabMenuProps {
  theme: M3ThemeTokens;
  items: M3FabMenuItemSpec[];
  expanded: boolean;
  onExpandedChange: (open: boolean) => void;
  onSelect?: (key: string) => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * 单个 FAB Menu 的完整交互：ToggleFAB + 交错菜单列。
 * 容器用 relative（不 fixed），由宿主决定定位；水平对齐固定 End（源码默认 Alignment.End）。
 */
export const M3FabMenu: React.FC<M3FabMenuProps> = ({
  theme, items, expanded, onExpandedChange, onSelect, ariaLabel = '新建', className = '',
}) => {
  const n = items.length;
  const staggerRef = useRef<SpringState>(spring(expanded ? n : 0));
  const widthRef = useRef<SpringState[]>(items.map(() => spring(expanded ? 1 : 0)));
  const alphaRef = useRef<SpringState[]>(items.map(() => spring(expanded ? 1 : 0)));
  const progressRef = useRef<SpringState>(spring(expanded ? 1 : 0));
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef(0);
  const [, force] = useState(0);
  const firstItemRef = useRef<HTMLButtonElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  const tick = useCallback((now: number) => {
    const dt = Math.min((now - (lastRef.current || now)) / 1000, 0.032);
    lastRef.current = now;
    let active = false;
    // stagger 是 Int 动画，阈值按源码 visibilityThreshold=1
    if (stepSpring(staggerRef.current, dt, M3_FAB_MENU_SPRINGS.slowEffects, 1)) active = true;
    if (stepSpring(progressRef.current, dt, M3_FAB_MENU_SPRINGS.fastSpatial, 0.005)) active = true;
    const visibleCount = Math.round(staggerRef.current.value);
    for (let i = 0; i < n; i++) {
      const target = i >= n - visibleCount ? 1 : 0;
      widthRef.current[i].target = target;
      alphaRef.current[i].target = target;
      if (stepSpring(widthRef.current[i], dt, M3_FAB_MENU_SPRINGS.fastSpatial, 0.005)) active = true;
      if (stepSpring(alphaRef.current[i], dt, M3_FAB_MENU_SPRINGS.fastEffects, 0.005)) active = true;
    }
    force((v) => v + 1);
    rafRef.current = active ? requestAnimationFrame(tick) : null;
  }, [n]);

  const kick = useCallback(() => {
    staggerRef.current.target = expanded ? n : 0;
    progressRef.current.target = expanded ? 1 : 0;
    if (rafRef.current === null) {
      lastRef.current = 0;
      rafRef.current = requestAnimationFrame(tick);
    }
  }, [expanded, n, tick]);

  useEffect(() => { kick(); }, [kick]);
  useEffect(() => () => { if (rafRef.current !== null) cancelAnimationFrame(rafRef.current); }, []);

  // 源码 onKeyEvent：展开态下 Tab / DirectionDown 把焦点交给菜单列首项（Web a11y 适配③）
  const onButtonKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (expanded && (e.key === 'Tab' && !e.shiftKey || e.key === 'ArrowDown')) {
      e.preventDefault();
      firstItemRef.current?.focus();
    }
  };
  const onRootKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && expanded) {
      e.stopPropagation();
      onExpandedChange(false);
      buttonRef.current?.focus();
    }
  };

  const p = clamp01(progressRef.current.value);
  const fabSize = M3_FAB_MENU_TOKENS.initialFabSize +
    (M3_FAB_MENU_TOKENS.finalFabSize - M3_FAB_MENU_TOKENS.initialFabSize) * p;
  const fabCorner = M3_FAB_MENU_TOKENS.initialFabCorner +
    (M3_FAB_MENU_TOKENS.finalFabCorner - M3_FAB_MENU_TOKENS.initialFabCorner) * p;
  const iconSize = M3_FAB_MENU_TOKENS.initialIconSize +
    (M3_FAB_MENU_TOKENS.finalIconSize - M3_FAB_MENU_TOKENS.initialIconSize) * p;
  const fabBg = lerpHexOklab(theme.primaryContainer, theme.primary, p);
  const fabFg = lerpHexOklab(theme.onPrimaryContainer, theme.onPrimary, p);

  return (
    <div
      className={`relative select-none ${className}`}
      onKeyDown={onRootKeyDown}
      style={{ padding: `0 ${M3_FAB_MENU_TOKENS.paddingHorizontal}px`, display: 'inline-flex',
               flexDirection: 'column', alignItems: 'flex-end' }}
      data-m3fabmenu=""
    >
      {/* 菜单列：从底部往上次第出现（L283 itemVisible = index >= itemCount - stagger） */}
      <div
        role="menu"
        aria-orientation="vertical"
        aria-label={ariaLabel}
        aria-hidden={!expanded}
        data-m3fabmenu-column=""
        style={{ display: 'flex', flexDirection: 'column',
                 gap: `${M3_FAB_MENU_TOKENS.listItemBetweenSpace}px`,
                 alignItems: 'flex-end',
                 paddingBottom: `${M3_FAB_MENU_TOKENS.paddingBottom}px`,
                 pointerEvents: expanded ? 'auto' : 'none' }}
      >
        {items.map((it, i) => {
          const w = clamp01(widthRef.current[i]?.value ?? 0);
          const a = clamp01(alphaRef.current[i]?.value ?? 0);
          return (
            <button
              key={it.key}
              ref={i === 0 ? firstItemRef : undefined}
              type="button"
              role="menuitem"
              tabIndex={expanded && w > 0.5 ? 0 : -1}
              aria-disabled={it.disabled || undefined}
              data-m3fabmenu-item={it.key}
              data-alpha={a.toFixed(3)}
              onClick={() => {
                if (it.disabled) return;
                onSelect?.(it.key);
                onExpandedChange(false);
                buttonRef.current?.focus();
              }}
              style={{
                // 源码：布局宽 = placeable.width * widthAnim（End 对齐 + clipToBounds）；
                // minWidth=56 逐值，其余自然宽部分为 Web 文本余量近似（见 Web 适配②）
                width: `${(M3_FAB_MENU_TOKENS.listItemMinWidth + 44 * w)}px`,
                height: `${M3_FAB_MENU_TOKENS.listItemHeight}px`,
                borderRadius: `${M3_FAB_MENU_TOKENS.listItemCorner}px`,
                backgroundColor: theme.primaryContainer,
                color: theme.onPrimaryContainer,
                boxShadow: LEVEL3_SHADOW,
                opacity: a,
                overflow: 'hidden',
                border: 'none',
                padding: `0 ${M3_FAB_MENU_TOKENS.listItemTrailingSpace}px 0 ${M3_FAB_MENU_TOKENS.listItemLeadingSpace}px`,
                display: 'flex', alignItems: 'center', justifyContent: 'flex-end',
                gap: `${M3_FAB_MENU_TOKENS.listItemIconLabelSpace}px`,
                fontSize: '16px', lineHeight: '24px', fontWeight: 500,
                whiteSpace: 'nowrap', cursor: it.disabled ? 'default' : 'pointer',
                flex: 'none',
              }}
            >
              <span style={{ width: M3_FAB_MENU_TOKENS.listItemIconSize,
                             height: M3_FAB_MENU_TOKENS.listItemIconSize,
                             display: 'inline-flex', flex: 'none' }}>
                {it.icon}
              </span>
              <span>{it.label}</span>
            </button>
          );
        })}
      </div>

      {/* ToggleFloatingActionButton：尺寸 56、圆角 16→28、色 primaryContainer→primary、图标 24→20 */}
      <button
        ref={buttonRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={expanded}
        aria-haspopup="menu"
        data-m3fabmenu-toggle=""
        onClick={() => onExpandedChange(!expanded)}
        onKeyDown={onButtonKeyDown}
        style={{
          width: `${fabSize}px`, height: `${fabSize}px`,
          borderRadius: `${fabCorner}px`,
          backgroundColor: fabBg, color: fabFg,
          boxShadow: LEVEL3_SHADOW,
          marginBottom: `${M3_FAB_MENU_TOKENS.buttonPaddingBottom}px`,
          border: 'none', display: 'inline-flex',
          alignItems: 'center', justifyContent: 'center',
          cursor: 'pointer', flex: 'none',
        }}
      >
        <span style={{ width: iconSize, height: iconSize, display: 'inline-flex' }}>
          {p >= 0.5
            ? <CloseSmall size={iconSize} aria-hidden="true" />
            : <Plus size={iconSize} aria-hidden="true" />}
        </span>
      </button>
    </div>
  );
};

const DEFAULT_ITEMS: M3FabMenuItemSpec[] = [
  { key: 'copy', label: '复制', icon: <ContentCopy size={24} aria-hidden="true" /> },
  { key: 'paste', label: '粘贴', icon: <ContentPaste size={24} aria-hidden="true" /> },
  { key: 'share', label: '分享', icon: <Share2 size={24} aria-hidden="true" /> },
  { key: 'favorite', label: '收藏', icon: <Star size={24} aria-hidden="true" /> },
];

/** 演示廊：主题派生、展开/收起、Escape、焦点接管、逐项选择 */
export const M3FabMenuGallery: React.FC<{ theme: M3ThemeTokens }> = ({ theme }) => {
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState('—');
  return (
    <div className="rounded-xl border p-6" style={{ borderColor: theme.outlineVariant }}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold" style={{ color: theme.onSurface }}>
          FAB Menu（M3 Expressive）
        </h3>
        <span className="font-mono text-[10px]" style={{ color: theme.onSurfaceVariant }}>
          Compose Material 3 1.5.0 GA · FabMenuBaselineTokens · SlowEffects/FastSpatial/FastEffects
        </span>
      </div>
      <div className="mt-4 flex justify-end rounded-lg py-10"
        style={{ backgroundColor: theme.surfaceContainerLow }}>
        <M3FabMenu
          theme={theme} items={DEFAULT_ITEMS} expanded={open} onExpandedChange={setOpen}
          onSelect={(k) => setLast(k)} ariaLabel="新建"
        />
      </div>
      <p className="mt-3 text-[11px] leading-relaxed" style={{ color: theme.onSurfaceVariant }}>
        点击 FAB 展开：底部一项先出现、按 SlowEffects (800/1.0) 交错上推；单项宽度走 FastSpatial
        (800/0.6)、透明度走 FastEffects (3800/1.0)，中途反向可改道。FAB 圆角 16→28dp、
        图标 24→20dp、容器色 primaryContainer→primary 同步由 FastSpatial 驱动。
        Escape 收起、Tab / ↓ 进入菜单首项。最近选择：{last}。
      </p>
    </div>
  );
};
