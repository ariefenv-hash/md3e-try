/**
 * fusionStandards —— 相邻玻璃「吸附 / 融合」触发距离的真源档位
 * ============================================================================
 * 全部数值来自直接 git clone 落盘后逐文件核读的源码，不是目测标定值：
 *
 *  robinWongM/liquid-glass@15eb3b6
 *    src/glass/react.tsx:346  /** "How close members' edges come before they merge,
 *                                in CSS px (default 8): facing edges join below
 *                                about half of it." *\/
 *    src/glass/react.tsx:361  const {spacing = 8, ...} = props;
 *    src/glass/glassGPU.js:27 const smoothness = (spacing) => spacing ?? 8;
 *    src/glass/morph.ts:406   containerMorph(spacing) → maxDistance: spacing
 *    src/glass/sdf/producer.ts:49-60  unionWithPrevious 用 unionSmoothness 作
 *                                IQ polynomial smin 的 width 参数
 *    src/glass/toolbar.tsx:11 BAR.smoothness = 12（真实控件档）
 *    src/glass/tabView.tsx:560 <GlassContainer spacing={6}>
 *    src/glass/menu.tsx:813/885、tabBarTop.tsx:266 spacing={0}（显式不融合）
 *    src/site/Scenes.tsx:307,329  演示台 spacing=48，滑块 0–96
 *
 *  runvendo/fluidkit@b1e6e61 src/liquid/tension.ts:16-19
 *    CONNECT_STRETCH = 1.02 / SNAP_STRETCH = 1.3 / MIN_WAIST_FACTOR = 0.6
 *
 * 关键口径：spacing 是**面对面边缘间隙**（CSS px），不是中心距，也不是磁吸点半径；
 * 「接通」约在 spacing 的一半。`smoothness` / `maxDistance` / 外扩预算共用同一个
 * spacing 尺度，因此捕获距离不再另设放大系数。
 *
 * 注意：该仓自述 Experimental / Not affiliated with Apple，ios26_5.ts 的配方属
 * 第三方逆向。下列数值是「忠实复刻提供了可引用的 Web 口径」，不是 Apple 系统常数。
 */

export const FUSION_STANDARD = {
  /** 库默认，react.tsx:361 */
  defaultSpacing: 8,
  /** "facing edges join below about half of it"，react.tsx:346 */
  joinFraction: 0.5,
  /** 真实控件档，toolbar.tsx:11 BAR.smoothness */
  controlSpacing: 12,
  /** tabView.tsx:560 */
  tabViewSpacing: 6,
  /** menu / 顶部标签栏显式关闭融合 */
  offSpacing: 0,
  /** 演示台档，Scenes.tsx:307 */
  demoSpacing: 48,
  /** 演示台滑块上限，Scenes.tsx:329 */
  demoMax: 96,
  /** 连接 / 断开滞回，fluidkit tension.ts:16-19 */
  connectStretch: 1.02,
  snapStretch: 1.3,
  minWaistFactor: 0.6,
  /** §34 已取证的克制颈半径硬上限（CSS px），不随 spacing 放大 */
  neckRadiusCap: 2.5,
} as const;

export type FusionTierId = 'off' | 'system' | 'control' | 'tabview' | 'demo';

export interface FusionTier {
  id: FusionTierId;
  spacing: number;
  label: string;
  source: string;
}

/** 真源里实际出现过的档位（演示档只给演示区，不进全局默认） */
export const FUSION_TIERS: readonly FusionTier[] = [
  { id: 'off', spacing: FUSION_STANDARD.offSpacing, label: '不融合', source: 'menu.tsx:813 / tabBarTop.tsx:266' },
  { id: 'tabview', spacing: FUSION_STANDARD.tabViewSpacing, label: '标签视图', source: 'tabView.tsx:560' },
  { id: 'system', spacing: FUSION_STANDARD.defaultSpacing, label: '系统默认', source: 'react.tsx:346,361' },
  { id: 'control', spacing: FUSION_STANDARD.controlSpacing, label: '工具栏控件', source: 'toolbar.tsx:11' },
  { id: 'demo', spacing: FUSION_STANDARD.demoSpacing, label: '演示台', source: 'Scenes.tsx:307' },
];

export interface FusionParams {
  spacing: number;
  /** 颈部渐入窗口 = spacing/2（真源「half of it」） */
  neckWindow: number;
  /** 颈半径上限，恒定克制 */
  neckRadius: number;
  /** 捕获范围 = spacing（真源 maxDistance: spacing，无自造放大系数） */
  captureRange: number;
  /** 相接处局部平滑半径，只服务 §59 的 C1 融合 */
  neckJoinK: number;
  tier: FusionTier | null;
}

/** 按真源单一尺度派生全部吸附参数；spacing 之外不再有第二个长度量。 */
export function fusionParamsFor(spacing: number): FusionParams {
  const s = Math.max(0, Number.isFinite(spacing) ? spacing : FUSION_STANDARD.defaultSpacing);
  const neckWindow = s * FUSION_STANDARD.joinFraction;
  const neckRadius = Math.min(FUSION_STANDARD.neckRadiusCap, neckWindow * 0.4);
  return {
    spacing: s,
    neckWindow,
    neckRadius,
    captureRange: s,
    neckJoinK: Math.min(neckRadius, 4.5),
    tier: FUSION_TIERS.find((t) => t.spacing === s) ?? null,
  };
}

/** 展示用：当前 spacing 落在哪一档真源口径上。 */
export function fusionTierLabel(spacing: number): string {
  const t = FUSION_TIERS.find((x) => x.spacing === spacing);
  return t ? `${t.label} · ${t.source}` : '自定义档（非真源取值）';
}
