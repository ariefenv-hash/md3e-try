# §75 设计计划：单体真值口径借入 × 吸附态收官（Route A P2–P4）

> ⛔ 开工入口：[必读索引](必读索引.md)
> 基线：`glass-lab @ 6a37954`、`gh-pages @ 6b1e461`、编排 **41/41 步 · 红线 41/41**
> 状态：**计划已落盘；未改渲染代码、未上线**。承接 `ROUTE-A-P1.md` 与 `FUSION-PLAN.md`。
> 依据：本轮新证据（`martin65536/liquid-glass-webgl` 本地克隆源码核读 + `Kyant0/AndroidLiquidGlass@kmp` 树 + `docs/research/液态玻璃六库与官方证据深度核验.md` + 65 张 2176×1600 截图与 360p 发布会逐帧量化）。

---

## 0. 新证据改变了什么

**之前缺的是「单体真值样本」，不是「融合样本」。** 网页移植版把 Kyant 的 Kotlin/Compose 目录整页搬进 WebGL1，74 个文件保留 `.kt` 对应注释，一次性补齐了单体玻璃在真源级的光学、几何、弹簧与交互数值；而它对吸附态**完全没有涉及**——上游 `kmp` 树里 `union / fusion / gaussian / smin / metaball / coalesc / merge` 全 0 命中，`backdrops/` 只有 `Empty / Canvas / Layer / Combined`，`CombinedBackdrop` 是「多个采样源依次画进同一 backdrop」，不是「多个形状并成一个场」。

因此计划分**两条互不污染的线**：

- **A 线（单体）**：只借算法口径、真值参数对照、判据与缓存语义；不搬 Next.js 16 / Bun / Prisma / WebGL1 全栈，不贴 AGPL-3.0 代码。
- **B 线（融合）**：仍只靠三处样本自己啃（`robinWongM` 场链、发布会逐帧、我们 §67–§74 成果），借 A 线的调度思路，不借形状层。

---

## 1. 目标翻译成可验收判据

| # | 口语目标 | 判据 |
| :--- | :--- | :--- |
| **G1** | 单体按下态「地方对、看得见、底色不重」 | 正圆形制；折射环带落在轮廓边缘（径向剖面中心幅值 ≈0、峰值半径 ≈0.96R）；注入底纹 A/B 显著像素与环带/中心比达标；稳定态矩阵恒等、静止 `backdrop-filter:none` |
| **G2** | 映色「不同于普通色散」 | 边缘色相继承邻近内容主色相（差值 ≤ 数度），不拆 RGB 彩虹边；仅过渡/按压窗口出现，稳定态归零 |
| **G3** | 吸附态「与原版不差意思」 | 融合区内侧弧幅值 ≤ 外轮廓 ×0.1；相接体相对真圆并集最大内缩 ≤0.2px；无削平顶 / V 尖角 / 竖直裁断；腰谷半高比 ≈0.12；外轮廓连续柔光带 |
| **G4** | 稳定态两结局 | 官方只有「合体单胶囊」或「断裂冷却弹回」，中间「多圆+颈」只活约 0.34s；静止 30 帧零漂移 |
| **G5** | 性能与纪律 | 热路径零 `Math.pow`（§44）；交互帧 p50 不退化；红线只增不删；证据包一次交付不逐张发 |

---

## 2. 来源分层（防「老被误导」的硬制度）

任何数值落盘必须带层级标签，禁止把第三方逆向或工程量级写成官方常数。

| 标签 | 含义 | 本计划里的例子 |
| :--- | :--- | :--- |
| `[O]` | 官方语义（HIG / WWDC25 / W3C），**零公开渲染数值** | 功能层、spacing 语义、过渡窗口、a11y 降级 |
| `[K]` | Kyant Kotlin 真源（Apache-2.0） | `lens(5dp·p, 10dp·p)`、`refractionHeight 12 / amount −24`、toggle `saturation 1.0` vs button `1.5`、弹簧分档 |
| `[R]` | 第三方逆向（robinWongM / 移植仓逆向注释） | `gaussianRadius`、`UNION=20`、`K=1.5286649`、7 通道色散权重 |
| `[C]` | 我们自己的工程量级 | `0.64·short`、`0.44·short`、`1.40R`、档 2 smin、YCC gain 1.45 / mix 0.38 |

