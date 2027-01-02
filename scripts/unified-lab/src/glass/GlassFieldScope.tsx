"use client";
/**
 * GlassFieldScope —— 容器级单一共享位移场作用域（克制颈部通道）
 * ============================================================================
 * 对应 Apple `GlassEffectContainer(spacing:)` 与 `glassEffectUnion`：
 * 容器把所有注册成员的形状在采样前合并进同一张向心 Snell 位移图与唯一 filter 树，
 * 并在容器自身坐标系上渲染单一合并光学折射层。成员保持硬并集、周边凸起恒为 0，
 * 仅在面对面边缘间隙 ≤ spacing/2 时才长出局部连续颈部（§34/§59）。
 * 距离档位与派生口径统一见 fusionStandards.ts。
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { FIELD_MEMBER_CAP, buildNeckPlan, fieldFingerprint, routeAConfigFor } from './containerField';
import { unifiedSdf } from './unifiedField';
import { FUSION_STANDARD } from './fusionStandards';
import type { FieldMaskShape } from './liquidGlassKernel';
import {
  GLASS_TIERS,
  bakeDisplacementMap,
  bakePairDisplacementMap,
  ensureContainerFilter,
  FIELD_SYNC_MASK_ID,
  ensureFieldMaskSync,
  bakeMemberDisplacementMap,
  rebindFieldMembers,
  rebindFieldNecks,
  restoreFieldBitmap,
  rebindGlassFilter,
  setChromaticBleedGain,
  releaseGlassFilter,
  schedulePrewarm,
  supportsBackdropRefraction,
  type BakeQuality,
  type BakedMap,
  type FieldShape,
  type GlassComponentSpec,
  type GlassField,
} from './liquidGlassKernel';

export interface GlassFieldActions {
  registerMember(id: string, el: HTMLElement): void;
  unregisterMember(id: string): void;
  syncMembers(interactive?: boolean): void;
  /** §43：onCommit 在场滤镜 href / 遮罩写完后的同一 JS 任务末尾执行，
   * 用于提交图标 DOM 位置，杜绝「图标先写、底板后写」的分层时差 */
  syncNow(interactive?: boolean, onCommit?: () => void, predicted?: FieldShape[]): void;
  settle(): void;
}

const NoopActions: GlassFieldActions = {
  registerMember: () => {},
  unregisterMember: () => {},
  syncMembers: () => {},
  syncNow: () => {},
  settle: () => {},
};

export interface GlassFieldState {
  filterId: string;
  map: BakedMap | null;
  field: GlassField | null;
  spacing: number;
  union: boolean;
}

const ActionsContext = createContext<GlassFieldActions>(NoopActions);
const StateContext = createContext<GlassFieldState | null>(null);

export function useGlassFieldActions(): GlassFieldActions {
  return useContext(ActionsContext);
}

export function useGlassFieldState(): GlassFieldState | null {
  return useContext(StateContext);
}

