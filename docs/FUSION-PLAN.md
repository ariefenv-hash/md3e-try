# 液态玻璃 × MD3E 融合总规划（完整版）
> ⛔ 开工入口：[必读索引](必读索引.md)（提改动前按分派表读对应几份）。


> 基线：`ariefenv-hash/md3e-try @ glass-lab 82e88e2`、`gh-pages 070f02f`（2026-12-20）
> 状态：**P0 / P1 / P2 / P3 / P4 / P5 已执行**（见 `docs/GLASS-LAB.md` §13–§17 与
> `docs/AUTOMATION-REPORT.md`）；P5 按用户裁决「收编增强交付包，先推这一版」。
> P5 用户裁决：**收编 `md3e-liquid-glass-lab-package` 增强版并上线**（iOS 26 太妃糖拖拽 /
> 水滴融合 / 分段透镜 / 容器共享位移场），4 项与旧纪律的冲突按用户授权在
> `docs/PACKAGE-SYNC-SUMMARY.md` 与 `docs/GLASS-LAB.md` §17 说明即可。
> P4 用户裁决：**去除全部伪高光**。液态玻璃自身带折射效果，不再叠加 inset 亮边、
> 法线烘焙高光描边（Light/Dark 双图）、糖霜内晕、亮边增厚装饰与 `--md3e-warp-edge`
> 通道；边缘观感只由 `feDisplacementMap` 真实折射 + 本体模糊承担。
> 适用范围：`glass-lab` 分支 + `liquid-glass-lab/` 站点 + 需要连接的外部仓库能力；`main` 不动。

---

## 0. 目标翻译成可验收判据

用户给的三条效果，先转成能被闸门断言的形式，避免后续又变成形容词之争。

| # | 用户原话 | 可验收判据 |
|---|---|---|
| **G1** | 基本实现液态玻璃的所有特色功能 | 官方特色逐项有落点：① 容器级合并（`paths start to blend`）② 颈部融合（SDF `smin` 副产品）③ `morph apart / together` 过渡 ④ `glassEffectUnion` 语义 ⑤ `interactive()` 抬升/按压弹性 ⑥ 速度形变 squash/stretch ⑦ 跨浏览器折射工程化 ⑧ `spacing` 反应范围旋钮 ⑨ 静止态零成本。每项须有「文件 + 断言编号」 |
| **G2** | 所有组件至少玻璃模糊 + 边缘折射；不用渐变；在原有取色方案上加折射与模糊 | 26 个 `XGlass` + 统一实验室本体组件**全覆盖**；每个可渲染组件交互态同时具备「背景模糊」与「`feDisplacementMap` 边缘折射」两个通道且**共享同一棵 filter 树 / 同一张位移图**；色源唯一来自 `M3ThemeTokens`（HCT / 10 变体 / `dynamicColor.ts`）；全仓与产物 **0 处** CSS 渐变；糖色只用 `color-mix` / rgba / `box-shadow: inset` / canvas 烘焙高光；`getBoundingClientRect()` 与核心节点几何 delta **0px** |
| **G3** | 项目整体可控 | 单一真源 + 43 文件哈希锁 + 体积/性能预算 + 闸门矩阵 + 分阶段可回退 + 证据分层 + 跨仓同步节奏 + 留口清单，八项齐备 |

**关键判据（承接上轮结论）**：G2 的「不各自为政」不是「每个组件各自加一层 blur」，而是**每个组件作为容器共享场的成员，消费同一张折射位移图**。这正是 `glass-fused` 被删的原因——那版只把半透明纯色 + `blur() saturate()` 注入本体轨道/小球，`feDisplacementMap` 仍归外层 `GlassSurface` 独占，两套语言各管一层。

---

## 1. 现状资产盘点（先读后写的结论）

### 1.1 已在手、可直接复用的主干