`[K]` 是 Kyant 的 Kotlin 真源，**不是 Apple 官方渲染常量**；`[C]` 一律标注「工程量级，官方无公开数值」。这一层直接对应 `docs/research/液态玻璃六库与官方证据深度核验.md` 的四层证据与五类误导模式。

---

## 3. 不可动清单（历轮 A/B 与用户更正的裁决）

1. 开关按下放大态**正圆**（用户 §71 更正）；不得改超椭圆/胶囊形制。
2. 静止零开销、松手回扁平、一层 Clear glass、§63 边缘契约、§69 融合区淡出。
3. 竖柄 `1.62`、普通滑块 `1.55`、开关 `1.38` 三档专属倍率；环带系数 `0.50`；不得串档。
4. §34 淘汰全局 smin（`k/4` 周边凸起）、§48 撤叠加轮廓光、§61 月牙根因处理、§70 单一连续轮廓。
5. 热路径零 `Math.pow`（§44：pow 曾把 p50 16.7 → 66.7ms）；`sdRR` 若升级只能用乘法链 / cbrt / sqrt / LUT。
6. Chromium 单边 `backdrop-filter:url(#...)` + `feDisplacementMap` 属平台依赖（W3C #1142 未互操作），必须留口、不得宣称跨引擎。
7. `ROUTE_A_TIER2_SMIN`、`PULSE_TIERS` 等一律带可回退开关；档 2 是用户认可的当前形态。
8. AGPL-3.0 代码零贴入；借思路带 `[仓库@commit:文件:行号]` 锚点。
9. 判据只允许「诚实更正 + 更严兜底 + 失败重试取优」，不允许净放宽；红线只增不删。
10. 站点基调：不新增与主题格格不入的深色对照展台（§74 已撤销 `UnifiedFieldBench`）。
11. 43 文件哈希锁、零降采样、部署相对化、`docs/必读索引.md` 短页 ≤80 行。
12. 文案零变化；PAT 不落盘；每轮收尾写「已读索引 vN」。

---

## 4. 阶段分解

### P0 · 计划落盘与基线冻结（本轮已完成）
- 新增本施工单；`docs/GLASS-LAB.md` 追加 §75；`docs/必读索引.md` 分派表挂链。
- 冻结基线：`6a37954` / `6b1e461` / 41 步 · 41 红线；登记当前开关状态：`ROUTE_A_TIER2_SMIN=true`、映色色散已上线、竖柄 1.62 / 滑块 1.55 / 开关 1.38。
- 跑 `verify-read-first.mjs` 确认入口闸门不受影响。**不改渲染、不上线。**

### P1 · 单体真值口径对照与借入（低风险，不动场层）
**目的**：把「苦苦找样本」这格一次性填成可核查的三态表（借 / 不借 / 只借判据），只落判据与极小参数，不动融合场。

| # | A 线口径 | 本地对应 | 初裁 |
| :--- | :--- | :--- | :--- |
| 1 | `CombinedBackdrop(wallpaper + 缩放轨道色)` 作采样源 | §71 Backdrop Root 解除后的轨道兄弟层 | **只借判据**：小球能采到真实背景 + 轨道不淡化 |
| 2 | `blurRadius = 8·(1−pressProgress)`，模糊与透镜此消彼长 | 静止零开销 / `pressOnly` | **不借参数**，借「守恒」判据（模糊退、透镜长） |
| 3 | `lens(5dp·p, 10dp·p, chromaticAberration=true)` | `0.44·short` 环带 / `0.64·short` 强度 / `1.40R` | **只做比值量级对照**，不改值 |
| 4 | toggle `saturation 1.0` / button `1.5` | `PRESS_SATURATE=1.45`、`saturate(1.18)` | **不借**：Web 侧补偿，不写真源值（沿用 §74 报告结论） |
| 5 | 7 通道色散 `dispersionIntensity=(cx·cy)/(hx·hy)`，角部强、边中弱 | §74 YCC 保色相 vibrancy 映色 | **净增量候选**：给映色矩阵加角部权重，不引彩虹边，须 A/B |
| 6 | G2 角（3 段三次贝塞尔 / 20 控制点 / coverage 抗锯齿环） | `CONTINUOUS_CORNER_N=3` 超椭圆近似 | **只借覆盖率环判据**（轮廓与位移图同源），不整套换网格 |
| 7 | 弹簧分档 + `SPRING_THRESHOLD=0.003` settle 复盘 | `TensionHysteresis` 1.02/1.30 未接场融合链 | 作为 **P2 输入** |

