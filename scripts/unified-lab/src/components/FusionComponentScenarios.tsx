"use client";
/**
 * FusionComponentScenarios —— smin 吸附融合在真实组件里的落点（§25）
 * ============================================================================
 * 用户：「进一步寻找液体吸附效果，液滴可以用在哪些组件的场景里，而不是真的弄几个液滴」。
 * 资料核对后的结论是：GlassEffectContainer / glassEffectUnion 从来不是"画几个圆水滴"，
 * 而是给**功能层的控件与导航**做形状合并。官方落点：
 *   · Apple《采用 Liquid Glass》：Liquid Glass 是「控制与导航的功能层」——tab bars、
 *     sidebars、toolbars、segmented controls；滑块/开关的旋钮在交互期间变为玻璃；
 *     按钮会流畅地变换为菜单和弹出框；明确「不要用在内容层」。
 *   · Apple《将 Liquid Glass 应用于自定义视图》：容器 spacing 越大，视图在过渡期间
 *     越早混合合并；glassEffectUnion 让静止态也构成单一连续胶囊。
 *   · AppKit WWDC25-310：多个工具栏按钮自动组合到一块玻璃，分段控件分到各自玻璃元素；
 *     NSGlassEffectContainerView.spacing 控制融合。
 *   · Apple Landmarks 工具栏示例：ToolbarSpacer(.fixed) + ToolbarItemGroup 按逻辑分组。
 *   · M3 Expressive：connected button group 取代 segmented button；button groups 的
 *     pressed neighbor compresses；floating/docked toolbar（3–6 动作）；FAB menu（2–5 动作）。
 *
 * 因此本组件把同一套 GlassFieldScope 合并场用在 4 类真实控件上；成员只是"形状注册 +
 * 命中区"，唯一光学层仍是容器合并层（§23 口径）。切换形态时以 rAF 逐帧同步几何，
 * 让合并场随成员间距变形、融合、分离（容器 spacing 语义），而不是重画液滴。
 */
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { hexWithAlpha, type M3ThemeTokens } from '../aosp/dynamicColor';
import type { GlassMaterial } from '../glass/dessertTheme';
import { GlassFieldScope, useGlassFieldActions } from '../glass/GlassFieldScope';
import { MOTION_FIELD_MS, MOTION_EASE, motionTransition } from '../glass/motionTransitions';
import { DRAG_TENSION, DRAG_SETTLE_MS, DRAG_SETTLE_EASE, rubberBand2, dragTravelLimit } from '../glass/dragPhysics';
import { Eraser, Edit3 } from '../icons';

interface SceneMember {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  /** 选中态只改文字层级，不改玻璃形状（形状由合并场统一给出） */
  selected?: boolean;
}

interface SceneDef {
  id: string;
  title: string;
  source: string;
  note: string;
  spacing: number;
  /** §31 拖拽吸附策略：默认两个小圆块，按住其一移动拖拽时才产生吸附 */
  drag?: boolean;
  membersFor: (expanded: boolean, selected: number, drag?: { dx: number; dy: number }) => SceneMember[];
  /** 展开态说明文字 */
  expandedLabel: string;
  collapsedLabel: string;
}