| 资产 | 位置 | 状态 |
|---|---|---|
| 43 个原有 `drop-in/` 文件 | `drop-in/components/*`、`drop-in/aosp/*` | 哈希锁死，**逐字节 0 差异**，不可改 |
| 容器级单一共享位移场 | `drop-in/glass/containerField.ts`（107 行）`GlassFieldScope.tsx`（156） | Step 4 已落地：`smin`、精确圆角矩形 SDF、宽 epsilon 中心差分梯度、C1 `smoothstep` 淡出、组合指纹、`FIELD_MEMBER_CAP=8` |
| 折射内核 | `liquidGlassKernel.ts`（593） | 全分辨率烘焙、`feDisplacementMap`、文档级共享 filter、LRU 64、4 棵静态档位树 + 上限 3 弹簧槽位池、`ensureContainerFilter` / `rebindGlassFilter` |
| 包装层 | `withLiquidGlass.tsx`（299）`wrapped.tsx`（64） | 26 个可渲染导出 → 26 个 `XGlass`；三态 `matte/liquid/dessert`；`acquireLens` / `activeLensCap=3`；静止零 `backdrop-filter`；IntersectionObserver 裁剪 |
| 甜品主题 | `dessertTheme.ts`（258） | 三态、10 个 `ThemeVariant` 口味、四档配方、甜度/厚度/霜度、对比度护栏、静态 scrim `black@0.32` 与 error 色 |
| 交互光学 | `opticsSpring.ts`（93）`motionWarp.ts`（127） | `M3_SPRING_EXPRESSIVE_FAST`（k=800, ζ=0.6）按压 `+20%` scale；Pointer 速度 → `--md3e-warp-*`；rAF 只写 DOM 变量、收敛即停 |
| 闸门与测试资产 | `scripts/verify-glass*.{mjs,cjs}`、`scripts/dessert-tasting/`、`scripts/glass-pages/` | 闸门 121 项；Step 2 运行时 234/0、Step 3 48/0、Step 4 43/0；14 张对照截图矩阵 |
| 站点 | gh-pages `glass-lab/` 附页、`liquid-glass-lab/`（21 文件） | 后者 = 用户上传压缩包 `dist` + 2 项部署必需适配（5 处直连修复切断循环依赖、资源 URL 相对化） |

### 1.2 真正的缺口（按优先级）

1. **本体与折射场未接通**（G2 核心阻塞）：`scripts/unified-lab/src/glass/glassControlStyles.ts` 只用 `rgba` 半透底 + `backdrop-filter: blur() saturate()` + `inset` 白高光注入 Switch/Slider 轨道与小球；**没有位移图、没有 `feDisplacementMap` 通道**。组件本体是「糖色透明块」，不是「被折过光的糖」。
2. **三模式分流未实装**：`samasante/liquid-glass` 的 DOM / `refract={node}` / `src|draw` 分工只作决策表记录；跨引擎仍为 Chromium 强制分支模拟，`webkit` / `firefox` 内核未安装。
3. **`--md3e-warp-edge` 未接 scale 通道**：速度形变目前只消费 sx/sy/skew，边缘折射增厚尚未生效。
4. **融合颈部重建频率未实测**：成员一动整图失效，当前以「拖拽冻结合并场 + 松手重注册」规避；LRU 组合指纹命中率、C1 系数、闭合间隙比例需逐版本标定。
5. **官方过渡语义缺对应物**：`morph apart / together`、`glassEffectTransition(.matchedGeometry)`、`glassEffectUnion` 只有 `union` 布尔近似。
6. **26 同屏首次提交长任务**：>50ms 来自原组件 React 求值，非玻璃烘焙；需上层渐进挂载评估。

---

## 2. 外部仓库资料与能力映射（连接清单）

**连接原则**：只读机制、算法与决策表；不引包、不复制源码、不进 `drop-in/` 哈希锁区。数字为 2026-12-20 GitHub API 核验值。

