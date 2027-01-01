/**
 * edgeRefraction —— 全站「边缘折射」统一契约（§63）
 * ============================================================================
 * 用户反馈：流体磁吸分段透镜胶囊按下时「字被一整个的拉伸」，而其它组件
 * 都是「仅边缘折射」。真 Chrome 逐组件审计（scripts/probe-refraction-audit.cjs）
 * 量化到根因组合：
 *
 *   组件            通道  scales           位移图    中心幅值/环带  折射面积
 *   胶囊(修复前)      3  14.73/16.36/18   142×36      0.2047       85.9%
 *   开关小球          1  13.8             28×28       0.0606       74.1%
 *   滑块拇指          1  9.2              14×32       0.0515       72.1%
 *   波浪竖柄          1  9.2              14×20       0.0442       72.5%
 *
 * 胶囊的四个叠加问题：
 *  ① `profile="convex"` 是 Snell 全孔径剖面，不是 `rim` 边缘剖面；
 *  ② `bezel=16` 相对短边 36 过大，两侧合计覆盖约 89% 短边，中心几乎无清透区；
 *  ③ `dispersion=Math.max(0.08, …)` 触发三通道色散树（3 份不同 scale 的
 *     文字经 feColorMatrix + feComposite 叠加）→ 整字重影/拉伸；
 *  ④ `refractionStrength=32×thickness` 再乘 refractionScale=1.15 → base 42.55，
 *     远超本地半径 17，靠 opticalSpring 的 cap 硬钳，不是参数本身正确。
 *
 * 契约（与开关小球 / 滑块拇指的既有 rim 单通道同口径）：
 *  - 剖面恒 `rim`：mag=(1-t)²，中心恒 0，只在 bezel 环带折射；
 *  - 单通道：dispersion ≤ 0.01，buildFilterTree 走单个 feDisplacementMap；
 *  - bezel / scale 由**短边派生**，scale 恒 ≤ 半径；
 *  - 按下才折射、松手回扁平（refractionLayering 的 pressOnly 裁决）。
 *
 * 全孔径例外（光学台 / 介质台圆盘、合并场层）故意保留 convex/squircle/dome/
 * fluted 剖面与色散，登记在 `FULL_APERTURE_EXCEPTIONS`，仅核验 scale ≤ 半径。
 */
import type { GlassProfile } from './liquidGlassKernel';

export const EDGE_REFRACTION = {
  /** 唯一允许的边缘剖面 */
  profile: 'rim' as GlassProfile,
  /** 单侧边缘带宽 / 短边；两侧合计 < 0.6，中心留足清透区 */
  bezelFraction: 0.28,
  /** 位移 scale / 短边；乘 thickness(1.15) 后仍 ≤ 半径 */
  scaleFraction: 0.40,
  /** 物理上限：scale 不得越过本地半径（§40 不越界抽背景） */
  maxScaleFraction: 0.5,
  /** 单通道：>0.01 会让 buildFilterTree 生成三通道色散树 */
  dispersionMax: 0.01,
  dispersion: 0,
  channels: 1,
  /** 验收判据：中心幅值 / 环带幅值 上限 */
  centerRatioLimit: 0.10,
  /** 验收判据：位移图有效折射面积占比上限 */
  activeFracLimit: 0.80,
  /** 按下才折射、松手回扁平 */
  pressOnly: true,
  /** §67 样式整改：角部形制走连续圆角（supercircle.ts），n≈3 为形状起点 */
  corner: 'continuous' as const,
  cornerN: 3,
} as const;

/** 按短边派生一套边缘折射参数（纯函数，零 DOM，可直接单测） */
export function edgeOptics(shortPx: number): { bezel: number; refraction: number } {
  const s = Math.max(6, shortPx);
  const bezel = Math.max(3, Math.min(18, Math.round(s * EDGE_REFRACTION.bezelFraction)));
  const cap = Math.round(s * EDGE_REFRACTION.maxScaleFraction);
  /* §64：旧写法 round(short×0.40) 在 bezel 被 18px 上限钳住后仍继续增长，
     对 190px 级的下拉菜单会给出 refraction=76（>bezel 的 4 倍），边缘位移
     远超环带宽度、把选项文字整片推歪。改与 bezel 联动（×1.4，即 0.40/0.28
     的原比例）：14/28/32/34/52px 各档取值与 §63 逐值完全一致，仅大面收敛。 */
  const refraction = Math.max(6, Math.min(cap, Math.round(bezel * 1.4)));
  return { bezel, refraction };
}

/**
 * 全孔径例外：这些是「光学介质 / 焦散」演示面，设计上就要全幅剖面与色散，
 * 不适用 rim 契约；但仍须守 scale ≤ 半径、无祖先 backdrop root 截断。
 */
export const FULL_APERTURE_EXCEPTIONS = [
  'OpticalRefractionStage · 可拖拽透镜圆盘 puck（lensProfile / Cauchy 色散）',
  'OpticalMediumBench · fluted / squircle / dome 三块介质圆盘',
  'GlassFieldScope · 合并光学场层（fieldCacheKey 同口径）',
] as const;

export function edgeRefractionContract() {
  return { ...EDGE_REFRACTION, exceptionCount: FULL_APERTURE_EXCEPTIONS.length,
    derive: 'edgeOptics(shortPx)', source: '§63 真 Chrome 全组件位移图幅值场审计' };
}
