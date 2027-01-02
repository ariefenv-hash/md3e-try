# §74 P0 · `glass-lab` ↔ `drop-in` 导出面差异清单

> 对账基线：建议书 `main@39152a7e`（R68）/`glass-lab@72b2aa59`（§73）。
> 本轮只核**本地现存**的两套入口，未拉远端 main 树做逐字节比对；远端对账列为留口。
> 生成方式：`drop-in/index.ts`、`drop-in/glass/index.ts`、`scripts/unified-lab/src/glass/index.ts` 静态核读。

## 一、两个入口

| 入口 | 定位 | 直接 export 数 |
|---|---|---|
| `drop-in/index.ts` | 自包含复制即用包（AOSP 引擎 + 图标 + 组件 + glass/） | 11 引擎 + icons + lib + glass + 28 组件 |
| `scripts/unified-lab/src/glass/index.ts` | 实验田统一玻璃层（本轮 P0 与 Route A 施工面） | 26 |

`drop-in/index.ts` 通过 `export * from './glass'` 转出玻璃层；实验田的 `src/glass/` 则是独立副本，**两者长期分叉**。

## 二、`drop-in/glass/index.ts`（15） vs `src/glass/index.ts`（26）

仅在实验田侧（`src/glass/` 独有，共 14 个模块）：

| 模块 | 与 Route A / P0 的关系 |
|---|---|
| `fluidPhysics.ts` | `TensionHysteresis` / `neckWaist(stretch)` 现成但**零调用**（建议书 P1 要求接入场层） |
| `dragPhysics.ts` | 拖拽物理，场层未消费 |
| `opticalMedia.ts` | 光学介质分档 |
| `glassControlStyles.ts` | §73 清透默认值所在 |
| `GlassSurface.tsx` | 表面组件 |
| `engineCapabilities.ts` | **P0 修能力误报** |
| `nativeBackdrop.ts` | §36 起纯诊断，不启用 |
| `gaussianField.ts` | 高斯融合场（参考仓 gaussianRadius 语义） |
| `unionPulse.ts` | 融合脉冲分档 |
| `refractionLayering.ts` | 折射层级裁决 |
| `edgeRefraction.ts` | EDGE 契约 |
| `fieldProfiler.ts` | p50/p90 帧观测 |
| `interactionSpring.ts` | Flex 解析弹簧 |
| `../lib/pressGlow` | 按压光斑 |

仅在 `drop-in/glass/` 侧（1）：`motionWarp.ts`（Step 4 速度形变；实验田侧无同名模块）。

两侧同名但**内容已分叉**的 12 个：`liquidGlassKernel`、`componentSpecs`、`LiquidGlassScope`、`withLiquidGlass`、`wrapped`、`dessertTheme`、`opticsSpring`、`containerField`、`GlassFieldScope`、`controlBridge`、`semanticPill`、`motionTransitions`。本轮 P0 改的 `liquidGlassKernel.ts`、`GlassFieldScope.tsx` 均在**实验田侧**，`drop-in/` 未动。

## 三、对 Route A 的含义

1. P1「统一二维 SDF 场」若只在 `src/glass/` 落地，`drop-in/glass/` 仍是旧的双真源结构，两套导出面继续分叉；建议书要求 P0 阶段补本清单，正是为了让 P1 明确"是否需要同步 drop-in 侧"。
2. `fluidPhysics.ts` 只在实验田侧，P1 的状态机接入不会影响 `drop-in/` 的导出面。
3. 跨浏览器能力探测（`svgBackdropFilter`）两侧各自实现，P0 只修实验田侧；`drop-in/` 侧如走 `backdrop-filter:url()` 需单独评估 W3C svgwg#1142 留口。

## 四、留口

- 未拉远端 `main@39152a7e` 树做逐 blob 对账；上一份补充包 pin 的是 `main@5f7d9f17`（R67），两者差一轮，开工前需确认基准。
- `bun.lock` 未随本轮 package.json 清理重生成（本仓构建走 esbuild，不读 bun.lock），登记为非阻断差异。
- 本清单不宣称"两套实现等价"，只登记导出面与已确认分叉点。