const SCENES: SceneDef[] = [
  {
    id: 'button-group',
    title: '连接按钮组 · Connected button group',
    source: 'M3 Expressive 取代 segmented button · Apple glassEffectUnion 静止态单一胶囊',
    note: '3 个视图模式按钮间距小于容器 spacing，静止即合成一块连续玻璃；切换选中时组内形状随间距微调。',
    spacing: 26,
    collapsedLabel: '组：网格 / 列表',
    expandedLabel: '组：网格 / 列表 / 分栏',
    membersFor: (expanded, selected) => {
      const base = [
        { id: 'grid', label: '▦ 网格' },
        { id: 'list', label: '▤ 列表' },
      ];
      const items = expanded ? [...base, { id: 'columns', label: '▥ 分栏' }] : base;
      return items.map((m, i) => ({
        id: m.id, x: 24 + i * 82, y: 18, w: 76, h: 40, label: m.label, selected: i === selected,
      }));
    },
  },
  {
    id: 'toolbar-group',
    title: '工具栏逻辑分组 · ToolbarItemGroup',
    source: 'Apple Landmarks「将工具栏项目按逻辑分组」+ AppKit 自动按逻辑合并玻璃',
    note: '组内紧贴（union 成一块玻璃），组间用 ToolbarSpacer(.fixed) 拉开到 spacing 之外，两组各自独立。',
    spacing: 18,
    collapsedLabel: '两组各自独立',
    expandedLabel: '间距收窄 → 两组开始互融',
    membersFor: (expanded) => {
      const gap = expanded ? 20 : 56;
      return [
        { id: 'fav', x: 24, y: 18, w: 44, h: 40, label: '★' },
        { id: 'share', x: 70, y: 18, w: 44, h: 40, label: '↗' },
        { id: 'sort', x: 116 + gap, y: 18, w: 44, h: 40, label: '⇅' },
        { id: 'info', x: 162 + gap, y: 18, w: 44, h: 40, label: 'ⓘ' },
      ];
    },
  },
  {
    id: 'floating-toolbar',
    title: '浮动工具栏 · Floating toolbar',
    source: 'M3 Expressive floating toolbar（3–6 个上下文动作）+ 容器过渡期形状变形',
    note: '点击展开时第 4、5 个动作从工具条内"流出"；成员间距变化让合并场实时拉出颈部再分离。',
    spacing: 30,
    collapsedLabel: '收起（3 动作）',
    expandedLabel: '展开（5 动作）',
    membersFor: (expanded) => {
      const items = expanded
        ? ['✎', '✂', '↻', '⌕', '⋯']
        : ['✎', '✂', '↻'];
      return items.map((label, i) => ({
        id: `tool-${i}`, x: 24 + i * (expanded ? 52 : 78), y: 18, w: 44, h: 40, label,
      }));
    },
  },
  {
    id: 'fab-menu',
    title: 'FAB 菜单 · 按钮变换为菜单',
    source: 'Apple「按钮流畅地变换为菜单和弹出框」+ M3 Expressive FAB menu（2–5 动作）',
    note: 'FAB 与展开出的动作项同处一个容器：展开时从单一圆形融出连续胶囊，收起时缩回圆形。',
    spacing: 32,
    collapsedLabel: '收起：单一 FAB',
    expandedLabel: '展开：3 个相关动作',
    membersFor: (expanded) => {
      const fab = { id: 'fab', x: 24, y: 12, w: 52, h: 52, label: '＋' };
      if (!expanded) return [fab];
      return [
        fab,
        { id: 'act-1', x: 84, y: 18, w: 64, h: 40, label: '编辑' },
        { id: 'act-2', x: 152, y: 18, w: 64, h: 40, label: '分享' },
        { id: 'act-3', x: 220, y: 18, w: 64, h: 40, label: '归档' },
      ];
    },
  },
  {
    id: 'drag-merge',
    title: '工具栏分组 · 按住拖拽才吸附（§31 新策略）',
    source: 'Apple GlassEffectContainer.spacing 反应范围 + 用户所述「两个小圆块，按住其一移动才融合」',
    note: '默认两块彼此分离、静止不融合；按住任一小圆块拖动，进入 spacing 反应范围时长出颈部，松手可继续把玩。移动端 touch-action:none，不会被页面滚动抢手势。',
    spacing: 30,
    drag: true,
    collapsedLabel: '两块分离 · 无吸附',
    expandedLabel: '拖近 → 颈部融合',
    // 【§32 重新设计】两个圆形组件固定：坐标恒定，长按其中一个只是临时位移，
    // 松手直接回原位；颈部拉伸由 rubberBand 的渐近上限约束，不再提交位移。
    membersFor: () => [
      { id: 'orb-a', x: 24, y: 20, w: 44, h: 44, label: '橡皮擦' },
      { id: 'orb-b', x: 196, y: 20, w: 44, h: 44, label: '铅笔' },
    ],
  },
];

interface FusionSceneProps {
  theme: M3ThemeTokens;
  material: GlassMaterial;
  blurPx: number;
  scene: SceneDef;
}

