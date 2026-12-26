/**
 * glass-lab 分支统一入口
 * Step 1：MIT 语义等价的液态玻璃折射层（D 层 Web 口径）。
 * Step 2：dessertTheme / opticsSpring —— 甜品玻璃（D 层 Web 光学材质增强），
 *         色彩只读派生自 M3 HCT 令牌；弹簧只读复用 A 层 aosp/spring。
 * 只新增外层材质，不改任何既有组件实现线与 AOSP 真源取值。
 */
export * from './liquidGlassKernel';
export * from './componentSpecs';
export * from './LiquidGlassScope';
export * from './withLiquidGlass';
export * from './wrapped';
export * from './dessertTheme';
export * from './opticsSpring';
// Step 4（择优整合）：容器级单一共享位移场 / 颈部融合 / 速度形变
export * from './containerField';
export * from './GlassFieldScope';
export * from './motionWarp';
// P1（融合总规划）：本体接通唯一折射场的桥接契约（两侧同构，由 verify-fusion 断言）
export * from './controlBridge';
// §29：旧版语义底色折射叠层 + 指示条对比度护栏（两侧同构）
export * from './semanticPill';
// §31：过渡口径与手柄放大实验契约（两侧同构）
export * from './motionTransitions';
