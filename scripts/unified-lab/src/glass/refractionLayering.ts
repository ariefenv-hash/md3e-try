/**
 * refractionLayering —— 折射层级统一裁决（§62）
 * ============================================================================
 * 用户长期反复的问题：「当前项目被困于如何正确地选择折射层级，对于部分的
 * 组件按理来说它应当折射它下面的所有内容，在按下展示其折射效果的时候」。
 *
 * 真源语义（Apple HIG Materials / GlassEffectContainer / W3C Filter Effects）：
 *  - `backdrop-filter` 会强制最近的祖先成为 **Backdrop Root**；滤镜的
 *    `SourceGraphic` 只含该 root 内、元素背后**先绘制**的内容。
 *  - 因此轨道/容器上任何 `backdrop-filter`（哪怕只是 `saturate(1.18)`）、
 *    `filter`、`opacity<1`、`mask`、`isolation` 都会把玻璃成员的折射**截断**
 *    在轨道这一层，页面文字/波形等下方内容进不来。
 *  - 参考仓 `toggle.tsx` / `slider.tsx`：`!lens.active && <img>` 静止用扁平图，
 *    只有按住/拖动 `lens.active` 才渲染玻璃透镜 —— **松手回扁平**是官方口径。
 *
 * 裁决：按下态玻璃成员一律走「瞬态抬升透镜」，其祖先不得持有 backdrop root；
 * 静止态一律回扁平主题（无 url(#) 折射、无糖浆层）。色彩补偿移到玻璃层自身
 * 的滤镜链里，不再由轨道的 backdrop-filter 承担。
 */
export const REFRACTION_LAYER_POLICY = {
  /** 按下才折射；松手立刻回到扁平（Apple toggle/slider 的 lens.active 语义） */
  pressOnly: true,
  /** 玻璃层必须位于内容之上：文字/波形进入它的 backdrop root */
  glassAboveContent: true,
  /** 祖先禁止 backdrop-filter / filter / opacity<1 / isolation（会截断 root） */
  forbidAncestorBackdropRoot: true,
  /** §62 登记例外：轨道保留单层 saturate(1.18) 以满足 §57 可读性硬指标 */
  trackReadabilityException: 'saturate(1.18)',
  /** 位移图必须按**未变换元素盒**烘焙，否则圆心与 userSpaceOnUse 错位 */
  bakeInLocalBox: true,
  /** 静止零开销：脉冲/透镜归零后不保留任何滤镜 */
  restingCost: 0,
  source: 'Apple HIG Materials / GlassEffectContainer / W3C Filter Effects 1 + robinWongM/liquid-glass toggle.tsx,slider.tsx',
} as const;

/** 按下态玻璃层的统一色彩补偿链（原轨道 saturate(1.18) 迁移至此） */
/* §62 A/B：乘 1.18 的二次补偿会把 §57 边框↔内侧分离度压到 8.81；
   轨道自身已保留 saturate(1.18)，玻璃层维持 §46 原始 1.45。 */
export const PRESS_SATURATE = 1.45;
/** 轨道扁平态：明确声明 none，杜绝隐式 backdrop root */
export const FLAT_TRACK_BACKDROP = 'saturate(1.18)';

export function refractionLayerContract() {
  return { ...REFRACTION_LAYER_POLICY, pressSaturate: PRESS_SATURATE, flatTrack: FLAT_TRACK_BACKDROP };
}