| 仓库（协议 / star） | 证据层 | 借什么 | 明确不搬 |
|---|---|---|---|
| `iyinchao/liquid-glass-studio` MIT / 904 | C | `src/shaders/lib/sdf.glsl` 的 IQ polynomial `smin`、宽 epsilon 梯度、Spring 形状参数、`openspec/specs/glass-rendering/spec.md` | WebGL2/WebGPU 全屏画布、默认色散（0.98/1.0/1.02）、React/Leva/pnpm |
| `samasante/liquid-glass` MIT / 707 | C | `useLensWobble`（velocity squash-stretch）、`rubberBand`、motion value 命令式写入、`BROWSERS.md`（Safari 1× filter、shape-only 重建、cache-busting id）、DOM/`refract`/`src|draw` 三模式分流、**zero runtime deps** | npm 包形态、React peer、默认 sheen/glow、色散 |
| `KaranocaVe/LiquidGlassAvaloniaUI` MIT / 158 | C | 融合组成员上限 8 与活动透镜数分开计数、静止 0 active shader、一屏一份 backdrop 每帧只捕获一次、`VolatileBackdropEffectCache` 脏矩形 | SKSL/Skia 管线、私有着色器数值 |
| `gentpan/liquidglass` MIT / 51 | C | 三引擎差异实测补偿、「移动只移 filter region、改形状才重建图」的分级 | 整包与自带组件语义 |
| dindbOS `liquid-glass` 适配器 | C | `maxSurfaces/maxPixels/maxDimension` + 80ms 静默期 + 超预算降档 + `data-glass-quality` 可观测四件套 | 桌面 shell 绑定 |
| `shuding/liquid-glass` MIT / 1256 | C | 最小可读 SVG displacement 上游，作实现对照基线 | 不承担进阶能力 |
| `PallavAg/liquid-glass-web-react` MIT / 99 | C | Safari 按 filter id 缓存需换新 id、大尺寸源上限一次性警告 | React 包形态 |
| `himanshu-lal4/react-native-liquid-glassmorphism` MIT / 43 | C | iOS 交 `UIGlassContainerEffect` / Android AGSL smooth-min 的**双端同语义对照** | RN 原生模块 + Expo 插件 |
| `leefanv/liqui-design` MIT / 168 | C（基线） | "one lens / maps baked once"、文档级共享 filter 注册表、`LiquiBackdrop` 背景副本 | 38 组件本体、Base UI 依赖 |
| `aggarwal-h/liquikit` MIT / 15 | C（基线） | `GLASS.md` 856 行的逐帧成本模型与 Cross-browser notes | `GlassScope` 整包 |
| `glincker/glinui` MIT / 48 | C（基线） | 仅作「单形状磨砂」区间对照，不构成增量 | 全部 |
| `liquid-glass-optical-spec`（文档站，**非 GitHub 仓库**） | C | `smin` 推导、`k = 2×spacing`、C1 连续性、无 merge 动画 | 数值非官方，标 C 层 |
| Apple `GlassEffectContainer` / WWDC25 219·323 | **A** | `paths start to blend`、`merge the shapes`、`morph apart or together`、静止融合不等式判据、`Glass.interactive(_:)`、`glassEffectUnion`、`glassEffectID`、`UIGlassEffect` / `UIGlassContainerEffect` | 只作语义对齐，**不冒充官方数值** |
| `_UILiquidLensView` / `_UIFlexInteraction` | C（旁证） | lifted/resting 质感理解 | **禁止进产品代码**，不可上架 |

**已考证、不再重复争论的两条**：
- 「液滴吸附」在官方全文与 transcript 中**未找到** pull / snap / attract / magnetic；真机液滴感来自共享距离场平滑并集后间隙里长出颈部，几何位置不变 → **不建吸附状态机**。
- `spacing` 是「反应开始范围」，**不是合并距离阈值**；容器 30pt / 内部 20pt 实测只鼓起不闭合。

---

## 3. 分阶段路线（P0–P5）

每阶段给出：目标 → 落点 → 外部能力 → 验收 → 回退点。严格单一真源：`drop-in/glass/` 是材质与光学的**唯一实现线**，统一实验室只做消费与呈现。

### P0 · 控制面固化（先立规矩，再动代码）