const FusionScene: React.FC<FusionSceneProps> = ({ theme, material, blurPx, scene }) => {
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState(0);
  const members = scene.membersFor(expanded, selected);
  const memberKey = members.map((m) => `${m.id}:${m.x},${m.y},${m.w},${m.h}`).join('|');

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h4 className="font-display text-sm font-bold" style={{ color: theme.onSurface }}>
          {scene.title}
        </h4>
        <span className="font-mono text-[11px] font-semibold tabular-nums" style={{ color: theme.onSurfaceVariant }}>
          spacing={scene.spacing}px · k={scene.spacing * 2}px
        </span>
      </div>
      <p className="text-[13px] leading-relaxed" style={{ color: theme.onSurfaceVariant }}>
        {scene.note}
      </p>
      <div
        className="relative overflow-hidden rounded-2xl border"
        style={{ borderColor: theme.outlineVariant }}
      >
        <GlassFieldScope
          live
          spacing={scene.spacing}
          tier="control"
          bezel={16}
          renderFieldLayer={material !== 'matte'}
          fieldTint={hexWithAlpha(theme.primaryContainer, 0.30)}
          fieldBlurPx={Math.max(2, Math.round(blurPx * 0.24))}
          appearanceKey={`scene-${material}-${theme.variant}-${theme.isDark ? 'd' : 'l'}`}
          layoutKey={memberKey}
          className="relative"
          style={{ width: 320 }}
        >
          {scene.drag
            ? <DragMergeMembers theme={theme} spacing={scene.spacing} />
            : <SceneMembers
                theme={theme}
                members={members}
                onSelect={scene.id === 'button-group' ? setSelected : undefined}
              />}
        </GlassFieldScope>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="text-sm font-semibold rounded-full px-3 py-1.5 border"
          style={{ color: theme.onPrimaryContainer, backgroundColor: theme.primaryContainer, borderColor: theme.outlineVariant }}
        >
          {expanded ? scene.expandedLabel : scene.collapsedLabel} · 点击切换
        </button>
        <span className="text-xs font-medium" style={{ color: theme.onSurfaceVariant }}>
          {scene.source}
        </span>
      </div>
    </div>
  );
};

/** 成员节点：只注册形状与命中区，零底色/零边框/零投影（§23 口径）；
 *  过渡期用 rAF 逐帧同步几何，让合并场随 spacing 变形融合/分离。 */
