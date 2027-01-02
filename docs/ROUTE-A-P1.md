# Route A P1 施工单（§74 阶段开工）

> 依据：四项已锁定裁决、`GLASS_LAB_ROUTE_A_AND_OSS_RESEARCH_PROPOSAL.md`、
> `docs/research/液态玻璃六库与官方证据深度核验.md`。
> 本阶段产物：`src/glass/unifiedField.ts`、`scripts/verify-section74.cjs`、本施工单。
> **本阶段只建地基与量化判据，未切换生产真源、未改任何渲染行为。**

## 一、本阶段做了什么

1. 落地 P1 最小可复用算法清单的 P1-0 / P1-1 / P1-2，集中在 `unifiedField.ts`：
   - `sdRR`：归一化超椭圆圆角场，n=2 圆弧精确式与 `sdfRoundedRect` 逐值一致；
     n=3 用 cbrt + 乘法链，**零 `Math.pow`**（§44 红线）。
   - `unifiedSdf`：**簇合并**（union-find 分组相接对，组内 `uSmin` 并入场值本身，
     组间硬 min），彻底不写 `d += near*(merged-d)` 加权补丁（C3 病根）。
   - `unifiedGradient`：中心差分法线，场与法线同一真源（C4 单真源）。
   - `noInvertLimit`：薄边/窄颈位移限幅，防高折射反折削边。
   - `uWaistBell` / `buildBridges`：C1 钟形腰剖面；`bond` / `stretch` 连续量取代
     `NECK_ONSET` 阶跃，供后续接 `TensionHysteresis` / `neckWaist(stretch)`。
2. 把报告 §六 的**削边消融四档实验**落成可运行脚本 `verify-section74.cjs`（18 项），
   已接入总编排与红线。
3. 每条借用都带 `[仓库@commit:文件:行号]` 锚点，全部系数标为 **[C] 工程量级**，
   不写成官方常数；`sdRR` 的 pow 按 §44 改查表/分支，未照搬。

## 二、消融四档实测（本阶段最重要的结论）

场景：三成员相接帧真实几何；档 0=`containerField.mergedSdf` 补丁路线，
档 1=统一场硬 min，档 2=+分组 smin，档 3=+noInvert + 腰同源。

| 档 | 法线跳变数 | 融合带一阶导 p95 | p50 (ms/千次) |
|---|---|---|---|
| 0 补丁 | 9 | 0.0041 | 0.32 |
| 1 硬 min | 8 | 0.0024 | 0.64 |
| 2 分组 | 9 | 0.0028 | 0.31 |
| 3 全档 | 9 | 0.0028 | 0.35 |

**诚实结论：只换场求值函数，不足以解决「不规整」。** 融合带法线角一阶导 p95
从 0.0041 降到 0.0028，量级极小；跳变数未下降，且各档 max 都接近 π（圆边界
正常法线翻转，非补丁造成）。性能上档 2/3 的 p95 约为档 0 的 0.5–0.7×，
无 pow 路线没有撞 §44 长任务红线 —— 说明**单一 2D 场在性能侧可行，但视觉侧
收益不来自场函数本身**。

这直接否掉了「把 P1 等价于换个场求值」的想当然，也避免了一次白做工：
按裁决 1 钉死的「不规整 = 盒体周边削边、扁平化、倒角错位与硬裁切」，真因仍在
**C1（轮廓压成圆、一维采样）、C4（mask 与场两套零等值线）、C6（filter 无外扩）**，
以及 `fusedOutlineSamples` 把矩形/胶囊盒体削圆裁短。

## 三、P1 主切换的正确顺序（下一阶段）

1. **C6 先行**：`buildFilterTree` 的 `<filter>` 与 `bakePairDisplacementMap` 的 pad
   按 `max(bezel, sminMargin, dispScale)` 对称外扩。牵连 §41 / §65 / §66 的
   「filter width 与本地盒对齐」判据，需按新口径诚实重定并附更严兜底。
2. **C1 + C4 同批**：`fusedOutlineSamples` 退出生产路径，轮廓改由统一场经
   marching-squares（报告 P1-4，仅调试/描边，不做渲染真源）产出；
   mask alpha/cov 与梯度法线共用同一 `unifiedSdf`。
3. **裁决 2 的连续驱动**：`TensionHysteresis` + `neckWaist(stretch)` 接入场层，
   删除 `NECK_ONSET` / `ext` 阶跃与 C3 事后挖腰；阈值全标 [C] 可调参，
   补 `cool` 冷却态（防断后立刻重粘）。
4. **裁决 3 展台事件驱动**：接近预鼓包 → ~0.34s 瞬态液桥 → 合体单胶囊 /
   拉断冷却弹回；用 `Fluid.next` 可中断弹簧编排，结束无条件回落，稳定态 30 帧零漂移。
5. **重审基线**：§34 / §48 / §63 / §70 / §73 闸门按新场层重核，不靠放宽刷绿。

**硬约束**：每动一个文件先跑其对应 § 回归；全程零 `Math.pow`；不做全局 smin；
Chromium 单边 `backdrop-filter:url()` 依赖写入留口；方向高光与非色散映色
**等 WebGL2 单 Pass 试点通过后再接**（裁决 4）。

## 四、留口

- `unifiedField.ts` 当前无生产 import，bundle 逐字节未变；线上视觉与本阶段前一致。
- 消融耗时是 Node 侧 10 万次场求值的相对量级，不等于真机 GPU 帧耗时；
  报告要求的 WebGL2 采样基准（lzq 13-tap 金字塔+B-spline vs Surdeddd 5-tap LOD）
   尚未执行，Surdeddd 全仓亦未逐行核读。
- 四档实验的「法线跳变数」度量对圆边界法线翻转不区分，故主判据采用
  「不劣于 + 融合带一阶导 p95 量化登记」，不包装成「已根治」。
- `bun.lock` 未随 P0 package.json 清理重生成（构建走 esbuild，不读它），非阻断。