- 目标：G3 先到位，避免后续阶段失控。
- 落点：`docs/FUSION-PLAN.md`（本文件入库副本）、`scripts/verify-fusion.mjs`（新总闸门，只做静态契约断言）、`docs/GLASS-LAB.md` 追加第 13 节。
- 内容：把 §6 的红线清单、预算表、闸门矩阵、证据分层写成机器可查断言；登记 43 文件基线 sha、`drop-in/glass/` 11 文件清单、`scripts/unified-lab/` 67 文件与压缩包同源证明。
- 验收：`node scripts/verify-fusion.mjs` 全绿；`git ls-tree` 双向比对 43 文件 0 差异。
- 回退：单文件新增，删除即回退。

### P1 · 本体接通唯一折射场（G2 核心，最高优先）

- 目标：消除「各自为政」。**所有组件本体**的模糊与边缘折射，与外层 `GlassSurface` 消费**同一棵 filter 树 / 同一张位移图**。
- 落点（最小增量，不推翻 Step 1–4 内核）：
  - `drop-in/glass/` 新增 `controlBridge.ts`：把 `GlassFieldScope` 下发的唯一 `filterId` / 位图 / 外观参数，映射成本体可用的 CSS 变量与 `filter: url(#…)` 绑定；提供 `useControlGlass()` 只读 hook。
  - `scripts/unified-lab/src/glass/glassControlStyles.ts` **改为消费 bridge**：删掉自造的 `backdrop-filter: blur() saturate()` 与硬编码白色 inset 高光，改读 `resolveDessertAppearance()` 的 `tintRGB / rimAlpha / syrupAlpha / bleedPx / refractionScale`，并把**边缘折射**挂到容器唯一 filter；模糊仍保留但由同一材质配方给出，不另起一层。
  - `scripts/unified-lab/src/glass/GlassSurface.tsx` 与 `LiquidGlassScope.tsx` 只做「把 scope 转发给 bridge」的接线，不改光学逻辑。
- 色源纪律：**零渐变、零硬编码糖果色 HEX**；糖色经 `dessertTheme.ts` → `M3ThemeTokens` → `dynamicColor.ts` / `hct.js`（HCT、QuantizerWsmeans + Score、10 变体）派生；高光边用 `box-shadow: inset`（0px 布局占位）+ canvas 烘焙边缘高光；暗色自动降亮边并偏温润同色亮阶；scrim 静态 `black@0.32`、error 静态色不变。
- 几何护栏：Switch `52×32dp` / `2dp` 描边 / `24↔28dp` 小球 / `2dp,22dp` 偏移，Slider `4×44dp` / `6dp` 断隙——`padding-box` 几何 delta 严格 0px，断言覆盖 `getBoundingClientRect()` 与核心节点。
- 外部能力：A 层 `GlassEffectContainer` 语义；`samasante` 的「children 永远是清晰层，只有背后像素被处理」；`liqui-design` 的 one lens。
- 验收：26 个 `XGlass` + 统一实验室本体组件**逐一**在 `matte/liquid/dessert` 下断言「模糊通道存在」且「`filter` 指向容器唯一 id」；零渐变扫描 0 命中；几何 delta 0px；静止活跃 `backdrop-filter` = 0；JS 错误 0。
- 回退：`glassControlStyles.ts` 单文件 + bridge 单文件，可整对还原到 `82e88e2`。

### P2 · G1 特色补齐（按官方语义逐项收口）