- 改动范围：`scripts/unified-lab/src/glass/` 内至多光学剖面与映色矩阵两处；新增 `scripts/verify-section75.cjs`（口径三态表断言 + 角部调制 A/B）。
- 必跑回归：§48 / §50 / §51 / §57 / §65 / §66 / §73 + `verify-chromatic-bleed.cjs` + `verify-thumb-sides.cjs` + `verify-tier2-smin.cjs`。
- 完成定义：三态表落盘、每条带 `[K]/[R]/[C]` 标签与锚点；全量编排仍全绿；单体视觉零回归。

### P2 · 吸附态形状层收官（B 线主战）
**已做**：档 2 分组 smin、场同源轮廓、`cover=−second` 驱动融合区 rim 淡出、映色色散、C6 filter 外扩、单通道位移消「三份错位」。
**剩余三项**：
1. **外轮廓连续柔光带**：官方沿整条外轮廓一条上亮下暗连续光带；§48 禁止叠加轮廓光 → 只能从 rim 位移剖面里做，不得新增发光节点。
2. **腰谷与 G1 相切**：§70 腰谷半高 ≈7.6px（比 ≈0.17，官方目测 ≈0.12），端点尖角小缺口需与圆弧相切消除；判据「相邻半高跳变 <3.2px」继续收紧。
3. **两结局事件驱动**：撤常驻「多圆+颈」展台口径，改「接近预鼓包 → ~0.34s 瞬态液桥 → 合体单胶囊 / 拉断冷却弹回」；`{bond, still, cool, joined}` 状态机 + `TensionHysteresis` 与 `neckWaist(stretch)` 连续驱动，撤 `NECK_ONSET=0.34` 阶跃。

- 文件：`containerField.ts`、`unifiedField.ts`、`supercircle.ts`、`GlassFieldScope.tsx`、`unionPulse.ts`、`fluidPhysics.ts`。
- 判据：融合区内侧弧 ≤ 外轮廓×0.1、最大内缩 ≤0.2px、腰谷比 ≈0.12、断裂无回弹、静止 30 帧零漂移、交互帧 p50 不退化。
- 回退：`ROUTE_A_TIER2_SMIN` 一键回档 3；脉冲档位开关独立。
- 必跑：§34 / §40 / §61 / §62 / §67 / §68 / §69 / §70 / §74 + `verify-routea-live.cjs`。

### P3 · 瞬态脉冲分档 + 映色/方向高光试点
- `UNION_PULSE` → `PULSE_TIERS` [C]：`control 0.30s/+15% 过冲`、`fusion 0.27/0.15/0.70`、`materialize 0.53s`、`lens 单帧`；内容清晰恢复延迟 100ms；「限时 + 事件触发 + 结束无条件回落 + 稳定态 30 帧零漂移」四把锁。
- 预烘焙 rim / convex 两张图 + 单帧切换，**不逐帧重烘焙**；**绝不挂 `controlBridge.press`**（按住态，会把 §63 整字拉伸带回来）。
- 方向高光（陀螺仪 / 倾角，`lightDir{x,y}` EMA 低通、`prefers-reduced-motion` 锁静态）作为**限时脉冲**试点，稳定态归零；只更新 uniform / 单一角向渐变 angle，零 CPU 像素重绘。
- TIR 回卷 / Bleed / Vibrant Rim / 焦散四类完整效果**只放独立 WebGL2 单 Pass 试点**，不进活 DOM 主演示（W3C #1142 + Safari Bug 245510 平台边界）。
- 必跑：§62 / §67 / §69 / §70 / §75 + 新增脉冲窗口判据。

