# Chrome 158 必要性核查：哪些功能真的非 158 不可

核查口径（用户裁决）：**非必要功能一概而过；有替代的一概而过；只有「很突出的特色功能」或「数倍增强的性能优化」才值得保留**。
证据来源：`/data/workspace/robin-lg` 全量源码、`README.md`、`官方参考对照.md`（269 行 / 20+ 一手来源）、
本地 Chrome 153 真机能力探测、`glass-lab/scripts/unified-lab/src/glass/` 现有实现。

---

## 一、结论先行

**没有一条功能「必须 Chrome 158」。**

- 参考仓 `src/site/main.tsx:125` 的 `Gate` 是 `chromium >= 158 || go`，
  而 `go` 由 `KnownBug` 页的 **「Continue anyway」** 按钮置位 —— 157 本来就能跑全部功能。
- `Unsupported` 文案（`main.tsx:113`）写的是 **"Chromium 157 or later, with both enabled"**。
- `README.md:32`：*"Chromium 157: an HTML-in-Canvas bug can leave parts of the page undrawn while scrolling. **Fixed in 158**."*
  → 158 修的是**滚动时局部未绘制**这一个渲染 bug，不是新增能力。
- `官方参考对照.md:162,247-248`：HTML-in-Canvas 在 **Chrome 157 已默认开启**（2026-12，WHATWG/WICG Stage 3），
  WebGPU 是 W3C 推荐轨道、浏览器广泛可用。两者都不是 158 引入的。

真正的门槛是 **157+ 且 WebGPU 可用**（`main.tsx` 末行 `capable = glassSupported() && !!(await navigator.gpu.requestAdapter())`），
158 只是"最好用"的推荐版本。

## 二、逐项判定

| # | 158/157 侧的能力 | 是否突出特色 | 是否数倍性能增强 | 有无替代 | 判定 |
|---|---|---|---|---|---|
| 1 | HTML-in-Canvas 整页快照 + `GPUQueue.drawElementImageToTexture` | 架构特色，非用户可见特色 | **否，反是劣势** | 有 | 一概而过 |
| 2 | WebGPU WGSL 材质合成（SDF union / gaussian / 色散 / SDR headroom） | 视觉特色，但已被数学层借走 | 无量化倍数 | 有 | 一概而过 |
| 3 | `timestamp-query` GPU 计时 | 否（诊断工具） | 否 | 有 | 一概而过 |
| 4 | 158 的滚动绘制 bug 修复 | 否（bugfix） | 否 | 不适用 | 一概而过 |
| 5 | 液滴形变 / 菜单展开 / Flex / 容器融合 / 透镜 | **是，突出特色** | — | 已在本项目实现 | 已拿走，无需原生档位 |

### ① HTML-in-Canvas 整页快照

`renderer.ts:149-153` 的 `htmlInCanvasSupported()` 只查四个符号：
`'gpu' in navigator` + `requestPaint` / `updateElementGeometry` / `onpaint`。
`renderer.ts:772` 用 `drawElementImageToTexture({source: el}, {texture})` 把 DOM 子树直接抓成 GPU 纹理作 backdrop。

**有替代**：本项目 `liquidGlassKernel.ts` 的 `feDisplacementMap` 向心 Snell 位移图 +
`GlassFieldScope` 的 `backdrop-filter: blur() saturate() url(#...)` + SVG 双路光源（MD1/MD2 仓 §43）。
本地 Chrome 153 实测：`cssBackdrop=true`、`cssBackdropUrl=true`、`feDisplacementMap=true`、
`cssD=true`、`showModal=true`、`popover=true`、`contentVisibility=true` —— 替代链在 153 上完整可用。

**不是数倍性能增强，反而有已知劣势**：`README.md` 自述
*"Every change redraws the whole `GlassRoot`, so scrolling a large one is slow. Wrap the area that has glass, not the whole page."*
即整页快照是**全量重绘**，滚动大页面慢；官方对照 `:153` 也只给「限制同屏玻璃数」的性能约束，
全仓未找到任何"A 比 B 快 N 倍"的量化证据。按用户标准，这条连"性能优化"都算不上。

### ② WebGPU WGSL 材质合成