| 特色 | 落点 | 外部能力 | 判据 |
|---|---|---|---|
| 抬升 / 按压弹性 | 已有 `opticsSpring.ts` + 槽位池，补 `lifted/resting` 二态属性 | `_UILiquidLensView`（仅旁证）、`Glass.interactive(_:)`（A） | 按压 `scale` +15~25%、松手 overshoot 归位、reduced-motion 跳过；同档双实例 filter id 不同且互不串味 |
| 速度形变接通边缘 | `motionWarp.ts` 的 `--md3e-warp-edge` 接入 `feDisplacementMap` scale 通道 | `samasante` motion value / `LiquidGlassAvaloniaUI` VSync 弹簧 | 方向/速度 → squash/stretch/skew/边缘增厚；收敛即停 rAF、无 React 重渲 |
| `morph apart / together` | `GlassFieldScope.tsx` 成员增删时按组合指纹重建，颈部随场自动生长/回缩 | A 层过渡语义、`optical-spec` 无 merge 动画 | 成员进出不手绘颈部、无关键帧；快速反向/中途打断不露馅 |
| `glassEffectUnion` 语义 | `fieldBlendK()` 的 `union` 分支补等价 `id/namespace` 概念（不做位移） | A 层 | 无视距离强制单一形状且几何不变 |
| `spacing` 旋钮 | 容器暴露 `data-md3e-glass-field-k`（`k=2×spacing`），默认 40 标 C 层假设 | A 层反应范围语义 | 大间隙不闭合 / 小间隙闭合的可证伪断言 |
| 三模式分流 | `LiquidGlassScope` 落 DOM / `refract={node}` / `src|draw` 决策表，副本只在需要跨引擎弯折时建，一个 surface 一份 | `samasante` `BROWSERS.md`、`PallavAg` Safari id 换新 | 跨引擎回落零报错、结构完整、无死循环 |
| 预算 / 静默期 / 降档 | 容器级 `maxSurfaces` + 80ms 静默期 + `data-md3e-glass-quality` | dindbOS、`gentpan` | 超预算自动降档至 frosted（纯色 + inset 高光），不降采样 |

**明确不做**：吸附/引力状态机、邻居吸引弹簧、碰撞抖动仲裁、手绘贝塞尔颈部、CSS 渐变、默认色散、私有 API。

### P3 · 跨引擎与真机矩阵（把「Chromium 强制分支模拟」升级为实据）

- 检测并（若可安装）实跑 Playwright `webkit` / `firefox` 关键用例；未安装则如实标「仅 Chromium 强制分支模拟」。
- 移动视口 `390×844` / `DPR=3` / `hasTouch`：真实 `pointerType:'touch'` 的 down/move/up/cancel 与双指并发；`pointercancel` 后 lens 与 busy 槽位 100% 归零；PNG 头严格 `CSS × DPR`。
- 真机留口清单：iOS Safari / Android Chrome 触控弹簧手感、折叠屏/刘海/三键 vs 手势、26 同屏首次提交长任务、DPR=3 大面板分块烘焙主观卡顿。
- 外部能力：`samasante` 三引擎支持矩阵、`gentpan` 差异补偿、`liqui-design` 的 `LiquiBackdrop`。

### P4 · 站点与呈现层统一（不扩新线）

- `liquid-glass-lab/` 与 `glass-lab/` 附页共用同一份材质真源；试吃台三态 / 明暗 / 10 口味（含 `cmf` 仅 palette 标注）/ 甜度·厚度·霜度 / 壁纸预调，全部读 bridge 而非自造样式。
- 原版 UI 布局微调仅限文案与导航，**不重排引擎**。
- 更新 `scripts/dessert-tasting/` 截图矩阵：新增「本体模糊 + 边缘折射」特写与三态 A/B，供人眼判定「糖浆果冻 vs 塑料感」。
- 验收：`vite build`、Pages API `built`、gh-pages tree 与本地 dist 逐 blob 一致；
  `node scripts/verify-p4-sites.cjs`（26 项：三份 CSS 逐字节同源 / 主站 JS 逐字节同源 /
  附页与 Vite 产物零伪高光 / 截图矩阵 19 张 / UI 零高光宣称）。
- P4 收口证据：截图矩阵 14 → 19 张（新增折射静止/交互特写与三态 A/B 拼接）；
  日历 `isToday` 的 `inset 0 0 0 1px primary` 属 M3 语义 outline，非玻璃装饰高光，如实登记。

### P5 · 收口与跨仓同步

- 跑完整闸门矩阵（§6），出一份终态报告；把「43 文件 0 差异 / drop-in/glass 清单 / 统一实验室与压缩包同源证明」三项钉进文档。
- 若后续要向 `main` 或别的消费仓发布，固定「真源仓 → 消费仓」单向节奏，一次只同步一份带 sha 的清单，不做多仓并发改。

---

## 4. 三条目标与阶段的对应

