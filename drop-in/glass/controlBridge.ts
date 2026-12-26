/**
 * controlBridge —— 与统一实验室「契约唯一、两侧同构」的对称薄层（P1）
 * ============================================================================
 * 【职责】本文件不实现第二条渲染管线，只导出与
 * `scripts/unified-lab/src/glass/controlBridge.ts` **完全相同的桥接契约常量**，
 * 并提供一个只读的外观解析入口，供 `drop-in/glass/` 消费侧（26 个 XGlass 的
 * withLiquidGlass）在需要时对齐同一份糖色配方。
 *
 * 【为什么两侧同构而非单侧 import】统一实验室是自包含交付包，零跨目录依赖；
 * drop-in 是哈希锁下的增量包，两者不能互相引包。故把「唯一真源」落在契约上：
 * `scripts/verify-fusion.mjs` 逐项断言两侧常量、缓存键因子与降级分支一致。
 *
 * 【性能契约】活跃成员上限 3；一次解析外观、全组件共享；命令式只写 CSS 变量，
 * 每帧不 setState；静止态每组件 backdrop-filter 为 none。
 *
 * 【色源纪律】糖色只读 resolveDessertAppearance(theme, …) → M3ThemeTokens /
 * HCT 10 变体；零 CSS 渐变、零硬编码糖果色 HEX、零伪高光装饰。
 *
 * 【D 层诚实标注】D 层 Web 光学材质增强，不是 AOSP android-17.0.0_r1 真值，
 * 也不使用 iOS 私有 API；cap = 3 属 C 层实现假设。
 */
import type { M3ThemeTokens } from '../aosp/dynamicColor';
import {
  resolveDessertAppearance,
  type DessertAppearance,
  type DessertOptions,
  type GlassMaterial,
} from './dessertTheme';
import type { GlassComponentSpec } from './liquidGlassKernel';
import { SEMANTIC_CONTRAST_FLOOR } from './semanticPill';
import { DESSERT_TIER_SOURCES } from './dessertTheme';
import { MOTION_SHORT_MS, MOTION_MEDIUM_MS, MOTION_FIELD_MS, CONTROL_THUMB_ENLARGE_SCALE } from './motionTransitions';

/** 与统一实验室侧共用的唯一契约（由 verify-fusion 断言一致） */
export const CONTROL_GLASS_ATTR = '--md3e-control-glass';
export const CONTROL_GLASS_ACTIVE_VAR = '--md3e-control-glass-active';
export const CONTROL_LENS_CAP = 3;
export const CONTROL_FIELD_ATTR = 'data-md3e-control-glass-field';

/** P2 新增契约（与统一实验室侧逐项同构，由 verify-fusion 断言一致） */
export const CONTROL_SILENCE_MS = 80;
export const CONTROL_ENGINE_DOM = 'dom';
export const CONTROL_ENGINE_REFRACT = 'refract';
export const CONTROL_ENGINE_COPY = 'copy-refract';
export const CONTROL_QUALITY_FULL = 'full';
export const CONTROL_QUALITY_FROSTED = 'frosted';
export const CONTROL_WARP_PREFIX = '--md3e-warp-';
/** P5+ 瞬态控件契约（与统一实验室侧逐项同构）：静止扁平，仅按压升起玻璃 */
export const CONTROL_GLASS_TRANSIENT_VAR = '--md3e-control-glass-transient';
export const CONTROL_GLASS_TRANSIENT_REST = 'none';
/** 本体静止常驻折射的 CSS 变量（与统一实验室侧逐项同构） */
export const CONTROL_GLASS_REST_VAR = '--md3e-control-glass-resting';
/** 瞬态元件按压放大量（iOS 26 / 跨端实现同值） */
export const CONTROL_TRANSIENT_DROP_SCALE = 1.55;
/** 瞬态 clear drop 环带折射倍率 */
export const CONTROL_TRANSIENT_DROP_REFRACTION = 8;

/** 静止零滤镜、交互由桥命令式注入同一 filterId 的样式标记 */
export function controlGlassVars(): Record<string, string> {
  return {
    [CONTROL_GLASS_ATTR]: '1',
    backdropFilter: `var(${CONTROL_GLASS_REST_VAR}, var(${CONTROL_GLASS_ACTIVE_VAR}, ${CONTROL_GLASS_TRANSIENT_REST}))`,
    WebkitBackdropFilter: `var(${CONTROL_GLASS_REST_VAR}, var(${CONTROL_GLASS_ACTIVE_VAR}, ${CONTROL_GLASS_TRANSIENT_REST}))`,
  };
}

/** 只读外观解析：与统一实验室共用同一套 M3 HCT 配方，不新造色源 */
export function resolveControlBridgeAppearance(
  theme: M3ThemeTokens | undefined,
  mode: GlassMaterial,
  tier: GlassComponentSpec['tier'],
  options?: Partial<DessertOptions>,
): DessertAppearance | null {
  return resolveDessertAppearance(theme, mode, tier, options);
}

/** 契约快照：供闸门/宿主做静态比对，不含任何运行时副作用 */
export function controlGlassContract() {
  return {
    attr: CONTROL_GLASS_ATTR,
    activeVar: CONTROL_GLASS_ACTIVE_VAR,
    cap: CONTROL_LENS_CAP,
    fieldAttr: CONTROL_FIELD_ATTR,
    staticFilter: 'none',
    colorSource: 'resolveDessertAppearance → M3ThemeTokens / HCT',
    motion: 'command-style CSS vars, no setState',
    evidence: 'D 层 Web 光学材质增强',
    // P2
    silenceMs: CONTROL_SILENCE_MS,
    engines: [CONTROL_ENGINE_DOM, CONTROL_ENGINE_REFRACT, CONTROL_ENGINE_COPY],
    qualities: [CONTROL_QUALITY_FULL, CONTROL_QUALITY_FROSTED],
    warpPrefix: CONTROL_WARP_PREFIX,
    transientVar: CONTROL_GLASS_TRANSIENT_VAR,
    transientRest: CONTROL_GLASS_TRANSIENT_REST,
    restVar: CONTROL_GLASS_REST_VAR,
    dropScale: CONTROL_TRANSIENT_DROP_SCALE,
    dropRefraction: CONTROL_TRANSIENT_DROP_REFRACTION,
    // §29 增强：旧版语义底色的折射叠层 + 指示条对比度护栏 + 手势兜底契约
    semanticPill: 'refractiveSemanticStyle → 旧版语义底色 + 唯一共享折射链（零 syrup 覆盖）',
    contrastFloor: SEMANTIC_CONTRAST_FLOOR,
    restChain: controlGlassVars().backdropFilter,
    gestureFallback: 'lastDownEl / pressed sweep / spring retry',
    // §31 增强：四档派生色 / 统一过渡口径 / 手柄放大实验契约
    tierSources: DESSERT_TIER_SOURCES,
    motionMs: { short: MOTION_SHORT_MS, medium: MOTION_MEDIUM_MS, field: MOTION_FIELD_MS },
    thumbExperiment: { scale: CONTROL_THUMB_ENLARGE_SCALE, default: 'off', scope: 'test-only' },
    // §32 固定成员拖拽：橡皮筋渐近上限 + 同帧同步（契约唯一，实现在统一实验室侧）
    drag: 'rubberBand(x, initialGap - spacing, 0.55) → syncNow(interactive) 同帧',
  };
}