const SceneMembers: React.FC<{
  theme: M3ThemeTokens;
  members: SceneMember[];
  onSelect?: (i: number) => void;
}> = ({ theme, members, onSelect }) => {
  const actions = useGlassFieldActions();
  const prefix = useId();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const key = members.map((m) => `${m.id}:${m.x},${m.y},${m.w},${m.h}`).join('|');

  useEffect(() => {
    for (const m of members) {
      const el = refs.current[m.id];
      if (el) actions.registerMember(`${prefix}-${m.id}`, el);
    }
    return () => {
      for (const m of members) actions.unregisterMember(`${prefix}-${m.id}`);
    };
  }, [actions, prefix, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const firstKey = useRef(key);
  useEffect(() => {
    if (firstKey.current === key) return; // 初始挂载不跑逐帧同步
    firstKey.current = key;
    let raf = 0;
    const start = performance.now();
    const DURATION = MOTION_FIELD_MS;
    const tick = () => {
      actions.syncMembers(true);
      if (performance.now() - start < DURATION) raf = requestAnimationFrame(tick);
      else actions.settle();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [actions, key]);

  const memberTransition = motionTransition(
    ['left', 'top', 'width', 'height', 'color', 'opacity'], MOTION_FIELD_MS, MOTION_EASE);

  return (
    <div className="relative select-none" style={{ height: 76, width: 320 }}>
      {members.map((m, i) => (
        <button
          key={m.id}
          ref={(el) => { refs.current[m.id] = el; }}
          type="button"
          aria-label={m.label}
          onClick={onSelect ? () => onSelect(i) : undefined}
          className="absolute z-10 flex items-center justify-center rounded-full cursor-pointer"
          style={{
            left: m.x,
            top: m.y,
            width: m.w,
            height: m.h,
            backgroundColor: 'transparent',
            border: '0px solid transparent',
            boxShadow: 'none',
            color: m.selected ? theme.primary : theme.onSurface,
            fontSize: m.w > 60 ? 13 : 17,
            fontWeight: m.selected ? 800 : 600,
            transition: memberTransition,
            touchAction: 'manipulation',
          }}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
};

/**
 * 【§32 重新设计】固定圆形组件 + 长按拖拽 + 松手回原位 + 橡皮筋拉伸上限
 * --------------------------------------------------------------------------
 * 考证结论（详见 GLASS-LAB §32.1）：
 *  · Apple《将 Liquid Glass 应用于自定义视图》的示例正是「橡皮擦 ↔ 铅笔」
 *    两个视图在 GlassEffectContainer(spacing:40) 内过渡变形；故用 Eraser/Edit3
 *    两个**真实实验图标**，成员节点只注册形状与命中区，圆形底板由容器合并场给出，
 *    绝不在演示里画圆点字符充数。
 *  · iOS/第三方 `rubberBand` 双曲阻尼：越拉越重、渐近上限 `limit`，
 *    "The result never passes limit"；`limit = 初始间距 − spacing`，颈部不无限拉长。
 *  · 拖动中关 transition 跟手零延迟，松手才开 380ms 回弹；pointercancel
 *    回拖动前位置、不提交中途位移。
 *  · samasante：几何由 motion values 命令式逐帧写，"without re-rendering React"。
 *
 * 【同帧纪律】位移只写成员 DOM 的 transform；图标是同一节点的子内容，
 * 容器合并底板由 build() 在同一帧 getBoundingClientRect 读同一 transform 烘焙，
 * 二者同速、无先后、无速率差。全程零 setState、零 React 重渲。
 */
const DragMergeMembers: React.FC<{ theme: M3ThemeTokens; spacing: number }> = ({ theme, spacing }) => {
  const actions = useGlassFieldActions();
  const prefix = useId();
  const hostRef = useRef<HTMLDivElement>(null);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const gesture = useRef<{ id: string; x: number; y: number } | null>(null);
  const pending = useRef<{ dx: number; dy: number } | null>(null);
  const rafRef = useRef(0);
  const settleRaf = useRef(0);
  const frames = useRef(0);

  const IDS = ['orb-a', 'orb-b'];
  const GAP = 172;
  const LIMIT = dragTravelLimit(GAP, spacing);

  useEffect(() => {
    for (const id of IDS) {
      const el = refs.current[id];
      if (el) actions.registerMember(`${prefix}-${id}`, el);
    }
    return () => {
      for (const id of IDS) actions.unregisterMember(`${prefix}-${id}`);
    };
  }, [actions, prefix]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (settleRaf.current) cancelAnimationFrame(settleRaf.current);
  }, []);

  /** 同一 rAF 帧内：写 transform（图标随父节点同速）→ syncNow 读同一布局烘焙底板 */
  const pump = () => {
    rafRef.current = 0;
    const g = gesture.current;
    const p = pending.current;
    if (!g || !p) return;
    const el = refs.current[g.id];
    if (!el) return;
    el.style.transform = `translate3d(${p.dx.toFixed(2)}px, ${p.dy.toFixed(2)}px, 0)`;
    actions.syncNow(true);          // 不排第二个 rAF：同帧读取同一 getBoundingClientRect
    frames.current += 1;
    if (hostRef.current) hostRef.current.dataset.md3eDragFrames = String(frames.current);
  };

  const onMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const g = gesture.current;
    if (!g) return;
    // 渐近上限：|r| < LIMIT（初始间距 − spacing），越拉越重，颈部不会无限长
    const { dx, dy } = rubberBand2(e.clientX - g.x, e.clientY - g.y, LIMIT, DRAG_TENSION);
    pending.current = { dx, dy };
    if (!rafRef.current) rafRef.current = requestAnimationFrame(pump);
  };

  const end = (cancelled: boolean) => {
    const g = gesture.current;
    if (!g) return;
    gesture.current = null;
    pending.current = null;
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = 0; }
    if (settleRaf.current) { cancelAnimationFrame(settleRaf.current); settleRaf.current = 0; }
    const el = refs.current[g.id];
    if (!el) return;
    // 两段手感：拖动中 transition:none；松手/取消都回原位（cancel 不提交中途位移）
    el.style.transition = `${DRAG_SETTLE_MS}ms ${DRAG_SETTLE_EASE}`;
    el.style.transform = 'translate3d(0px, 0px, 0px)';
    el.removeAttribute('data-md3e-dragging');
    if (cancelled && hostRef.current) hostRef.current.dataset.md3eDragCancel = '1';
    // 回弹期间底板跟随 CSS transform：短 rAF 循环只调 syncNow，仍零 React 提交
    const started = performance.now();
    const tick = () => {
      actions.syncNow(true);
      if (performance.now() - started < DRAG_SETTLE_MS) {
        settleRaf.current = requestAnimationFrame(tick);
      } else {
        settleRaf.current = 0;
        el.style.transition = 'none';
        actions.settle();
      }
    };
    settleRaf.current = requestAnimationFrame(tick);
  };

  return (
    <div ref={hostRef} className="relative select-none" data-md3e-drag-merge="1"
      style={{ height: 76, width: 320 }}>
      {IDS.map((id, i) => (
        <button
          key={id}
          ref={(el) => { refs.current[id] = el; }}
          type="button"
          aria-label={i === 0 ? '橡皮擦' : '铅笔'}
          onPointerDown={(e) => {
            gesture.current = { id, x: e.clientX, y: e.clientY };
            pending.current = { dx: 0, dy: 0 };
            if (settleRaf.current) { cancelAnimationFrame(settleRaf.current); settleRaf.current = 0; }
            const el = e.currentTarget;
            el.style.transition = 'none';       // 跟手零延迟
            el.style.transform = 'translate3d(0px, 0px, 0px)';
            el.setAttribute('data-md3e-dragging', '1');
            // 合成 PointerEvent（回归脚本）没有 active pointer，捕获失败不应中断手势
            try { el.setPointerCapture?.(e.pointerId); } catch { /* no active pointer */ }
          }}
          onPointerMove={onMove}
          onPointerUp={() => end(false)}
          onPointerCancel={() => end(true)}
          className="absolute z-10 flex items-center justify-center rounded-full cursor-pointer"
          style={{
            left: i === 0 ? 24 : 196,
            top: 20,
            width: 44,
            height: 44,
            backgroundColor: 'transparent',
            border: '0px solid transparent',
            boxShadow: 'none',
            color: theme.primary,
            transition: 'none',
            // 移动端「手托起来」：不被页面滚动抢手势
            touchAction: 'none',
          }}
        >
          {i === 0
            ? <Eraser size={20} aria-hidden="true" />
            : <Edit3 size={20} aria-hidden="true" />}
        </button>
      ))}
    </div>
  );
};

export interface FusionComponentScenariosProps {
  theme: M3ThemeTokens;
  material: GlassMaterial;
  blurPx: number;
}

export const FusionComponentScenarios: React.FC<FusionComponentScenariosProps> = ({
  theme, material, blurPx,
}) => {
  const [active, setActive] = useState(0);
  const scene = SCENES[active];
  const select = useCallback((i: number) => setActive(i), []);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-display text-base font-semibold" style={{ color: theme.onSurface }}>
          吸附融合的组件场景（GlassEffectContainer / glassEffectUnion）
        </h3>
        <p className="text-sm leading-relaxed font-medium" style={{ color: theme.onSurfaceVariant }}>
          液体吸附不是画几个液滴：官方把它用在控制与导航的功能层——按钮组、分段控件、工具栏分组、
          FAB 菜单与滑块/开关的瞬态旋钮。下面 5 类真实控件共用同一张 smin 合并场，切换形态时看形状融合与分离；最后一类是 §31 新增的「按住拖拽才吸附」策略（仓库此前未做）。
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="吸附融合组件场景">
        {SCENES.map((s, i) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={i === active}
            onClick={() => select(i)}
            className="text-sm font-semibold rounded-full px-3 py-1.5 border"
            style={{
              color: i === active ? theme.onPrimary : theme.onSurface,
              backgroundColor: i === active ? theme.primary : 'transparent',
              borderColor: theme.outlineVariant,
            }}
          >
            {['连接按钮组', '工具栏分组', '浮动工具栏', 'FAB 菜单', '拖拽吸附'][i]}
          </button>
        ))}
      </div>

      <FusionScene key={scene.id} theme={theme} material={material} blurPx={blurPx} scene={scene} />
    </div>
  );
};