| 目标 | 主责阶段 | 收口判据 |
|---|---|---|
| G1 全部特色 | P2 为主，P3 补跨引擎实据 | 9 项特色各有「文件 + 断言编号」；无吸附状态机 |
| G2 全组件模糊 + 边缘折射、零渐变、原取色方案 | **P1**（核心）+ P4 呈现 | 26+ 本体逐一断言；共享唯一 filter；0 渐变；0px 几何；色源唯一 `M3ThemeTokens` |
| G3 整体可控 | P0 立规矩，全程 P5 收口 | §6 八项齐备，每阶段有回退点 |

---

## 5. 单一真源与依赖方向（G3 的骨架）

```
A 层 Apple 官方语义（只作命名/行为参照，不冒充数值）
        ↓ 语义对齐
C 层外部仓库（只读算法/决策表，不引包、不复制源码）
        ↓ 逐值翻译
drop-in/glass/  ← 唯一材质与光学实现线（11 文件，D 层 Web 光学增强）
        ↓ 只读 hook / CSS 变量 / 唯一 filterId
scripts/unified-lab/（本体消费）+ scripts/dessert-tasting/ + gh-pages 两站点
        ↓
drop-in/ 43 文件（哈希锁，只消费不修改） / main（不动）
```

**禁止反向依赖**：统一实验室不得定义第二套取色、第二套 filter 树、第二套弹簧；站点不得写材质常量。任何「更好看」的调参必须回到 `dessertTheme.ts` / `liquidGlassKernel.ts` 的配方，否则 P0 的总闸门应报红。

---

## 6. 「整体可控」的八项具体制度

1. **真源纪律**：`drop-in/glass/` 唯一实现线；`FW.CFG` 体系与 `M3ThemeTokens` 唯一色源；不改 43 文件、不动 `drop-in/index.ts` 的 `export * from './glass'` 聚合口径。
2. **红线清单（机器可查）**：零 npm 运行时依赖、零 `@/` 别名、零 CSS 渐变（`linear/radial/conic-gradient` 全仓及产物 0 命中）、零硬编码糖果色 HEX、零色散默认、零降采样（PNG 头 = `CSS × DPR`）、`activeLensCap=3`、静止态 `backdrop-filter: none`、LRU 64、**零伪高光**（无 `specular` / `rimShadow` / `bleed` / `warp-edge` / 高光 PNG 层，
  仅 M3 语义 outline 例外）、`FIELD_MEMBER_CAP=8` 与活动透镜数分开计数。
3. **体积与性能预算**：单轨/单位图 ≤ 全分辨率；`<filter>` DOM ≤ 7（4 静态 + 3 弹簧槽）；交互帧 `p50/p95` 与长任务占比设上限；26 同屏静止活跃滤镜 = 0；`maxSurfaces` + 80ms 静默期 + 超预算降档；不引入新英文字体、不新增在线字体依赖。
4. **闸门矩阵**：`verify-fusion.mjs`（总契约）→ `verify-glass.mjs`（分支闸门 121 项）→ `node drop-in/verify.mjs` → `npx tsc --noEmit --strict` → `verify-glass-runtime.cjs` / `step3` / `step4` 运行时 → `verify-p4-sites.cjs`（站点统一）→ `vite build` → Pages API `built` + gh-pages 逐 blob 比对。每阶段只新增断言，不删既有断言。
5. **分阶段可回退**：P0–P5 各自独立提交、各自单文件/单对文件回退点；沿用本仓既往做法，保留「历史正文不改写、状态行更正」的纪律；`git ls-tree` 双向比对 43 文件与 `scripts/unified-lab/` 同源证明作为每阶段收尾。
6. **证据分层**：A = Apple 官方/一手文档；B = 官方示例或同源副本；C = 第三方实现/分析/开源数值；D = 本仓二创与推测。`smin`、`k=2×spacing`、宽 epsilon、成员上限 8、spacing 默认 40 全部标 C/D；甜品玻璃整体标 **D 层 Web 光学材质增强**；`cmf` 维持「仅 palette 定义，未接 2026 角色 tone 映射」注记，不作默认口味。
7. **无障碍与降级**：`prefers-reduced-motion` 跳过弹簧与 warp 脉冲；`prefers-reduced-transparency` 自动退 `matte`；注意 iOS Safari 不支持后者，必须配显式开关，不能只靠媒体查询；新增交互补 `aria-label` 与 `role="status"`。
8. **留口登记**：每阶段把「桌面 Chrome 实测已过」与「仍待真机/人工」分开写，不把未实测包装成确定结论。