### P4 · 基线重审 + 全量 + 上线 + 证据包
- 诚实重定 §34 / §48 / §63 / §70 / §73 闸门（P2 动表示层后这些基线会失效），每条「按新真源更正 + 更严兜底」，红线只增不删。
- 全量 `verify-package-suite.cjs` + 真 Chrome 截图矩阵（静止 / 按住 / 松手 / 相接 / 断裂 / 明暗两态 / A/B 差分 / 曲线）。
- 只换 1 个 JS blob 的增量上线 + Pages `built` + 逐 blob 核验；**证据包一次交付**（zip），不逐张发。

---

## 5. 文件级施工映射

| 文件 | 阶段 | 动作 | 依赖判据 |
| :--- | :--- | :--- | :--- |
| `docs/ROUTE-A-P2-PLAN.md`、`docs/GLASS-LAB.md`、`docs/必读索引.md` | P0 | 计划 / 章节 / 挂链 | `verify-read-first.mjs` |
| `scripts/verify-section75.cjs` | P1 | 新增三态表与角部调制 A/B | §50 / §51 / §73 |
| `scripts/unified-lab/src/glass/unifiedField.ts` | P2 | 腰谷 / 相切 / 连续驱动 | §34 / §44 / §70 |
| `containerField.ts` | P2 | 档 2 保持，接滞回状态机 | §69 / §74 |
| `supercircle.ts`、`GlassFieldScope.tsx` | P2 | 同源轮廓与外扩 | §68 / §70 |
| `unionPulse.ts`、`fluidPhysics.ts` | P3 | 分档脉冲 + 滞回接线 | §62 / §67 |
| `verify-package-suite.cjs` | P4 | 挂新步骤、红线只增 | 全量 |

---

## 6. 不做清单

- 搬入 Next.js 16 / Bun / Prisma / Tailwind / WebGL1 全栈；贴 AGPL-3.0 代码。
- 历史已 A/B 淘汰项：全局 smin、`native158` 升档、CSS 假高光、HDR、为性能降采样、`tintMatrix` 混 HCT、23 通道 MenuMorph、HTML-in-Canvas 整套。
- 重开已撤销的对照消融展台；重做 §74 P0 已止血的缓存/双 PNG/双 computed 问题。
- 把 `[K]` Kotlin 真源或 `[R]` 逆向值包装成「Apple 官方常数」。

---

## 7. 风险与留口

- **平台依赖**：`backdrop-filter:url(#...)` + `feDisplacementMap` 在 Chromium 属单边宽容行为；W3C Filter Effects #1142 仍在讨论、WebGL 不能采样任意实时 DOM 背景。所有映色/高光结论仅在真 Chrome 153 等价子路径成立。
- **许可证**：`martin65536/liquid-glass-webgl` 于 2026-10-08 从 Apache-2.0 改 AGPL-3.0，且 README 含抄袭争议（指向 #112/#114）；只借思路、带锚点，不贴代码。
- **可达性**：两个在线 demo 在本沙盒出口 403；本计划结论全部来自本地克隆源码核读。
- **数值口径**：`0.30s / +15% / 0.10s / 1.07s / 0.34s / 0.53s / n≈3` 均为工程量级，发布会 360p 只能给形状量级旁证，不能当标定值。
- **最大成本项**：P4 的「诚实重定基线」，不是写代码。

---

## 8. 待你裁决的三项

1. **常驻展台是否改事件驱动**（P2 第 3 项）：会改变演示交互方式，官方是瞬态，我们的展台是常驻。
2. **方向高光是否现在做**（P3）：建议书 P3 是「先 WebGL2 单 Pass 试点，验证后以限时脉冲迁回」。
3. **角部调制映色并入 P1 还是 P3**（P1 第 5 项）：P1 更省事但要多一轮 A/B；P3 与脉冲窗口同源、更自洽。

未裁决前按 **P1 → P2 → P3 → P4** 顺序，且每阶段独立提交、独立可回退。

## 9. 交付节奏

每阶段：改动 → 专项脚本 → 受影响 § 回归 → 全量编排 → 增量上线 → 一次打包证据 → `GLASS-LAB.md` 记一节 + 「已读索引 vN」。