参考仓把 iOS 26.5 逆向配方（`IOS26_5.build='23F77'` 及全部 `input*`）编译成 WGSL，
在 GPU 上一次合成一次快照 + 一组 SDF 表面 + 材质配方。

**有替代**：CPU 64 行分块烘焙位移图 + LRU 64 缓存（`liquidGlassKernel.ts`）。
**§35 已把数学层择优借走**：`gaussianField.ts`（`gaussianPlan` / `narrowKernel` /
`softLimit` / `pulseEnvelope` / `fieldCacheKey`）、`fieldProfiler.ts`、`unionPulse.ts`，
全部零 DOM / 零 npm / 零显示分辨率降采样。剩下的只是"在哪儿执行"，不是"能不能做到"。

### ③ timestamp-query

`renderer.ts:120` 是 `adapter.features.has('timestamp-query') ? ['timestamp-query'] : []`
—— **可选 feature，缺失照常跑**，只影响 `FrameProfiler` 能否给 GPU 侧耗时。
本项目 `fieldProfiler.ts` 用 `performance.now()` 已提供 p50/p90 分位数与 1024 容量。

### ④ 158 的 bug 修复

`main.tsx:115` 明写 "can leave parts of this page undrawn as you scroll"，是绘制完整性修复。
本项目根走 DOM 合成，不由画布接管整页绘制，**结构上不受该 bug 影响**。

### ⑤ 突出特色已在本地实现

| 参考仓特色 | 本项目落点 |
|---|---|
| `MenuMorph` UNION=20 快开慢收液滴脉冲 | `unionPulse.ts` + `GlassFieldScope` 的 `gaussian` |
| `GlassContainer` spacing / union / gaussian 融合 | `containerField.ts` 克制颈部 + `GlassFieldScope` |
| `Morph` / `Flex` 逐通道弹簧 | `opticsSpring.ts` / `fluidPhysics.ts` / `dragPhysics.ts` |
| `liquidLens` 按住抬成透镜 | `OpticalRefractionStage` 可拖拽放大镜 + `FluidSegmentedLensPill` |
| `interactive` 按压玻璃化 | `controlBridge.tsx` + `glassControlStyles.ts` |
| `FrameProfiler` p50/p90 | `fieldProfiler.ts` |

这些**都不需要 158**：纯计算 + CSS/SVG 在 153 上已全绿（§35 的 5 个引擎档位真 Chrome 实测零 JS 错误）。

## 三、据此对 §35 兼容层的处置

§35 建的 `native158` 档位 + `attachNativeBackdrop()` 属于"为了兼容而兼容"的无收益复杂度：
它只在能力齐备时加一张绝对定位 `<canvas>`、监听 `paint` 调 `updateElementGeometry`，
**并不执行参考仓真正的 `drawElementImageToTexture` 抓屏**，因此对视觉零贡献；
同时它是唯一会在线上 157/158 浏览器里额外插入 DOM 层的路径。

按用户裁决「一概而过」：

- **停用挂载**：`LiquidGlassScope` 不再调用 `attachNativeBackdrop`，`data-md3e-glass-engine-native` 恒为 `'0'`。
- **保留探测**：`engineCapabilities.ts` 的四档探测与只降档不升档规则保留，
  它是零成本只读诊断（可观测 `data-md3e-glass-engine`），不是功能依赖。
- **降级登记**：`nativeBackdrop.ts` 改为明确的「不采纳登记」，记录为什么不搬，
  防止后续会话重新把 158 当成目标。
- **数学层全部保留**：`gaussianField` / `unionPulse` / `fieldProfiler` 属于第 ⑤ 类已借走的特色，不动。

## 四、留口

- 本地 Chrome 153（headless）实测 `navigator.gpu=false`、HTML-in-Canvas 三个符号全无，
  **157/158 原生档位的视觉未实机核**；本结论基于源码核读 + 官方对照 + 能力探测，不是跑过 158 的观感对比。
- 参考仓没有公开性能基准数据，"非数倍增强"的判断依据是 README 自述的全量重绘劣势与全仓零量化倍数，
  属**证据缺失下的保守结论**，不是"测过发现不快"。
- `htmlInCanvasSupported()` 依赖的仍是 Stage 3 厂商提案，非 W3C 正式标准；
  Firefox / 旧 Safari 无实现，本项目 CSS/SVG 回落链不受影响。