---

## 7. 验收总表（执行方逐项打勾）

| 类别 | 命令 / 判据 | 期望 |
|---|---|---|
| 静态契约 | `node scripts/verify-fusion.mjs` | 全绿（含 0 渐变 / 0 糖果 HEX / 缓存键含色彩因子 / LRU 上限 / `cmf` 注记 / inset 零盒模型 / 无障碍降级分支） |
| 分支闸门 | `node scripts/verify-glass.mjs` | ≥121 项全绿且只增不减 |
| 自检 | `node drop-in/verify.mjs` | 54 文件 / 209 import / 40 导出 / 0 悬空·别名·孤岛 |
| 类型 | `npx tsc --noEmit --strict` | 0 错 |
| 运行时 | step2 234/0、step3 48/0、step4 43/0 + 新增 P1/P2 断言 | 全绿；JS 错误 0、请求失败 0 |
| 26 组件 | 逐一 + 同屏挂载，`matte/liquid/dessert` 组合 | 模糊与边缘折射双通道、共享唯一 filter、几何 delta 0px |
| 位图 | 解码 PNG 头 | 严格 `CSS × DPR`，零降采样 |
| 压测 | 48 块长列表 + 20 次主题×明暗切换 + 双指并发 | 静止滤镜 0、lens ≤3、filter ≤7、缓存 ≤64、p50/p95 达标、卸载零泄漏 |
| 部署 | `vite build` → Pages API `built` → 逐 blob 比对 | 完全一致；`main` 与 gh-pages 其它文件 0 改写 |

---

## 8. 诚实留口（规划阶段即登记）

1. 纯 SVG `feDisplacementMap` 模型下，公开仓库**无人同时实现「容器级合并 + 跨浏览器折射」**；所有 `smin` 融合发生在着色器/Skia 片元阶段。本规划走「CPU 烘焙期等价翻译」，数学可借、代码不可搬，重建频率与命中率须实测。
2. `webkit` / `firefox` 内核未安装，跨引擎结论目前仅 Chromium 强制分支模拟。
3. 26 同屏首次提交长任务（>50ms）来自原组件 React 求值，P3 需评估上层渐进挂载，不在玻璃层硬修。
4. iOS 15+ Metal 复刻的仓库 URL 在源页仍为占位符；部分候选的 SDK diff / 日语一手材料未取得。
5. 私有 `_UILiquidLensView` / `_UIFlexInteraction` 只作旁证，禁止进产品代码。
6. `spacing` 静止融合「恰等于」边界官方未定义；颈部闭合间隙比例、成员上限、宽 epsilon 均属 C 层假设，需逐版本真机标定。
7. 真机手感（糖浆果冻 vs 塑料感）只能由人耳/人眼定，信号指标与截图矩阵只作佐证。

---

## 9. 建议执行顺序（一句话）

**P0 立规矩 → P1 把本体接进唯一折射场（这一步直接决定 G2 成败）→ P2 按官方语义补齐特色 → P3 跨引擎/触控取实据 → P4 站点统一 → P5 收口同步。** 任一阶段闸门变红即停在该阶段回退点，不带病进入下一阶段。


---

## 10. 执行状态附注（2026-12-20）

- P0 控制面：`docs/FUSION-PLAN.md` / `scripts/verify-fusion.mjs` / §13 已入库。
- P1 本体接通折射场：实测后修正为「按尺寸共享小位移图 + 静止全组件小 blur +
  交互 cap3 折射」，详见 §13.1；契约唯一、两侧同构见 §13.3。
- P2 官方特色 9 项补齐 + 继承污染收紧，详见 §14。
- P3 完整自动化测试：5 组场景压测 + 样式检查 + 一键总编排，并修掉
  `GlassSurface` 的 always 静止折射常驻根因，详见 §15 与
  `docs/AUTOMATION-REPORT.md`。