export interface GlassFieldScopeProps {
  children: React.ReactNode;
  /**
   * 成员**面对面边缘间隙**（CSS px，默认 8）。真源 `react.tsx:346,361`：
   * "facing edges join below about half of it"，即约 4px 才实际接通。
   * 与 `glassGPU.js:27` 的 smoothness、`morph.ts:406` 的 maxDistance 同尺度，
   * 不再是「反应开始范围」，也不派生 k = 2×spacing（§34/§35 已清除）。
   */
  spacing?: number;
  /** 对应 glassEffectUnion：无视距离合并为同一光学形状 */
  union?: boolean;
  /**
   * §34/§35 克制颈部通道：成员保持硬并集（各维持各的样式、周边凸起恒为 0），
   * 仅在边缘间隙 ≤ neckWindow 时向间隙局部加一条半径 ≤ neckRadius 的细颈。
   * §35 起默认开启；全局 smin（k = 2×spacing）旧路线已从生产链清除，
   * 只保留 `legacyGlobalSmin` 供几何回归复现。
   */
  restrained?: boolean;
  /**
   * §35 融合层高斯柔和度（参考仓 `gaussianRadius` / `live.gaussian = p.union` 语义）。
   * 由 UnionPulse 在按钮展开小菜单时给出「快开慢收」的瞬时值；
   * 只影响合并光学层的柔和度与缓存键，**不改位图分辨率**（零降采样）。
   */
  gaussian?: number;
  /** 颈部渐入窗口（CSS px，默认 4 = spacing/2）：gap ≤ window 才出现颈部 */
  neckWindow?: number;
  /** 颈半径硬上限（CSS px，默认 2.5）：§34 已取证的克制外扩预算 */
  neckRadius?: number;
  /**
   * 颈与成员相接处的局部平滑半径（CSS px，默认 0 = 硬 min）。
   * §34 实测：非零 joinK 会让 smin 混合区梯度 <1，把遮罩渐变带拉宽；
   * 默认取 0 让颈部干净利落，几何轮廓仍严格不变。
   */
  neckJoinK?: number;
  /** §59：自由吸附专用局部 C1 融合（§34 克制基准保持关闭） */
  neckMerge?: boolean;
  /** 几何档位（决定 bevel / refraction / frost） */
  tier?: GlassComponentSpec['tier'];
  /** 折射位移峰值覆写（CSS px） */
  refractionStrength?: number;
  /** 边缘折射带宽度覆写（CSS px） */
  bezel?: number;
  /** 色散强度覆写 */
  dispersion?: number;
  /** 外部布局变化键（如间隙滑动），变化时原位重绑 filter 不重建 DOM */
  layoutKey?: string | number;
  /** 是否在容器坐标系渲染单一合并光学折射层（默认 true） */
  renderFieldLayer?: boolean;
  /** 合并光学层的纯色/半透糖浆底色 */
  fieldTint?: string;
  /** 合并光学层的预模糊 px */
  fieldBlurPx?: number;
  /** 外观缓存键因子（明暗/口味） */
  appearanceKey?: string;
  refractionScale?: number;
  /** 拖拽等高频更新时改用 rAF 节流原位重绑，避免等待 idle 回调造成滞后 */
  live?: boolean;
  /** §40 拖拽期用同步 SVG mask 消除位图解码滞后；§34 已取证的固定基准位对照场景保持位图 */
  syncMaskDuringDrag?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export const GlassFieldScope: React.FC<GlassFieldScopeProps> = ({
  children,
  spacing = FUSION_STANDARD.defaultSpacing,
  union = false,
  restrained = true,
  gaussian = 0,
  neckWindow = FUSION_STANDARD.defaultSpacing * FUSION_STANDARD.joinFraction,
  neckRadius = FUSION_STANDARD.neckRadiusCap,
  neckJoinK = 0,
  neckMerge = false,
  tier = 'card',
  refractionStrength,
  bezel,
  dispersion,
  layoutKey,
  renderFieldLayer = true,
  fieldTint,
  fieldBlurPx = 3,
  appearanceKey,
  refractionScale = 1,
  live = false,
  syncMaskDuringDrag = false,
  className = '',
  style,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const members = useRef(new Map<string, HTMLElement>());
  const filterRef = useRef('');
  const liveRafRef = useRef(0);
  const fastCapableRef = useRef(false);
  const settleSeq = useRef(0);
  const settleRafRef = useRef(0);
  /* §74 P0：pair 位图缓存命中后拖拽帧更密，settle 可能被连续 syncNow(true)
     反复作废而永不到 finishFinal（静止期 feImage 成员组合残留）。
     用「最后一帧交互后 220ms 无新交互」的兜底强制 final，与 §45 180ms 同语义。 */
  const idleFinalRef = useRef<number | null>(null);
  fastCapableRef.current = live && syncMaskDuringDrag;
  const [state, setState] = useState<GlassFieldState>({
    filterId: '',
    map: null,
    field: null,
    spacing,
    union,
  });

  const build = useCallback((quality: BakeQuality = 'final', onCommit?: () => void, predicted?: FieldShape[]) => {
    const host = hostRef.current;
    if (!host || !members.current.size) return;
    const box = host.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return;
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    /* §43：预测几何优先。调用方可在同一帧给出「即将提交」的成员位置，
       避免 build 读到尚未更新的旧 DOM 而烘焙出滞后一帧的位移图。 */
    let shapes: FieldShape[] = [];
    let n = 0;
    if (predicted?.length) {
      shapes = predicted.slice(0, FIELD_MEMBER_CAP);
    }
    for (const el of members.current.values()) {
      if (predicted?.length) break;
      if (n++ >= FIELD_MEMBER_CAP) break;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const computedRad = parseFloat(window.getComputedStyle(el).borderTopLeftRadius || '0');
      const radius =
        Number.isFinite(computedRad) && computedRad > 0
          ? Math.min(computedRad, Math.min(r.width, r.height) / 2)
          : Math.min(28, Math.min(r.width, r.height) / 2);
      shapes.push({
        x: r.left - box.left,
        y: r.top - box.top,
        w: r.width,
        h: r.height,
        radius,
      });
    }
    if (!shapes.length) return;
    /* §74 P0：分离度与 seam 原各调一次 getComputedStyle，合并为单次读取；
       computed fallback 务必保留（变量写在场景根节点、只查 inline 会永远读到 0）。 */
    const hostStyle = window.getComputedStyle(host);
    const separationPulse = Math.max(0, Math.min(1,
      parseFloat(hostStyle.getPropertyValue('--md3e-field-pulse-separation') || '0') || 0));
    /* §74 映色色散的时段性：交互帧（拖拽/按压）或 pulse 过渡窗口内把
       YCC 色度增益推到目标档，稳定态归 1（恒等矩阵、零映色）。
       场景 pulse rAF 只写 CSS 变量、不写 SVG 属性，避免双写错拍；
       syncField 每次 build 都跑（interactive 每帧 + final 一次），
       含松手后 220ms 兜底 final，故稳定态必然归零。
       只改一个 feColorMatrix 的 values，不重烘焙位图。 */
    /* §75 P2：四相状态机的连续颈宽系数。变量未设置时必须保持 undefined
       （旧 NECK_ONSET 口径），绝不能默认 0 把颈全抹掉；只在场景 rAF 写了
       该变量时才进入连续驱动分支。 */
    /* §75 P2 跨场景隔离：只认**场宿主 inline**，不做 computed 兜底。
       若写在场景根节点并继承，切到 ToolbarItemGroup / 连通按钮组等
       neckMerge=false 的场景后会残留 bond 值，GlassFieldScope 误进连续分支，
       实测 §45 ① 同帧契约与 ② 曲线颈双双回归（125px / sawCurve=0）。 */
    /* 再收一层：只有自由吸附合并场（neckMerge）才认这个变量，其余四种
       展示场景即使宿主上残留同帧值也完全走旧口径。 */
    const bondRaw = neckMerge ? host.style.getPropertyValue('--md3e-field-pulse-bond') : '';
    const bondPulse = bondRaw.trim() === '' ? undefined
      : Math.max(0, Math.min(1, parseFloat(bondRaw) || 0));
    const bleedPulse = Math.max(separationPulse, Math.max(0, Math.min(1,
      parseFloat(hostStyle.getPropertyValue('--md3e-field-pulse-aperture') || '0') || 0)));
    if (filterRef.current) {
      setChromaticBleedGain(filterRef.current,
        quality === 'interactive' ? 1 : bleedPulse);
    }
    const field: GlassField = {
      members: shapes,
      spacing,
      union,
      /* §40：颈部预算恒按 props 下发，与 kernel 的 scaledField 完全同口径。
         §60：自由吸附的放宽档（window=20 / radius=7 / joinK=4.5）已按真源收敛为
         spacing/2 与恒定 2.5px 上限；仅 rubber-band 对照场景显式回抄 §34 取证基准。 */
      /* §67：融合档 decay 段的分离度由场景 rAF 写到宿主的 CSS 变量，
         每次 sync 读取一次（命令式、零 React 重渲）；seam 是同窗口的
         S 形接缝幅度。默认 0 时该字段完全等价于 §60 旧口径。
         §67 接线修复：rAF 把变量写在场景根节点时会继承到宿主的 computed
         style，但 host.style 只含 inline 属性 → 只查 inline 会让分离轴
         永远读到 0。改为 inline 优先 + computed 兜底一次 getComputedStyle。 */
      restrained: { window: neckWindow, radius: neckRadius, joinK: neckJoinK, merge: neckMerge,
        separation: separationPulse,
        /* §67：S 形接缝只在分离窗口内出现（4s(1-s) 峰在 s=0.5），
           稳定态 s=0 与断裂 s=1 都归零，§34/§61 颈几何逐值不变。 */
        seam: neckRadius * 0.12 * 4 * separationPulse * (1 - separationPulse),
        /* §68：只有自由吸附（merge）通道开融合态内凹腰，其余场景 waist=0
           逐值等价 §67 克制细颈口径；系数 0.62 是官方颈宽/球高 0.33~0.56 的工程量级。 */
        waist: neckMerge ? 0.62 : 0,
        bond: bondPulse },
    };
    const base = GLASS_TIERS[tier];
    const spec: GlassComponentSpec = {
      name: 'GlassFieldScope',
      tier,
      ...base,
      bezel: bezel ?? base.bezel,
      refraction: refractionStrength ?? base.refraction,
      dispersion: dispersion ?? base.dispersion,
      appearanceKey: [appearanceKey ?? '', `g${gaussian.toFixed(2)}`, fieldFingerprint(field)].join('#'),
      refractionScale,
      field,
      /* §74：首次整场烘焙与后续 pair 位图同口径，避免首帧旧场、拖拽新场错拍。 */
      routeAField: neckMerge,
      /* §74 映色色散：仅自由吸附合并场走单次几何位移 + 周围内容色调制；
         其余场景及光学台/介质台大面的三通道棱镜色散逐值不变。 */
      chromaticBleed: neckMerge,
    };
    /* §44：默认吸附模式交互帧走成员级组合，不再整场重烘焙。
       首次仍需一张整场烘焙位图来建立 filter 树，之后只改 feImage 的位置属性。 */
    const fastPath = quality === 'interactive' && syncMaskDuringDrag;
    let map = fastPath && filterRef.current ? undefined
      : bakeDisplacementMap(box.width, box.height, dpr, spec, fastPath ? 'final' : quality);
    const id = filterRef.current || ensureContainerFilter(spec, map!);
    filterRef.current = id;

    // 拖拽期每帧零 React 重渲：命令式更新合并遮罩与容器属性，保证元素与玻璃底板同帧合成
    if (quality === 'interactive') {
      if (fastPath) {
        /* 同一 rAF 内：位移图组合 + 轮廓遮罩 + 图标 DOM 统一提交 */
        const necks = buildNeckPlan(field);
        const neckSpecs = necks.map((n) => ({
          ax: n.ax, ay: n.ay, bx: n.bx, by: n.by, radius: n.radius,
          waist: n.waist ?? 0,
          waistR: n.waistR ?? 0,
        }));
        /* §59：已相接（有颈部）的成员合并为一组，改挂**局部合并场位移图**，
           相接处不再出现各自独立的一圈 bezel 亮环；未相接成员仍是独立静图。
           整场位图烘焙（§44 已证会卡）不复活。 */
        const parent = shapes.map((_, i2) => i2);
        const find = (v: number): number => {
          while (parent[v] !== v) { parent[v] = parent[parent[v]]; v = parent[v]; }
          return v;
        };
        for (const n of necks) {
          const ra = find(n.i), rb = find(n.j);
          if (ra !== rb) parent[rb] = ra;
        }
        const groups = new Map<number, number[]>();
        shapes.forEach((_, i2) => {
          const r = find(i2);
          if (!groups.has(r)) groups.set(r, []);
          groups.get(r)!.push(i2);
        });
        const combined: FieldMaskShape[] = [];
        const urlByShape = new Map<FieldMaskShape, string>();
        /* §59：局部合并场只在「自由吸附」(neckMerge) 场景启用。
           ToolbarItemGroup / 连通按钮组等 §45 场景维持原来的成员静图 +
           独立颈部折射图口径，不因本次改动丢失连续 rim。
           轮廓遮罩恒为同步 rect+line（§40/§43 同帧契约），
           「融为一体」只由**折射位移图**承载，不引入第二套 mask 结构。 */
        const useMergedField = Boolean(field.restrained?.merge);
        let hasPair = false;
        for (const g of groups.values()) {
          if (useMergedField && g.length > 1) {
            const pair = bakePairDisplacementMap(
              g.map((k) => shapes[k]), dpr, spec.bezel, field.restrained,
              typeof spec.appearanceKey === 'string' ? spec.appearanceKey : '',
              /* §74 Route A 主切换：自由吸附 merge 通道的局部合并场改由
                 unifiedField 单一二维 SDF 求值（轮廓/法线同源），
                 其余三种展示场景仍走既有口径，零回归。 */
              useMergedField,
            );
            combined.push(pair.shape);
            urlByShape.set(pair.shape, pair.url);
            hasPair = true;
          } else {
            for (const k of g) {
              const sh = shapes[k];
              combined.push(sh);
              urlByShape.set(sh, bakeMemberDisplacementMap(
                Math.max(2, Math.round(sh.w)), Math.max(2, Math.round(sh.h)), dpr,
                sh.radius, (spec.profile ?? 'squircle') as GlassComponentSpec['profile'], spec.bezel,
              ));
            }
          }
        }
        rebindFieldMembers(id, box.width, box.height, combined,
          (sh) => urlByShape.get(sh) ?? '');
        /* §74 档 2 smin：mask 轮廓与局部合并场位移图取**同一个二维 SDF**
           （CSS 坐标；位图侧为 dispScale 线性缩放，形状等价），扫描其零
           等值线生成闭合路径。消掉一维 H(s) 造成的削平顶 / V 尖角 / 裁断。 */
        const routeACss = routeAConfigFor(field);
        const fieldSd = routeACss
          ? (x: number, y: number) => unifiedSdf(x, y, shapes, routeACss.cfg, routeACss.bridges)
          : undefined;
        ensureFieldMaskSync(box.width, box.height, shapes, neckSpecs, fieldSd);
        /* §59：联合场位移图已含颈部梯度，不再叠 §45 的独立颈部图
           （否则又多出一条边缘折射，破坏「融为一体」）。 */
        rebindFieldNecks(id, hasPair ? [] : neckSpecs, dpr);
        const layer = host.querySelector<HTMLElement>('[data-md3e-glass-field-layer="merged"]');
        if (layer) {
          layer.style.maskImage = `url(#${FIELD_SYNC_MASK_ID})`;
          (layer.style as unknown as Record<string, string>).webkitMaskImage = `url(#${FIELD_SYNC_MASK_ID})`;
          layer.style.maskSize = 'auto';
          (layer.style as unknown as Record<string, string>).webkitMaskSize = 'auto';
          layer.dataset.md3eGlassFieldMask = 'sync';
        }
        host.setAttribute('data-md3e-glass-field-filter', id);
        host.setAttribute('data-md3e-glass-field-members', String(shapes.length));
        onCommit?.();
        return;
      }
      const layer = host.querySelector<HTMLElement>('[data-md3e-glass-field-layer="merged"]');
      if (layer) {
        /* §40：默认模式拖拽期轮廓改走同步 SVG mask，与图标 DOM 同帧，
           杜绝位图解码滞后造成的分层速度差；§34 对照场景按开关保留原位图口径。 */
        let u = map.maskUrl ? `url(${map.maskUrl})` : '';
        let mode = 'bitmap';
        if (syncMaskDuringDrag) {
          const necks = buildNeckPlan(field);
          const neckSpecs = necks.map((n) => ({
            ax: n.ax, ay: n.ay, bx: n.bx, by: n.by, radius: n.radius,
          }));
          const maskId = ensureFieldMaskSync(box.width, box.height, shapes, neckSpecs);
          if (maskId) {
            u = `url(#${maskId})`;
            mode = 'sync';
          }
        }
        if (u) {
          layer.style.maskImage = u;
          (layer.style as unknown as Record<string, string>).webkitMaskImage = u;
          const size = mode === 'sync' ? 'auto' : '100% 100%';
          layer.style.maskSize = size;
          (layer.style as unknown as Record<string, string>).webkitMaskSize = size;
        }
        layer.dataset.md3eGlassFieldMask = mode;
      }
      host.setAttribute('data-md3e-glass-field-filter', id);
      host.setAttribute('data-md3e-glass-field-members', String(shapes.length));
      /* §43：href / mask 都已写完，此刻才提交图标位置 → 同一 JS 任务、同一帧 */
      onCommit?.();
      return;
    }

    /* §44：静止期把 filter 从成员组合还原为整场烘焙位图（并更新 scale） */
    restoreFieldBitmap(id, map!, spec);

    /* §40：非交互烘焙（布局/子模式切换/静止）回到位图遮罩。
       拖拽期用的同步 SVG mask 只在交互帧有效，静止态与「解码 mask PNG 采样」
       的验收口径需要 data:image/png。两者几何同源，切换无视觉跳变。 */
    const layer = host.querySelector<HTMLElement>('[data-md3e-glass-field-layer="merged"]');
    if (layer && map.maskUrl) {
      const u = `url(${map.maskUrl})`;
      layer.style.maskImage = u;
      (layer.style as unknown as Record<string, string>).webkitMaskImage = u;
      layer.style.maskSize = '100% 100%';
      (layer.style as unknown as Record<string, string>).webkitMaskSize = '100% 100%';
      layer.dataset.md3eGlassFieldMask = 'bitmap';
    }
    setState({ filterId: id, map, field, spacing, union });
    onCommit?.();
  }, [spacing, union, restrained, gaussian, neckWindow, neckRadius, neckJoinK, neckMerge, tier, bezel,
    refractionStrength, dispersion, appearanceKey, refractionScale, syncMaskDuringDrag]);

  const buildRef = useRef(build);
  buildRef.current = build;

  const schedule = useCallback((interactive = false) => {
    if (live) {
      if (liveRafRef.current) return;
      liveRafRef.current = requestAnimationFrame(() => {
        liveRafRef.current = 0;
        buildRef.current(interactive ? 'interactive' : 'final');
      });
      return;
    }
    schedulePrewarm(() => buildRef.current('final'));
  }, [live]);

  const scheduleRef = useRef(schedule);
  scheduleRef.current = schedule;

  useEffect(() => {
    if (members.current.size > 0) build('final');
  }, [build, layoutKey]);

  const actions = useMemo<GlassFieldActions>(
    () => ({
      registerMember(id, el) {
        members.current.set(id, el);
        scheduleRef.current(false);
      },
      unregisterMember(id) {
        if (members.current.delete(id)) scheduleRef.current(false);
      },
      syncMembers(interactive = false) {
        scheduleRef.current(interactive);
      },
      syncNow(interactive = false, onCommit, predicted) {
        /* §45：任何新的交互帧都作废旧 settle 的收尾计划，避免旧位置覆盖新位置 */
        if (interactive) {
          settleSeq.current += 1;
          if (settleRafRef.current) {
            cancelAnimationFrame(settleRafRef.current);
            settleRafRef.current = 0;
          }
          /* §74 P0：每帧交互都重置兜底计时，只有交互真正停下 220ms 才收尾；
             持续拖拽期间不触发，不会把整场烘焙塞进交互帧（§44 长任务红线）。 */
          if (idleFinalRef.current !== null) window.clearTimeout(idleFinalRef.current);
          const seq = settleSeq.current;
          idleFinalRef.current = window.setTimeout(() => {
            idleFinalRef.current = null;
            if (seq !== settleSeq.current) return;
            buildRef.current('final');
          }, 220);
        }
        buildRef.current(interactive ? 'interactive' : 'final', onCommit, predicted);
      },
      settle() {
        const host = hostRef.current;
        if (!host || !members.current.size) return;
        if (liveRafRef.current) {
          cancelAnimationFrame(liveRafRef.current);
          liveRafRef.current = 0;
        }
        /* §44/§45：松手瞬间绝不做整场烘焙（200ms 级长任务 = 「卡一下」）。
           先用成员级组合把最终位置同步落地，完整位图收尾丢到 idle。
           §45：CSS transition 可能比 JS pump 晚结束（用户「动画没放完被截断」），
           所以连续若干帧持续轻量同步，直到成员几何稳定才做 idle 收尾；
           用 settleSeq 作版本保护，期间任何新交互都会作废旧收尾。 */
        if (fastCapableRef.current && filterRef.current) {
          const seq = ++settleSeq.current;
          let last = '';
          let stable = 0;
          let frames = 0;
          const tick = () => {
            if (seq !== settleSeq.current) return; // 新交互接管
            buildRef.current('interactive');
            /* §74 P0：原全局 querySelector 会串扰到页面上其它容器 filter；
               只查本 scope 注册的 filter id。 */
            const f = filterRef.current ? document.getElementById(filterRef.current) : null;
            const key = f
              ? [...f.querySelectorAll('feImage[data-md3e-field-member]')]
                  .map((n) => `${n.getAttribute('x')},${n.getAttribute('y')},${n.getAttribute('width')},${n.getAttribute('height')}`)
                  .join('|')
              : '';
            stable = key && key === last ? stable + 1 : 0;
            last = key;
            frames += 1;
            if (stable < 3 && frames < 12) {
              settleRafRef.current = requestAnimationFrame(tick);
            } else {
              settleRafRef.current = 0;
              /* §45：requestIdleCallback 在持续动画/探针页面上可能永不触发，
                 导致静止态一直停在交互组合（mask=sync、颈部 feImage 常驻）。
                 加 180ms 短延时兜底，两条路用 done 去重，只烘焙一次。 */
              let done = false;
              const finishFinal = () => {
                if (done || seq !== settleSeq.current) return;
                done = true;
                buildRef.current('final');
              };
              schedulePrewarm(finishFinal);
              setTimeout(finishFinal, 180);
            }
          };
          tick();
          return;
        }
        buildRef.current('final');
      },
    }),
    [],
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const ro = new ResizeObserver(() => scheduleRef.current());
    ro.observe(host);
    return () => {
      ro.disconnect();
      if (liveRafRef.current) {
        cancelAnimationFrame(liveRafRef.current);
        liveRafRef.current = 0;
      }
      if (settleRafRef.current) {
        cancelAnimationFrame(settleRafRef.current);
        settleRafRef.current = 0;
      }
      if (idleFinalRef.current !== null) {
        window.clearTimeout(idleFinalRef.current);
        idleFinalRef.current = null;
      }
      if (filterRef.current) {
        releaseGlassFilter(filterRef.current);
        filterRef.current = '';
      }
      members.current.clear();
    };
  }, []);

  const value = useMemo(() => state, [state]);
  const maskUrl = state.map?.maskUrl;
  // §35：gaussian 只调合并光学层柔和度（等价于参考仓 gaussianRadius 的消费侧），
  // 不动位移图尺寸、不动成员几何；静止 gaussian=0 时与 §34 完全一致。
  const smoothPx = fieldBlurPx + Math.min(2, gaussian * 0.05);
  /* §62 吸附态的液态玻璃「应用能力」：参考仓 `live.gaussian = p.union` →
     `glassGPU.js` 的 gaussianRadius，是**融合瞬间材质场的软化脉冲**，不是
     常驻玻璃层。旧实现只有 `Math.min(2, gaussian*0.05)`（峰值 1px blur），
     且 UnionPulse 从未被任何场景消费 → 用户「八竿子打不着」。现在由场景
     的 rAF 把 UnionPulse 值写进两个 CSS 变量，玻璃层实时软化/增饱和，
     脉冲收敛后变量归零、静止零开销；不改位图分辨率、不重烘焙整场。 */
  /* §67 数值修复：过渡期全孔径脉冲由 --md3e-field-pulse-aperture(0..1) /
     -aperture-px(px) 两条变量消费。只在有起止的脉冲窗口内短暂越过稳定态
     centerRatio 契约；稳定态变量缺省 0，与 §63 EDGE 契约逐值一致。 */
  const fieldLayerFilter =
    state.filterId && supportsBackdropRefraction
      ? `blur(calc(${smoothPx}px + var(--md3e-field-pulse-blur, 0px) + var(--md3e-field-pulse-aperture-px, 0px))) saturate(calc(1.32 + var(--md3e-field-pulse-sat, 0) + var(--md3e-field-pulse-aperture, 0))) url(#${state.filterId})`
      : `blur(calc(${Math.max(4, smoothPx * 2)}px + var(--md3e-field-pulse-blur, 0px) + var(--md3e-field-pulse-aperture-px, 0px))) saturate(calc(1.32 + var(--md3e-field-pulse-sat, 0) + var(--md3e-field-pulse-aperture, 0)))`;

  return (
    <ActionsContext.Provider value={actions}>
      <StateContext.Provider value={value}>
        <div
          ref={hostRef}
          data-md3e-glass-field="container"
          data-md3e-glass-field-spacing={spacing}
          data-md3e-glass-field-k={neckRadius.toFixed(1)}
          data-md3e-glass-field-gaussian={gaussian.toFixed(2)}
          data-md3e-field-pulse-aperture="0" 
          data-md3e-glass-field-restrained="1"
          data-md3e-glass-field-neck-window={restrained ? neckWindow : undefined}
          data-md3e-glass-field-neck-radius={restrained ? neckRadius : undefined}
          data-md3e-glass-field-union={union ? '1' : '0'}
          data-md3e-glass-field-members={state.field?.members.length ?? 0}
          data-md3e-glass-field-filter={state.filterId || undefined}
          className={className}
          style={{ position: 'relative', isolation: 'isolate', ...style }}
        >
          {renderFieldLayer && maskUrl && (
            <div
              aria-hidden="true"
              data-md3e-glass-field-layer="merged"
              style={{
                position: 'absolute',
                inset: 0,
                pointerEvents: 'none',
                zIndex: 0,
                backgroundColor: fieldTint ?? 'transparent',
                backdropFilter: fieldLayerFilter,
                WebkitBackdropFilter: fieldLayerFilter,
                maskImage: `url(${maskUrl})`,
                WebkitMaskImage: `url(${maskUrl})`,
                maskSize: '100% 100%',
                WebkitMaskSize: '100% 100%',
                maskRepeat: 'no-repeat',
                WebkitMaskRepeat: 'no-repeat',
              }}
            />
          )}
          {children}
        </div>
      </StateContext.Provider>
    </ActionsContext.Provider>
  );
};
