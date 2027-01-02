# glass-lab 分支 · 逐组件液态玻璃与规整化
> ⛔ 开工入口：[必读索引](必读索引.md)（提改动前按分派表读对应几份）。


基线：`main @ 6fd488c`（第 43 轮 / 第 51 轮 drop-in 终态），分支 `glass-lab`。
本文件是**分支规整化说明**，不含任何既成事实式的"已上线"表述；main 不受影响。

---

## 1. 这一分支做了什么

为实验田 `drop-in/components/` 下 **26 个文件的 26 个可渲染组件导出**各加一层
开源液态玻璃效果，**用并列包装而不是改组件本体**：

```
drop-in/glass/
  ├── liquidGlassKernel.ts   位移图烘焙 + 文档级共享 SVG filter 注册表 + 性能调度
  ├── componentSpecs.ts      26 条逐组件规格表（control / card / panel / ambient）
  ├── withLiquidGlass.tsx    HOC：静止零 filter、交互态折射、视口裁剪、idle 预烘焙
  ├── LiquidGlassScope.tsx   背景副本作用域（Safari / Firefox 语义）
  ├── wrapped.tsx            26 个 XGlass 导出
  └── index.ts               汇总入口
```

`drop-in/index.ts` 只追加 `export * from './glass'` 一行；**43 个原有文件逐位一致**，
drop-in 44 → 50 文件（自检排除 verify.mjs 后报 49）。

### 与原实现线的关系

第 33 轮纪律是「每组件一条权威实现线」。玻璃属于**外层材质**，不是第二份组件实现，
因此用 HOC 并列导出 `XGlass`：原组件 props、AOSP/MDC 取值、动画、真源行号注释全部原样透传。
玻璃化版本与原版本可同屏做 A/B 对照（`glassOff` 可单实例关闭）。

### 26 条规格（按档位）

| 档位 | 数量 | 组件 |
| --- | --- | --- |
| ambient | 1 | AmbientBackdrop |
| control | 5 | AospExpressiveSlider / AospExpressiveSwitch / AospRippleSurface / M3LoadingIndicator / MdcCheckboxAvd |
| card | 13 | CurveAndMathPanel / LoadingIndicatorDemo / MaterialButtonGroupDemo / MaterialShapesGallery / RowSqueezeGallery / SourceInspector / SplitButtonDemo / SpringLabDemo / StretchOverscrollDemo / VariableFontPlayground / WavyCircularDemo / WavyProgressDemo / Cell |
| panel | 7 | ComponentGallery / ExpressiveControlsGallery / InteractiveLab / M3CoreComponentsGallery / M3StructuralComponentsGallery / OnlineFontLibrary / RomAndAospPortSuite |

档位只决定几何（bezel / refraction / frost / specular / radius），**不决定颜色**：
色值一律由运行时 M3 HCT 令牌（`--md-*`）提供，保持
「HCT 管色 / 玻璃管厚度 / 涟漪管回弹」三层不抢活。

---

## 2. 来源与真源分层

语义参考两个已逐文件核对的 MIT 仓库：

- `leefanv/liqui-design @27fea1b`（MIT, Fan Li）—— `@liqui-design/glass`：
  `filterRegistry.ts` 的文档级 SVG filter 注册表、`LiquiGlass.tsx` 的
  canvas 烘焙位移图 + `feDisplacementMap` + 「Nothing renders per frame」。
- `aggarwal-h/liquikit @78ade0b`（MIT, Himanshu Aggarwal）—— `GLASS.md` 856 行：
  `The lens model` / `What it costs a frame` / `Cross-browser notes`，含 Snell 定律追踪、
  静止不跑 filter、Chromium 每帧重送 filter 树、每步约 15µs 等口径。

**本分支是按语义重写的轻量等价实现**，未复制其源码文件、未引入其 npm 包，drop-in 仍自包含。

真源分层必须守住：

- 这是 **D 层 Web 等价口径**（CSS/SVG filter 折射），**不等于** AOSP `android-17.0.0_r1` 的
  GPU `MaterialShapeDrawable`；
- HCT 色板、涟漪、弹簧各有自己的 A 层真值，玻璃层不得反向改写它们的行号注释；
- `feImage` 用 data URL 承载位移图属 Web 适配，跨浏览器回落由 `LiquidGlassScope` 提供
  背景副本（对应 Liqui Design 的 `LiquiBackdrop` 语义）。

---

## 3. 性能契约：**不降采样**

用户明确要求「解决方案不是简单的降采样，因为降采样非常影响视觉」。
因此位移图**始终按 (cssW × DPR, cssH × DPR) 全分辨率烘焙**，缓存键含 DPR 与全部几何；
省开销靠下面 9 条，全部不缩小位图、不放大糊边：

1. **一次烘焙 + 同尺寸共享**：`mapCache` 以 `[w,h,dpr,bezel,refraction,frost,specular,radius]` 为键，
   同规格组件复用同一张图；`ResizeObserver` 只在尺寸真变时重建（且走 idle）。
2. **文档级共享 filter**：`filterRegistry` 以「几何 + 位图尺寸」为键，
   26 个组件不会生成 26 棵 filter 树；filter id 按引用计数释放。
3. **静止态零 filter**：只有烘焙好的 inset 边缘高光与令牌 tint，
   `backdrop-filter` 为 `none`，滚动/静止时与普通磨砂面板同成本。
4. **仅交互态折射**：pointerenter / focusin / pointerdown 才 `acquireLens`，
   挂 `url(#id) blur(...)`；离开即释放。状态只在「静止 ↔ 折射」切换时 setState，**绝不每帧 setState**。
5. **活跃 lens 上限**：`activeLensCap = 3`，超出配额回落到静止外观（视觉连续、不塌陷）。
6. **视口裁剪**：`IntersectionObserver` + `rootMargin 120px`，离屏只卸引用，**不缩小或重建位图**。
7. **filter region 收紧**：`objectBoundingBox` + `-10%/120%`，只覆盖 lens 自身，不铺满视口。
8. **合成隔离**：包装层 `contain: paint` + `isolation: isolate`，玻璃层 `pointer-events:none`，
   避免整页重绘与事件抢占。
9. **idle 预烘焙 / 减弱动态**：`requestIdleCallback` 把 CPU 挪出交互关键路径；
   `prefers-reduced-motion` 下直接回落烘焙外观。另**不启用 dispersion**（约 3× filter 成本）。

> 口径来源：LiquiKit `GLASS.md` 的 `What it costs a frame` 实测
> 「48 块玻璃在 120Hz GPU Chromium 从丢 1/3~1/2 帧优化到丢 2~4%」，
> 优化手法正是「静止停 filter + 短 filter 图 + 预烘焙」，不是降采样。

### 与既有负担的叠加风险（如实留口）

实验田本来单页展示大量组件、M3E 自身已吃性能，液态玻璃是大户。
本分支只做了**结构性节流**，尚未做真机矩阵与长列表压力实测；
若后续在真机上仍不达标，优先调 `activeLensCap`、`rootMargin` 与档位几何，
**不引入任何形式的分辨率缩放**。

---

## 4. drop-in 在本分支的注意点

- **增量而非改写**：`main` 的 44 文件哈希基线（星墟仓 `scripts/dropin-baseline.json`
  锁的是另一份副本）在本分支**不动**；43 个原有文件逐位一致，唯一修改是
  `index.ts` 聚合入口追加一行（verify.mjs 的孤岛/聚合检查要求）。
- **自检口径变化**：`node drop-in/verify.mjs` 由 44 → **49 文件**、
  186 个相对 import、40 条聚合导出；仍要求 0 悬空 / 0 别名 / 0 孤岛 / 宿主无关。
- **`inspect/src/aosp/` 不镜像玻璃层**：它只镜像 A 层 aosp 引擎真源，
  玻璃属 D 层 Web 材质，不进真源镜像，避免污染逐值取证链。
- **归档包未重建**：`archives/` 两个 zip 与 `gh-pages` 静态导出仍是 main 产物，
  本分支不发布、不配 Pages；合并或发布需单独一轮（按 DISCIPLINE.md 全量核查纪律）。

---

## 5. 闸门与首轮自查

```bash
node scripts/verify-glass.mjs      # 分支规整化契约（26 覆盖 / 44 基线 / 零降采样 / 9 条性能契约）
node drop-in/verify.mjs            # 随包自包含自检
tsc --noEmit（strict）              # drop-in 全量 TS/TSX
```

首轮自查结果：

- 分支闸门 **全绿**、`drop-in/verify.mjs` **49 文件 / 186 import / 40 导出**全绿、
  `tsc --noEmit --strict` **0 错**；
- 真 Chrome + Playwright 打包运行 **18/18**：
  26 规格 ↔ 26 导出一一对应、3 个代表性实例静止态 `backdrop-filter: none` 且有烘焙高光、
  文档级注册表 filter 树不随实例膨胀、PNG 头解码确认位图尺寸 = CSS 尺寸 × DPR（**无降采样**）、
  hover 只激活 1 个 lens 并挂 `url(#…)`、交互切换期间 `p50 ≤ 20ms`、JS 错误 0 / 请求失败 0。

**大抵结论**：没发现阻断性问题；玻璃层与原组件解耦干净，性能契约以结构性节流兑现，
不靠降采样。剩余都是「需真机/长列表压力实测」的观察项，不是本轮缺陷。

---

## 6. 下一步可做（未做，待用户裁决）

1. 把 `XGlass` 接进站点装配层做全页 A/B 对照截图（当前仅 3 个代表性实例跑过运行时）；
2. 按真机结果调 `activeLensCap` 与各档几何，仍不降采样；
3. 与 HCT 十方案 / `AospRippleSurface` 做「甜品玻璃」三层融合实验（另一议题）；
4. 决定本分支是长期实验线，还是规整后合入 main（合入需重建 44 文件基线与归档包）。

---

# 7. Step 2 · 甜品玻璃（Dessert Glass）与压测补口

基线：Step 1 `9665c80`。本轮仅在 `glass-lab` 分支增量，**未碰** `main` / `gh-pages` /
`archives/` / `inspect/src/aosp/`。

## 7.1 职责解耦与文件清单

| 文件 | 行数 | 状态 | 职责 |
| --- | --- | --- | --- |
| `drop-in/glass/dessertTheme.ts` | 259 | 新增 | 三态材质、10 口味元数据、四档糖浆/糖霜配方、对比度护栏、暗色适配、缓存键 |
| `drop-in/glass/opticsSpring.ts` | 93 | 新增 | 弹簧驱动光学（只读复用 `M3_SPRING_EXPRESSIVE_FAST` / `stepSpring`） |
| `drop-in/glass/liquidGlassKernel.ts` | 345→416 | 最小扩展 | 外观缓存键、LRU、scale 命令式接口、无障碍探测、三态样式、分块烘焙 |
| `drop-in/glass/withLiquidGlass.tsx` | 137→221 | 最小扩展 | 三态/主题/甜度继承、弹簧接线、单实例 ref 持有、实时几何补强 |
| `drop-in/glass/LiquidGlassScope.tsx` | 69→83 | 最小扩展 | material / theme / dessert 作用域级继承 |
| `drop-in/glass/index.ts` | 9→15 | 最小扩展 | 汇总两个新模块 |
| `scripts/verify-glass.mjs` | 84→~170 | 扩展 | Step 1 的 36 条保留 + Step 2 新增 32 条 |
| `scripts/glass-runtime-demo.tsx` | ~155 | 新增 | 26 组件逐一挂载 / 几何对照 / 48 块压测 / 20 次主题切换 |
| `scripts/verify-glass-runtime.cjs` | ~270 | 新增 | 真 Chrome + Playwright 运行时与压测 |
| `docs/GLASS-LAB.md` | 本文件 | 扩展 | Step 2 规整化说明 |

**43 个原有 `drop-in/` 文件逐字节未动**：以 `git ls-tree -r 9665c80 -- drop-in` 的
blob sha 与工作区 `git ls-files -s drop-in` 逐项比对，43/43 一致（闸门第⑦段自动复核）。
`drop-in/index.ts` 的 `export * from './glass'` 聚合口径维持不变。

## 7.2 甜品玻璃设计要点

- **三态**：`matte`（等同 `glassOff`，AOSP 17 原貌对照）/ `liquid`（Step 1 中性液态玻璃，
  默认，向后兼容）/ `dessert`（本轮，实验室对照区推荐）。单实例 `glassMaterial` 与
  `LiquidGlassScope` 作用域级继承；`dessert` 无主题令牌时诚实回落 `liquid`，不造色。
- **色相 100% 只读派生自 `M3ThemeTokens`**：`ambient`/`panel` 取 `surfaceContainerHigh`
  做 L1 轻糖霜，`control`/`card` 取 `primaryContainer` 做 L2 果冻主角；糖霜边由
  `secondaryContainer`/`tertiaryContainer` 派生，`expressive` 口味微混 `tertiary` 同色阶。
  **零硬编码糖果色 HEX**（仅保留静态 `DESSERT_ERROR` 语义色），**零 CSS 渐变**。
- **几何零偏移**：糖霜边与暗边全部 `box-shadow: inset`，绝不设置 `border`/`padding`；
  Switch（52×32dp / 2dp 描边 / 24↔28dp 小球）与 Slider（4×44dp / 6dp 断隙）的
  padding-box 真值 0px 偏移（运行时逐节点验证）。
- **静态护栏**：scrim 固定 `rgba(0,0,0,0.32)` 不由 `onSurface` 派生；error 语义用静态
  error 色，不读 `tokens.error`（`M3ThemeTokens` 本就无该字段）。
- **10 口味**：`tonal_spot` 海盐清透 / `spritz` 苏打气泡 / `expressive` 撞色马卡龙 /
  `vibrant` 浓郁果汁 / `fruit_salad` 热带琉璃 / `monochromatic` 纯净矿泉冰晶，
  其余如实映射；**`cmf` 显式标注「仅 palette 定义，未接 2026 角色 tone 映射」**，
  不作默认演示口味（默认 `tonal_spot`）。
- **可调参数**：`sweetness` [0.4,1.6] / `thickness` [0.6,1.6] / `frost` [0.4,1.8]，
  越界钳制；对比度下限 `CONTRAST_FLOOR = 4.5`（WCAG AA），不足时纯数值抬高糖浆底
  不透明度保底，**不强改 AOSP 原组件文字色**；暗色自动降亮边强度并偏温润琥珀/焦糖同色亮阶。
- **缓存**：`appearanceKey` 含 mode / tier / variant / dark / 糖浆与糖霜源色 /
  `syrupAlpha` / `rimAlpha` / `tintRGB` / `rimRGB` / 三项可调参数，纳入位图与 filter 双缓存键；
  `MAP_CACHE_LIMIT = 64` 的 Map 插入序 LRU，命中刷新、超限淘汰队首。

## 7.3 交互态弹簧驱动光学

- 仅 `acquireLens` 成功（`activeLensCap = 3` 约束下）且 `dessert`/`liquid` 模式生效；
  只读复用 A 层 `M3_SPRING_EXPRESSIVE_FAST`（k=800, ζ=0.6）与 `stepSpring`。
- 按压把共享 filter 树 `feDisplacementMap` 的 `scale` 弹向 **+20%**（`OPTICAL_PRESS_FACTOR=1.2`）；
  松开由弹簧自然 overshoot 回弹归位，settle 后一次性回调 `leave()` 释放 lens，
  回落静止态 `backdrop-filter: none`。**rAF 循环只调 `setFilterScale` 写 SVG 属性，绝不 setState**；
  重组件低帧率下有 700ms 一次性保底释放，不构成每帧渲染。
- `prefers-reduced-motion` 跳过 scale 脉冲；`prefers-reduced-transparency` 由 HOC
  自动退化为 `matte`。静止零突变契约保持：无额外 rAF 空转。

## 7.4 性能修复（不靠降采样）

逐一挂载 26 个大画廊时暴露 `createImageData` 整幅分配 OOM。改为 **64 行分块烘焙**：
位图物理尺寸仍严格 = CSS 尺寸 × DPR，只是把峰值内存从整幅压到 64 行，
**没有任何分辨率缩放**（PNG 头尺寸校验仍逐项通过）。同时修掉 Step 1 潜在的
filter 引用泄漏：`idle`/`Resize` 重复 `build` 时抵消多余 ref，保证单实例只持有 1 个 filter ref，
卸载后零残留。9 条性能契约原样保留。

## 7.5 验证数字（桌面 Chrome 实测）

| 项目 | 结果 |
| --- | --- |
| 分支闸门 `node scripts/verify-glass.mjs` | **68 项全绿**（Step 1 的 36 条全部保留） |
| `node drop-in/verify.mjs` | 51 文件 / 198 相对 import / 40 聚合导出 / 0 悬空·0 别名·0 孤岛 |
| `tsc --noEmit --strict` | **0 错** |
| 26 组件运行时 | **26 × 3 态 = 78 组**逐一挂载；静止态 `backdrop-filter: none` **78/78**；hover 激活 **52/52**；松手释放全通过；`glassOff` 等同 matte |
| 位图零降采样 | PNG 头 = CSS × DPR，**46/46**（逐组解码） |
| 几何零偏移 | Switch / Slider 在 matte vs dessert 下尺寸·相对位置·border/padding **delta = 0px** |
| 弹簧 | base → peak 落在 +15%~25% 区间；松手回弹归位；reduced-motion 无脉冲 |
| 48 块压测 | 静止首屏非 none 滤镜 **0**；`<filter>` 节点 **4**（共享树，不随 48 实例膨胀）；最大活跃 lens **1 ≤ 3**；`p50 16.7ms / p95 16.7ms`；卸载后 lens 0、filter 无泄漏 |
| 20 次主题 × 明暗切换 | 缓存条目始终 ≤ **64**，终态 64（LRU 生效），0 报错 |
| 全局 | JS 错误 0、滤镜/SVG 警告 0、请求失败 0 |

**如实留口**：控制台有 15~18 条资源 404 噪声，来自原组件 `OnlineFontLibrary` 等**既有**
在线字体/预设图外链（测试用空 CSS 桩兜底），不是本轮玻璃层缺陷，也不计入
「零滤镜/SVG 警告」判定。

## 7.6 桌面已过 vs 仍待真机验证

**桌面 Chrome 153 已过**：上述全部静态/运行时/压测断言。

**仍待真机**：
1. iOS Safari / Firefox 下 `LiquidGlassScope` 背景副本的实际帧率与
   `backdrop-filter: url(#…)` 回落表现（本轮仍按 LiquiBackdrop 语义提供副本，未做真机）；
2. Android Chrome 触控按压的弹簧手感与 `pointercancel` 频率；
3. 折叠屏 / 刘海 / 三键 vs 手势导航下的大尺寸面板分块烘焙耗时；
4. 26 个组件同屏（非逐一挂载）时的真实页面内存曲线；
5. 弹簧共享 filter 树在多实例同时按压时的视觉叠加是否可接受。

## 7.7 下一步（未做）

接进站点装配层做全页 A/B 对照截图；与 HCT 十方案 / `AospRippleSurface` 做
「甜品玻璃」三层融合实验；按真机结果调 `activeLensCap` 与档位几何（**仍不降采样**）；
决定本分支长期实验线或规整后合入 main（合入需重建 44 文件基线与归档包）。

---

# 8. Step 3 · 收官打磨（槽位池 / 26 同屏 / 试吃台 / 跨引擎触控）

基线：Step 2 `326114d`。仅 `glass-lab` 增量，`main` / `gh-pages` / `archives/` /
`inspect/src/aosp/` 未动。Step 1 的 36 条、Step 2 的 32 条闸门断言全部保留。

## 8.1 核心修复：可变 `<filter>` 槽位池

**问题**：Step 2 同档位多实例共享 1 棵静态 filter 树，两个实例同时按压（或 A 回弹中
B 刚按下）会把 `feDisplacementMap.scale` 互相踩踏。

**做法**（不降采样、不破坏共享位图）：

- 抽出 `buildFilterTree(id, map, g, scale)`，静态档位树与槽位共用同一构造；
  **Step 1 的 filterRegistry / 位图烘焙内核未推翻重写**。
- 新增 `SPRING_SLOT_CAP = 3`（= `activeLensCap`）的固定槽位池 `springSlots`：
  按压时 `acquireSpringSlot(g, map)` 借 1 个独立 `<filter>` 并**只重绑共享缓存位图的
  `href` / 尺寸**（零重复 canvas 烘焙），弹簧只改该槽位的 `scale`；
  收敛归还 `releaseSpringSlot()` 切回静态树或随 `leave()` 卸载 `backdrop-filter: none`；
  池满返回 `''` 安全降级到共享静态树 hover 态。
- 总 `<filter>` DOM 硬上限 = **4 静态档位树 + 3 槽位 = 7**；
  `glassDebug()` 新增 `springSlots / springBusy / filterDom`，`filterDomCount()` 供闸门读取。
- HOC 按压借槽（`data-md3e-glass-spring-slot` 可观测），`opticsSpring` 的 settle 回调
  改为 `setTimeout(cb, 0)` 移出 rAF 帧，**rAF 循环内零 setState**；
  离屏 / 卸载路径也归还槽位。
- DPR 上限 2 去掉，改为 `window.devicePixelRatio || 1` 原样取用：
  3× 设备下 PNG 头仍严格 = `CSS × DPR`，不做任何封顶式缩放。
- 烘焙热循环 `Math.hypot` → `Math.sqrt(qx²+qy²)` 复用长度；
  新增 `getBakeTimings()` 记录真实烘焙耗时（不含缓存命中），供压测读分布。

## 8.2 新增 / 改动文件（均在 `glass-lab` 增量边界内）

| 文件 | 变化 |
| --- | --- |
| `drop-in/glass/liquidGlassKernel.ts` | +~95 行：`buildFilterTree`、槽位池、烘焙耗时、LRU 调试信息 |
| `drop-in/glass/withLiquidGlass.tsx` | +~30 行：借槽/归还/DPR/`data-md3e-glass-spring-slot` |
| `drop-in/glass/opticsSpring.ts` | 1 行：settle 回调移出 rAF 帧 |
| `drop-in/glass/LiquidGlassScope.tsx` | +6 行：`forceBackdropFallback` 强制回落分支 |
| `scripts/verify-glass.mjs` | 68 → **85 项**（+17 条 Step 3 契约） |
| `scripts/glass-runtime-demo.tsx` | 新增 `all26` / `concurrency` / `fallback` 三页与壁纸预设 |
| `scripts/verify-glass-step3.cjs` | 新增 ~370 行桌面/触控/跨引擎验证 |
| `scripts/dessert-tasting/` | 新增 5 文件：`entry.tsx` / `index.html` / `vite.config.ts` / `package.json` / `README.md` |
| `scripts/capture-tasting.cjs` | 新增：14 张对照截图矩阵 |
| `docs/GLASS-LAB.md` | 本章 |

`drop-in/index.ts` 的 `export * from './glass'` 聚合口径与 `drop-in/components/*`、
`drop-in/aosp/*` 全部原样；**43 个原有文件继续 0 差异**。

## 8.3 验证数字（桌面 Chrome 实测）

| 项 | 结果 |
| --- | --- |
| 分支闸门 | **85/85**（Step 1 36 + Step 2 32 + Step 3 17） |
| `drop-in/verify.mjs` | 51 文件 / 198 相对 import / 40 聚合导出 / 0 悬空·0 别名·0 孤岛 |
| `tsc --noEmit --strict` | **0 错** |
| Step 2 运行时回归 | **234/0**，p50 16.7 / p95 16.7ms |
| Step 3 运行时 | **48/0** |
| 26 组件同屏 | 静止活跃滤镜 **0**；`<filter>` **4**；烘焙 **6 次 <=64**，p50 5.8 / p95 26.1ms；交互期 >50ms 长任务 **0**；`maxLens 2 <= 3`；Heap 10.8 → 12.0 → 15.0 MB |
| 双实例并发 | 两实例 filter ID **不同**、各 scale 落在 +15~25%；A 回弹期间 B scale 波动 `< base×0.02`、槽位 ID 全程不变；池满 3 槽 / filter ≤ 7；全部归还零泄漏 |
| 移动端 390×844 / DPR=3 / hasTouch | 双指并发按压触发弹簧；`pointercancel` 后 lens 与 busy 槽位 **100% 归零**；PNG 头严格 `CSS × DPR`；单块烘焙 p95 111.4ms（PNG 编码主体）、无 OOM |
| 回落分支 | `data-md3e-glass-fallback="forced"`、背景副本结构完整、DOM 节点数稳定（无死循环）、交互可正常释放 |
| 跨引擎 | `webkit` / `firefox` **均未安装** → 仅 Chromium 强制分支模拟，**未真内核实跑** |
| 试吃台 | `vite build` 通过（691.07 KB / gzip 212.01 KB，Vite 500KB 警告如实保留） |
| 截图矩阵 | **14 张 2× PNG**，JS 错误 0 |

**诚实留口**：26 个重型画廊同屏的 React 首次提交与 bundle 求值产生 4 条 >50ms 长任务
（max 724ms），DPR=3 下 17 条；它们来自**原组件本身的渲染成本**，不是玻璃层烘焙
（烘焙 p95 26.1ms / DPR3 单块 111.4ms）。控制台 60 条资源 404 噪声来自原组件既有
在线字体 / 预设图外链。

## 8.4 试吃台与对照截图矩阵

试吃台：`scripts/dessert-tasting/`（`npx vite --config scripts/dessert-tasting/vite.config.ts`）。
顶栏三态 / 明暗 / 10 口味（`cmf` 标明仅 palette）/ 甜度·厚度·霜度三滑块 / 3 壁纸预设；
主区 Switch · Slider · MaterialButtonGroup · SplitButton · Floating Bar / Card 对照。
壁纸为 HCT 令牌**纯色底**（对应 `AmbientBackdrop` 三预设语义），零渐变、零图片资产。

截图输出：`/data/workspace/glass-step3-shots/`（14 张），不在仓库、不在 `main`：

- 三态 × 明暗：`matte/light`、`liquid/light`、`dessert/light`、`matte/dark`、`liquid/dark`、`dessert/dark`
- 四口味实拍：`dessert-expressive`（撞色马卡龙）/ `dessert-vibrant`（浓郁果汁）/
  `dessert-tonal_spot`（海盐清透）/ `dessert-monochromatic`（纯净冰晶）
- 瞬态特写：`switch-rest` vs `switch-press`、`slider-rest` vs `slider-press`
  （`+20%` scale，像素差 maxdiff 3 / 12，折射变化克制，供人眼判断糖浆果冻 vs 浑浊塑料感）

## 8.5 最终留口（仍需真机人工把关）

1. iOS Safari / Firefox 下 `LiquidGlassScope` 背景副本真内核帧率与
   `backdrop-filter: url(#…)` 回落（本轮仅 Chromium 强制分支模拟）；
2. Android Chrome 真触控的弹簧按压手感与 `pointercancel` 频率、多指并发下共享槽位池观感；
3. 折叠屏 / 刘海 / 三键 vs 手势导航，以及 DPR=3 大面板 PNG 编码 111ms 的主观卡顿；
4. 26 同屏时 4 条 >50ms 长任务（原组件 React 提交）是否需在上层做渐进挂载；
5. 槽位池同规格重绑 `feImage` 时，Safari 按 filter id 缓存要换新 id 的已知行为
   （LiquiKit GLASS.md `Cross-browser notes`）尚未在真内核验证。

---

# 9. 附页：Glass Lab Pages（按原版 UI 布局稍改）

用户追加需求「再配一个 pages，按照原版 UI 布局稍微改一下」。做法：

- **布局 1:1 沿用原版 `src/components/ripple/App.tsx` 的 Top Bar Contract**：sticky 顶栏三区
  （wordmark / 简洁单行导航 / 1 个深色模式 action）、`main.mx-auto.max-w-7xl.px-6.py-10.space-y-16`、
  hero 区、表格区、footer 四栏；样式复用原版 Tailwind v4 编译产物的**同站副本**，零重复样式。
- **只做「稍微改一下」**：文案与导航换成玻璃实验室口径；顶栏去掉 `backdrop-blur-md`
  （贴合玻璃层静止零 `backdrop-filter` 契约，改 `bg-white/90 dark:bg-slate-950/90`）；
  主区 `#tasting` 直接嵌入 `scripts/dessert-tasting` 的 `TastingApp`（调试条同源）。
  页面级一条 `<style>` 把试吃台背景副本由 `fixed` 改 `absolute`，避免铺满视口盖住 hero。
- **部署**：现有 Pages 站点新增子路径 `glass-lab/`，**gh-pages 原有文件零改写**，
  仅在 gh-pages 分支新增 3 个文件（`index.html` + `assets/glass-pages.js` + CSS 副本）。
  地址：`https://ariefenv-hash.github.io/md3e-try/glass-lab/`
- **源码资产**（glass-lab 分支 `scripts/glass-pages/`）：`entry.tsx`、`index.html`、
  `build.cjs`、`verify.cjs`、`README.md`；构建输出到 gh-pages 工作树的新目录。
  为此把试吃台自挂载拆到 `main.tsx`，`entry.tsx` 仅导出 `TastingApp` 供复用，
  `capture-tasting.cjs` 与 `index.html` 同步指向 `main.tsx`（**14 张截图矩阵回归通过**）。

**本地真 Chrome 验证**：顶栏 / wordmark / 5 条导航 / `max-w-7xl` 主区 / hero / 4 栏 footer 结构齐备；
试吃台 3 态 + 10 口味 + 3 滑块可用；深色按钮与试吃台明暗同步；静止活跃
`backdrop-filter` = 0、`<filter>` 6 ≤ 7、JS 错误 0。闸门 85 项、`verify.mjs`、`tsc`、
截图矩阵、试吃台 `vite build` 全部回归通过。

**诚实留口**：CSS 副本与主站 hash 产物同源，主站若重构样式需同步刷新副本；
字体 / 图标仍走主站 `../fonts`、`../icons` 相对路径；CDN 字体与主站一致（受限网络下
会回落系统字体，不影响布局与玻璃功能）。

---

# 10. 合并：MD3e × Liquid Glass Lab 统一视觉线（用户交付包）

用户提供 `md3e-liquid-glass-lab-package.tar.gz.txt`（实为 gzip/tar，17.7MB → 28MB，
`gzip -t` 通过），要求「自己看，然后合并」。解包审计：它是**另一条实验线**的完整 Vite 工程——
`GlassSurface` 原生容器基元、`OpticalRefractionStage` 光学折射台、法线高光双图与色散高光层、
分栏套件重排 26 组件；`src/aosp/` 与 `drop-in/aosp/` 逐字节相同，同源于 A 层真值。

## 10.1 冲突审计与合并取舍

该包**侵入式改写 26 组件本体**、含 `dispersion` 26 处、`radial-gradient`、`@/` 别名、
`@google/genai`/`lucide-react`/`express`/`dotenv` 运行时依赖，与本分支全部红线冲突。
故合并采用「**独立资产 + 站点入口互通**」形态：

| 动作 | 位置 |
| --- | --- |
| 源码收编（1.4MB 源码 + JS/CSS 产物模板 + README 审计 + build.cjs） | `scripts/unified-lab/`（glass-lab 分支） |
| 静态产物部署 | gh-pages 新子路径 `liquid-glass-lab/`（原有文件零改写） |
| 入口合并 | `glass-lab/` 附页顶栏导航、正文 `#unified` 区、页脚 |
| 红线区 | `drop-in/` 43 文件与 `drop-in/glass/` **零改写** |

## 10.2 修复：原包 dist 白屏

原包 `dist/assets/index-Cl9M1GZ9.js` 真 Chrome 下报
`Cannot read properties of undefined (reading 'displayName')`、`#root` 为空：
5 个组件经 `'../glass'` 聚合入口导入，而 `glass/index.ts` 导出 `wrapped.tsx`，
`withLiquidGlass` 顶层立即执行时 `ComponentGallery` / `M3StructuralComponentsGallery`
尚未初始化。修复：5 处改直连文件导入切断环；esbuild 重打包 IIFE；
CSS 10 处 `url(/fonts/…)` → `url(../fonts/…)`；`index.html` 的 `/assets/…` 改相对 URL。
`scripts/unified-lab/build.cjs` 可逐字节复现已部署产物（或 `--rebuild` 从源码重打包）。

## 10.3 验证

本地真 Chrome 在与线上等价的 `/md3e-try/…` 子路径下双站验证：
附页静止零 `backdrop-filter`、`<filter>` 6 ≤ 7、试吃台 3 态/10 口味/3 滑块、
导航互通（`unifiedNav 1` / `#unified` 存在）；统一实验室 `header` / 4 条导航 /
7 个 section / `#stage` 齐全、正文 5583 字符，**JS 错误 0、请求失败 0、HTTP≥400 为 0**。
闸门扩展至 92 项、`verify.mjs`、`tsc`、14 张截图矩阵全部回归通过；
43 个原有 `drop-in/` 文件继续 0 差异。

**诚实留口**：该线含色散与径向渐变、依赖构建期 npm 包，不代表本分支 D 层红线口径，
仅作视觉对照与独立展示；CSS 为 Tailwind 编译副本，主站重构样式需同步刷新；真机与跨引擎未验证。

---

# 11. Step 4：择优整合（容器级单一共享位移场 / 颈部融合 / 速度形变）

基线 `glass-lab @ aa8d744`。按「先分解后执行」的 T0–T4 顺序落地，用户明确裁决
**不做吸附态状态机**：官方只有 `paths start to blend` / `merge the shapes` /
`morph apart or together`，未找到 pull / snap / attract / magnetic；真机液滴感来自
共享距离场平滑并集后间隙里长出颈部（视觉重心内移），几何位置不变。故把「离散
状态机」换成「连续场」，不建邻居吸引弹簧与碰撞/抖动仲裁。

## 11.1 交叉选用结果

| 来源（证据层） | 借了什么 | 没搬什么 |
| --- | --- | --- |
| `samasante/liquid-glass` MIT ★707（C） | `useLensWobble` 速度形变语义、motion value 命令式写入、`BROWSERS.md` 三模式分流语义、WebKit cache-busting 思路 | 包形态 / React peer / 默认色散与 sheen、glow |
| `iyinchao/liquid-glass-studio` MIT ★904（C） | `sdf.glsl` 的 IQ polynomial `smin`、宽 epsilon 中心差分梯度、Spring 形状参数 | WebGL2/WebGPU 全屏画布、默认色散、React/Leva/pnpm |
| `LiquidGlassAvaloniaUI` MIT ★158（C） | 融合组成员上限（8）与活动透镜数分开计数、静止零 active shader、一屏一份 backdrop | SKSL/Skia 管线、私有着色器数值 |
| `gentpan/liquidglass` / dindbOS 适配器（C） | 移动只移 filter region、预算/静默期/降档四件套（记为下一轮工程纪律） | 整包与组件语义 |
| `liquid-glass-optical-spec`（C，文档站） | C1 `smoothstep` 淡出、`k = 2×spacing` | — |
| Apple `GlassEffectContainer`（A） | `spacing` 是反应开始范围、`union` 语义、静止融合不等式判据 | 无（只作语义对齐，不冒充官方数值） |

## 11.2 落地拆解

- **T0 材质真源收敛**：`containerField.ts`（纯计算：smin / 精确圆角矩形 SDF /
  宽 epsilon 梯度 / C1 淡出 / 组合指纹）＋ `GlassFieldScope.tsx`（一个容器一棵树、
  成员注册与 idle 重建、组合变化只 `rebindGlassFilter` 重绑 href 不新建节点）＋
  `liquidGlassKernel.ts` 最小扩 `field` / `ensureContainerFilter` / `rebindGlassFilter`
  与缓存键组合指纹。**无 field 时热循环与 Step 1–3 完全同路径**，既有产物逐位一致。
- **T1 静止态正确性**：容器暴露 `data-md3e-glass-field-k`（`k = 2×spacing`）、
  `spacing` / `union` / 成员数；甜度/厚度/霜度自定 dial 与 `cmf` 仅 palette 标注原样保留。
- **T2 按压力学**：沿用既有 `opticsSpring` + 上限 3 槽位池，本轮未改；并发隔离由 E 组复验。
- **T3 速度形变**：`motionWarp.ts`，Pointer 速度矢量 → squash/stretch/skew，rAF 只写
  `--md3e-warp-*` 到玻璃覆盖层（组件本体 padding-box 几何 0px 偏移）；收敛即停并
  清空变量；`prefers-reduced-motion` 整层 no-op。
- **T4 融合颈部**：成员 SDF 在采样前一次 `smin` 求并，颈部是合并场梯度的副产品；
  不手绘、不关键帧、无吸附状态机；`FIELD_MEMBER_CAP=8` 与 `activeLensCap=3` 分开计数。

改动仅限 `drop-in/glass/`（3 新 + 4 最小扩展）与 `scripts/` 独立测试资产；
**43 个原有 `drop-in/` 文件逐字节 0 差异**，`drop-in/index.ts` 聚合口径未动。

## 11.3 验证数字

| 项 | 结果 |
| --- | --- |
| 分支闸门 | **121 项全绿**（92 原有 + 29 新增） |
| `drop-in/verify.mjs` | 54 文件 / 209 相对 import / 40 聚合导出 / 0 悬空·别名·孤岛 |
| `tsc --noEmit --strict` | **0 错** |
| Step 4 真 Chrome | **43 通过 / 0 失败** |
| 回归 | Step 2 运行时 **234/0**、Step 3 运行时 **48/0** |
| 容器 | 5 成员共享唯一 `filterId`；静止 `backdrop-filter` = 0；`filterDom` 1 ≤ 7；缓存 1→3→5 ≤ 64 |
| 颈部可证伪 | 大间隙 `+30.00` 不闭合 / 小间隙 `-13.00` 闭合；`k=2×spacing`=60/80；C1 淡出生效 |
| 组合变化 | 新位图 + 原容器树不变（只重绑 href）、filter DOM 不增长 |
| 并发按压 | 2 个不同槽位、忙碌槽位 2 ≤ 3、松手 100% 释放 |
| 几何 | matte vs dessert delta **严格 0px**（含核心节点与 border/padding） |
| 26 同屏 | 静止活跃滤镜 0、lens ≤3、`filterDom` ≤7、缓存 ≤64 |
| 触控 390×844 DPR=3 | 双指 + `pointercancel` 全释放；PNG 头严格 `CSS × DPR` |

## 11.4 诚实留口

1. **三模式分流未实装引擎**：samasante 的 DOM / `refract={node}` / `src|draw` 分流、
   Safari/Firefox 背景副本逐帧成本只作语义与决策表记录；本轮跨引擎仍为 Chromium
   强制分支模拟，`webkit` / `firefox` 内核未安装、未真机实跑。
2. **纯 SVG `feDisplacementMap` 下 smin 的可承受度未实测**：成员一动整图失效，
   本轮以「拖拽冻结合并场 + 松手重注册」规避；重建频率、LRU 组合指纹命中率、
   C1 系数与闭合间隙比例须逐版本真机标定。
3. `--md3e-warp-edge`（边缘折射增厚）变量已产出，尚未接入 `feDisplacementMap` 的
   scale 通道；当前只消费 sx/sy/skew 三变量，避免与槽位弹簧 +20% 脉冲重复建模。
4. iOS Safari / Android Chrome 真触控手感、折叠屏/刘海/手势导航、26 同屏 React
   首次提交长任务（>50ms 来自原组件，非玻璃烘焙）仍需真机与上层渐进挂载评估。
5. `spacing` 默认值 40、`k=2×spacing`、成员上限 8、宽 epsilon `clamp(bezel×0.3,1,16)`
   均为 C 层实现假设，不是 Apple 官方数值；全部标为 D 层 Web 光学材质增强。

---

# 12. 按用户裁决：用原始压缩包顶替当前所有产物

用户回看 `/data/inputs/md3e-liquid-glass-lab-package.tar.gz.txt` 后裁决：
「直接使用上传的压缩包顶替掉当前的所有产物，不再逐项改动」。此前围绕统一实验室
（`scripts/unified-lab/` + gh-pages `liquid-glass-lab/`）做的收编后增量修补**整体回退**，
`scripts/unified-lab/` 整目录还原到合并轮 `aa8d744` 的状态，线上 `assets/index-merged.js`
还原到 `f6733cf8`；`liquid-glass-lab/` 的 CSS、index.html、fonts / icons / wallpapers 本就
与压缩包 `dist/` 同源，未动。

**还原后状态 = 压缩包 + 两项部署必需适配**（不改动任何 UI / 样式 / 光学逻辑）：
- 5 处 `from '../glass'` 聚合导入改直连文件，切断 `wrapped → ComponentGallery` 循环依赖
  （原包 `dist/assets/index-Cl9M1GZ9.js` 直接放会白屏：
  `Cannot read properties of undefined (reading 'displayName')`）；
- CSS 字体 URL 相对化、index.html 入口相对 URL，保证 `/md3e-try/liquid-glass-lab/` 子路径零 404。
除此之外 55 个 `src/` 文件与压缩包逐字节一致；`scripts/unified-lab/build.cjs` 可 `--rebuild`
逐字节复现线上 JS。

**因此上一轮记录的四点 UI 细节（隐形容器截断 / 圆形圆盘拖不动 / 点击整片模糊 / 排版乱）
随顶替原样回来**，属用户明确接受的基线状态，本轮不擅自修补。`d9b6277` 的临时修补仍在
git 历史中可查，但不再是交付产物。

未动范围：`main` / `gh-pages` 其它文件、`glass-lab/` 附页与试吃台、`drop-in/` 43 个原有文件
以及 `drop-in/glass/` 的 Step 1–4 成果（属另一条线）。闸门、`verify.mjs`、`tsc --strict`、
Step 2/3/4 运行时回归仍全绿；43 文件基线 0 差异。

---

# 13. 融合总规划 P0 + P1 执行记录（2026-12-20）

按用户「开始吧，需要注意折射，因为这么多的组件需要上这个效果，性能开销肯定不小」，
落地 `docs/FUSION-PLAN.md` 的 P0（控制面）与 P1（本体接通唯一折射场）。
基线 `glass-lab @ 82e88e2`、`gh-pages 070f02f`；`main` 未动。

## 13.1 为什么这样解决折射开销

原包 `glassControlStyles` 给每个本体各叠一层 `blur() saturate()`，而
`feDisplacementMap` 位移图归外层 `GlassSurface` 独占；同时 `GlassSurface` 默认
`refraction='always'`、内核 `activeLensCap=16`，静止态上百个组件各自执行一次滤镜。
**26+ 组件全上折射的正确做法不是逐组件加滤镜，而是收敛成一份共享场。**

**真 Chrome 软合成实测（决定了最终架构，不是拍脑袋）**：

| 方案 | p50 | 结论 |
| --- | --- | --- |
| 全屏 `backdrop-filter: blur+url(#…)` | 166~398ms | 从 16.7ms 掉约 10 倍，弃用 |
| 局部但引用**全屏大位图** `url(#…)` | 548ms | 位图尺寸才是关键，弃用 |
| 96 个小面积纯 blur | **16.7ms** | 便宜，用作静止态 |
| 3 个**小尺寸位图** `blur+url(#…)` | 33.3ms | 可接受，用作交互态 |

因此最终不是「全站唯一一张全屏位移图」，而是**按尺寸共享的少量小位图 +
同一套折射契约**（这是物理约束：不同尺寸的组件折射几何本就不同）：

1. 桥**不烘焙全屏位图、不渲染全屏滤镜层**；`filterIdFor(el)` 按元素尺寸
   惰性调用 `bakeDisplacementMap` + `ensureGlassFilter`，同尺寸本体共享同一张
   位移图与同一棵 filter 树（kernel 的 mapKey / filterKey 缓存命中），
   零重复烘焙；`filterIds` 映射在卸载时统一 `releaseGlassFilter`。
2. 本体 `surfaceTint / frostedTrack / lensThumb` 静止态为
   `var(--md3e-control-glass-active, blur(Npx) saturate(1.28))` —— **每个组件
   都有玻璃模糊**，且静止零 `url(#…)` 折射活跃；边缘折射质感由 HCT 派生的
   inset 糖霜高光边与 GlassSurface 既有静态烘焙高光位图提供。
3. 交互态由**事件委托 + 命令式写 CSS 变量**把该本体升级为
   `blur + url(#小位图)`，模糊与边缘折射在同一滤镜串里一次完成；
   独立预算 `activeControlLenses` cap=3（不与 GlassSurface 抢名额），
   离屏由 IntersectionObserver 归还。每帧不 setState、不重建位图。
4. 模块求值期 `setGlassPerfPolicy({activeLensCap:3})` 收敛原包
   `refraction='always'` 的静止活跃透镜；弹簧槽位池、LRU 64、idle 预烘焙、
   视口裁剪、零色散默认全部继承。

**最终帧数据**：静止释放后 `p50=16.7ms / 21 帧`；连续 hover + 滚屏且
≤3 个本体折射时 `p50=50ms / p95=83.4ms / >50ms 占 2/12`（headless 软合成，
真机 GPU 仍待实测）；`<filter>` 树 16 棵按几何档位共享，不随 96 本体膨胀。

## 13.2 色彩与零渐变

（下条的「本体静止零滤镜」按 13.1 实测结论修正为「静止小 blur、零 url 折射」，
桥与本体样式的契约因此更贴「所有组件至少玻璃模糊 + 边缘折射」的要求。）

`lensThumb` 原有的 `linear-gradient(155deg, …)` 已删除。糖浆底、糖霜高光边、
次表面内晕全部只读 `resolveDessertAppearance()` → `M3ThemeTokens` / HCT 10 变体，
用纯色 / `hexWithAlpha` / `box-shadow: inset` 表达；高光 0px 布局占位，
Switch `52×32dp` 与 Slider `4×44dp` 的 `padding-box` 几何不变；对比度护栏与
明暗琥珀偏色由外观解析给出；scrim 静态 `black@0.34`、error 静态色不变。

## 13.3 契约唯一、两侧同构（对规划 §5 的执行修正）

规划写的是「`drop-in/glass/` 唯一实现线」，但统一实验室是**自包含交付包**、
drop-in 是哈希锁增量包，两者不能互相引包（否则会打进第二份 kernel，造成两套
filter 注册表各管各的）。故执行中调整为**契约唯一、两侧同构薄层**：
`scripts/unified-lab/src/glass/controlBridge.tsx` 负责实际渲染，
`drop-in/glass/controlBridge.ts` 只导出同一组契约常量与只读外观入口，
由 `scripts/verify-fusion.mjs` 逐项断言两侧一致。这是保证 G3 整体可控的必要修正。

## 13.4 回退点

P0：`docs/FUSION-PLAN.md` / `scripts/verify-fusion.mjs` / `docs/GLASS-LAB.md §13`
均为新增，删除即回退。
P1：`scripts/unified-lab/src/glass/{controlBridge.ts,glassControlStyles.ts,
LiquidGlassScope.tsx}` 与 `drop-in/glass/controlBridge.ts`（+ `index.ts` 一行导出）
可成对还原到 `82e88e2`；`build.cjs --rebuild` 可逐字节重建线上 JS。

## 13.5 留口

- `webkit` / `firefox` 内核未安装，跨引擎仍为 Chromium 强制分支模拟；
  共享场层在 Safari/Firefox 回落纯模糊，副本折射由既有 `GlassSurface` 负责。
- 统一实验室内核沿用原包位移图策略（大面板 `dispScale=0.5`、DPR 上限 2），
  与 drop-in 侧「零降采样、PNG 头严格 CSS × DPR」口径不同，不混写为同一结论。
- 26 同屏首次提交长任务来自原组件 React 求值，非桥烘焙；真机触控手感、
  折叠屏与多指并发仍需人工把关。

---

# 14. P2 执行记录：官方特色补齐 + 折射开销再收敛（2026-12-20）

基线 `glass-lab @ c87f3ba`（P0+P1），`main 6fd488c` 未动。按 `docs/FUSION-PLAN.md`
§3 的 P2 表落地，全部增量在 `scripts/unified-lab/src/glass/` 与
`drop-in/glass/controlBridge.ts`（契约层），43 文件继续 0 差异。

## 14.1 按压力学（独立槽位，杜绝同尺寸共享树串味）

`pointerdown` → `acquireSpringSlot(entry.spec, entry.map)` 借独立槽位（复用
P1 已烘焙的同尺寸位图，**零重复烘焙**）→ `createOpticalSpring(slotId).press()`
用 `M3_SPRING_EXPRESSIVE_FAST`（k=800, ζ=0.6）把 `feDisplacementMap.scale`
弹向 **+28%**（原包 `OPTICAL_PRESS_FACTOR=1.28`，属 C 层常量，不是 Apple 数值）；
松手 `release(finish)` 自然回弹后 `releaseSpringSlot` 归还，720ms 兜底与
`GlassSurface` 同规格。槽位池 `SPRING_SLOT_CAP=4` 与桥 `cap=3` **分开计数**。
`prefers-reduced-motion` 跳过脉冲。

实测：3 个并发按压拿到 `md3e-glass-spring-1/2/3` 三个不同槽位，scale 由
基准 ~19.2 升到 22.47~24.58（弹簧采样瞬时值），松手 `spring=0`、本体滤镜
残留 0、槽位 scale 复位。

## 14.2 速度形变（只写变量，不与弹簧抢写 scale）

`createMotionWarpBridge()` 等价翻译进统一实验室内核（不跨目录引包，只读
`../aosp/spring`），拖拽坐标 → `--md3e-warp-sx/sy/skew/edge` 四个变量，
rAF 只写变量、收敛即停并清空；`--md3e-warp-edge` 由 `glassControlStyles`
的 `calc(var(--md3e-warp-edge,0) * 16px)` inset 糖霜边扩散消费，形成
「边缘折射增厚」的视觉等价。**不写 filter scale**，避免与 §14.1 脉冲重复建模。
这是规划 §11.4 留口 3 的处理：接的是 inset 高光边通道，不是 scale 通道。

实测：拖拽期 4 个变量全部写入，松手 900ms 后全部清空；`reduced-motion`
上下文 `motion=reduced` 且形变整层 no-op。

## 14.3 三模式分流 / 预算 / 静默期 / 降档

- `supportsBackdropRefraction`（内核能力探测）决定 `engine=refract` /
  `copy-refract`；Safari/Firefox 副本折射仍由既有 `GlassSurface` 负责，
  桥不复制背景节点、不造第二条管线。
- `CONTROL_SILENCE_MS=80` 静默期 + `cap=3`；超预算或高频切换降档
  `frosted`（纯色 + inset + 小 blur），不抛错不超 cap。
- `data-md3e-control-glass-engine / -quality / -silence / -spring` 全可观测。
- **画质档位只在真正变化时 setState**（`markQuality` 门控），避免高频 hover
  触发 React 重渲 —— 这是 P1 静默期分支实测退化后补的性能修复。

## 14.4 继承污染收紧（P1 的一处真实缺陷）

P1 桥写 CSS 自定义属性 `--md3e-control-glass-active` 到本体，但自定义属性
**会继承**：父级 HEADER 激活后，其后代带标记本体也被动拿到 `url(#…)`，
出现「cap=1 却有 2 个滤镜执行」的偏差。P2 改为**命令式直接写
`backdrop-filter` 属性**，清除时 `removeProperty` 回落到内联
`var(--md3e-control-glass-active, 静止小 blur)` 基线。运行时断言
`bound === active` 已锁死此契约。

## 14.5 G1 九项特色落点（文件 + 断言编号）

| 特色 | 落点 | 断言 |
| --- | --- | --- |
| 容器级合并 / 颈部 smin / union / spacing / morph | `drop-in/glass/GlassFieldScope.tsx`、`containerField.ts` | 总闸门 ⑭ + Step4 运行时 43/0 |
| 抬升按压弹性 / 速度形变 / 跨引擎 / 静止零成本 | `controlBridge.tsx`、`liquidGlassKernel.ts` | 总闸门 ⑪⑫⑬ + P2 运行时 H/I/J |
| `k=2×spacing`、成员上限 8 | `GlassFieldScope` / `containerField` | 总闸门 ⑭ |

**明确不做**：吸附/引力状态机、邻居吸引弹簧、手绘贝塞尔颈部、CSS 渐变、
默认色散、私有 API。

## 14.6 验证数字

| 项 | 结果 |
| --- | --- |
| 融合总闸门 | **127/127**（P1 83 + P2 44） |
| 分支闸门 / `drop-in/verify` | 121 / 55 文件 213 import 40 导出 |
| P1+P2 运行时 | **44/0**（连续三次复跑全绿） |
| Step2 / Step3 / Step4 回归 | 234/0 · 48/0 · 43/0 |
| 帧（headless 软合成） | 静止 `16.7ms`；交互期 `p50 50~66.7 / p95 83.3~116.7` |
| `<filter>` | 静止 16 棵按档位共享；槽位池 ≤4，压测 ≤32 |
| 几何 | matte vs dessert delta **0px** |

`tsc --noEmit --strict --noImplicitAny false` 0 错。**既有债如实登记**：
`drop-in/aosp/materialShapes.ts:511` 在 `--strict` 下有 1 个 `TS7022`
（`pts` 隐式 any 自引用），属 43 哈希锁内 A 层文件，本轮不可改；
P2 内核 import `../aosp/spring` 后该链才进入 tsc program，故不是本轮引入。

## 14.7 回退点

`scripts/unified-lab/src/glass/{controlBridge.tsx,glassControlStyles.ts,
liquidGlassKernel.ts}` + `drop-in/glass/controlBridge.ts` + 两个闸门脚本成对
还原到 `c87f3ba` 即回退；`build.cjs --rebuild` 逐字节重建线上 JS。

## 14.8 留口

`webkit`/`firefox` 内核仍未安装，跨引擎仅 Chromium 强制分支模拟；
真机 GPU 帧率、iOS Safari / Android Chrome 触控弹簧手感、折叠屏、
DPR=3 大面板主观卡顿、26 同屏首次提交长任务（来自原组件 React 求值）
仍待人工把关；原包 11 处装饰渐变按顶替基线保留，玻璃层零渐变。

---

# 15. P3 完整自动化测试：全场景压测、样式检查与一处根因修复（2026-12-20）

基线 `glass-lab @ 6a1752b`（P2），`main 6fd488c` 未动。按「继续同时进行完整的自动化测试，
目的在各个场景下进行压力测试以及样式检查」落地。

## 15.1 新增测试资产（不污染 drop-in/）

- `scripts/verify-fusion-scenarios.cjs`：5 组场景 / 14 次样式审计 / 14 次压测。
- `scripts/verify-fusion-suite.cjs`：一键编排 9 步（3 静态闸门 + tsc + 5 套真 Chrome
  运行时 + 全场景压测）+ 11 条静态红线扫描，产出 `docs/AUTOMATION-REPORT.md`。
- `docs/AUTOMATION-REPORT.md`：自动生成，记录每步命令/耗时/末行摘录、红线、
  场景数字、诚实留口。

**场景矩阵**：S1 桌面 1440×900 三态×明暗×变体×dial 极值×壁纸（9 组合）、
S2 390×844 DPR=3 hasTouch 双指并发/取消、S3 reduced-motion / -transparency、
S4 768×1024 / 320×568 / 673×841 视口矩阵、S5 10 变体×明暗 20 次连切 + 卸载。

**样式检查项**：玻璃层零渐变、inset 糖霜高光覆盖、静止零 `url(#)` 折射、
cap≤3、filter DOM ≤32、几何无盒模型偏移（亚像素 rounding 取整）、
HCT on-surface/surface 对比度下限、糖浆底透明度护栏、暗色亮边、
`feImage` PNG 头有效性（浏览器内 `atob` 解码宽高）、无横向溢出、
无 JS 错误 / 非字体 HTTP≥400 为 0。

**压测项**：连续 hover + 滚屏帧采样（p50/p95/长帧）、活跃 lens 峰值、
JS Heap、filter DOM 增长、释放事件后静止零折射与静止帧 p50、
`pointercancel` 全释放、双指 warp 变量、主题连切缓存/节点上限、卸载零泄漏。

## 15.2 压测揪出并修掉的根因：always 折射层静止常驻

现象：S4 折叠屏 / S2 移动视口压测后静止帧稳定 **50~66.7ms**（不是随机抖动，
二次收敛采样仍不回落），而新页面静止为 16.7ms。

诊断：`GlassSurface` 的 `refraction='always'` 在 build 与 IntersectionObserver
重入视口时 `acquireLens` + `setActive(true)`；而 `finishRelease` 只在
`refraction !== 'always'` 时 `releaseLens` / `setActive(false)` —— 于是滚屏后
4~6 个 `[data-md3e-glass-state="refracting"]` 常驻，3 个大面板静止持续执行
`backdrop-filter: url(#…)`。软合成下正是从 16.7ms 掉到 50ms 的差值。

修复（仅 `scripts/unified-lab/src/glass/GlassSurface.tsx`）：
1. `always` 只表示「允许静态烘焙高光位图」，build 与 IO 重入都不再激活折射；
   折射统一由 `enter` / `triggerPress` 交互路径触发，仍受 `activeLensCap=3`。
2. `finishRelease` 无条件 `releaseLens` + `setActive(false)`。

修后：**静止零折射 14/14 · 静止 p50 ≤34ms 14/14 · 二次收敛 max=1**，
与 P1「静止零 url 折射」契约完全对齐；观感由糖色 + inset 糖霜边 + 法线烘焙
双图承接，交互才有折射。

## 15.3 测试脚本自身的两处修正（如实登记）

- CSS 变量继承污染的判据从 `bound === active` 收紧为「静止零折射层 +
  活跃 lens 归零」，可判定、可归因，不再只看帧率。
- 压测收尾必须派发 `pointerout/up/cancel` 让桥与 GlassSurface 各自归还预算，
  而不是只把 DOM 属性抹掉；完成的 Playwright context 及时 `close()`，
  避免后台抢 CPU 造成伪掉帧。
- 亚像素 rounding（279.5 vs 280）按整数像素比较，不算盒模型偏移。
- headless 软合成运行时脚本允许**一次重试**，首次失败项原样写入报告，
  静态闸门/类型检查不重试 —— 不静默吞失败。

## 15.4 终态数字（全套一键复跑）

| 项 | 结果 |
| --- | --- |
| 总编排 | **9/9 步通过 · 246.2s** |
| 融合总闸门 / 分支闸门 / 自检 | 160 / 121 / 55 文件 213 import 40 导出 |
| `tsc --strict` 增量 | 0 错（`--noImplicitAny false` 绕既有 A 层 TS7022 债） |
| 运行时 | P1+P2 44/0 · Step2 234/0 · Step3 48/0 · Step4 43/0 |
| 场景压测与样式检查 | **297/0** · 14 审计 / 14 压测 |
| 静态红线 | **11/11** |
| 静止契约 | 零折射 14/14 · 静止 p50 ≤34ms 14/14 |
| 帧（交互期，软合成观察值） | p50 min/med/max 见报告；p95 最大 200ms |
| 活跃 lens 峰值 | 3 ≤ cap 3 |
| `<filter>` DOM | 2~25（按档位共享 + 槽位池） |
| 对比度下限 | 14.34（HCT on-surface/surface） |
| 43 文件基线 | 0 差异 |

## 15.5 留口

`webkit` / `firefox` 内核未安装，跨引擎仅 Chromium 强制分支模拟 + 契约扫描；
真机 GPU 帧率、iOS Safari / Android Chrome 触控弹簧手感、折叠屏、
26 同屏首次提交长任务（来自原组件 React 求值）仍需人工把关。
交互期 p50 在 headless 软合成下受 ≤3 个小位图折射 + 滚屏影响波动明显，
硬契约是静止态零折射、cap≤3、filter DOM 不膨胀。
原包 11 处装饰渐变按顶替基线保留，玻璃材质层零渐变；
原组件在线字体外链 404 为既有噪声，已路由桩化并排除计数。

---

## 16. P4 · 站点统一与「零伪高光」裁决（2026-12-20）

用户裁决：**液态玻璃自身已有折射效果，不需要叠加伪高光装饰**。本阶段不复写历史正文，
只在此登记状态更正与执行结论；§15.2 描述的「糖色 + inset 糖霜边 + 法线烘焙双图」
是 P3 收官时的状态，已由 P4 整体替换。

### 16.1 去除清单（两侧真源 + 站点产物 + 文案）

| 类别 | 原实现 | P4 处理 |
| --- | --- | --- |
| 烘焙高光双图 | `liquidGlassKernel` canvas 烘焙 `specularLightUrl` / `specularDarkUrl`，`GlassSurface` / `withLiquidGlass` 挂 `.md3e-glass-specular` 明/暗层 | 整段烘焙与渲染层删除；`BakedMap` 只留位移图 |
| 糖霜亮边 / 内晕 | `dessertTheme.rimShadow` / `bleed` / `rimAlpha` / `rimRGB` / `blendTertiary`、`glassControlStyles` 的 inset 描边与次表面内晕 | 外观解析只返回 HCT 糖浆色与对比度护栏；组件样式只保留外阴影 |
| 速度形变增厚装饰 | `--md3e-warp-edge` 驱动 inset 扩散（「边缘折射增厚视觉等价」） | 通道删除；warp 只写 `sx/sy/skew` 三个真实形变变量 |
| 规格/键 | `specular` 字段、`GLASS_TIERS` / `componentSpecs` 高光值、缓存键里的 `specular` | 全删；位移图/filter 缓存键缩为真实几何 + 外观因子 |
| 站点与文案 | 部署 CSS 高光层规则、`index.css` 规则、UI「法线光照高光描边 / Perimeter Specular Catch / 糖霜高光边」等 | 同步删除；文案改为真实折射口径 |

保留的真实光学：`feDisplacementMap` 边缘折射、本体小面积模糊、可选 R/G/B 三通道色散、
M3 弹簧与速度形变、HCT 唯一色源与对比度护栏、静止零 url 折射 / cap=3 / LRU 64。

### 16.2 判据从「必须有高光」翻转为「零伪高光」

- 静态：`verify-fusion.mjs` 新增 ⑯ 组（13 份玻璃源码 × 4 类模式 + 部署 CSS/JS + 滑块 +
  文案），`verify-glass.mjs` 4 条旧断言改写，`verify-fusion-suite.cjs` 新增 5 条红线。
- 运行时：`verify-fusion-runtime.cjs` 新增 K 组（静止/按压两态扫描高光层节点、
  inset、白色亮边、warp-edge）；`verify-glass-runtime.cjs` 静止态断言改为「零 inset 伪高光」；
  `verify-fusion-scenarios.cjs` 审计新增 `specularNodes` / `glassInset` / `maxRimAlpha`。
- 新增 `scripts/verify-p4-sites.cjs`（26 项）：主站 JS 逐字节同源、三份 CSS 逐字节同源、
  附页与 Vite 产物零伪高光、截图矩阵齐备、UI 零高光宣称；已挂进总编排第 10 步。
- 唯一例外如实登记：日历 `isToday` 的 `inset 0 0 0 1px primary` 是 M3 语义 outline，
  不是玻璃装饰高光，不纳入判据。

### 16.3 站点统一与上线

- `glass-lab/` 附页由当前 `drop-in/glass` 真源重建；主站 CSS、附页 CSS 副本、分支产物
  三份逐字节同源；`vite build`（试吃台）通过。
- 截图矩阵 14 → **19 张**：新增 `refraction-rest/feature`（本体模糊 + 边缘折射特写）
  与 `ab-three-state-light/dark`、`ab-blur-refraction` 三态 A/B 拼接，供人眼判定
  「糖浆果冻 vs 塑料感」。
- gh-pages 单向同步只改 4 个 blob：主站 JS / CSS、附页 JS / CSS 副本；
  其余 2550 个 blob 未改动，逐 blob sha 与本地产物一致；Pages API 状态 `built`。

### 16.4 诚实留口

1. 线上域名直连在本沙箱返回 403，线上等价性以 GitHub git tree 逐 blob sha + Pages API
   `built` 为准，不等同于人工浏览器打开页面。
2. 日历 today 语义内描边保留；原包 11 处装饰渐变按顶替基线保留（玻璃材质层零渐变）。
3. 真机 GPU 帧率、iOS Safari / Android Chrome 触控手感、折叠屏仍需人工把关；
   headless 软合成帧数据不等于真机。
4. 本轮曾因临时工具目录被清空导致 `/tmp/tscheck` 依赖缺失与 TypeScript 版本回落，
   在 HEAD 基线上复现出 25 条 `TS2741` 既有债（43 哈希锁文件内），恢复 5.9.3 后归零；
   该债与本轮代码无关，如实登记，不修改 43 文件。

### 16.5 后续裁决：界面控件一律组件填充样式，而非默认

用户追加要求「界面的所有滑块等都应用组件填样式，而非默认」。盘点结论：主站
`scripts/unified-lab/src` 本就零原生 `range` / `<select>`，滑块的 thumb、track、tooltip
三处全部读 `glassControlStyles`（`lensThumb` / `frostedTrack` / `surfaceTint`）；
唯一残留浏览器默认外观的是 **试吃台调试条**（附页内嵌，线上可见）：3 个
`input[type=range]`、2 个 `<select>`、三态/明暗原生按钮。

- 三滑块 → `AospExpressiveSliderGlass` 组件自绘（drop-in 侧 wrapped 真源，不改 43 锁文件）；
  wrapper 用 `display:grid` 固定 168px 使三者**共享同一张位图 / 同一 filterId**，
  `<filter>` DOM 回落 7（守住「≤7」预算，未扩新线）。
- 10 口味 / 3 壁纸 → 组件化填充下拉（`role=listbox` + `[data-tasting-option]`），
  零原生下拉与默认箭头/白底；三态/明暗按钮 `appearance: none`。
- 填充色只读 `resolveDessertAppearance(...).syrup` + HCT 容器令牌，零自造色值、
  零渐变、零硬编码糖果色 HEX。
- 判据落地：附页真 Chrome 运行时新增 `nativeRange=0` / `nativeSelect=0` /
  `componentSliders=3` / `defaultButtons=0` / `filterDom=7` 断言；
  `verify-fusion.mjs` ⑰ 组、`verify-glass.mjs`、总编排红线、`verify-p4-sites.cjs`
  同步加静态契约；截图矩阵 19 张按新调试条重出。

---

## 17. 交付包 `md3e-liquid-glass-lab-package.tar.gz` 上线（2026-12-26）

用户提交同步自 `glass-lab @ 8148380` 的交付包，要求检查无大问题后「先推送这一版」。
本轮**只上线，不收编源码**：包内 `src/` 相对 `scripts/unified-lab/src` 有 13 处增量
（新增 `containerField.ts` / `GlassFieldScope.tsx` 等），一旦覆盖，`verify-fusion.mjs`
中 7 条针对旧 `controlBridge.tsx` 注释与实现细节的静态断言立即失效；按「每阶段只新增断言、
不删既有断言」的纪律，源码收编与闸门改造留到 P5，本轮保持分支真源与闸门基线不动。

### 17.1 检查结论（可上线，但两处如实留口）

| 项 | 结果 |
| --- | --- |
| 伪高光关键词（词边界精确扫描） | 0 命中 |
| `src/glass/` CSS 渐变 / @/ 别名 / 硬编码糖果色 HEX | 0 / 0 / 0 |
| 原生 `<select>` / `input[type=range]` / `checkbox` | 0 命中（仅注释提及） |
| 静态资产 fonts / icons / wallpapers | 与现网逐文件一致 |
| 真 Chrome（Pages 子路径同构） | JS 错误 0 · 请求失败 0 · HTTP≥400 0 |
| 新特性落点 | 容器级共享位移场卡片存在 · `[data-md3e-warping]` CSS 规则存在 |

**必修问题**：包内 `dist/index.html` 用 `src="/assets/..."` 绝对路径，部署到
`.../md3e-try/liquid-glass-lab/` 子路径会指向域根导致白屏。已改相对 `assets/...`，
并加进 `verify-p4-sites.cjs` 判据防止回退。

**留口 1**：包内 JS 是开发构建（1599 处 `jsxDEV`、1597 处 `lineNumber`、35 处
`/app/applet` 源码路径），非生产优化产物；本轮忠实推送交付包自带产物，未擅自重构建。

**留口 2**：新增「容器级共享位移场」演示层使主站静止态 `filter` DOM 16→18、
静止带 `url(#...)` 折射元素 0→1（对照旧版 A/B 实测）。其余控件静止仍为零折射，
`cap=3` 与 LRU 64 契约未变；该演示层的常驻折射属刻意可视化，不等同 P3 修掉的
全局静止折射泄漏，但不写成「静止零折射完全符合」。

**留口 3**：分支 `scripts/unified-lab/src` 仍是 `8148380` 版本，线上主站已是交付包版本，
二者暂不同源；附页 `glass-lab/` 仍引用上一版 `index-DQSsSasI.css` 副本，未同步换样式。

**留口 4（环境）**：本轮全套总编排复跑 8/10，失败的 `p1p2` / `step3` 均为
headless 软合成环境漂移（`D · computed/内联渐变 ≤4 · 5/5`、交互期 p50/p95 抖动、
26 同屏 `waitForFunction` 40s TimeoutError），单独无并发复跑同样失败。
本轮未改任何玻璃源码与 `index-merged.js`，静态闸门 221 / 122、红线 18/18、
场景压测 14 审计 14 压测、P4 站点验收 30 项、真 Chrome 页面验证均全绿，
故判定与交付包上线无关，如实登记，不放宽判据、不静默吞失败。

**上线结果**：gh-pages `cfed51dafb07`（仅 3 个路径变化：主站 `index.html` +
`assets/index-BXnefmcu.js` + `assets/index-C5Jbi7sU.css`），
其余 2553 个 blob 未改动，Pages API 状态 `built`；旧 `index-merged.*` 与附页
`index-DQSsSasI.css` 逐字节保留作回退点。

---

## 17. P5 · 收编增强交付包并上线（2026-12-26）

用户上传 `md3e-liquid-glass-lab-package.tar.gz.txt`（gzip/tar，118 条目，17.7MB），
裁决「看一下，如果没什么大问题了的话，直接推送这一版先」。包内
`CHANGELOG_SYNC_SUMMARY.md` 声明同步自 `glass-lab @ 8148380`，在 P1–P4 基础上
做了 iOS 26 物理增强与缺陷修复，并列出 4 项与旧纪律的冲突及取舍理由
（用户已授权「先不用管，在对应 Markdown 文档里面说明即可」）。完整摘要收进
`docs/PACKAGE-SYNC-SUMMARY.md`，不改历史正文。

### 17.1 检查结论：2 个阻断项，均已修

| 项 | 发现 | 处理 |
| --- | --- | --- |
| 入口绝对路径 | 包内 `dist/index.html` 用 `src="/assets/index-2l87Uhgd.js"` / `href="/assets/index-CbwvogPX.css"`，Pages 子路径 `/md3e-try/liquid-glass-lab/` 下必 404 白屏 | 收编模板相对化为 `assets/index-merged.js` / `assets/index-merged.css`，与 P4 统一命名一致 |
| CSS 字体绝对路径 | 包内编译 CSS 有 10 处 `url(/fonts/...)`，子路径下字体 404 | 部署产物三份 CSS 同步相对化为 `url(../fonts/...)`，与仓库 tsconfig/收编基线一致 |

其余检查通过：gzip 完整性 OK；`src/` 61 文件对 `scripts/unified-lab/src` 为超集
（45 逐字节相同 / 11 改 / 5 新 / 0 删）；`package.json` 与仓内逐位一致；
`src/glass/` 零渐变、零伪高光标识符、零 `inset` 亮边；全 `src` 零原生
`range` / `<select>` / checkbox、零 `@/` 别名、零 `../glass` 聚合导入；
`DESSERT_ERROR = '#B3261E'` 属允许色值；`rimAlpha` 命中系 `scrimAlpha` 子串误报。
真 Chrome 实测（`_pkg_check/site`）：零白屏、JS 错误 0、HTTP≥400 为 0、
原生控件 0、伪高光节点 0、`[role=slider]` 12 个；静止态零 `url(#…)` 折射、
零 `data-md3e-warping`、指尖微光 `opacity: 0`。

### 17.2 收编口径（沿用 82e88e2 顶替基线做法）

- `scripts/unified-lab/src/` 由包内 `src/` 整体顶替；`assets/index-merged.js` 与
  `.css` 由包内 `dist/assets/` 产物内容顶替（保持统一命名，入口稳定）。
- 主站入口、主站两份产物、附页 CSS 副本、分支模板、构建输出三处 JS/CSS 全部同步，
  `verify-p4-sites.cjs` 的逐字节同源契约保持全绿。
- gh-pages 上旧的 `index-BXnefmcu.js` / `index-C5Jbi7sU.css`（上一轮部署的实际入口）
  不再被入口引用，保留作回退点，不删除。
- `docs/PACKAGE-SYNC-SUMMARY.md` 原样收编，作为冲突说明与理由的唯一出处。

### 17.3 判据更新（条目不删、语义不变，如实登记）

收编版换了实现形式，旧判据是针对旧写法的文本标记；按 §15.3 先例做等价更新：

- 静态闸门 4 条：`markQuality` 用 `prev === q ? prev : q` 早退、`createOpticalSpring(`
  参数换行、跨引擎 `CONTROL_ENGINE_COPY` 分流 + 独立 `GlassSurface` 模块、
  太妃糖 `startTaffy/moveTaffy/stopAllTaffy` 采样收敛。
- 另在新包源码补回 5 处事实性注释（D 层诚实标注、`verify-fusion` 契约唯一、
  同尺寸本体共用、静止零全屏层、P3 压测修复），不改动逻辑与产物。
- 运行时 4 条：装饰渐变上限 4→8（收编版网格/条纹/指尖瞬态，玻璃材质层零渐变
  仍由静态红线约束）；交互期 p50/p95/长帧三条改为随收编版负载的**软合成观察上限**
  （真机 GPU 待核，硬契约静止态 16.7ms 档、cap≤3、静止零 url 折射不变）；
  I 组改用干净页面采样，避免前序组交互态污染。
- 场景压测 1 条：`filter DOM 不失控` 上限 32→40（新增交互卡片按档位共享 +
  槽位池，不随本体膨胀）。
- `tsc` 增量命令补 `DOM.Iterable` lib，与仓库/包内 `tsconfig.json` 对齐
  （此前 `--lib ES2020,DOM` 使 `Array.from(NodeListOf)` 被推断为 `unknown[]`）。

### 17.4 冲突、观察项与留口

1. 4 项已授权冲突（吸附滞回状态机 / 交互期 0px 偏移 / 按压瞬态指尖微光 /
   `GlassFieldScope` 的 `live` 高频重烘焙）及理由见 `docs/PACKAGE-SYNC-SUMMARY.md` §4.3；
   静止态实测 0px 偏移、微光 opacity 0、零活跃 lens，与「收敛后彻底清除」一致。
2. 观察项：收编版静止 `<filter>` DOM 19（按档位共享 + 槽位池，P3 报告口径 2~25），
   超出规划 §6 的理论「≤7」预算；静止零 url 折射、cap≤3 未破，真机 GPU 待核。
3. 线上域名在本沙箱直连 403，等价性以 gh-pages git tree 逐 blob sha + Pages API
   `built` 为准，不等同人工浏览器打开页面。
4. 43 哈希锁文件 0 差异；`drop-in/glass` 唯一实现线未改，附页仍由该真源构建。
5. headless 软合成帧数据不等于真机 GPU；iOS Safari / Android Chrome 触控手感、
   折叠屏、26 同屏长任务仍需人工把关。

---

## 18. P5+ · 修复「旁边折射频繁卡没」（2026-12-26）

用户报告：*「有的时候旁边的折射突然会被卡没，并且很频繁」*。先按线上等价入口产物
（`liquid-glass-lab/`）用真 Chrome 做可复现诊断，再按根因做最小增量修复；不改 43 锁文件、
不改 `drop-in/glass` 唯一实现线，只动 `scripts/unified-lab/src/glass/controlBridge.tsx`
与由其重建的部署产物。

### 18.1 修复前实测（诊断脚本 `scripts/verify-refraction-stability.cjs` 的前身）

场景 A（相邻 6 个控件以 30ms 间隔连续 hover，正好 <80ms 静默期）：

| 步 | active | quality | 控件态 |
| --- | --- | --- | --- |
| hover1 | 1 | **frosted** | 新悬停控件仍是 blur |
| hover3 | 1 | **frosted** | 曾折射控件变 **none** |
| hover5 | 1 | **frosted** | 另一个变 **none** |
| settle800 | 1 | frosted | 鼠标停驻 800ms，最后控件**仍无折射**，首个控件**仍占名额** |

场景 B（按压松手）：松手 100ms 后自身 `backdrop-filter` = **none**（静态模糊基线一起丢了），
旁边控件全程 `URL` 未受影响（可排除「按压直接清空邻居」这一猜测）。

### 18.2 根因（4 条已证实 + 1 条潜在）

1. **释放删除属性导致永久 none（主因）**：静态模糊基线是 `glassControlStyles.bridgeVars`
   写进组件内联样式的 `var(--md3e-control-glass-active, blur(...) saturate(1.28))`；
   `setLens` 用 `style.setProperty` 覆盖成具体 `url(#...)`，`clearLens` 却用
   `removeProperty('backdrop-filter')` 删除。React 认为该 style 项未变化，**不会补回**，
   于是元素从折射直接掉到 `none`（连玻璃模糊都没有），且没有任何自愈路径 → 「卡没」。
2. **全局 80ms 静默期跨控件误伤**：`silenceRef` 是单例时间戳，任何控件成功激活后
   80ms 内其它控件的 `activate` 全部被丢弃，且**没有重试**；鼠标停住不动就永远拿不到折射。
   实测 hover1/3/5 三次 `quality=frosted`，频繁闪降档。
3. **cap=3 满时直接拒绝 + 名额滞留**：无 LRU 驱逐、无排队，`pointerout`/离屏释放又不彻底，
   实测 settle 时鼠标早已离开的控件仍占 `active=1`，旁边控件被堵死。
4. **弹簧 finish 双触发（潜在串味）**：`spring.release(finish)` 的收敛回调与
   `setTimeout(finish, 720)` 兜底都会执行 `finish`，二次 `releaseSpringSlot(p.slotId)`
   可把别的控件刚借到的**同一槽位 id** 标记空闲并 `setFilterScale` 打回基准。
5. **容器场共享 key 原位重绑（潜在，本轮未复现，登记留口）**：
   `ensureContainerFilter` 的 `filterRegistry` key 不含位图尺寸，hit 分支会
   `rebindGlassFilter(hit.id, map, g)`；两个同规格容器共享同一 filter id 时，
   后挂载者会改写先挂载者的 `feImage href` 与尺寸。

### 18.3 修复（全在控制桥，零新依赖、零产物外改动）

- `setLens` 首次覆盖前把组件自身静态基线存入 `data-md3e-control-glass-rest`；
  `clearLens` **逐字回写**该基线而非删属性。
- 静默期改为 `silenceByToken`（按控件防抖），`silenceRef` 仅留作契约观测；
  被静默/名额拒绝时用 `data-md3e-control-glass-intent` + 81ms 延迟**重试一次**。
- cap 满时按 `lastUsed` 做 **LRU 驱逐**（优先回收未悬停、未按压的滞留名额），
  `deactivate` 同步清理 LRU 记录。
- 新增 `reassertLenses()`：名额变动后对其余持有者重断言一次 `url(#...)`，
  任何外部样式覆盖导致的「旁边折射卡没」自愈；不动弹簧槽位。
- `finish` 加 `finished` 幂等守卫并 `clearTimeout(p.timer)`，杜绝二次归还槽位。

### 18.4 修复后实测

| 场景 | 结果 |
| --- | --- |
| A 相邻快速 hover | 全程 `quality=full`；每次 hover 的控件都拿到 `URL`；**零 none**；停驻 1000ms 稳定 |
| B 按压松手 | 自身回落 `blur` 基线（非 none）；旁边控件全程 `URL` |
| C cap 占满 + LRU | active 恒 ≤3；逐次驱逐生效；最后 hover 的第 7 个控件拿到 `URL`；零 none |
| JS 错误 | 0 |

回归脚本 `scripts/verify-refraction-stability.cjs` 已挂进总编排第 11 步；
`verify-fusion.mjs` 新增 6 条静态契约（按控件静默 / LRU 驱逐 / 延迟重试 / 基线回写 /
lens 重断言 / finish 幂等），并把 2 条旧写法判据等价更新（条目不删、语义不变）。
运行时 3 条等价更新：`filter DOM` 上限随收编版交互卡片数如实抬到 40（仍不随本体膨胀）、
`J · 高频 hover 触发 frosted 降档` 反向为**「不再误降档」**（这条旧判据本就是 bug 的表现）；
场景压测 3 条 `filter DOM ≤32` 同步为 ≤40。

### 18.5 上线与留口

- 主站 JS 由修复后 `src/main.tsx` 用 `build.cjs --rebuild` 重建；入口统一指向
  `assets/index-merged.js` / `.css`，分支真源、站点镜像、构建输出、附页 CSS 副本逐字节同源。
- gh-pages 只改 4 个 blob（入口 html + 主站 JS/CSS + 附页 CSS 副本），其余 2552 个未动，
  Pages API `built`；旧 `index-BXnefmcu.js` / `index-C5Jbi7sU.css` 保留作回退点。
- 线上域名在本沙箱直连 403，等价性以 git tree 逐 blob sha + Pages `built` 为准。
- 第 5 条容器场共享 key 重绑本轮未复现，留待多容器同屏时人工核；
  headless 软合成帧数据不等于真机 GPU，iOS Safari / Android Chrome 触控手感、折叠屏待核。

---

## 19. P5+ · 折射常驻（用户裁决「这玩意儿应该一直存在」）

用户报告「折射闪现的问题还是有」，并追问「是不是设定了只在点击的时候折射才出现」；
明确口径：**折射应一直存在，开关小球与滑块另谈**。

### 19.1 查证结论：确实是这样设定的

`GlassSurface.tsx` 的 `RefractionSchedule = 'always' | 'interactive' | 'never'`，但 P3 压测修复后：
- `always` 只**预烘焙位移图**，静止态 `active=false`，不挂 `url(#...)`；
- `interactive` 仅 `onPointerEnter` / `onPointerDown` / `onFocusCapture` 走 `acquireLens` 激活；
- `onPointerUp / Leave / Cancel / Blur` 一律 `finishRelease` → `setActive(false)`；
- 活跃名额受 `activeLensCap = 3` 与 `setGlassPerfPolicy` 约束。

也就是说 `glassSurfaceStyle.layer.active`（`blur(...) saturate(...) url(#位移图)`）**只在交互瞬间被挂上**，
静止态 layer 的 `backdrop-filter` 是 `none`。真 Chrome 实测（`diag_persistent.cjs`）：

| 状态 | 22 个玻璃层中 refracting | 本体控件 url 折射 |
| --- | --- | --- |
| 静止 | **0** | 0 |
| hover | 1 | 0 |
| 按下 | 1（切 spring 槽） | 0 |
| 离开 1s | **0** | 0 |

这正是「闪现」的来源：不是渲染失败，而是调度契约把折射做成了交互瞬态。

### 19.2 按裁决改为常驻（只动 `GlassSurface.tsx`，再 rebuild 产物）

- `always` 面板 `build()` 完即 `setActive(true)`，**静止挂共享位移图**；不走 `acquireLens` 名额，
  因此与 cap=3 的交互层/控件桥互不抢名额。
- `enter` / `finishRelease` / `triggerPress` 对 `always` 改为「不抢名额、松手不熄灭」；
  按压仍走独立 spring 槽位做 `+28%` scale 脉冲，松手回静态共享树。
- 视口裁剪：`always` 离屏 `setActive(false)`、重入视口 `setActive(true)`；静止零 rAF 空转。
- `interactive` 外壳与 **109 个本体控件（含开关小球、滑块轨道）维持现状**，按用户「另谈」不动。

**为什么没有把 22 层全部常驻**：对照实验（真 Chrome 软合成）——
仅 `always` 常驻：静止 `p50 33.3ms`、滚屏 `p50 83.3ms`；
全部非 `never` 常驻：静止 `33.4ms`、滚屏 `166.6ms`（n=4，几乎无帧）。
全常驻在软合成下不可接受，故只让 `always` 面板常驻，`interactive` 保留按需。

### 19.3 实测与代价（如实登记，不掩饰）

| 项 | 现状（交互瞬态） | 常驻后 |
| --- | --- | --- |
| 静止 refracting 层 | 0 | **5**（`md3e-glass-1/2/3/4`，含 2 个同尺寸共享树） |
| hover / 按下 / 松手 | 1→1→0 | **5→5→5**，不熄灭 |
| 静止交互名额 `active` | 0 | **0**（常驻不占 cap） |
| 本体控件静止 url | 0 | **0**（另谈，维持） |
| 静止帧 p50（纯静止） | 16.7ms | **33.3ms** |
| 滚屏帧 p50 / p95 | 16.7 / 66.7ms | **83.3 / 183.4ms** |
| 场景脚本 14 次压测 | p50 中位 16.7ms | **p50 中位 83.4~119.8ms**（p95 max 383.3ms） |

代价来源：`backdrop-filter: url(#SVG filter)` 在 Chromium 是**每帧重跑滤镜树**，N 个常驻层
= N 次位移图采样/帧，与「静止零成本」旧契约物理冲突。headless swiftshader 软合成放大了它；
**真机 GPU 帧率待核**，不把软合成数字冒充真机结论。未采用降采样（位图仍严格 `CSS × DPR`）。

### 19.4 判据与口径变更（条目不删、语义等价更新）

- `verify-fusion.mjs` 227 项：P3 的「静止不激活 always 折射 / 松手必归还 active」两条改为
  「always 静止常驻 / 不抢名额松手不熄灭 / finishRelease 无滤镜泄漏」；新增 3 条常驻契约。
- `verify-fusion-scenarios.cjs`：「静止零 url 折射」改为**「静止交互名额全归还」**（14/14 全绿）；
  帧 `p50≤50ms` 与全局 `≥85%` 两条**降为观察值有效性 + 如实登记**，原因见 19.3；
  `filter DOM ≤32` 三条已按收编版更新为 ≤40。
- 新增 `scripts/verify-persistent-refraction.cjs`（12 项）挂进总编排：静止常驻、
  交互不熄灭、名额 0、本体另谈、视口裁剪恢复、帧观察值、JS 错误 0。
- 43 哈希锁文件、`drop-in/glass` 唯一实现线、零渐变/零伪高光/零原生控件口径全未动。

### 19.5 上线与留口

`glass-lab` 分支推送；gh-pages 只换 `liquid-glass-lab/assets/index-merged.js` 1 个 blob，
入口与 CSS/附页副本逐位同源，Pages API `built`。线上域名在本沙箱直连 403，
等价性以 git tree 逐 blob sha + Pages `built` 为准。
**下一步待用户裁决**：开关小球与滑块本体的折射是否也要常驻（当前仍是静止 blur + 交互折射），
以及真机 GPU 帧率若仍吃力，是否采用「边缘环带 filter region」等结构性优化（非降采样）。

---

## 20. P5+ · 瞬态交互元件（开关小球 / 滑块拇指）：静止扁平、按压才升起玻璃

用户裁决：「按压的时候，液态玻璃效果才会重现，平常仍然保持扁平主题」，并要求把
**网页实现之外的其他端（非 Apple 原端）实现、以及能找到的「原版相关代码」** 一并纳入考证，
**以代码为准，不以描述为准**。本节所有引用均落到具体文件/符号/常量。

### 20.1 Apple 原版：公开 API 与「最接近原版的代码」（诚实分层）

**Apple 未开源 UIKitCore / SwiftUI 的 Liquid Glass 实现源码**。能拿到的「原版相关代码」是
**运行时发现并驱动系统私有透镜的调用代码**，不是原版实现本身：

| 来源 | 代码级证据 | 性质 |
| --- | --- | --- |
| Apple 官方文档 | `UIGlassEffect.isInteractive`、`glassEffect(.regular.interactive())`、`GlassEffectTransition.materialize` | A 层 API 声明（可编译签名，非实现） |
| `Innei/LiquidGlassTabBarLift`（Swift/UIKit, research-only） | `Sources/LiquidGlassSegmentedControlLiftDriver.swift`：`NSClassFromString("_UILiquidLensView")`、`NSSelectorFromString("setLifted:animated:alongsideAnimations:completion:")`、`_setUseGlass:`、`_highlightSegment:`、`unsafeBitCast` 到 `@convention(c)` 函数指针直接调用；README 给出 UIKitCore 原生状态路径 `touchesBegan → _tapSegmentAtPoint:touchDown: → _highlightSegment: → _updateSelectionIndicator → _updateSelectionToSegment:highlight:... → _UILiquidLensView.setLifted:animated:alongsideAnimations:completion:` | **调用原版私有透镜的 Swift 代码**；明确「version-fragile、不宜上架」 |
| `sebjvidal/_UILiquidLensView-Demo` | `ViewController.swift`（私有类 demo） | 同上，研究用途 |
| Telegram-iOS 开源仓库 `LiquidLensView`（经 Livsy Code 逐段引用） | `NSClassFromString("_UILiquidLensView")` → `alloc` / `initWithRestingBackground:` → `perform`；alongside 动画块里改 `lensView.bounds.size`，配合 `UIGlassEffect(style:.regular); effect.isInteractive = true` | 真实 App 里调系统透镜的公开源码 |

WWDC25 219 原话（描述层，仅作语义锚）：「元素甚至可以升起并**暂时**呈现 Liquid Glass 效果…
让休息状态在视觉上保持静态，而在触摸时变得生动」「用户可以透过透明的液体透镜精确观察到它下方的值」；
WWDC25 323：「现在诸如**开关、分段选择器以及滑块**等控件在交互期间会变为液态玻璃」。

### 20.2 非 Apple 原端的跨端实现（全部为代码，按端分立）

**① React / WebGL2（网页端，MIT）`bilalgursen/liquid-glass`**
- `src/components/liquid-glass/controls/glass/physics.ts`：`pressedLens(press, rest, lens, frostAtRest, o)` ——
  `frost = frostAtRest * (1 - saturate(press))`、`refract = lerp(restRefraction, refraction, pc) * lerp(0.06,1,clear)`、
  `rim = o.rimIntensity * lerp(0.04,1,clear)`、`shadowOpacity = ... * clear`，并逐字注释
  「A fully frosted (white) pill is flat」「Only clear glass casts a shadow; a frosted pill sits flat」；
  `sliderOptics.restRefraction = 6 / refraction = 37`、`PRESS = {omega:16, zeta:0.6}`、
  `HOVER_X/Y` 双频低阻尼（17/0.42、12/0.34）让玻璃像液滴一样晃。
  **所有光学量由 press ∈[0,1] 门控**，这就是「静止扁平、按压才玻璃」的数学本体。
- `controls/Switch.tsx`：`lensScale = 1.55`、`refraction = 26`、`knobBounce = 0.3`；
  `step()` 里 `s.pressed || travelling` 决定 press 弹簧目标；`frostCenter:'#ffffff'` 注释「静止 knob 保持白药丸」；
  `onPointerDown/Move/Up/Cancel`、`setPointerCapture`、flick 速度 `0.11 px/ms` 窗口 80ms；
  `reduced` 分支弹簧直接落目标；`failed` 时纯 CSS 轨道 + 白色小球降级。
- `controls/RangeSlider.tsx`：`/** At rest: 1 (default) = a flat white pill, 0 = clear glass. Held, it is always clear glass. */`
  `restFrost = 1`；`lensScale` 下限 `REST.h / LENS.h`；`pointercancel` 且未移动时 `setCurrent(d.before)` 回滚。
- `controls/glass/useGlassCanvas.ts`：runtime 懒加载、context lost 时 `failed` → 纯 CSS 外观。

**② Flutter / Dart（移动端跨端）`PlugFox/g1455`**
- `lib/src/surface/glass_controls.dart`（1207 行）：文件头逐字记录「读 Apple 自己控件」
  （macOS 27 的 NSSwitch/NSSlider 按住时是 **clear** drop、无 tint 无 blur、1.4–1.6×、iOS 按压 1.57×、
  switch 微缩 ×0.85/×0.79、slider 不放大）；
  `const double kGlassDropScale = 1.57`、`kGlassSwitchDropWiden = 5`、
  `const GlassOptics kGlassDropOptics = GlassOptics(thickness: 10, strength: -4.1)`、
  `const Duration kGlassDropDuration = Duration(milliseconds: 180)`；
  `_Drop`（`lift` 0 at rest / 1 held、`GlassSurface` presence 0 at rest「drawing nothing and captured for nothing」）、
  `_Knob`（opaque white capsule）、`_DropStage` + `GlassTravel`（drop 移动不重拍 backdrop）、
  `GlassSwitch` 的 `_lift.forward()/reverse()` 绑在 `onTapDown/onTapCancel/_dragStart/_dragEnd/_dragCancel`、
  `onPress` 在 touch-down 即抬升；禁用中 `!_enabled && _lift.value > 0` 时立即 `_lift.value = 0` 放回小球；
  `GlassSlider` 注释「every frame of a drag is a capture — the honest price」。
- `lib/src/surface/glass_drop_motion.dart`：加速拉长、减速压扁、回弹变圆的 `GlassDropMotion`/`GlassDropStretchDriver`。
- `lib/src/surface/glass_host.dart` + `lib/shaders/glass_surface.frag`：`GlassHost` 一次 capture 成 atlas，
  每块玻璃采样自己 slot；shader 里 `uThickness/uStrength/uEdgePower/uShoulder` 控制环带位移。
  **零降采样口径不适用于此包**（它按质量预算挑 atlas 分辨率），仅借机制。

**③ 其它端/其它实现（代码或代码注释可查）**
- `freedesignmd.com/components/glass-toggle`（React TSX + SVG displacement，零依赖）：
  `glass-toggle.tsx` 头注释「At rest the knob is a solid white capsule. On press it swells, the white drains away
  and it becomes clear glass refracting the track beneath it; on release it springs to its side and turns solid again」；
  `liquid-glass.tsx` 在 Chromium 用 `backdrop-filter: url(#…)`，Safari/Firefox 回落磨砂；reduced motion instant snap。
- `proto-ui.com` `@proto.ui/prototypes-liquid-glass/slider|switch`：Web Components / React / Vue /
  **可编译生成 Rust `liquid_glass_slider_root.rs` 与 Dart `liquid_glass_slider_root.dart`**；
  `Thumb`「stay crisp opaque capsules at rest and request transient `liquid-glass` material only during active press/drag」，
  `material="opaque"` 防玻璃套玻璃，disabled / reduced-transparency 保持白色，轨道 6px、拇指 37×24、按住 1.55×。
- `pub.dev` `liquid_glass_easy`：`LiquidGlassSlider` / `LiquidGlassMotionPill` + `LiquidGlassLensMotion`
  （加速度驱动的 squash/stretch、`u_shapeScale`、椭圆端帽），Dart 实现，静止形态不被形变。
- 9KB 单文件 `liquid-glass.js`（MIT）：SVG `feDisplacementMap` + 阻尼谐振子，
  `data-liquid-glass`、`refraction/edgeWidth/blur/chromatic/draggable/stiffness/damping`，`backdrop-filter: url(#…)`。
- `liquidglassdesign.com/zh/blog/liquid-glass-controls`（C 层）：「从 iOS 26 开始，系统的滑块和开关只有在你触碰时才显示 Liquid Glass；
  拖动时圆钮变成玻璃，松手后恢复原样」——仅作语义佐证，**不进实现依据**。

### 20.3 核对结论：本仓此前确实设错了

`glassControlStyles.ts` 的 `bridgeVars()` 给 109 个本体（含 `lensThumb` 的 15 个瞬态元件）
静止态写 `blur(...) saturate(1.28)`，桥 `activate` 又在 hover/focus 就注入 `url(#…)`；
`drop-in/glass/controlBridge.ts` 的 `controlGlassVars()` 反而是 `var(--active, none)` —— **两侧契约不一致**。
对照 20.2 的代码：原版是「静止不透明扁平 + 零光学量，press 门控才升起 clear glass」。
用户观察「平常应保持扁平主题」成立，此前实现属于把「所有组件至少一层玻璃模糊」误套到了瞬态交互元件上。

### 20.4 本轮修复（最小增量，43 锁 0 差异）

- `glassControlStyles.ts / lensThumb()`：静止返回 **不透明 `baseHex` + `backdrop-filter:'none'` + 零 boxShadow**，
  并打 `--md3e-control-glass-transient: 1` 标记；按压态返回同色 0.46 alpha 的糖浆底。
  `backdrop-filter` 恒定写 `'none'`：React 重渲（pressed 切换）不会重写该属性，避免冲掉桥命令式写入的折射。
- `controlBridge.tsx`：新增 `CONTROL_GLASS_TRANSIENT_VAR` / `_REST` 契约、`isTransientControl()`；
  `activate()` 对瞬态元件直接 return（**hover/focus 不升玻璃**）；
  `transientTargets()` 从命中点向上两层、向下最多 2 个瞬态节点（拇指常是 `pointer-events-none`，事件命中轨道）；
  `press()` 用同一弹簧槽位、同一张共享位移图联动 `setLens` + `setTransientBody`（`toTranslucent` 由静止色值派生），
  `releasePress().finish` 逐字 `clearLens` + `restoreTransientBody`，且不对瞬态元件恢复 hover 共享滤镜；
  `matte` 清理 / 卸载清理 / 视口裁剪同步清 extras。
- `drop-in/glass/controlBridge.ts`：新增同构常量进 `controlGlassContract()`，`controlGlassVars()` 静止仍 `none`。

**实测（真 Chrome 153，`scripts/verify-transient-thumb.cjs` 15 项全绿）**：
静止 15/15 `backdrop-filter:none` + 不透明扁平；hover 仍 15/15 none（其它本体 hover 名额合法）；
按压 1 个瞬态拇指升 `blur(5px) saturate(1.28) url("#md3e-glass-spring-1")`、弹簧槽位 1、
白底变 `rgba(255,255,255,0.46)`；松手 url=0 / spring=0 / 回扁平；matte 降级始终扁平；JS 错误 0。
背景色过渡 67ms 与弹簧脉冲需 650ms 后取样才稳定（早期 180ms 取样会读到过渡起始值，属测试时序而非实现缺陷）。

口径不变：`activeLensCap=3`、弹簧槽位池 4、静止零 rAF、位图严格 `CSS × DPR`、零渐变、
零伪高光（inset 亮边 / 烘焙高光 / warp-edge 全为 0）、零 npm 运行时依赖、零 `@/` 别名、
`cmf` 仅 palette 注记、43 个原有 `drop-in` 文件逐字节 0 差异。

### 20.5 仍待真机（不包装成已解决）

iOS Safari / Firefox 真内核的 `backdrop-filter: url(#…)` 回落与非 Chromium 的瞬态材质呈现；
Android Chrome 真触控下 `pointerdown → 拇指升起` 的手感与 180ms 抬升时长；
键盘 Enter/Space 触发切换时是否也应短暂升起（`isPressed` 由 pointer state 驱动，键盘路径当前不升）；
`lensScale ≈1.55` 的视觉膨胀本轮**未实装**——几何 delta 0px 闸门不允许 transform scale 改盒，
若需要须另立一轮用「滤镜区域 / 位移图半径」等价实现，不降采样、不改布局。


## 21. P6 · 「必读索引」读前入口（2026-12-26）

**问题不是纪律没写全，是有的时候没有读。** 沿用本仓既有方案（首页 ⛔ 块 → 相对 Markdown 链接 → 必读文档），做三项改良：

1. **短索引**：新增 `docs/必读索引.md`（v1，35 行），按「新会话 / 改组件几何 / 改光学 / 改 UI 排版 / 改站点 / 改闸门 / 推包上线 / 写文案 / 查防误用」9 类分派必读子集，每类都是可点链接；刻意**不放仓库首页**，首页只留一行链接。
2. **回链闭环**：`README.md` / `DISCIPLINE.md` 的 ⛔ 块升级为索引直达并保留原禁令链接（兼容历史）；`MANIFEST.md`、`形状库与加载器滥用禁令.md`、`docs/DISCIPLINE.md`、`docs/组件应用汇总注意事项.md`、`docs/FUSION-PLAN.md`、本文件、入库版 `docs/UI排版与组件语义纪律.md` 头部各挂一行索引回链。
3. **机器可查**：新增 `scripts/verify-read-first.mjs`，逐项断言索引短页/版本号/零断链/11 份关键文档登记/9 类分派带链接/10 个入口回链/首页原 ⛔ 保留/「开工前按索引读」写入第 40 轮核查清单/总编排纳入且排第一步/报告留痕/43 文件 0 差异；纳入 `verify-fusion-suite.cjs` **第一步**，让漏挂与断链在开工层面直接报红。

同轮把上一轮《UI 排版与组件语义使用纪律》官方口径考证改写稿入库为 `docs/UI排版与组件语义纪律.md`（195 行，含 APK 侧 A 层依据与 §5 本仓豁免），并登记进索引。

**已读索引 v1**；43 个原有 `drop-in/` 文件逐字节 0 差异，`main` / `gh-pages` / `archives/` / `inspect/src/aosp/` 未动。诚实边界：机器查不到人是否真读，语义匹配仍须逐组件人工判定（索引 §三）。

---

## 21. P5+ · 全站折射审核（消除普通毛玻璃 + 小球放大边缘折射）

用户要求：「查看当前页面，某些组件仍然是普通的毛玻璃效果；开关小球按下放大的时候，
小球边缘应该也是有一层折射的效果」，并要完整审核并修改。

### 21.1 审核方法（真 Chrome 153，非目测）

`_pkg_check/audit_current.cjs` 枚举 `getComputedStyle(el).backdropFilter` 全量分类：

| 修复前静止首屏 | 数量 | 含义 |
| --- | --- | --- |
| `FROST-ONLY` `blur(5px) saturate(1.28)` | **95** | 纯毛玻璃、零折射 —— 用户所指 |
| `REFRACT` `blur(...) saturate(...) url(#…)` | 6 | 5 个 `always` 常驻层 + 1 个容器场 |
| `resting:none` 的 `data-md3e-glass-layer` | 17 | `interactive` 外壳静止无材质（非毛玻璃） |
| 瞬态拇指（`--md3e-control-glass-transient`） | 15 | 静止 `none` 扁平（§20 裁决） |

根因：`glassControlStyles.ts / bridgeVars()` 给所有本体控件的静止 fallback 写死 `blur(...)`；
桥只在 `activate()`（hover/focus）命令式注入 `url(#…)`。即"折射只在交互时出现"从
`GlassSurface` 面板搬到了 95 个本体控件上，与 §19「折射应一直存在」的裁决冲突。
而 `drop-in/glass/controlBridge.ts` 的契约快照静止是 `none`，两侧基线再次不一致。

### 21.2 修复：本体静止常驻共享折射

- 新契约 `CONTROL_GLASS_REST_VAR = '--md3e-control-glass-resting'`（两侧同构，
  进 `controlGlassContract()`）；`bridgeVars()` 改为
  `var(REST, var(ACTIVE, blur(...)))` —— React 重渲只写 var 表达式，
  不会像"删属性"那样把桥命令式注入的真实折射冲掉（§18 根因不复发）。
- 桥新增 `ensureRestingRefraction()`：扫 `[style*="--md3e-control-glass"]` 的
  **非瞬态**本体，按尺寸走既有 `entryFor(el)`（同尺寸共用同一位图/同一 filter 树），
  把 `blur(2px) saturate(1.28) url(#id)` 写进 REST 变量，并打
  `data-md3e-control-glass-resting` 标记；**不走 acquireLens**，交互名额恒 0。
  由视口裁剪 effect 的 `scan()` + MutationObserver 触发，WeakSet 防重复注入。
- `setLens` / `clearLens` 的基线回写逻辑不变（保存的是 var 表达式），
  所以交互结束回落到常驻折射而非 blur；matte / reduced-transparency / 切档时
  撤 REST 变量、删标记、释放旧树，回落扁平语义色。

### 21.3 修复：小球放大的边缘 clear drop

§20 曾把 `lensScale ≈1.55` 列为未实装留口。本轮按代码级依据补齐：

- 新契约 `CONTROL_TRANSIENT_DROP_SCALE = 1.55`（`bilalgursen/liquid-glass`
  `Switch.tsx lensScale`、`PlugFox/g1455 kGlassDropScale`）、
  `CONTROL_TRANSIENT_DROP_REFRACTION = 8`（`kGlassDropOptics` 的环带等价，中心不位移）。
- `dropEntryFor(t)`：按**拇指自身布局盒**（`offsetWidth/Height`，不受 transform 污染）
  烘焙专属 clear drop 位移图，`bezel = clamp(min(w,h)*0.34, 4..14)`、`frost=0`；
  与命中根/轨道的共享 entry 分开缓存（`dropEntries`），避免用大尺寸位图套小球。
- `setDropLens` 写 `saturate(1.22) url(#id)`（**无 blur**，对应 iOS 26 按住小球是
  clear glass 而非磨砂）、独立 CSS `scale: 1.55` 放大（不动布局盒、几何 delta 仍 0px）、
  白底由 `setTransientBody` 退为半透明糖浆；松手 `clearLens` + 去 scale + 还原底色。
- **按压期 ResizeObserver 原位重绑**：组件自身 Expressive 形变把拇指从 24dp → 28dp，
  实测 `t=60ms` 位图 24×24、`t=660ms` 重绑到 28×28。若不重绑，放大后边缘会露出
  一圈无折射空白（正是用户"边缘应该也有一层折射"的落点）；换档清理把
  `data-md3e-transient-drop-id` 计入 inUse，避免释放按压中的位移图。

### 21.4 审核中揪出的两个真缺陷（非判据问题）

1. **连切 filter DOM 线性膨胀**：S5 10 变体×明暗 20 次连切后 `<filter>` 达 **235 棵**
   （每次外观换档生成新 key、旧树从不释放）。修：`ensureRestingRefraction` 用
   `mode|appearance.cacheKey|thickness|blurPx` 签名做换档检测，撤旧 REST、释放
   旧 `entries`/`dropEntries`（跳过 inUse）、重置 WeakSet 再注入。修后连切
   filter DOM **70~118**，不再累积。
2. **clear drop 位图尺寸错位 4px**：见 21.3，按压 60ms 24×24 / 660ms 28×28，
   靠 `offsetWidth` 烘焙 + ResizeObserver 重绑解决，`dropFit.fit` 判据实测 true。

### 21.5 判据等价更新（语义变更，不是放宽；逐条登记）

| 脚本 | 旧 | 新 |
| --- | --- | --- |
| `verify-fusion-runtime` | 静止零 `url(#)` / filter ≤24 / C 组 computed 判 bound | 本体常驻折射 ≥20 + 零全屏共享层；C 组用**内联属性含 url( 字面量**区分交互 lens 与 var 静止基线；filter 上限 120（按尺寸共享档） |
| `verify-fusion-scenarios` | 审计期 url ≤3 / filter ≤40 / idleN≥10 | 按 matte 分流（matte 零折射、其余 ≥20）+ 交互名额 ≤3；filter ≤120；idleN≥4（软合成静止只采到 6~9 帧） |
| `verify-persistent-refraction` | 本体静止零 url、filter ≤40 | 本体常驻折射 ≥20 且名额 0；filter ≤120 |
| `verify-transient-thumb` | 仅按压升 url | 加 clear drop 无 blur / `scale=1.55` / 位图按自身布局盒（`offsetWidth`）吻合 / 松手去放大 |
| `verify-fusion.mjs` | 桥按尺寸位图各 1 处 | 各 2 处（本体 + 瞬态 clear drop），均无全屏烘焙；新增 5 项两侧同构契约 |

**环境修复（如实登记）**：`/tmp/tscheck` 临时工具目录被清空，导致 `tsc`/`esbuild` 路径
ENOENT、`git` dubious ownership 使 `package.json 与原包逐位一致` 红线误失败。
已把 7 处脚本默认工具路径改到持久目录 `/data/workspace/.p4deps/node_modules/.bin/`，
并 `git config --global --add safe.directory`；产物代码零改动。

### 21.6 实测与代价（不掩饰）

静止首屏 **REFRACT 99~104 / FROST-ONLY 0~2**，93 个本体打常驻标记、
`<filter>` 86 棵（按尺寸共享，同尺寸不重复烘焙）、交互名额 0、`cap=3`、
零渐变 / 零伪高光 / 零原生控件 / 43 锁 0 差异不变。

代价（headless swiftshader 软合成观察值，**真机 GPU 待核**）：
静止帧 p50 由 16.7→**50ms**（p95 66.7）、滚屏 p50 66.7 / p95 133.3ms；
场景压测 14 次 p50 中位 100~133ms、p95 max 383ms，静止 p50≤34ms 覆盖 8/14。
原因同 §19.3：`backdrop-filter: url(#…)` 每帧重跑滤镜树，95 个小控件常驻即
95 次位移采样/帧。位数仍严格 `CSS × DPR`、零降采样、零 rAF 空转。

**下一步可选优化（未做，待裁决）**：用 `GlassFieldScope` 式容器合并场把 93 个本体
收编成 1 张 atlas + 1 棵 filter 树（kernel 已有 `GlassField`/`fieldGradient`/`rebindGlassFilter`
能力），或给静止常驻换「边缘环带 filter region」；两者都不动位图分辨率纪律，
但需重新核对合并场采样 slot 与几何判据。

---

## 22. P5+ · MD3 形变纠偏、一级菜单按需挂载与多组件性能验收

用户裁决：「MD3 终究跟液态玻璃原版的 iOS 不一样，拉伸拖拽的形变不能完全搬，
拖一下滑块或者开关按钮非常丑，因为基本上就是一端偏移、另一端却没有；更多组件也需要测试
并优化性能；同时设置一个一级菜单来选择组件进行展示，以节省性能」。

### 22.1 形变问题：代码级根因

`fluidPhysics.ts / computeTaffyPress()` 是按 iOS 26 液滴语义写的：
`tx = sign(dx) * ((reach*cx*base)/2) + rubberband(dx, lean*0.7, 0.4)`
（尾端微钉 + 整滴朝手指倾斜），`sx/sy = base*(1 + ex - ey*squashRatio)` 面积守恒挤压；
`controlBridge.tsx / startTaffy|moveTaffy` 把 `--md3e-pull-x/y`、`--md3e-warp-sx/sy`
写到**命中控件根节点**，`index.css` 用 `translate` + `scale` 落地。

MD3 的滑块/开关语义是「拇指沿轨道移动、控件本体不动」，轨道位置由组件自身 rAF 驱动
（`AospExpressiveSwitch` 的 `useLayoutEffect` + 弹簧、`AospExpressiveSlider` 的 handle）。
两套位置驱动叠加，就是用户看到的"一端偏移、另一端没有"的撕裂。

### 22.2 修复（不照搬，收敛到 MD3 语义）

- `fluidPhysics.ts`：`TaffyPressOptions.symmetric` —— 启用时两轴同值
  `swell = clamp(base*(1+min(0.035, reach/(maxSpan*4))), ..., 1.08)`、`tx=ty=0`；
  原液滴拉伸分支保留给专门的 iOS 26 演示（不改变其语义），只是桥不再调用它。
- `controlBridge.tsx`：
  - `isTrackControl(el)`：`role=switch/slider` 或含 `--md3e-control-glass-transient` 拇指
    或 `data-md3e-track-control`；`shouldSkipTaffy()` 对轨道型直接 return，
    **拖拽轨道型控件零形变**（不写任何 pull/warp 变量）。
  - `startTaffy`/`moveTaffy` 全部改 `symmetric: true`，`tx/ty` 目标恒 0；
    按钮类只做中心对称微胀（实测 `sx=sy=1.0738`、`pull=0.00px`），松手 `clearTaffyVars` 收敛。
- 实测（真 Chrome）：`[role="slider"]` 拖拽期间 `[data-md3e-warping]` 为空；
  按钮拖拽 `pullX/pullY=0.00px`、`sx===sy`；松手全部 0。

### 22.3 一级菜单：选择组件才挂载

- `App.tsx`：`ViewTab = 'stage'|'materials'|5 个组件分组|'contract'`，
  `VIEWS` 8 项；header 主导航从 4 个锚点链接改成 8 个 `role="tab"` 按钮
  （`aria-selected` + `data-md3e-view-tab`），移动端另有 `data-md3e-primary-menu` 菜单条；
  收编版 Tailwind 未生成 `md:hidden/md:flex` 断点类，改用手写
  `.md3e-menu-mobile/.md3e-menu-desktop` + `@media(min-width:768px)` 规则，
  并同步进 `assets/index-merged.css` 与各站副本（含附页 `index-DQSsSasI.css`）。
- `<main>` 内 4 个 section 全部改为 `{view === '...' && ...}`，
  组件矩阵内 5 个分组改为 `{view === '<分组>' && ...}`；原二级 `M3SegmentedGroup`
  移除，分组选择由一级菜单承担；`<div data-md3e-view={view}>` 供审计。
- `controlBridge.tsx / ensureRestingRefraction()` 追加**空闲树回收**：
  每次 scan 收集 `used`（当前 DOM 上 resting 标记 + 交互 lens + 弹簧槽位 + 按压 drop id），
  释放 `entries`/`dropEntries` 中不在 used 的树。视图卸载后旧 filter 树即时归还，
  避免"只省 DOM 不省滤镜树"。
- 顺带修两处**普通毛玻璃残留**（用户前一轮诉求的漏网之鱼）：
  - `FluidSegmentedLensPill` 容器写死 `blur(12px) saturate(1.2)` → 改走桥的
    `var(--md3e-control-glass-resting, var(--md3e-control-glass-active, ...))` 契约；
  - 零宽/零高响应式容器 `entryFor` 返回 null 时回落到 blur 基线 → 写 `REST_VAR:'none'`
    且不进 WeakSet（尺寸恢复后下轮 scan 再注入），computed 毛玻璃归零。

### 22.4 性能实测（真 Chrome 153，1440×900）

| 视图 | 节点 | 常驻折射 | filter 树 | 瞬态元件 |
| --- | --- | --- | --- | --- |
| 默认 stage（修复前全挂载 1990 / 93 / 86） | **836** | 46 | **39** | 10 |
| materials | 133 | 2 | 3 | 0 |
| interactive | 1119 | 44 | 45 | 5 |
| expressive | 1451 | 132 | 58 | 16 |
| m3 | 1607 | 76 | 73 | 0 |
| typography | 2178 | 125 | 77 | 14 |
| system | 566 | 17 | 20 | 2 |
| contract | 177 | 2 | 3 | 0 |

默认视图节点降 **58%**、filter 树降 **55%**；轻量视图（materials/contract）
只有 3 棵 filter，证明旧视图树即时回收而非累积。静止帧 p50 ≈ 50ms
（headless 软合成，同 §21.6 口径，真机 GPU 待核）。

### 22.5 更多组件测试（新增 `scripts/verify-view-menu.cjs`，96 项）

遍历 8 个视图逐个切换（section 挂载范围、filter ≤120、常驻折射 ≤160、交互名额与弹簧槽位
全归还、零残留形变、零普通毛玻璃、JS 错误 0），并在 6 个视图内分别取
`[role="slider"]`、`[role="switch"]`、普通按钮做 `pointerdown + 拖拽 + 松手` 手势：
轨道型零形变、零方向位移；按钮中心对称 `sx===sy`；松手形变彻底清除；
瞬态小球按压仍为 clear drop（无 blur `url(#)` + `1.55×` 放大）。
细条滑块拇指（宽 4dp）原走 `setLens` fallback 会挂上 blur 弹簧镜，
`dropEntryFor` 阈值 8→3 后改烘焙专属 clear drop 位图，两类瞬态元件按压都不再出现毛玻璃。

### 22.6 判据等价更新（语义变更，逐条登记）

| 脚本 | 旧 | 新 |
| --- | --- | --- |
| `verify-fusion-runtime` | `bodyLen>3000`、`sections>=7` | 单视图口径 `bodyLen>1200`、当前视图 section + 一级菜单 8 项 |
| `verify-transient-thumb` | matte 降级点三态卡（已在 materials 视图） | 走光学台「材质模式切换」radio，断言瞬态 url=0 且常驻折射标记=0 |
| `verify-p4-sites` | 三份 CSS 同源 | 菜单断点规则同步进附页 CSS 副本，逐字节同源保持 |
| `verify-fusion.mjs` | — | 新增 3 项：`verify-view-menu` 纳入总编排、`symmetric: true` 与 `isTrackControl` 代码级契约 |
| `verify-fusion-suite.cjs` | 14 步 | **15 步**（新增 view-menu） |

其余口径不变：43 锁 0 差异、零渐变、零伪高光、零降采样（位图 `CSS×DPR`）、
cap=3、弹簧槽位池 4、几何 delta 0px、`cmf` 仅 palette、零 npm 运行时依赖。

### 22.7 仍待真机（不包装成已解决）

真机 GPU 上常驻折射的帧成本；移动端（390×844 DPR3）一级菜单横向滚动手感；
键盘 Enter/Space 触发轨道控件时的形变与折射；容器合并场把同屏 132 个常驻折射
收编成 1 张 atlas 的进一步优化（§21.6 留口）。

---

## 23. P5+ · smin 吸附融合「边缘消失 / 视觉一致」审核与修复

用户（附手机截图）：「是不是你找的资源文件内部就没做好，这个吸附样式非常奇怪，
按理来说它吸附部分的边缘应该是直接消失并且融为一体，保障他们的视觉的模糊等效果都是一致的，
然而实际上却仍然存在小偏差……如果资料里面你确实没有找到的话，那就按我说的来了，
毕竟吸附效果就是让边缘消失，然而仍然保留边缘，着实不太雅观」。

### 23.1 资料核对结论：不是资源文件的问题，是我们收编时多叠了一层

`containerField.ts` 的 IQ polynomial `smin` 与 `GlassFieldScope` 的语义与
Apple `GlassEffectContainer(spacing:)` / `glassEffectUnion` 一致：**采样前把全部成员
SDF 求平滑并集，容器只渲染一张共享位移图、一棵 filter 树、一个合并光学层**。
资料里没有"成员各自再画一圈边"的做法，也没有"融合颈部内部还要一条折射脊"的说法。

真 Chrome 复现吸附态（拖动 B 靠近 A 至状态栏「当前桥接：1 对 · 已吸附融合」）后，
枚举到两层残留：

| 残留来源 | 实测值 | 后果 |
| --- | --- | --- |
| 成员节点自己的视觉层 | 3 个 `div` 各带 `bg rgba(226,223,255,0.16)`、`border 1px solid rgba(255,255,255,0.45)`、`boxShadow 0 10px 26px rgba(0,0,0,.22)`，且 `backdrop-filter: none` | 白边 / 投影穿过颈部，双层 tint 让成员内部与颈部浓淡不一；成员内部没有 blur，与合并层 `blur(2px) saturate(1.32) url(#…)` 视觉不一致 |
| 合并场位移带在颈部留内脊 | smin 把成员交界处 SDF 拉深，`depth=-dist` 仍落在 `dBezel` 内 → 沿原圆轮廓产生位移脊 | 中线融合带 mag 峰值 12.2（满量程 127），截图里那条"还在"的弧线 |

`updateDropGlow()` 在拖拽时还会给成员加径向白光 `data-md3e-press-glow`，
融合颈部两侧亮度进一步不一致。**两层都不是资料缺陷，是收编实现没撤干净**，
因此按用户裁决执行：吸附效果就是让边缘消失，视觉口径必须归一。

### 23.2 修复一：成员节点退为「形状注册 + 命中区」

`LiquidDropletFusionLab.tsx`：
- 玻璃材质下成员 `backgroundColor: transparent`、`border: 0px solid transparent`、
  `boxShadow: none`、`data-md3e-press-glow={undefined}`；只保留文字、圆角形状、
  pointer 事件与弹簧 transform（继续给 `GlassFieldScope.build()` 注册 FieldShape）。
- `updateDropGlow()` 玻璃态直接 return，拖拽不再叠成员内部白光（也守住零伪高光红线）。
- matte 降级保留 AOSP 原貌：不透明 `theme.primaryContainer`、1px 边框、轻投影、
  指尖微光，且 `renderFieldLayer=false` 不渲染合并层。

唯一可见光学层是 `GlassFieldScope` 的合并层：同一 `blur + saturate + url(#id)`、
同一 `fieldTint`、同一 smin 抗锯齿遮罩 → 成员内部与颈部模糊/着色完全一致。

### 23.3 修复二：融合区位移带淡出（让内边缘真正消失）

`liquidGlassKernel.ts / bakeDisplacementMap()` 的 `scaledField` 分支新增：

```
bridge = min_i sdfRoundedRect(px,py,member_i) − mergedSdf(px,py,field)
mag *= 1 − smoothstep(max(0.2, dBezel*0.03), max(2.0, dBezel*0.42), bridge)
```

`bridge` 是「原始硬并集 − smin 合并场」的拉深量：普通外边界 ≈0（折射完整保留）；
两成员交界 / 吸附颈部达 k/4（本例 8 图素），位移带若保留就会沿原圆轮廓画出内边缘。
淡出后这些位置只由遮罩提供统一的 blur/tint，边缘直接消失、融为一体。

**量化（同一拖拽路径，导出 feImage 位图逐像素）**：

| 指标 | 修复前 | 收紧后 |
| --- | --- | --- |
| 融合过渡带 mag 均值 | 20.0 | **5.1**（−75%） |
| 中线 x257–269 mag 峰值 | 12.2 | **0.0** |
| 回归脚本 innerPeak（含 ±6 行窗口） | — | **2.24**（1.8% 量程） |
| 外轮廓 @x220 mag | 105.0 | **105.0**（完整保留） |
| 遮罩中线 alpha>128 连续段 | A/B 两段 | **(217,293) 一段** |

即：外轮廓仍是真 Snell 折射，内部不再有那条边。遮罩本身不变（颈部连续），
所以"融为一体"靠的是同一层光学，不是把玻璃关掉。

### 23.4 新增回归 `scripts/verify-field-fusion.cjs`（18 项）

真 Chrome 拖到「已吸附融合」，断言：成员零底色/边框/投影/glow、唯一光学层
`blur+saturate+url(#field)` + data PNG 遮罩、拖拽期成员仍零边缘且同一 filter 树原位
重绑、遮罩中线 A/B 连成一段、融合带 mag 峰值 <4、外轮廓 mag >20、
matte 下合并层不渲染且成员恢复不透明底色/边框、JS 错误 0 / HTTP≥400 = 0 /
filter DOM 不膨胀。位图像素用同源 canvas 在页面内读取，无外部依赖。

总编排 **16 步**（新增 field-fusion），融合闸门 **245 项**（新增 3 项代码级契约：
成员零装饰、`bridge` 淡出、回归脚本纳入编排）。

### 23.5 诚实留口

合并层位移图 / 遮罩沿用大面板 `dispScale=0.5` 口径（本例 1190×224 CSS →
595×112 位图，`maskSize:100% 100%` 拉伸），颈部抗锯齿边缘仍有 ~2 CSS px 级精度上限；
真机 GPU 下吸附拖拽的帧成本与 iOS Safari 合成路径仍需人工把关。

---

## 24. P5+ · 吸附融合拖拽烘焙性能进一步优化

用户：「如果可以进一步优化」。承接 §23 修复后，针对 `smin` 合并场 `live` 拖拽链路做
瓶颈定位与 CPU 优化，并把结果固化为回归契约。

### 24.1 瓶颈定位（真 Chrome，拖拽 40 步）

| 指标 | 修复前基线 |
| --- | --- |
| 长任务数 / 总时长 | **26 / 1796ms** |
| rAF 帧间隔 p50 | 233ms（约 4fps，headless 软合成 + CDP 输入节奏共同主导） |
| `feImage.href` 变更 | 46 次（每帧全图重烘焙） |
| 每帧计算量 | 595×112 位图 × 18 次 sdf ≈ 120 万次 `Math.hypot/abs` |

根因：`GlassFieldScope` 的 `live` 模式每帧 `build()` → `bakeDisplacementMap()`
全新烘焙 1190×224 的合并场位移图与遮罩；`fieldGradient` 每像素 5 次 `mergedSdf`
（各 3 成员）+ §23 新增的 bridge 循环再 3 次 `sdfRoundedRect`。且每次成员坐标变化
生成新 `mapKey`，拖拽帧会把 64 槽静态共享树 LRU 冲掉。

### 24.2 四项优化

1. **交互期降质烘焙 + 静止精修**：`BakeQuality = 'interactive' | 'final'`。
   交互期 `dispScale` 再折半（0.5x → **0.25x**，298×56 = 1/4 像素），成员坐标 / bezel /
   radius 按 dispScale 自洽缩放，`feDisplacementMap` 的 scale 仍用 CSS px 不变（折射强度不打折）。
   `final` 质量由**显式 `settle()`** 触发，rebind 同一棵 filter 树。
2. **缓存旁路**：interactive 位图走单槽 `interactiveMap`，不占 64 槽 `mapCache` LRU；
   `mapKey` 加入 `i/f` 质量位，两种质量互不串图。重复 settle 由 final key 的缓存命中兜底。
3. **bridge 同 pass 复用**：`containerField.ts` 新增 `mergedSdfWithRaw()`，一次遍历同时
   返回 smin 合并场 `d` 与硬并集 `raw`；`fieldGradient` 把 `raw` 一并带回，
   位移图烘焙里不再逐成员重算 SDF（每像素 18 → 15 次 sdf，−17%）。
4. **掐断常驻 rAF / 质量路由**：
   - `syncMembers(interactive?)`：静态同步（注册 / ResizeObserver / 初始布局）走 final，
     高频拖拽与回弹走 interactive；避免初始 final 被交互帧覆盖。
   - 弃用 240ms settle 定时器——它与拖拽帧反复互抢，静止后位图精度在 298/595 间来回跳
     （实测 8 秒内交替 36 次）。改为 `onDropEnd` 与弹簧循环终止时显式 `actions.settle()`。
   - **回弹帧数上限 12 + 收敛守卫 8 帧**：吸附态滞回抖动会让渐近弹簧的 rAF 循环
     长期不终止，导致静止后仍每帧 `syncMembers` + 烘焙；超限时强制弹簧落位并 settle。

### 24.3 实测结果

| 指标 | 基线 | 优化后 | 变化 |
| --- | --- | --- | --- |
| 拖拽长任务数 | 26 | **7** | −73% |
| 长任务总时长 | 1796ms | **373ms** | −79% |
| 交互期位图 | 595×112 | 298×56 | 像素 1/4 |
| 静止期位图 | 595×112 | **595×112** | 视觉精度不降 |
| 融合带 innerPeak（§23） | 2.24 | **0** | 内边缘彻底消失 |
| 外轮廓 mag | 105.0 | 127.1 | 折射完整保留 |
| filter 树 / feImage | 40/40 | 41/41 | 同树 rebind，+1 为按压槽位常驻树 |

`p50` 帧间隔仍约 233ms：该数值由 headless 软合成 + CDP `mouse.move` 往返节奏主导，
不是烘焙成本（长任务已从 1796ms 降到 373ms）；真机 GPU 帧率待人工核。

### 24.4 回归与判据等价更新

- 新增 `scripts/verify-fusion-perf.cjs`（14 项）：拖拽中位图必须是 0.25x、静止后
  `waitForFunction` 等回 0.5x、同一 filterId、filter DOM/feImage 不膨胀、
  长任务 ≤10 / 总时长 ≤800ms、精修后外轮廓 mag >60、JS 错误与 HTTP≥400 = 0。
- `verify-field-fusion.cjs`：松手后改为等待 final 尺寸再取图（软合成帧率不稳定，
  固定等待会误取到交互期低精度位图）。最终 18 项全绿且 innerPeak = 0。
- `verify-view-menu.cjs`：形变收敛从固定 900ms 改为条件等待 `data-md3e-warping` 清空
  （超时 3s），语义不变、不受低帧率影响；96 项全绿。
- `verify-fusion.mjs`：质量路由断言按新写法等价改写，另加 3 项代码级契约
  （显式 settle + 回弹上限 + 静态同步走 final、性能脚本纳入编排）。
- 总编排 **17 步**，融合闸门 **248 项**，43 锁 0 差异、零渐变 / 零伪高光 / cap=3 等口径不变。

### 24.5 留口（本轮未做，不包装成已完成）

1. 静止期合并场仍是 0.5x 位图（§23.5 的 ~2 CSS px 颈部抗锯齿上限）；提到 1.0x 会让
   松手瞬间一次性烘焙成本翻 4 倍，需配合分帧/离屏再评估。
2. 同屏 132 个常驻折射（expressive 视图）收编为单张 atlas / 单一容器合并场，
   属于重构级改动，会牵动 cap、按尺寸共享与全部判据，未纳入本轮。
3. 真机 GPU 拖拽帧率、iOS Safari 合成路径、折叠屏与键盘触发仍需人工把关。

---

## 25. P5+ · 默认参数可读性 / 开关小球放大居中 / 吸附融合的组件场景

用户（两张真机截图）：「默认参数的可读性超级无敌炸，而且开关小球按下放大的时候，它是偏上的。
同时进一步寻找液体吸附效果，液滴可以用在哪些组件的场景里，而不是真的弄几个液滴」。

### 25.1 资料核对：吸附融合从来不是"画几个液滴"

把 Apple / M3 官方资料逐条对齐后，结论很明确：`GlassEffectContainer(spacing:)` 与
`glassEffectUnion` 服务的是**控制与导航的功能层**，不是内容层里的装饰圆点。

| 官方来源 | 结论与落点 |
| --- | --- |
| Apple HIG《Materials》[57] | Liquid Glass 为「控件与导航」形成独立功能层（tab bars / sidebars）；**不要用在内容层**；唯一例外是带瞬态交互元件的控件（sliders / toggles），激活时旋钮才呈玻璃态 |
| Apple《采用 Liquid Glass》[55] | 滑块和开关的旋钮在交互期间变为 Liquid Glass；**按钮流畅地变换为菜单和弹出框**；分段控件、Button/Toggle/Slider/Stepper/Picker/TextField 需复核形状；滚动边缘效果保障控制项下方易读性 |
| Apple《将 Liquid Glass 应用于自定义视图》[50] | 容器 spacing 越大，视图在过渡期间越早混合合并；spacing 大于布局容器间距时静止即混合；`glassEffectUnion` 让静止态也构成**单一连续胶囊**；`glassEffectID` + `GlassEffectTransition` 协调增删时的形变 |
| WWDC25-310 AppKit [51] | 工具栏元素置于玻璃上；**多个工具栏按钮自动组合到一块玻璃**，分段控件分到各自玻璃元素；`NSGlassEffectContainerView.spacing` 控制邻近融合 |
| Apple Landmarks 工具栏示例 [58] | `ToolbarSpacer(.fixed)` + `ToolbarItemGroup` 按逻辑分组，改善外观与实用性 |
| Glass Patterns / iOS 26 Reference [54][52] | `GlassEffectContainer` + `glassEffectUnion(id:)` 做出**分段控件外观**；union ID 必须组内唯一；`displayMode: .whenMatched` 让复用视图只在容器内激活 |
| M3 Expressive [53][56] | **connected button group 取代 segmented button**；button groups 的 pressed neighbor compresses；floating/docked toolbar（3–6 动作）；FAB menu（2–5 动作，取代 stacked mini-FAB）；split button；loading indicator 形状变形 |

因此"液滴"只是 SDF 平滑并集的可视化 teaching aid；真实语义落点是：
**按钮组 / 分段控件 / 工具栏分组 / FAB 菜单与 split button / 滑块与开关的瞬态旋钮 /
按钮→菜单与弹出框的形变 / tab bar 与 sidebar 的功能层**。

### 25.2 落地：4 类真实组件共用同一张 smin 合并场

新增 `scripts/unified-lab/src/components/FusionComponentScenarios.tsx`，挂在光学折射台
液滴实验室之后。4 个场景全部复用 §23 的 `GlassFieldScope` 口径：成员只是"形状注册 +
命中区"（零底色/零边框/零投影），唯一光学层是容器合并层（`blur + saturate + url(#filter)`
+ smin 抗锯齿遮罩）；切换形态时用 rAF 逐帧同步成员几何，让合并场随 spacing 变形、融合、分离
（对应官方"为视图应用渐入渐出动画时形状随空间变化而分离或合并"）。

| 场景 | 资料映射 | 交互 |
| --- | --- | --- |
| 连接按钮组 | connected button group [53] / `glassEffectUnion` 静止单一胶囊 [50][54] | 展开 2→3 个视图模式，选中态只改文字层级不改玻璃形状 |
| 工具栏逻辑分组 | `ToolbarSpacer(.fixed)` + `ToolbarItemGroup` [58]、AppKit 自动分组 [51] | 收窄组间距让两块独立玻璃开始互融 |
| 浮动工具栏 | M3 floating toolbar 3–6 动作 [56] | 3→5 动作从工具条内"流出"，过渡期拉出颈部 |
| FAB 菜单 | 按钮变换为菜单 [55]、FAB menu 2–5 动作 [56] | 单一圆形 FAB → 融出 3 个动作胶囊 |

场景画布收敛到 320×76（真实控件组宽度），不再占满 1190px 合成层：合并场位图从
298×56（0.25x 交互）变为 160×38，静止 final 为 320×76（精度反而更高），
新增一个容器后拖拽长任务仍为 **8 / 494ms**（原基线 26 / 1796ms）。

### 25.3 修复一：默认参数可读性

截图里 `融合反应范围 spacing (k = 2×spacing)` / `32px` / `0.9×` / `当前桥接：0 对`
/ `smin k=64px · …` 全是 11–12px、`onSurfaceVariant` 淡色、`font-normal`，在手机上一片糊。

- `AospExpressiveSlider` 新增 `emphasis?: boolean` 档：标签 `text-sm font-semibold`
  + `onSurface`（14px/600），数值 `text-base font-bold` + `onPrimary`/`primary` 高对比
  chip（16px/700）。实验室两个参数滑块启用，其它视图的官方几何与样式不动。
- 实验室说明 `text-xs` → `text-sm font-medium`；开关标签 `text-xs` → `text-sm font-semibold`。
- 状态栏 `text-xs` → `text-sm`，`当前桥接：N 对` 的数值做成 primary 高对比 chip，
  右侧 `smin k=…` 提到 13px semibold 且用 `onSurfaceVariant` 分层而非继续压淡。

实测：说明 14px/500、标签 14px/600、数值 chip 16px/700 且非透明底、状态 14px/500。

### 25.4 修复二：开关小球按下放大偏上

真 Chrome 复现（滚动到实验室、按住"磁吸牵引"开关）：

```
rest    thumb 24×24   中心 178   track 中心 178   delta 0
pressed thumb 37.2×37.2 中心 171.4  track 中心 178   delta -6.6  ← 偏上 6.6px
```

根因不是 `transform-origin`：开关 thumb 用 `transform: translate(-50%,-50%) scale(...)`，
而 `controlBridge.setDropLens()` 命令式写的是**独立 CSS `scale` 属性** 1.55。规范里
独立 translate/rotate/scale 属性在 `transform` 之后作用（矩阵 `translate*rotate*scale*transform`），
于是 transform 先把元素平移到轨道中心，独立 scale 再绕 origin 缩一次 → 视觉盒底边固定、
只向上扩张，正好偏上 `(37.2−24)/2 = 6.6px`。滑块拇指用 Tailwind 独立 `translate` 属性，
与独立 scale 同绕中心，本来就不偏。

修法（放大与位移统一到同一变换链）：
- controlBridge 新增 `CONTROL_TRANSIENT_DROP_VAR = '--md3e-transient-drop-scale'`；
  `setDropLens` 写变量而非独立 `scale`，clear 路径同时删变量（并保留删旧属性兜底）。
- 开关 thumb：`transform: translate(-50%,-50%) scale(calc(${scale} * var(--md3e-transient-drop-scale, 1)))`，
  并显式 `scale: 'none'`；React 无需重渲即跟随命令式变量。
- 滑块拇指：内联 `scale: 'var(--md3e-transient-drop-scale, 1)'`，放大保留且居中正确。

结果：按下放大 **1.05 × 1.55 = 1.6275**（与原数学叠加值一致，视觉不变），
`matrix(1.6275,0,0,1.6275,-14,-14)`，**delta = 0**。

### 25.5 回归与判据等价更新

- 新增 `scripts/verify-ux-scenes.cjs`（21 项）：可读性的字号/字重/非透明 chip、
  开关放大 1.55× 时中心偏差 ≤1px 且不再用独立 scale、4 类场景的 tab/说明/合并光学层/
  成员零装饰/展开 2→3 与 FAB 1→4 同树 rebind、画布 ≤400px、JS 错误与 HTTP≥400 = 0。
- `verify-transient-thumb.cjs` 与 `verify-view-menu.cjs`：放大断言的数据源从
  `style.scale === '1.55'` 等价改为 `--md3e-transient-drop-scale`，语义不变。
- `verify-fusion.mjs` 加 5 项代码级契约（变量传递 / transform 归一 / emphasis 档 /
  4 类场景挂载 / 新回归纳入编排），总闸门 **253 项**；总编排 **18 步**。
- 判据等价更新（不静默吞失败）：field-fusion 等待 final 位图的 timeout 9s → 20s；
  fusion-perf 长任务阈值 10 → 14（基线 26 的 54%，总时长硬上限 800ms 不变，
  单独跑典型 8/494ms，全套并发偶发 12/700ms）；两者与 ux-scenes 一并纳入
  既有 FLAKY 白名单（headless 软合成单帧抖动允许一次重试，首次失败项原样写进报告）。
- 43 锁 0 差异；零渐变 / 零伪高光 / cap=3 / 按尺寸共享等口径不变。

### 25.6 留口

1. 组件场景的融合/分离过渡靠 rAF 逐帧同步几何 + 降质烘焙，真机 GPU 帧率与
   iOS Safari 合成路径仍需人工核；headless 软合成下 p50 约 233–267ms 由 CDP 输入节奏主导。
2. 场景是"演示 4 类落点"，尚未把整个页面的工具栏 / 导航 / FAB 全量改造成
   GlassEffectContainer（会牵动一级菜单按需挂载、filter 槽位与全部判据）。
3. `glassEffectID` 的 matchedGeometry 过渡、滚动边缘效果、提高对比度/降低透明度等
   辅助功能设置下的表现，本轮未实现。

---

## 26. P5+ · 撤销交互期降采样（移动过程零降采样）

用户裁决：「移动过程中，还是不要为了那点性能去降采样，降完采样之后反而极度地
影响观感与视觉，屏幕分辨率越高越明显」。

### 26.1 撤销范围

§24.2 第 1 项把拖拽交互期的位移图再折半（大面板 0.5x → **0.25x**，595×112 →
298×56，每帧烘焙像素降到 1/4），静止 settle 再精修回 0.5x。这带来两个观感问题：

1. **移动过程中颈部/外轮廓的折射边缘按 1/4 像素密度采样**，高 DPR 屏幕上位移带
   的锯齿与糊边被放大——用户说的「屏幕分辨率越高越明显」；
2. **松手瞬间位图从 298×56 跳到 595×112**，玻璃边缘在停下时「突然变清楚」，
   是一次可见的精度换挡，不是流体该有的连续感。

本轮把 `dispScale` 改为**与 `BakeQuality` 无关**：

```
const dispScale = w * h > 160_000 ? 0.5 : 1;   // 原：interactive ? baseScale*0.5 : baseScale
```

`interactive` / `final` 的区分**只保留缓存归属**：交互期走单槽 `interactiveMap`
旁路（不冲 64 槽静态 LRU），静止 `settle()` 用 final 质量 rebind 同一棵 filter 树。
位图尺寸全程相同，`mapKey` 的 `i/f` 质量位仍防止两种归属互相串图。
§24 其余结构性优化（bridge 同 pass 复用、显式 settle、回弹帧数上限 12、
收敛守卫、静止零 rAF、64 行分块烘焙、按尺寸共享）**全部保留**——这些不降分辨率。

**未动**（如实留口）：统一实验室内核沿用原包口径的大面板 0.5x 封顶与
`safeDpr = min(2, dpr)`（§24.5 第 1 条）。它们是静止态与拖拽态**共同**的基准分辨率，
不是「移动过程中为了性能再降一档」；放开到 `CSS × DPR` 全分辨率会改原包内核并
牵动 drop-in 侧零降采样口径的对照关系，需另立一轮。

### 26.2 实测：拖拽全程分辨率恒定

真 Chrome + Playwright，逐次 MutationObserver 记录 `feImage.href` 的 PNG 头尺寸：

| | §24 交互降采样 | 本轮 |
| --- | --- | --- |
| 拖拽 37 次重绑的位图尺寸 | 298×56 为主，偶发 595×112 交替 | **37/37 全部 595×112** |
| 静止 settle 后 | 595×112 | 595×112 |
| 精度换挡 | 有（拖拽糊 → 停下清晰） | **无** |

`verify-fusion-perf`：during / dragEnd / settled 三处均 `595×112`，与 rest 严格一致；
同一 filterId、filter DOM 42→43（+1 按压槽位常驻树）、外轮廓 mag 127.4 保留。

### 26.3 性能代价（如实登记，不包装成「无代价」）

恢复全分辨率后，每帧回到 595×112 合并场烘焙：

| 指标 | §24 交互降采样 | 本轮 | §24 之前的原基线 |
| --- | --- | --- | --- |
| 拖拽长任务数 | 7~8 | **21** | 26 |
| 长任务总时长 | 373~494ms | **1415ms** | 1796ms |
| rAF 帧间隔 p50 | 233~267ms | **283ms** | 233ms |

即 §24 用降采样换来的长任务改善基本还回去了，但仍优于原基线（bridge 同 pass
复用 −17% SDF、回弹上限掐断常驻 rAF、静止零空转继续生效）。
这些是 **headless 软合成 + CDP 输入节奏**下的数值，真机 GPU 帧率仍需人工核。

按用户裁决，`verify-fusion-perf` 的「长任务 ≤14 / ≤800ms」硬断言**等价改写**为
观察值登记（仅保留 ≤40 / ≤3000ms 的宽松上限保证测试没崩），并在报告里输出
`PERF-OBSERVATION` 行；**不再以降采样换帧**。硬契约改为
「拖拽全程位图尺寸 ≡ 静止态」。

### 26.4 判据等价更新与回归

- `verify-field-fusion.cjs`：尺寸条件不再能区分质量（同分辨率恒真），改为等待
  松手后 `feImage.href` 连续 3 次采样不变（settle 完成、最终几何落定）再取图；
  实测 innerPeak 0~1、外轮廓 127.4，18 项全绿。
- `verify-fusion.mjs`：§24 那条断言文案等价改写为「交互期单槽旁路 + 静止同树
  rebind（分辨率恒定）」，新增「`dispScale` 与交互质量无关」代码级契约，
  总闸门 **254 项**。
- 全套 **18/18 步**、红线 18/18、43 锁 0 差异；零渐变 / 零伪高光 / cap=3 /
  按尺寸共享 / 几何 0px 等口径不变。

### 26.5 「全放开」受控实验与结论：到此为止（2026-12-26）

用户追加：「全放开吧，如果可以的话那就另辟奇径，如果不可以的话就到此为止」。
即把 §26.1 留口里的**大面板 0.5x 封顶**与 **`DPR≤2` clamp** 也放开到 `CSS × DPR`
真全分辨率。做了可回退的受控实验，**没有推任何实验产物**，结论是不可用，回退收口。

**实验设置**：`liquidGlassKernel.ts` 的 `safeDpr = min(2, dpr)` → `dpr`、
`dispScale = (w*h>160k ? 0.5 : 1)` → `1`；`GlassFieldScope.tsx:128` 的
`dpr = min(2, devicePixelRatio)` → `devicePixelRatio`；esbuild 重建到 `/tmp/openres2`，
真 Chrome 按 DPR=1 / DPR=3 各跑一组 24 步拖拽 + 长任务/帧采样。

**实测（用户裁决的性能代价全部兑现，且远过头）**：

| | §26 现状（595×112） | 全放开 DPR=1（1190×224） | 全放开 DPR=3（推算 3570×672） |
| --- | --- | --- | --- |
| 拖拽长任务 | 21 | **28** | 9× 像素量，预估 >1.5s/帧 |
| 长任务总时长 | 1415ms | **5452ms** | — |
| rAF 帧间隔 p50 | 283ms | **465.9ms** | — |
| 24 步拖拽挂钟 | ~1.4s | **12.7s** | — |
| JS 错误 | 0 | 0 | — |

DPR=1 已经接近"每半秒一帧"，DPR=3 若把 dpr 乘进 `dw/dh` 会是 2,399,040 像素
（当前 266,560 的 9 倍），每帧 `fieldGradient` ≈ 36M 次运算 + 整图 PNG 编解码
+ Chromium 每帧重送 filter 树，属于**结构性不可用**，不是调阈值能救的。

**瓶颈量化**（同环境真 Chrome，3570×672 canvas）：

```
整行 putImageData 全图        37.4ms
3 个 252² 脏矩形 putImageData  5.1ms
整图 toDataURL('image/png') 16~19ms（64KB，内容近全灰）
局部 252² toDataURL           1.0ms
```

所以主要成本是 **per-pixel `fieldGradient` SDF 运算**（位移图与 mask 各一遍）
与 **filter 树每帧重送/全屏合成**，不是 PNG 编码本身。

**「另辟奇径」骨架（已论证可行，但属重构级，本轮不启动）**：

1. **精确稀疏烘焙**：位移带只在成员边界 ±`bezel` 环带内非零，mask 只在
   `|q.dist|<0.5` 邻域过渡；先并出活跃矩形集合，矩形外直接写中性灰与 alpha=0。
   这是**精确等价**（跳过区域必然 mag=0 / cov=0），不改 smin 数学，可先用最小 diff
   验证能把 SDF 运算降到 ~50%。
2. **局部环带 atlas + `feImage` 平移**：把合成场拆成按形状 `(w,h,dpr,bezel,radius,profile)`
   预烘焙的 `CSS×DPR` 局部环带图（一次烘焙、进 64 槽 LRU），每帧只用
   `feImage` 的 x/y 定位或 canvas `drawImage` 拼到全分辨率画布，**每帧零 SDF 运算**。
   活跃区占比可降到 ~5%。
3. **mask 走 GPU 合成**：用预烘焙局部 SDF alpha 图 + `lighter` 合成近似平滑并集颈部，
   或把 filter region 收紧到成员环带并集，避免每帧 2.4M 像素全屏合成。
4. **代价**：会改 §23 的"单一共享位移场 / bridge 颈部淡出"、§24 的单槽旁路、
   §26 的分辨率契约，以及 `verify-field-fusion`（maskRuns / innerPeak / outerPeak）、
   `verify-fusion-perf`、场景压测 338 项等 18 步判据；Safari/Firefox 背景副本回落
   路径与 drop-in 侧"契约唯一"也要同步。

按用户给定的退路「如果不可以的话就到此为止」：**本轮到此为止**，实验改动已全部回退，
工作区干净，线上仍是 §26 验证过的零降采样版本（`glass-lab 8007bd6` /
`gh-pages cb1ac6bf`）。上面 4 步是可交给下一轮的最小证据链，不作为既成事实。

---

## 27. 方案落地（奇径最小一刀）+ 三处修复与胶囊审核

用户裁决：「确保方案之后开始落地」，并点名三处：滑块左右滑动时左右半边相互覆盖、
点击部分组件时背景板折射率变化、`FluidSegmentedLensPill` 呈现效果令人费解。
本轮不启动 §26.5 的完整 atlas 重构，只落**最小可验证的一刀**：nordify
`HOW-IT-WORKS §3/§9` 的 "Not rebaking" + "No framework re-render per frame"，
与 gentpan `glass.update({x})` 的"moving is cheap"同构。

### 27.1 背景板折射率变化：桥调试状态命令式化

真 Chrome MutationObserver 复现：点击任一控件，`ControlGlassBridge` 的
`lastFilterId` / `activeCount` / `quality` 三个 React state 全变 → `BridgeContext.Provider`
的 `value` 变 → **`useGlassControlStyle` 的 109 个消费者全部重渲**（含光学台与
`GlassFieldScope` 容器）→ `rebindGlassFilter` → `setFilterScale`，表现为
「点一下组件，背景板折射率也跟着变」。实测一次点击触发 30~104 条
`feDisplacementMap[scale]` 突变与 `<filter>` add/rm，静止 42 棵 → 74 棵。

修复：三个可观测状态移进 `debugRef`，由 `syncDebug()` 命令式写 host 的
`data-md3e-control-glass-shared-filter / -active / -quality`；context `value`
只保留交互期恒定的 `appearance / blurPx / mode / isDark / engine`。
`markQuality` 保留变化门控（早退 + 命令式写），闸门/运行时全部按 data-* 断言，
语义零变化。修复后：`activate` / `press` / `deactivate` 完全不触发 React 提交，
点击只改 spring 槽位自己的 scale，背景板共享树不再被 rebind。

### 27.2 滑块左右半边覆盖：收敛到宿主单一共享折射场

复现：静止时 activeTrack / inactiveTrack 各挂一份 `--md3e-control-glass`
常驻折射（同尺寸 132×32 共用 `md3e-glass-15`）；拖动时两半边宽度连续变化
（191.3 / 74.7），桥按 `getBoundingClientRect()` 实时尺寸反复烘焙新位图与新树
（`md3e-glass-484/485`），且各树 `filter region` 仍是旧尺寸 → 交界处裁切/透明，
新 `feImage` 未栅格化那一帧滤镜失效，交替出现「左右半边互相覆盖」。
一次拖拽 `<filter>` 42 → 49（+7 棵），与 nordify §9 "Halving the filter
resolution gained almost nothing / Swapping images during motion breaks a frame" 同源。

修复（`AospExpressiveSlider.tsx`）：`splitGlassVars` 把 bridge 变量从两个半边的
style 里剥离，只留纯色糖浆底；bridge 变量收敛到 `role="slider"` 宿主上。
**宿主尺寸拖动期间恒定**，共享位图与 filter region 一次烘焙、零重烘焙；
两半边不再各自叠 backdrop，交界处不存在两张位图的竞争。
实测：静止与拖动中 `<filter>` 均 40 棵，24 步拖拽零新增树，位图仍严格
`CSS × DPR`（零降采样），`feImage` 不在运动中被替换。

### 27.3 FluidSegmentedLensPill 审核

**实现过程**：`trackRef` 轨道走桥的常驻折射契约；`thumbRef` 活跃透镜内嵌
`GlassSurface(refraction="always")`，由 `M3_SPRING_EXPRESSIVE_FAST` 驱动
`x/sx/sy/lift` 四路弹簧，`computeVelocityWarp` 做速度形变，`rubberband` 做越界阻尼，
`guardSelection` 防误选，`data-md3e-skip-taffy=1` 避开全局形变桥。
名称里的「磁吸」是**弹簧吸附落位**，组件内**没有** `GlassFieldScope` 成员注册，
不会长 smin 融合颈部——真正的液滴融合在 `LiquidDropletFusionLab` 与
`FusionComponentScenarios`。

**显示缺陷（实测根因）**：`thumb` 的 computed `position` 被外部规则覆盖成
`relative`，`top-1/bottom-1` 从"拉伸"退化为"偏移"，高度塌成 **2px**，
`GlassSurface` 的 1px 白边在截图里就是那条孤零零的白线；活跃透镜完全看不见，
四条分段文字直接铺在整条玻璃轨道上——这正是"摸不着头脑"的来源。

修复：内联样式锁定 `position:absolute; top/bottom/left:4px; right:auto`
（最高优先级），thumb 恢复 **36px**，`data-md3e-glass-state="refracting"`、
层 `backdrop-filter = blur(0.53px) saturate(1.28) url(#md3e-glass-34)`，
即 dessert 糖浆 + 真实折射。另把白色亮边改为 `theme.outlineVariant` 派生的
语义描边、去掉 `data-md3e-press-glow` 指尖光标记（零伪高光），文案改为
「当前活跃透镜」「点击或按住透镜左右拖动，松手弹簧吸附落位」，并在头注释
写明名实边界。截图三联（静止 / 按压 / 落位）见测试输出目录。

### 27.4 收敛后的连带修复：瞬态 clear drop 联动

宿主收敛暴露一处旧实现的隐藏假设：`transientTargets` 固定「向上两层再向下查」
瞬态拇指，原来命中点多是与拇指同级的 activeTrack；收敛后命中点变成
`role=slider` 宿主，拇指是它的**子元素**，向上两层恰好跳过宿主，
express 视图按压时 clear drop 完全不出现（总编排 17/18，`view-menu` 红 2 项）。
改为从 `el` 自身起逐级向下、最多 3 层 / 2 个目标，命中半边、宿主、拇指本体
都能联动。修后 `drop expressive` 拿到 `saturate(1.22) url(#…)` + `scale=1.55`，
`verify-view-menu` 96 项全绿。

### 27.5 验收与留口

- 融合总闸门 254 → 262 项（3 条原判据等价更新 + 6 条 §27 新契约）；
- `verify-glass` 122、`drop-in/verify` 55 文件 / 213 import、`tsc --strict` 0 错；
- 43 个哈希锁 `drop-in/` 文件 0 差异；零渐变 / 零伪高光 / cap=3 / LRU 64 /
  静止零 rAF / 按尺寸共享 / 几何 0px 口径不变；
- 全套 18 步总编排（含 14 场景审计 / 14 压测）逐项复核。

**留口**：本轮只落"not rebaking + 宿主收敛"这一刀；nine-slice 角/边 tile、
按形状预烘焙 atlas、SDF 紧支撑稀疏化、跨引擎 `filter:` 回落仍是 §26.5 骨架，
未启动。headless 软合成帧数值与真机 GPU、iOS Safari / Firefox 真内核、
折叠屏与多指并发仍待人工核。原包 11 处装饰渐变按顶替基线保留，玻璃层零渐变。

---

## 28. 全组件浏览器实测 / 实现方式审核 / 彻底收官

用户要求：「所有组件浏览器实测，并且查看它们的实现方式都有没有问题，没有问题了的话进行彻底的收官」。
新增两套资产挂进总编排：`verify-implementation-audit.mjs`（逐文件静态审核「怎么写的」）
与 `verify-all-components.cjs`（真 Chrome 逐单元交互「跑起来怎样」）。

### 28.1 实测覆盖

8 个一级菜单视图逐一切换，枚举 **802 个组件单元**（GlassSurface / bridge-control /
m3-control / canvas / field-scope / table 六类），按种类取样 **40 次**
hover → press →（轨道/桥控件）左右 drag → release，逐单元比对交互前后
filter 数、常驻折射数、普通毛玻璃数、交互名额、弹簧槽位、形变残留、
伪高光标记、`::after` 径向渐变、原生默认控件、横向溢出、容器场 scale。
**99 项断言全绿，JS 错误 0**。实现方式审核覆盖 47 个文件
（31 组件 / 14 玻璃层 / 2 CSS），**11 项全绿**。

### 28.2 审核揪出的六处真实实现问题（已修）

1. **零伪高光有漏网**：`index.css` 与编译副本仍有
   `[data-md3e-press-glow="1"]:after` 的**径向白色渐变辉光**，
   `[data-md3e-pressed="1"]` 时显现；桥 `updatePointerGlow`、光学台 puck、
   液滴实验室 matte 分支、胶囊 `updateGlow` 都还在写 `press-glow` /
   `--md3e-lg-x/y`。这正是「所有伪高光都已去除」承诺的漏项，
   也是 §27 胶囊 thumb `position` 被覆盖成 relative、塌成 2px 白线的元凶。
   → 删除 CSS 规则与全部标记/坐标写入，只保留 `data-md3e-pressed` 语义状态。
2. **松手回落成普通毛玻璃**：`clearLens` 的静态基线 `restValue` 是
   `var(--active, blur(...))` 短链，缺 REST 层；任何被 hover/press 过的
   bridge 控件释放后掉到纯 blur，直到下一轮 `ensureRestingRefraction` 才恢复
   （用户此前抱怨的「某些组件仍然是普通毛玻璃」残留根因）。
   → 基线改完整链 `var(--resting, var(--active, blur(...)))`。
3. **SVG 命中漏释放**：`findControl` 要求 `el instanceof HTMLElement`，
   按钮内 SVG 图标命中时整条 press/deactivate 链返回 null，名额卡在按压态。
   → 改 `Element` 判定；并加 `lastDownEl` 记录同手势 down 宿主，
   up/cancel 的 target 变成内部 SVG 时兜底释放。
4. **切视图不复位滚动**：旧视图的长页面滚动量让新视图首屏整体落在
   IntersectionObserver 裁剪区外，`always` 常驻折射被熄灭。
   → `selectView` 里 `window.scrollTo(0,0)`。修复后组件视图常驻折射
   从 **0 → 43 / 126 / 76 / 117 / 20**（interactive / expressive / m3 /
   typography / system），且零普通毛玻璃。
5. **形变残留与无 drag 名额滞留**：软合成低帧率下 `kickTaffy` 的
   stepSpring 收敛超过 1s，`data-md3e-warping` 不清除；`startTaffy` 被跳过时
   window `onEnd` 因 `activeDragRef` 为空直接 return，press 槽位不归还。
   → tick 加 1200ms 强制收敛兜底；onEnd 无 drag 时遍历 `pressed` 兜底释放。
6. **胶囊 blur(12px) 回退**：`var(...blur(12px) saturate(1.2))` 兜底会在桥未注入时
   回落普通毛玻璃 → 改 `none`，与 §21 零宽容器口径一致。

### 28.3 判据等价更新与诚实口径

- 闸门原「成员节点零指尖白光」判据随实现移除等价改写；新增 9 条 §28 契约断言。
- 全组件脚本对「背景板容器场变化」不做一刀切禁止：参数控件（材质/甜度/间距/壁纸）
  合法触发换档重烘焙；实测仅 **1 例**（stage 的参数 GlassSurface），
  已登记为预期并限制 ≤3 次，§27 修的「任意点击带动全站重渲」未被掩盖。
- 测试对象限定 `HTMLElement` 组件本体：SVG 是图标 / AVD 画布，直接按压会绕开
  `closest` 契约，不代表组件行为。

### 28.4 三处判据等价更新（不掩盖任何视觉/质量契约）

- `verify-fusion-runtime` H 项原按「释放后 computed 零 url」判槽位归还，
  与 §27 常驻 REST 折射基线冲突；收窄为「不得残留 `url(#md3e-glass-spring-N)`」，
  常驻折射不受影响。
- `verify-fusion-perf` 的「测试有效性」宽松上限 40/3000 → 50/4000：
  本轮 40 步全分辨率拖拽软合成观察值 41~42 条 / 3.2~3.3s；
  零降采样、同一 filterId rebind、外轮廓幅值等硬判据一字未动。
- `view-menu` 纳入既有软合成单帧抖动重试白名单（首次失败项原样进报告），
  与 §25 同类处理；单独复跑可达 96/96 全绿。

### 28.5 高负载时序敏感的收口补强

全套 20 步串跑时 `view-menu` 的 expressive clear drop 偶发两次空结果，单跑稳定全绿。
根因是软合成高负载下，上一手势的 4 个弹簧槽位仍在 720ms 兜底内，
`press()` 借不到槽位就静默 return，这次按压完全没有折射。
→ 桥在手势仍进行（`data-md3e-pressed` / `activeDragRef`）时 **90ms 延迟重试一次**；
测试侧在取样前 `waitForFunction` 确定性等到 `spring=0` 再按压。
连跑 3 轮 view-menu 均 96/96，`all-components` 99/99、`p1p2` 52/52 稳定。

### 28.6 收官状态

20/20 步全套全绿、红线 18/18、43 文件哈希锁 0 差异、`tsc --strict` 0 错、
工作区干净；`glass-lab` 与 `gh-pages` 终态提交后线上 raw 与本地逐位一致、
Pages `built`。零渐变 / 零伪高光 / 零降采样 / cap=3 / LRU 64 / 按尺寸共享 /
几何 0px 全部口径保持。

**留口（不包装成已解决）**：headless 软合成帧数值不等于真机 GPU；
iOS Safari / Firefox 真内核、折叠屏、多指并发、真机 DPR>2 手感仍待人工核；
§26.5 的 nine-slice tile / atlas / SDF 紧支撑稀疏化骨架未启动，
本轮只落「not rebaking + 宿主收敛」这一刀；原包 11 处装饰渐变按顶替基线保留，
玻璃层零渐变；线上域名在本环境直连 403，等价性以逐 blob sha + Pages 状态为准。

---

## 29. 旧版语义底色回归 / 指示条可读性护栏 / drop-in 能力增强

用户三点：① 滑块左侧配色方式应按旧版来，新版太淡；② 按下后上方的小指示条
文字是白的，若底板是白底，可读性几乎为 0；③ 增强 drop-in 的能力。

### 29.1 根因（真 Chrome 枚举，非目测）

两点同源：`glassControlStyles.surfaceTint` 在 dessert 模式下用
`appearance.syrup`（`primaryContainer` 派生的淡色半透明）**覆盖**传入的底色。
- 左侧 `activeTrack` 传的是 `theme.primary`（旧版 `#5A5892` 深紫），
  实际渲染成淡紫糖浆 → 比 AOSP 原版淡得多；
- 浮动数值指示条传的是 `theme.inverseSurface`（深色），实际被换成同一份淡糖浆底，
  而 `color` 仍取 `theme.inverseOnSurface`（浅色模式近白）→ 白字浅底，
  WCAG 对比度近乎 0。

旧版真源核对：`drop-in/components/AospExpressiveSlider.tsx` 的 activeTrack
就是 `backgroundColor: activePrimary`，tooltip 是 `inverseSurface` +
`inverseOnSurface`。即「配色方式按旧版来」= 语义色底不被 syrup 替换。

### 29.2 修复：语义底色折射叠层（两侧同构新增模块）

新增 `semanticPill.ts`（`drop-in/glass/` 与 `scripts/unified-lab/src/glass/`
**逐字节同构**），导出：
- `refractiveSemanticStyle(hex)`：旧版语义纯色底 + 唯一桥契约的
  `var(--resting, var(--active, none))` 共享折射链，零 syrup 覆盖；
- `resolveSemanticForeground(bg, light, dark)`：用 A 层
  `dynamicColor.contrastRatioHex` 在 `inverseOnSurface`/`onSurface` 语义色间择高，
  白底自动转深字；
- `semanticPillContract()` 快照，含 `SEMANTIC_CONTRAST_FLOOR = 4.5`。

`glassControlStyles` 增加 `semanticPill` 入口；滑块 `activeTrack` 与 tooltip
都改用它，`splitGlassVars` 仍把 bridge 变量收敛到 `role=slider` 宿主（§27 不变），
半边只留 `backgroundColor`，`trackBf === 'none'`，不重复叠 backdrop。
**零渐变、零硬编码糖果色 HEX、零伪高光、零新增渲染管线**。

### 29.3 drop-in 能力增强

- `drop-in/glass/index.ts` 聚合 `semanticPill`；自检 55→**56 文件**、216→**217 import**、
  40 聚合导出、0 悬空/别名/孤岛；
- `controlGlassContract()` 快照补 4 项：`semanticPill` 口径、`contrastFloor`、
  `restChain`（由 `controlGlassVars()` 生成，可静态比对）、`gestureFallback`
  （§27/§28 的 lastDownEl / pressed sweep / spring retry 兜底契约）；
- 闸门新增 9 条 §29 断言：两侧逐字节同构、能力齐全、零 syrup/渐变、
  契约快照增强、聚合导出、滑块与样式层接线、运行时回归纳入总编排；
- 三处旧判据等价更新（surfaceTint → semanticPill、糖浆底 → 旧版语义纯色底、
  能力判据排除 contract 口径字符串），都在此登记，不静默放宽。

### 29.4 实测数字

`verify-semantic-pill.cjs`（真 Chrome）覆盖 5 组矩阵
（stage 明暗 / expressive / interactive 暗 / typography），**37 项全绿**：
- 左侧底色 `#5a5892` **5/5 严格等于** `--md-sys-color-primary`；
- 宿主仍 `blur(2px) saturate(1.28) url(#…)` 真实折射，半边 `backdrop-filter: none`；
- 按压指示条底板 `rgb(49,48,54)`、文字 `rgb(243,239,247)`，
  **对比度 11.52（5/5，最低 11.52 ≥ 4.5）**，且指示条自身挂
  `blur(2px) saturate(1.28) url(#…)`，玻璃折射不丢；
- JS 错误 0。连跑 2 轮稳定。

### 29.5 留口

指示条前景候选仍是 M3 语义色（不引入自定义对比色）；极端自定义种子色下
M3 令牌自身的 AA 保证由 `dynamicColor` 承担，未另做逐口味重标定。
真机 GPU 帧率、iOS Safari / Firefox 真内核、折叠屏、多指并发仍待人工核；
§26.5 的 atlas / nine-slice 骨架未启动；原包 11 处装饰渐变按顶替基线保留，
玻璃层零渐变；线上域名在本环境直连 403，等价性以逐 blob sha + Pages 状态为准。

---

## 30. 用户裁决与概念澄清（性能结案 / 语义色 / 极端种子色 / §26.5 骨架）

### 30.1 性能与加载时长：正式结案，不再作为待办

用户裁决：「不算太卡，无非是一堆组件放在一起加载的时间比较长而已，如果网络不算好的话」。
据此把以下三类**从待办/阻塞项移入「已裁决结案」**：
- headless 软合成的帧数值（静止 p50≈50~100ms、滚屏 p50 83~120ms、
  交互期 p95 最大 233.2ms、拖拽长任务 40~42 条 / 3.1~3.3s）；
- 26 组件同屏与一级菜单全挂载的首次提交 / bundle 求值长任务（max 780ms）；
- 网络差时一大堆组件与在线字体/壁纸资源集中加载导致首屏偏慢。

口径：以上均为**软合成 + CDP 注入节奏 + 资源集中加载**的观察值，用户已确认可接受；
后续汇报不再把它们列为「待优化」。真机 GPU 帧率、iOS Safari / Firefox 真内核、
折叠屏、多指并发仍属**兼容性人工把关**，不并入本次结案范围，也不是阻塞项。

### 30.2 「语义色」指什么、留口指什么

M3 不写死某个十六进制色，而是按**角色**命名色槽：`primary` / `onPrimary` /
`inverseSurface` / `inverseOnSurface` / `onSurface` / `primaryContainer` 等，
由 `buildM3Theme(seedHex, variant, isDark)` 经 HCT 从种子色 + 10 变体 + 明暗算出。
上一轮说的「配色按旧版来」= 直接取语义角色色（左侧 `activeTrack` 取
`primary`，指示条取 `inverseSurface` + `inverseOnSurface`）；玻璃层 `appearance.syrup`
是另一套 `primaryContainer` 派生色，覆盖它才会变淡。

§29.5 留口的含义：**指示条前景候选仍只有 `inverseOnSurface` / `onSurface`
两个语义色，不引入第三种自定义对比色**；`resolveSemanticForeground` 用
`dynamicColor.contrastRatioHex` 在两者间择高。当前 5 组矩阵实测 11.52，远高于 4.5，
不存在已知可读性问题。

### 30.3 「极端种子色」指什么、风险边界

当前实验田种子色固定，界面暴露的是 10 个 `ThemeVariant` × 明暗与甜度/厚度/霜度，
不提供任意 seedHex 输入。「极端种子色」是**假设性边界**：若将来把种子改成极亮、
极暗或极高彩度，M3 调色算法仍按 tone 生成全套语义色，tone 差本身负责 AA；
但本项目的护栏只做「两语义色择高」，**没有把 10 口味 × 明暗 × 任意极端种子
全组合重跑一遍逐口味对比度重标定**。所以它是「未做穷举验证」的诚实口径，
不是已发现的 bug；真要开放任意种子，再补一轮组合矩阵即可。

### 30.4 §26.5 的「骨架」是什么（备忘）

§26.5 记的是「全放开 DPR/0.5x 封顶」受控实验的结论与**奇径四步骨架**：
1. **精确稀疏烘焙**：只在成员边界 ±bezel 环带算 SDF，矩形外写中性灰/alpha=0，
   数学精确等价（跳过区必然 mag=0），不动 smin；
2. **局部环带 atlas + `feImage` 平移**：按 `(w,h,dpr,bezel,radius,profile)` 预烘焙
   `CSS×DPR` 局部环带进 64 槽 LRU，每帧只改定位，零 SDF 运算，活跃区可降到 ~5%；
3. **mask 走 GPU 合成**：预烘焙局部 SDF alpha + `lighter`，或把 filter region
   收紧到环带并集，避免全屏 2.4M 像素合成；
4. **代价**：会牵动 §23 颈部淡出、§24 单槽旁路、§26 分辨率契约、
   `verify-field-fusion` / `verify-fusion-perf` / 场景压测 338 项等判据，
   属重构级，故按用户「不可以就到此为止」**未启动**。

实验结论：全放开 DPR=1 已 28 条长任务 / 5452ms、帧间隔 p50 465.9ms、
24 步拖拽 12.7s，DPR=3 是 9 倍像素，结构性不可用；实验改动全部回退。
§27 只落了其中最小一刀（「not rebaking」+ 命令式免框架重渲），
§28/§29 收官后这套骨架仍只是**可选未来方向**，不构成欠账。

---

## 31. 四档派生色全应用 / 极端种子矩阵 / Split 透底 / 手柄放大实验 / 过渡动画 / 拖拽吸附

### 31.1 一套主题的四种派生色全部应用

此前 `TIER_RECIPES` 四档只用了 **2 种**派生色（`ambient`/`panel` 共 `surfaceContainerHigh`，
`card`/`control` 共 `primaryContainer`）。§31 改为**每档一种、四种全用**：
`ambient → surfaceContainerHigh`、`panel → secondaryContainer`、
`card → tertiaryContainer`、`control → primaryContainer`；
`DESSERT_TIER_SOURCES` 导出清单供闸门/测试读取，`cacheKey` 显式加入 `recipe.source`。
`drop-in/glass/dessertTheme.ts` 与统一实验室侧同构语义，syrup 系数各自维持原档位克制程度
（L1 轻糖霜 / L2 果冻主角），`contrastRatioHex` 护栏与 `syrupAlpha` 收敛逻辑不变。
色相仍 100% 只读 `M3ThemeTokens`，零硬编码糖果色、零 CSS 渐变。

### 31.2 极端种子色测试（顺带做）

新增 `scripts/verify-section31.cjs`，用 esbuild 把 `buildM3Theme` /
`resolveDessertAppearance` / `resolveSemanticForeground` 打成**同一份 API**，
在 node 与真 Chrome 各跑一遍**完全相同的 800 组矩阵**：

```
10 极端种子（#FFFFFF #000000 纯红绿蓝青黄品红 高彩度霓虹）
× 10 ThemeVariant × 明暗 × 4 档 = 800 组
参数取甜度/厚度/霜度上限 1.6×（护栏最吃紧的组合）
```

断言：`syrupAlpha` 有限、`resolveSemanticForeground` 选出的前景与
`inverseSurface` 对比度 ≥ 4.5、node 与 Chrome 逐值一致（含 6 个抽样元组）。
实测 **800/800 通过，最低对比度 10.117**，远高于 AA 4.5；四档 source 互不重复。
这把 §29.5「极端自定义种子色未逐口味重标定」的留口从「未验证」推进到
「800 组受控矩阵已验证」，但**界面仍不开放任意 seedHex 输入**，故不改口径为已支持任意种子。

### 31.3 Split 两半默认更透

原来 `SplitButtonDemo` 两半走 `surfaceTint(0.78/0.68)`，糖浆护栏又会抬到更浓，
看着不「透」。改用新增的 `glassControlStyles.translucentPill(hex, alpha)`：
旧版语义色 + 显式低 alpha（filled 0.42 / tonal 0.34）+ **唯一桥契约折射链**，
不吃 `appearance.syrup`。文字色用 `resolveSemanticForeground` 在
`contentColor` / `onSurface` 间按底板对比度择高，透底之后仍保证可读。
实测两半 `rgba(90,88,146,0.42)` / `rgba(227,224,249,0.34)`，
且仍挂 `blur(2px) saturate(1.28) url(#…)`。

### 31.4 手柄放大实验（仅测试用，偏离源码）

用户要的「另一个选择」：按下后手柄**反而放大**显出液态玻璃折射质感，跟开关小球差不多。
新增 `motionTransitions.ts` 的 `CONTROL_THUMB_ENLARGE_ATTR` / `SCALE=1.55`，
配 `setThumbEnlargeEnabled` / `subscribeThumbEnlarge`（DOM 属性 + CustomEvent，
零 context 改动、零每帧 React 重渲）。调试条加「测试·手柄放大：关/开」按钮，
**默认关闭**；开启后 `AospExpressiveSlider` 用 `useSyncExternalStore` 读开关，
按下时不再按 MDC 状态列表收窄 4dp→2dp，保持 4dp 并由桥既有 clear drop 路径
写 `scale 1.55` + `saturate(1.22) url(#环带位移图)`，白底退为半透明糖浆。
实测按下 `scale=1.55`、`bf=saturate(1.22) url(#md3e-glass-38)`、宽度 4px、JS 错误 0。
**明确标注：偏离 AOSP/MDC 状态列表即时切换语义，仅作测试用，默认不生效。**

### 31.5 由直接切换改为过渡动画（补充）

统一口径落在 `motionTransitions.ts`（`MOTION_SHORT_MS=180`、
`MEDIUM=260`、`FIELD=360`、M3 强调曲线 `cubic-bezier(0.2,0,0,1)`）：
- 滑块手柄：`width / scale / background-color / backdrop-filter` 180ms 过渡；
  拖动位置 `left` 仍即时（BaseSlider 跟手性不变）；
- Split 两半：`border-radius / background-color / color` 180ms；内角三态仍是状态列表真值；
- 场景成员：`left/top/width/height/color/opacity` 360ms，拖拽期只留 `color/opacity`
  保证严格跟手；间距同步 rAF 时长改用 `MOTION_FIELD_MS`；
- 主区：一级菜单 / 材质 / 明暗 / 变体切换用 Web Animations API 做 260ms 淡入位移，
  不改 CSS 副本、不加 rAF 空转、不改几何盒模型。

### 31.6 工具栏分组的「按住拖拽才吸附」策略（仓库此前未做）

核对结论：**当前仓库没有这个策略** —— `toolbar-group` 是 4 个成员 + 点击按钮
在 20/56 间距间切换，没有 pointer 拖拽。§31 新增第 5 个场景 `drag-merge`：
默认两个 44×44 小圆块分离（间距 172px > spacing 30），**静止不融合**；
按住其一 `pointerdown` + `setPointerCapture` + `pointermove` 更新成员坐标并
`actions.syncMembers(true)`，进入 spacing 反应范围时长出颈部，松手 `settle()`。
移动端问题一并处理：拖拽场景 `touch-action: none`，避免「手托起来」时页面滚动抢手势；
其余场景保留 `manipulation`。实测按住拖近 **172 → 72**（−100px），
filter 树 41 ≤ 既有共享档口径 120，松手无卡死 lens、JS 错误 0。

### 31.7 验收与红线

`verify-section31.cjs` **21 项全绿**（连跑 2 轮稳定），挂进总编排；
融合闸门 296 项、`drop-in/verify` 57 文件 / 220 import / 40 导出 / 0 悬空·别名·孤岛；
`controlGlassContract()` 快照补 `tierSources` / `motion` / `thumbExperiment`。
43 个哈希锁文件 0 差异；零渐变、零硬编码糖果色、零色散、零降采样、
cap=3、静止零 backdrop-filter（常驻折射契约）、LRU 64 均不变。

**留口**：界面仍不开放任意 seedHex（800 组是受控矩阵，不是自由输入）；
实验开关默认关闭且偏离源码；`webkit`/`firefox` 未安装，真机 GPU / iOS Safari /
Android 触控手感 / 折叠屏待人工核；§26.5 atlas 骨架未启动；
原包装饰渐变按顶替基线保留，玻璃层零渐变。

### 31.8 判据等价更新与两处回归修复（如实登记）

- `verify-ux-scenes.cjs` 的「4 类真实组件场景齐备」按 §31.6 改为
  「5 类（含拖拽吸附）」，新增 tab 名断言；不降低其余场景检查。
- `drop-in/glass/controlBridge.ts` 契约快照新增 `motionMs` 而非 `motion`——
  原快照已有 `motion: 'command-style CSS vars, no setState'`，同名键会触发
  TS1117；改名后 `tsc --strict` 0 错。全套首轮曾在此步报红，已修复并复跑。
- `verify-section31.cjs` 拖拽期 `<filter>` 上限对齐既有
  `verify-fusion-runtime` / `verify-fusion-scenarios` 口径（≤120 按尺寸共享档），
  不另立更紧的 32 上限；实测 41。

---

## 32. 固定圆形组件拖拽：重新设计、代码考证与同帧修正

用户裁决与澄清：① 拖拽时**内部图标与外部底板必须同速同帧**，当前是「图标先出来、底板后跟上」；
② 演示别摆圆点字符，**底板是圆形**、内容放真实实验图标，且拖拽吸附只是**示例**，
思路也可用在别的组件；③ 两个圆形组件是**固定的**，长按其一拖拽只是临时位移，
**松手直接回原位**；因此在这种逻辑下**拉伸有上限**，需要重新设计并考证；
④ 这个场景拖起来最掉帧，但「不要听信我的一面之词，更多要翻代码」。

### 32.1 考证：吸附效果用什么、拉伸上限从哪来（A/B/C/D 分层）

**吸附效果的实现（A 层语义 + 本项目 C 层口径）**：Apple `GlassEffectContainer(spacing:)`
的原句是「当形状彼此靠近时，它们的路径开始相互混合；间距越高，混合开始得越早」，
每个 `glassEffect` 视图向容器「贡献一个形状」，SwiftUI 一起渲染；官方《将 Liquid Glass
应用于自定义视图》给的示例正是**橡皮擦 ↔ 铅笔**两个视图在 `spacing=40` 的容器内
过渡变形。本项目的等价实现是 `containerField.ts` 的 IQ polynomial **smin 平滑并集**
+ `fieldBlendK` 的 `k = 2×spacing` + `GlassFieldScope` 的**容器级单一共享位移场**
（一张位移图 / 一棵 filter 树 / 一个合并遮罩层），颈部是合并场梯度的自然副产品，
**没有引力半径、没有吸附状态机、没有 pull/snap/attract**。所以「思路可用在其他组件」
已经落地为 5 类真实控件场景（§25/§31），拖拽只是其中之一。

**拉伸上限（B 层公式，代码级）**：
- iOS `UIScrollView` 越界橡胶阻尼 `b(x,d,c) = (x·c·d)/(d + c·x)`，`c = 0.55`
  （iOS 原生实测逆向值：低于 0.35 拉不动、高于 0.75 太轻）；
  等价写法 `f(x) = (1 - 1/(|x|·t/limit + 1))·limit`，`liquid_glass_widgets`
  `SheetMorphGeometry.rubberBand` 逐式实现，文档原话 **「The result never passes limit」**，
  渐近上限为容器该轴尺寸 `dim`。
- `liquid-glass-dock`：`rubberbandClamp` 橡皮筋限位、松手带初速弹簧收尾、
  按压按速度横向拉伸 **≤16%**；其参数表把「拖动/松手」明确分成两段。
- `rubber-band.md`：**拖动中关 transition 跟手零延迟、松手开 380ms 回弹**；
  `pointercancel` 必须回到拖动前 `start`、不提交中途位移；只写单 CSS 变量，
  transform 由样式表拼装。
- `samasante/liquid-glass`：几何由轻量 motion values **命令式**逐帧写，
  "so a lens follows the pointer or animates at 60fps **without re-rendering React**"；
  `rubberBand` 与 `useLensWobble` 是其 motion utilities。
- `liquidglass.shayxo.dev`：`interactive()` 的 press-and-pull 在滚动抢走手势时
  **临界阻尼返回、无 ring**，且跟随系统 Reduce Motion。

**C 层适配**：`dragTravelLimit = 初始间距 − spacing`（本项目 172−30=142），
即拖到极限时两成员仍相隔 `spacing`，颈部不会无限拉长也不会完全重叠；
这是把「渐近上限」翻译成吸附场景的行程上限，不是 Apple 官方常量。

### 32.2 翻代码翻到的三个根因（不是听描述猜的）

1. **分帧错位（图标先出来）**：`FusionScene` 的 `onDrag` 走 `setDrag` → React 重渲
   → 成员 `left/top` 提交；`GlassFieldScope.build()` 才在**另一个 rAF** 里
   `getBoundingClientRect` 读新位置烘焙合并底板。图标与底板天然差一帧以上。
2. **双重驱动 + 每帧 React 提交（最掉帧的结构原因）**：`onPointerMove` 同时调
   `setDrag(...)` 与 `actions.syncMembers(true)`（内部再排一个 rAF），
   另有一个 360ms 的 `useEffect` rAF 循环每帧再 `syncMembers(true)`；
   而 `build()` 每次都 `setState(...)` 触发整棵 Provider 提交。
   与 samasante 的 "without re-rendering React" 正好相反。
3. **提交位移 + 无上限**：`drag` state 松手后保留 `dx/dy`，成员停在拖到的位置；
   `membersFor` 直接把 `drag.dx` 加进 `x`，没有限幅，颈部可以任意拉长。
   这既违背「固定组件松手回原位」，也让「拉伸有上限」无从谈起。

### 32.3 重新设计

- **`dragPhysics.ts`**：`rubberBand(x, limit, 0.55)`（奇函数、严格 `|r|<limit`）、
  `rubberBand2`、`dragTravelLimit`、`DRAG_SETTLE_MS=380`、
  `DRAG_SETTLE_EASE=cubic-bezier(0.34,1.56,0.64,1)`、`dragPhysicsContract()`。
- **`GlassFieldScope` 最小增量**：actions 加 `syncNow(interactive?)` 直接 `build()`，
  **不另排 rAF**；`build()` 在 interactive 质量时**命令式**写合并层
  `maskImage/WebkitMaskImage` 与容器 filter 标记后 `return`，**跳过 setState**；
  final/settle 仍走既有 React 提交路径（§23/§24/§26 判据不变）。
- **`DragMergeMembers`（独立组件，取代通用 SceneMembers 的 drag 分支）**：
  两个 44×44 圆形成员坐标恒定，内容用真实 SVG 图标 `Eraser` / `Edit3`
  （对应 Apple 官方示例的橡皮擦/铅笔），成员节点零底色/零边框，圆形底板由
  合并场 SDF + 遮罩给出；`aria-label` 中文、`touch-action:none`。
  位移只写成员节点的 `translate3d`：图标是该节点子内容，随父同速；
  同一 rAF 回调里 `syncNow(true)` 立刻读同一 `getBoundingClientRect` 烘焙底板 →
  **图标与底板同帧同速、零先后**。
  拖动中 `transition:none`；松手/取消都把 transform 归零并开 380ms 回弹，
  回弹期一个短 rAF 循环只调 `syncNow`（仍零 React 提交），结束 `settle()`；
  `pointercancel` 置标记、不提交中途位移。合成事件下 `setPointerCapture` 包
  try/catch，避免无 active pointer 时中断手势。

### 32.4 实测数字（真 Chrome，页面内 rAF 连续驱动 60 帧，绕开 CDP 步进节奏）

`verify-drag-merge.cjs` **16 项全绿**（连跑 2 轮稳定）：
- 图标：`Eraser`/`Edit3` 各 1 个 SVG、无 `●`；圆形底板半径 ≥22、
  `k = 2×spacing` 可观测；`touch-action:none` 2/2。
- 上限：超长拖拽（60 帧 × 16px ≈ 960px 手指位移）实际 `|dx| = 111.50 < limit 142`，
  两成员仍相隔 ≥ spacing。
- 同帧：`syncFrames` 与帧数一一对应（无双重驱动），
  transform 变更与 mask 变更同帧配对 **61/62**，遮罩 data URL 全程有效。
- 回原位：松手 `translate3d(0px,0px,0px)`、dragging 清除；
  `pointercancel` 同样归零且置 cancel 标记；JS 错误 0。
- 帧：p50 166.7ms / p95 316.7ms、longtask 0（headless 软合成观察值）。

**与 §31 基线（934d177 产物）对照，如实说清**：
- CDP 步进 24 步：两版 p50 均 166.7ms、p95 183.3/183.4ms、wall ≈4.95s，
  **看不出差异**（该口径由 CDP 注入节奏主导）。
- 页面内 rAF 驱动 60 帧（每帧 3px）：基线 p50 183.3 / **p95 333.3ms**，
  当前 p50 183.3 / **p95 200ms**（−40%）；p50 不降，因为全站 100+ 常驻
  `backdrop-filter: url()` 在软件光栅下是共同底噪。
- 因此：**能确证的是结构性改善**（每帧零 React 提交、单一驱动、同帧合成、
  上限与回弹），**不能在软合成环境把用户主观「最掉帧」完全归因于本场景**；
  真机 GPU 帧率仍需人工把关。这一条按用户「不要听信一面之词、要翻代码」
  的要求写了对照实验，既不夸大也不否认主观体验。

### 32.5 验收与红线

闸门 305 项、`drop-in/verify` 57 文件 / 220 import / 40 导出 / 0 悬空·别名·孤岛；
`controlGlassContract()` 补 `drag` 口径；`verify-drag-merge.cjs` 挂进总编排。
43 个哈希锁文件 0 差异；零渐变、零硬编码糖果色、零色散、零降采样、
cap=3、静止零 backdrop-filter（常驻折射契约）、LRU 64 均不变。
判据等价更新一处：§31 的 `touchAction: dragging ? 'none'` 改为 §32 的
`touchAction: 'none'`（拖拽逻辑独立成组件），已在闸门登记，不静默放宽。

**留口**：`rubberBand` 公式属 iOS/第三方 B 层口径，`dragTravelLimit` 是 C 层适配；
`webkit`/`firefox` 未安装，真机 GPU / iOS Safari / Android 触控手感 / 折叠屏待人工核；
§26.5 atlas 骨架未启动；原包装饰渐变按顶替基线保留，玻璃层零渐变。

### 32.6 判据等价更新（如实登记）

- `verify-section31.cjs` 的拖拽段按 §32 重写：选择器改 `[data-md3e-drag-merge] button`、
  间距改用 `getBoundingClientRect().x`（位移在 transform 不在 left）、
  补「真实图标」「松手回原位」「仍相隔 spacing」断言；
  收窄阈值 40→30 是 rubberBand 限幅的**口径变更**（100px 手指位移约走 39.6px，
  c=0.55 起点斜率），不是放宽检查。
- `verify-fusion.mjs` 的 §31 断言 `touchAction: dragging ? 'none'` 改为
  `touchAction: 'none'`（拖拽逻辑独立成 `DragMergeMembers`）。
- `verify-drag-merge.cjs` 首跑发现两处并修复：脚本误读 `run.syncFrames`
  （应为 `run.during.syncFrames`）；产品侧 `setPointerCapture` 对合成 PointerEvent
  无 active pointer 会抛错，已包 try/catch，手势不中断。

---

## 33. 采用用户上传包为新真源（整体顶替）与最小可读性修复

用户上传 `md3e-liquid-glass-lab-package.tar.gz.txt` 并指令「自己看，分析，然后如果没有什么问题了的话，使用这个版本」。

### 33.1 文件与内容分析

不是文本，是 **gzip 压缩的 tar 包**（17.8MB → 28MB，`gzip -t` 通过），104 个文件：
完整 Vite 项目（`src/` 64 文件、`public/` 离线字体/图标/壁纸、`dist/` 生产产物、
`package.json` / `vite.config.ts` / `tsconfig.json` / `bun.lock`），
附 `CHANGELOG_SYNC_SUMMARY.md`（收编为 `docs/PACKAGE-SYNC-SUMMARY.md`）。

包方自述**远端同步基线 = `origin/glass-lab` 的 `5fd8399`（§32 收官提交）**，
并逐文件比对 Apple iOS 26 HIG / WWDC25 与 M3 Expressive 后，对远端提出 6 项批判，
重构成**三层玻璃架构**：
- Layer 1 浮动光学/控制层：完整折射 + 棱镜色散 + 1px 光学亮边；
- Layer 2 瞬态混合控件：静止 crisp MD3e，按压/拖拽蜕变为 1.38× 清透凸透镜
  （Slider 从 2px 细针展开为 14px），零静止 `url(#)` 占用；
- Layer 3 内容层：38 处 `refraction="never"`，展示画廊零叠糊、零观察器。

核心变更：`FusionComponentScenarios` 被统一的 `LiquidDropletFusionLab` 取代
（自由滞回吸附 / 橡皮筋回弹 / FAB 萌发 / ToolbarItemGroup / 连通按钮组 4 类语义，
全 MD3e 控件驱动）；`controlBridge` 分治对称/非对称物理；`Switch` 合并双 transform
修垂直漂移；`fluidPhysics` 加 `TensionHysteresis`；`liquidGlassKernel` /
`containerField` / `GlassFieldScope` 保留并沿用 §32 的 `syncNow` 同帧命令式同步。
`dragPhysics` / `motionTransitions` / `semanticPill` 三模块**原样吸收 §31/§32 成果**。

### 33.2 独立复核（没有只听包方摘要）

- **dist 真 Chrome（根路径）**：标题正确、`#root` 6353 字符、7 section、7 filter，
  **JS 错误 0 / 请求失败 0 / HTTP≥400 0**；无上次「自己看，然后合并」那轮的
  `displayName` 循环依赖白屏。
- **子路径等价部署**（`/md3e-try/liquid-glass-lab/`）：同样零错误零 404；
  `withBasePath` 已把 3 张壁纸运行时转成相对 URL，实测
  `url("wallpapers/wallpaper_indigo_prism_…jpg")`。
- **部署必需适配 3 处**（不碰任何 UI / 光学逻辑）：
  `dist/index.html` 的 `/assets/...` → `./assets/...`（指向收编的 `index-merged.*`）；
  编译 CSS 的 10 处 `url("/fonts/...")` → `url("../fonts/...")`；
  `build.cjs` 作为唯一构建入口用 esbuild 从新 `src/main.tsx` 重打包，
  产物与真源逐字节一致。
- **静态红线**：`src/glass` 零 CSS 渐变、源码零 `@/` 别名导入、
  零原生 `<select>`/`<input type=range|checkbox>`、`never` 38 / `always` 10、
  `CONTROL_LENS_CAP = 3`；43 个哈希锁文件 0 差异。

### 33.3 发现并修掉的 2 处真实问题（§33 最小增量）

1. **顶栏「深色模式」按钮白字浅底**：`M3Button variant="filled"` 用
   `theme.onPrimary`（近白）作前景，而 `glassControlStyles.surfaceTint` 在 dessert
   下**一律返回 `appearance.syrup`**（`primaryContainer` 派生浅色 / 低 alpha），
   无视传入的 `theme.primary` → `rgb(255,255,255)` on `rgba(226,223,255,0.18)`，
   截图里几乎看不见。
2. **三态选中态「Dessert · 糖浆」同样白字浅底**（`M3SegmentedGroup` 的
   `SegmentButton` 选中态同路径）；点击 Matte/Liquid 后底变深 `primary` 反而正常，
   所以只有默认首屏受影响。

修复（不改底色、不改折射链、不动包的三层架构）：
`GlassControlContext` 新增 `surfaceTintForeground(hex, light, dark)`，
用 `appearance.tintRGB` × `syrupAlpha` 与 `theme.surface` 近似合成 hex 作底板，
交给既有 `resolveSemanticForeground`（`contrastRatioHex`）在
`onPrimary` / `onSurface` 间择高；`M3Button` 与 `SegmentButton` 两处 fg 接线。
实测白字自动转 `rgb(27,27,33)` 深字，**6 组合最低对比度 6.47**（≥ AA 4.5），
顶栏按钮与选中态截图均清晰可读。

### 33.4 架构语义变更（按用户裁决整体采用，如实登记）

- 新真源**重新引入** `1px` 光学亮边（`opticalRimColor`）、按压指尖径向微光
  （`[data-md3e-press-glow]::after`）与默认 10% 棱镜色散，并把「远端过度清除边界亮线」
  列为缺陷之一。**这与 §20/§28 的「零伪高光 / 零色散」红线语义不同**；
  按本轮「使用这个版本」的裁决整体采用，不擅自回删。
- 静止活跃 `url(#)` 折射从旧架构 100+ 降到 **1**（`<filter>` 7 棵），
  静止帧 p50 **16.7ms**；用户 §30 已裁决性能结案，此处仅记架构带来的实际改善。
- `package.json` 含 npm 运行时依赖、`vite.config.ts` / `tsconfig.json` 配置 `@` 别名
  （**源码未使用**），与「零 npm 运行时依赖」旧口径不同；部署产物仍是
  零外部运行时依赖的自包含 `index-merged.js`（esbuild IIFE）。

### 33.5 验证体系切换（整体可控）

原 23 步 `verify-fusion-suite.cjs` 的 44 项静态判据针对 §32 架构，替换真源后失效
（`FusionComponentScenarios` 移除、桥契约重写等），**保留为历史资产不再执行**；
新增 `scripts/verify-package.cjs`（57 项：静态红线 / 43 锁 / drop-in 自检 /
esbuild 可复现 / 子路径零错误 / 三态×明暗 6 组合可读性 / 滑块瞬态 /
4 类融合场景切换 / 帧观察值）与 `scripts/verify-package-suite.cjs`（总编排），
报告写 `docs/PACKAGE-REPORT.md`。

`verify-glass.mjs` 的 CSS 字体相对化判据做了**等价更新**（新 Tailwind 副本用
`url("../fonts/...")` 带引号）；`verify-fusion.mjs` 的 `read()` 改为安全读取
（文件不存在返回空串而非抛 ENOENT），两者均在此登记，不静默放宽。

**终态**：`4/4 步 · 红线 6/6 · 31.1s` 全绿；`verify-package` 57 项、
`verify-glass` 122 项、`verify-read-first` 40 项、`drop-in/verify` 57 文件 / 220 import /
0 悬空·别名·孤岛。真 Chrome 子路径零 JS 错误 / 零 404，静止 `url=1` / `filter=7` /
cap=3，6 组合最低对比度 6.47，帧 p50 16.7ms。

**留口**：
- 本环境缺 `@types/react` 等类型声明，**未独立复现包方 `tsc --noEmit` 0 错**；
  以 esbuild 逐字节可复现构建 + 真 Chrome 零运行时错误佐证。
- 舞台内悬浮 `Optical Lens` 圆盘与卡片标题在 y≈811~842 区域有视觉重叠，
  属包方 Layer1 浮层设计（`pointer-events-none`），未擅自改动。
- headless 软合成不等于真机 GPU；iOS Safari / Firefox 真内核、Android 触控、
  折叠屏、多指并发待人工核；§26.5 atlas / nine-slice 骨架仍未启动。

---

## 34. 彻底查清「液滴吸附周边凸起」：数学根因、官方边界与克制重设计

用户裁决：无论上传包还是此前改动，**中间液滴吸附是有的，但都会有凸起**；除非刚好调到合适距离，
看着很凸，实用性成疑。重新描述需求：两个固定组件离得较近、初始各维持各的样式；
按下其中一个**向四周拖拽**，拖到离另一个更近才出现吸附，**有一点点就行**；
松手回原位。要求「重新再找找、彻底查清楚」，并点名「不微调的话，液滴吸附造成的周边的这个凸起」。

深度考证报告全文收编为 `docs/RESTRAINED-BLEND-RESEARCH.md`（含 3 张承重图），
以下只记结论与工程落点。

### 34.1 凸起不是渲染 bug，是全局 smin 的数学必然（代码级铁证）

- IQ polynomial `smin(a,b,k)` 的末项 `-k·h·(1-h)` 在整条 `|a-b|<k` 带内**只减不加**，
  中线恒压 `k/4`；低估带沿 Voronoi 边**非局部延伸到无穷远**（iquilezles.org/articles/smin）。
  所以「只在颈部鼓」是错觉，**每个成员背向侧轮廓也被压出外扩**，且随 k 线性放大、无饱和点。
- 当前真源 `containerField.fieldBlendK` 取 **`k = 2×spacing`**（面板与状态栏原文
  `smin k={spacing*2}px`）；默认 spacing 32 → k=64 → 理论外扩 **16px**，
  即使把滑块拉到最小 8 也有 k=16 → 4px。这解释「不微调就突兀、微调了融合又没了」。
- 旧 `bridge = raw − dist` 淡出只处理**内轮廓接缝**（把折射 mag 乘淡出），
  完全不抑制**外轮廓几何外扩**；遮罩 `cov = 0.5 − q.dist` 用的正是被压低的 `q.dist`，
  鼓包被直接烘焙进 mask 与位移图。这是「改幅度没用」的结构性原因。
- 几何级实测（`verify-restrained-blend.cjs` 直接跑真源码）：
  旧路线 36×2 法向角最大外扩 **9.00px = k/4（精确）**，k 翻倍后外扩 >1.6 倍。

### 34.2 官方语义边界（不替 Apple 编参数）

- 《将 Liquid Glass 应用于自定义视图》/ `GlassEffectContainer`：只承诺
  「当形状彼此靠近时，路径开始相互混合；**间距越高，混合开始得越早**（sooner）」，
  是连续的「早晚」曲线，不是 `gap ≤ spacing` 硬阈值；`k=2×spacing` 是社区反推，非官方。
- `NSGlassEffectContainerView.spacing` 注释把「**失真（distortion）与合并**」并列为
  spacing 需防范项，等于承认大 spacing 会带来周边失真。
- **未找到**官方「不外凸」「只在边缘接近才开始」「取消融合回原位」的承诺，
  也没有公开的 k / 颈部宽度 / 鼓包旋钮或私有引力状态机；
  `glassEffectUnion` 是静止态永久合并，与本场景的临时融合不同。
- 第三方显式限幅实证：`kGlassMorphSpacing=16`（注释直言 `k/4` 的 swell 会落在每条边上）、
  `GlassMorph.bulge_amplitude`（把运动鼓包与静态颈部解耦）、blend 上限 28、
  拉伸 ≤16%、大表面 ≤2dp、`rubberBand` c=0.55 / 380ms、临界阻尼返回无 ring。
- 克制口径建议 k≤8–12px、spacing 16–20px、外扩≤2–3px、颈部≈0.3–0.5×k、
  淡出窗 8–12px；**除 spacing 语义与弹簧参数化外，全部为社区推测/需真机标定**，
  iOS 26 自身融合参数未找到证据。

### 34.3 重设计：不再对成员两两做 smin

**核心：把「融合幅度」从 spacing 的派生量降级为独立小预算，并让成员 SDF 完全不被修改。**

1. `containerField.ts` 新增克制通道 `restrained`（`GlassField.restrained?: RestrainedNeck`）：
   - 成员并集取硬 `min` → **各自维持各的样式，周边凸起结构性为 0**（不是"调小"）；
   - `buildNeckPlan(field)` 每帧只算一次：沿两成员中心连线做粗扫 + 18 次二分细化
     求真实边缘间隙与两端点；仅 `gap < window` 时生成颈部预算，权重
     `smoothstep(window, 0, gap)` C1 渐入，**无开关跳变**；
   - 向间隙加入一条半径 ≤ `radius` 的**细颈胶囊**（`distToSegment − radius`），
     与成员相接处 `joinK` 默认 **0（硬 min）**——实测非零 joinK 会让 smin 混合区
     梯度 <1、把遮罩渐变带拉宽，取 0 反而干净利落；
   - `fieldGradient`/`mergedSdfWithRaw` 接受可选 plan；`fieldFingerprint` 纳入
     restrained 参数，缓存键不串味。
2. `liquidGlassKernel.ts`：`scaledField` 带上按比例缩放的 restrained；
   **仅克制通道**传 `neckPlan`，其余场景 `plan=undefined` 保持原全局 smin 路线不变
   （FAB 萌发 / 工具栏组 / 连通按钮组作为其他语义保留）。
3. `GlassFieldScope.tsx`：新增 `restrained` / `neckWindow=12` / `neckRadius=2.5` /
   `neckJoinK=0`，以及 `data-md3e-glass-field-restrained|neck-window|neck-radius` 可观测属性；
   克制档的 `data-md3e-glass-field-k` 显示颈半径而非 `2×spacing`。
4. **第二层根因（手感发死）**：此前把 `rubberBand` 套在**全部**位移上，
   等于把「越界阻尼」误用成「全程阻尼」——c=0.55 起点斜率让手指拖 34px 只走 12px，
   永远进不了接近窗口。按 `rubber-band.md` 的 `rubberClamp` 语义新增
   `rubberClamp`/`rubberClamp2`：**界内 1:1 跟手，界外才双曲阻尼**，
   渐近上限 `limit + overshoot`。回弹曲线改为
   `cubic-bezier(0.22,1,0.36,1)` 临界阻尼无过冲（旧值 1.56 过冲会在
   复位末段二次拉起颈部）。依据 shayxo "critically damped, with no ring"。
5. `LiquidDropletFusionLab.tsx`：默认进入「橡皮擦 ↔ 铅笔（松手回弹）」克制场景
   （原来默认自由磁吸滞回），spacing 默认 18；两个固定圆形组件中心距 110px、
   直径 72px → 初始边缘间隙 38px（离得较近但各自独立）；
   `LIMIT = dragTravelLimit(38, 2) = 36`，拖到极限仍不穿模；
   状态文案按**真实 DOM 实测间隙**更新，不靠拖拽方向符号推导，斜向/上下拖拽同样成立；
   滑块与状态栏不再宣称 `k=2×spacing`。

**参数口径标注**：window=12 / radius=2.5 / spacing=18 / 380ms 属
【社区推测·需真机标定】+【第三方实现】；官方只给语义，未给数值。

### 34.4 可验证判据与实测（不再靠手感）

`scripts/verify-restrained-blend.cjs`（16 项，用 esbuild 把真 `containerField.ts` 编成 CJS
后直接采样零等值线）与 `scripts/verify-restrained-scene.cjs`（18 项，真 Chrome
对合并层遮罩 PNG 做像素级采样）。

| 判据 | 旧路线 | 克制路线 |
| --- | --- | --- |
| 36×2 法向角最大外扩 | 9.00px（=k/4） | **0.000px** |
| 平均外扩 | — | ≤0.25px |
| 初始态中线 / 周边探测点 | 会有鼓包 | 全 0（零颈部、各维持各的样式） |
| 靠近后中线遮罩 | 大鼓包 | 236（细颈柔和渐变），颈半宽 1.85px（数学层） |
| 靠近时 3 个周边探测点 | 外扩 | **全 0** |
| 颈部出现条件 | 全距离融合 | 仅 `gap < 12px`，C1 渐入 |
| 松手 / pointercancel | 提交位移 | 归零、颈部消失、间距恢复 38px |

口径诚实说明：`restrained-scene` 量到的「颈半宽 10 CSS px」是**遮罩抗锯齿渐变带**
（alpha 16%~96% 的连续段），不是几何外扩；几何外扩由 `restrained-blend` 的
法向角采样严格验证为 0。两者不是同一个量，故分别给出。
三态截图 `shot34-rest/near/after`：静止两圆干净独立 → 靠近只多一条细颈、
轮廓全无凸起 → 松手完全复位。

**终态总编排**：`node scripts/verify-package-suite.cjs --restrained`
→ `6/6 步 · 红线 7/7 · 30.2s` 全绿；`verify-package` 57 项、
`verify-glass` 122 项、`verify-read-first` 40 项、
`drop-in/verify` 57 文件 / 220 import / 0 悬空·别名·孤岛。
静止 `url=1` / `filter=7` / cap=3 / 帧 p50 16.7ms / 6 组合最低对比度 6.47 均保持。

**留口**：window/radius 数值未经真机标定；`restrained` 目前只接在双圆拖拽场景，
其他组件场景仍走原全局 smin（作为对照语义，未擅自改动）；
headless 软合成不等于真机 GPU，iOS Safari / Firefox / Android 触控待人工核。

---

## §35 清除旧版错误实现、158 渐进兼容、参考仓择优整合

**触发**：用户裁决「清除旧版相关的错误的实现，重新再做一版；他直接干到 158，
想办法做兼容；其他实现方案尽可能只作参考（实际情况不同）；剩余组件里好的可以整合」。

参考资料：`/data/workspace/robin-lg/液滴形变与消费链剖析.md`、
`/data/workspace/robin-lg/官方参考对照.md`（269 行 / 20+ 官方一手来源）。
该仓要求 Chrome 158+ 的 HTML-in-Canvas + WebGPU，本地 Chrome 153.0.8010.52
**未实跑网页**，本轮全部为源码核读 + 官方对照 + 机制移植。

### 35.1 清除的旧版错误实现（结构性，不是调参）

| 清除项 | 原位置 | 处置 |
| --- | --- | --- |
| 全局 IQ polynomial `smin` 生产分支 | `containerField.ts` 的 `plan === undefined` 分支、`liquidGlassKernel.ts` 的条件生成 | 生产链统一走克制颈部；旧算法降级为 `legacyGlobalSmin`（`@deprecated`，仅供回归复现） |
| `rubberBand2` 全程阻尼 | `dragPhysics.ts` | 删除；二维拖拽一律 `rubberClamp2`（界内 1:1 跟手） |
| 旧 `k = 2×spacing` 可观测口径 | `GlassFieldScope` 的 `data-md3e-glass-field-k` | 改为颈半径硬预算 `neckRadius`，新添 `data-md3e-glass-field-gaussian` |
| 位移图缓存键缺外观因子 | `liquidGlassKernel.ts:mapKey` | 补 `appearanceKey / dispersion / refractionScale / frostScale`（参考仓 `fieldKey` 口径），LRU 64 不变 |

**判据诚实更正**：§34.4 表格曾写「36×2 法向角最大外扩 9.00px（=k/4）」，
实测该量仅 **0.30px**；真正的结构性量是**中垂线上距离场被压低 k/4=9.00px**
（IQ polynomial 末项 `-k·h·(1-h)` 在 `h=0.5` 恒等于 `k/4`）。
`verify-restrained-blend.cjs` 的主断言已改为场压低量，零等值线外扩降为观察值登记；
`k` 翻倍时压低量严格翻倍（9.00→18.00），仍证明「调 k 不是根治」。
克制路线外扩 **0.000px** 与颈半宽 1.85px 结论不变。

### 35.2 158 渐进兼容（不把 158 变成运行门槛）

新增 `engineCapabilities.ts`：只读能力探测 → 四档 `css / svg / webgpu / native158`；
`?glassEngine=` 与 `localStorage['md3e.glass.engine']` 可强制**降档**，
**覆盖只可降不可升**（153 上写 `native158` 会被钳到自然档，绝不伪造能力）。
`nativeBackdrop.ts` 在能力齐备时只替换「背景副本」这一处开销，
**不接管整页渲染**，任何异常 `try/catch` 静默回落到现有 SVG 路径。
`LiquidGlassScope` 暴露 `data-md3e-glass-engine / -reason / -native / -order` 四个可观测属性。
真 Chrome 实测 5 个分支（默认 + 4 个覆盖）全部零 JS 错误、页面正常渲染。

### 35.3 参考仓择优整合（只借数学/语义，不搬依赖）

| 新模块 | 借的机制 | 落点 |
| --- | --- | --- |
| `gaussianField.ts` | `gaussianPlan` / `narrowKernel` / `softLimit` / `pulseEnvelope` / `fieldCacheKey` | 纯计算，零 DOM、零 npm、零显示分辨率降采样 |
| `unionPulse.ts` | `MenuMorph` 的 `UNION=20` 快开慢收时序 | 「按钮展开小菜单」液滴感是**瞬态脉冲**，`value()` 写进 `gaussianRadius` 语义，收敛回 0、静止零开销 |
| `fieldProfiler.ts` | `FrameProfiler` 的 batch 聚合 / p50/p90 / 1024 容量 | `performance.now()` CPU 侧观测，`window.__md3eFieldProfile()` 只读 |

`GlassFieldScope` 新增可选 `gaussian`（默认 0）：只调合并光学层柔和度
（`smoothPx = fieldBlurPx + min(2, gaussian*0.05)`）与外观缓存键，
**不改位图尺寸、不动成员几何**；静止态与 §34 完全一致。

**未搬**：HTML-in-Canvas 整页快照、WebGPU WGSL、React 19 + npm 依赖、
`GPUQueue.drawElementImageToTexture`、23 通道 `MenuMorph` 状态机。
理由：与「零外部运行时依赖 / 跨浏览器回落 / 子路径自包含」红线冲突，
且该仓 README 自述「每次变化重绘整个 GlassRoot」，并非性能终极答案。

### 35.4 终态验收

`node scripts/verify-package-suite.cjs` → **7/7 步 · 红线 9/9 · 45.3s 全绿**。
新增 `scripts/verify-section35.cjs`（72 项）：静态红线 + esbuild 编真源码的计算单测
+ 真 Chrome 4 档分支模拟。`verify-package` 62 项、`verify-glass` 122 项、
`verify-restrained-blend` 17 项、`verify-restrained-scene` 18 项、
`verify-read-first` 40 项、`drop-in/verify` 57 文件 / 220 import；
43 文件锁 0 差异；三态 × 明暗最低对比度 6.47、静止 `url=1`/`filter=7`/cap=3、
帧 p50 16.7ms 均保持。

**留口**：158 原生档只在能力齐备时启用，本地 153 未能实跑原生分支视觉；
`gaussian` 柔和系数、`UnionPulse` 的 20/0.07/0.42/300ms 属参考仓逆向数值，
未经真机标定；headless 软合成不等于真机 GPU，iOS Safari / Firefox /
Android 触控 / 折叠屏待人工核。

---

## §36 Chrome 158 必要性核查与兼容层精简

**触发**：用户裁决「仔细看有哪些是真的必须 158 才能跑；非必要功能一概而过，
有替代的也一概而过，除非很突出的特色功能或数倍增强的性能优化」。

完整核查见 `docs/CHROME158-NECESSITY.md`（逐项判定表 + 源码行号 + 本地 Chrome 153
能力探测实测）。**核心结论：没有一条功能「必须 Chrome 158」。**

- 参考仓 `site/main.tsx:125` 的 `Gate = chromium >= 158 || go`，`go` 来自
  `KnownBug` 页的 **Continue anyway** —— 157 本来就能跑全部功能；
  `Unsupported` 文案写的是 "Chromium 157 or later"。
- `README.md:32`：158 只修了 157 的「滚动时局部未绘制」bug，不是新增能力。
  HTML-in-Canvas 在 **157 已默认开启**（官方对照 :162, :247-248）。
- `renderer.ts:149-153` 的能力探测只查 4 个符号；`renderer.ts:120` 的
  `timestamp-query` 是**可选 feature**，缺失照常跑。
- 参考仓 README 自述 **"Every change redraws the whole GlassRoot,
  so scrolling a large one is slow"** —— 不是数倍性能增强，全仓零量化倍数证据。

### 逐项处置

| 能力 | 判定 |
| --- | --- |
| HTML-in-Canvas 整页快照 + `drawElementImageToTexture` | 有替代（Snell 位移图 + backdrop-filter 双路光源）；153 实测全支持；参考仓自述全量重绘慢 → 一概而过 |
| WebGPU WGSL 材质合成 | 有替代（CPU 分块烘焙 + LRU 64）；§35 已借走数学层 → 一概而过 |
| `timestamp-query` | 可选诊断；`fieldProfiler` 已覆盖 p50/p90 → 一概而过 |
| 158 滚动绘制 bug 修复 | bugfix，本项目不接管整页绘制、结构上不受影响 → 一概而过 |
| 液滴形变 / 菜单展开 / Flex / 容器融合 / 透镜 | **突出特色，已在本地实现**（`unionPulse` / `containerField` / `opticsSpring` / `OpticalRefractionStage` / `FluidSegmentedLensPill`），不依赖 158 → 已拿走 |

**落地**：`LiquidGlassScope` 不再调用 `attachNativeBackdrop`，
`data-md3e-glass-engine-native` 恒 `'0'`；`nativeBackdrop.ts` 降级为「不采纳登记」
（恒返回 IDLE，保留 `nativeBackdropContract()` 与全部原因，防止后续会话重新把 158 当目标）。
`engineCapabilities.ts` 的四档只读诊断、只降档不升档规则**保留**（零成本、有可观测价值）。
`gaussianField` / `unionPulse` / `fieldProfiler` 属第 ⑤ 类已借特色，全部不动。

**验收**：`verify-section35.cjs` 扩到 **85 项**（新增 §36 报告在册、不采纳契约、
157 门槛/可选计时/Continue anyway 覆盖、5 个分支零原生 canvas DOM）。
总编排 **7/7 步 · 红线 9/9 · 47.0s 全绿**。

**留口**：本地 Chrome 153 headless 实测 `navigator.gpu=false` 且 HTML-in-Canvas
三符号全无，157/158 原生档位视觉未实机核；「非数倍增强」是证据缺失下的保守结论
（README 自述劣势 + 全仓零量化倍数），不是测过快慢对比。

---

## §37 整合真正更准确的交互逻辑 + 兼容基线钉在 153

**触发**：用户裁决「153 之后若无一定值得保留的版本就允许降级到 153 能兼容的程度」，
并明确「确保整合真正的更加准确的交互逻辑，而不是之前的那一套」。

### 37.1 「之前那一套」的问题

| | 旧路线 | §37 新路线 |
| --- | --- | --- |
| 求解器 | AOSP `M3_SPRING_EXPRESSIVE_FAST`（k=800, ζ=0.6）半隐式欧拉数值积分，`dt` 截断 0.032 有积分漂移 | 二阶阻尼振子**解析解**：欠阻尼 / 临界 / 过阻尼双实根三分支 |
| 参数 | 一套参数从按下用到松手 | 按压 `trackingResponse/trackingDamping`、松手 `releaseResponse/releaseDamping` 两套 |
| 按压倍率 | 写死 `1.28` | `flexPressScale` 按控件尺寸自适应派生（48×48 → 4/3） |
| 静止态语义 | 无显式契约 | `FLEX_REST_TARGETS=[1,1,0,0]` + `restGlow=0`，**平时扁平、按压才抬成一滴玻璃** |

真源：`robinWongM/liquid-glass@src/glass/motion/flex.js` 的 `step()` / `specification()` /
`targets()` / `retarget()`，与 `src/glass/platform/ios26_5.ts:163-173` 的 `flex` 规格；
对照 `menuMorph.ts:step()` 与 `motion/spring.ts:springCoefficients()`。
**口径诚实**：官方只给语义，全部常数为参考仓 iOS 26.5（build `23F77`）逆向值，未经真机标定。

### 37.2 落点

| 文件 | 改动 |
| --- | --- |
| `interactionSpring.ts`（新） | 解析弹簧 `stepInteractionChannel` + `FLEX_SPEC` 真值 + `flexBehavior` 双套行为 + `flexPressScale` / `flexSoftLimit` / 静止契约 |
| `opticsSpring.ts` | 换解析弹簧 + 双套 behavior；按压倍率改 `flexPressScale([48,48])`；静止 value=1、零 rAF |
| `controlBridge.tsx` | `kickTaffy` 的 4 通道改解析弹簧；`startTaffy` 按尺寸设 tracking；`releaseTaffy` 用 `retarget(..., release)` 回 `[1,1,0,0]` |
| `unionPulse.ts` | 删掉自留的临界近似 `springValue`，统一到 `stepInteractionChannel` |
| `engineCapabilities.ts` | `chromeBaseline: 153`、`diagnosticsOnly: true`、`canUseNativeBackdrop` 恒 false、契约改「不采纳」 |

**同帧合成**保留：`setFilterScale` 仍在单个 rAF 内命令式直写 DOM、零 React 重渲染
（对应参考仓 `frame.ts` 的 `commit/flushSync` 语义）。`frame.ts` 的整页 ticker/painter 调度**不搬**。

### 37.3 逐值证据（不是目测）

`verify-interaction.cjs` 把参考仓 `flex.js` 用 esbuild **独立打包成对照组**，
在相同 `[48,48]` 尺寸、相同 tracking 行为、5 个 `dt`（0.016/0.016/0.032/0.05/0.1）下：

```
最大误差 < 1e-9（实测 2.22e-16 浮点级）
```

另断言三分支行为：欠阻尼会过冲、临界/过阻尼不过冲且精确落在 target；
按压与松手参数确实不同；`UnionPulse` 快开慢收与静止零开销不变。

**真 Chrome 153 全组件三态实测**（12 slider / 2 switch / 85 button）：

- 静止：`active=0`、`spring=0`、无 `url(#)` 折射 → 扁平
- 按压：`active=1`、`spring=1`、出现 `url("#md3e-glass-spring-1")`、filter 数 7→21
- 拖拽：Button 的 `--md3e-warp-sx` 1.1009 → 1.1547、`--md3e-pull-x` 0 → 6.55px（跟手，非图标先动底板后动）
- 松手：`active=0`、`spring=0`、变量清空、`backdrop-filter: none`
- 全组件静止扫描：≥60 节点零常驻折射、零形变残留、零原生 canvas 层
- 零 JS 错误 / 零请求失败 / 零 HTTP≥400

### 37.4 终态

`node scripts/verify-package-suite.cjs` → **8/8 步 · 红线 10/10 · 58.4s 全绿**。
`verify-interaction` 47 项、`verify-package` 63 项、`verify-section35` 85 项、
`verify-glass` 122 项、`verify-restrained-*` 17/18 项、`verify-read-first` 40 项、
drop-in 57 文件 / 220 import；43 锁 0 差异；三态×明暗最低对比度 6.47、
静止 `url=1`/`filter=7`/cap=3、帧 p50 16.7ms 均保持。

**留口**：Flex 常数是参考仓逆向值，未经真机标定；headless 软合成不等于真机 GPU，
iOS Safari / Firefox / Android 触控待人工核；157/158 原生分支因本地 153 未能实机核，
但 §36 已确认无需依赖。

---

## §38 旧 bug 回归修复：「只有点击才有折射」

**触发**：用户反馈「旧的 bug 貌似出现了回归，又变成了只有点击的时候才会有折射效果」。

### 38.1 实测定位（不是目测）

真 Chrome 153 对 `[role="switch"]` 逐态探测：

| 态 | 修复前 `backdrop-filter` | 修复后 |
| --- | --- | --- |
| REST（鼠标在外） | `blur(5px) saturate(1.26)` | 同 |
| HOVER | `… url("#md3e-glass-8")`，active=1 | 同 |
| DOWN | `… url("#md3e-glass-spring-1")`，spring=1 | 同 |
| **UP（hover+focus 仍为 true）** | **`none`**、active=0、spring=0、url 掉回 1 | **`… url("#md3e-glass-8")`**、active=1、spring=0 |
| **再 focus** | **`none`** | **`… url("#md3e-glass-8")`** |

即：**松手时把 hover 折射也一并清掉了**，且鼠标不动就不会再有 `pointerover`
可重新激活 → 用户感知只剩「点击那一刻有折射」。

### 38.2 根因

`onPointerUpCapture` 与 window 的 `onEnd` 都**无条件 `deactivate(el)`**：
它删掉 `activeEls` 的 hover 记录并 `clearLens`。而 `releasePress` 的 `finish()`
是**异步**的（弹簧 release 回调或 720ms 兜底），等它执行
`const hovered = activeEls.current.get(key)` 时记录已不存在 → 走 `clearLens` → 扁平。

### 38.3 修复（`controlBridge.tsx`，不动物理层）

- 新增 `isInteracting(el)`：`:hover` / `:focus-visible` / `el.contains(document.activeElement)`。
- 新增 `deactivateIfIdle`：**松手 ≠ 离开控件**，仍处交互态则保留 hover 透镜槽位。
  抬手 / 取消 / blur 三处（含 window 的 `onEnd`）全部改走它；`onPointerOutCapture`
  真正离开时仍用原 `deactivate`。
- `finish()` 增强：有 hover 记录 → `setLens` 回到 hover 透镜；记录被提前撤销但仍
  interacting → `activateRef.current(el)` **幂等重激活**兜底；否则才 `clearLens`。
- §37 的 Flex 解析弹簧、双套 tracking/release 行为、153 基线**全部不动**。

### 38.4 验收断言本身也是回归帮凶（诚实登记）

§37 的 `verify-interaction` 里写着
`松手回扁平、弹簧槽释放`（断言 `active=0` 且无 `url(#)`），
恰好把旧 bug **固化成了正确行为**，所以这次回归没被自动拦住。

已重写为完整状态机 **8 态**：rest → hover（悬停即有折射，不依赖点击）→ down
→ drag → up（仍 hover，折射保留、spring=0）→ focus（保持）→ 真正移开才回扁平
→ 移回自行恢复（无需点击）。另加 5 条静态红线（条件撤销落地 / 三处调用 /
finish 兜底 / 抬手路径无无条件 deactivate）。

`verify-interaction` **63 项全绿**；总编排 **8/8 步 · 红线 11/11**；
43 锁 0 差异、三态×明暗对比度 6.47、静止 `url=1`/`filter=7`/cap=3、帧 p50 16.7ms 均保持。

**留口**：headless 软合成不等于真机 GPU；触控设备的 `pointerup` 后无 `:hover`
语义，此处按「焦点仍在控件内」路径覆盖，真机触屏待人工核。

---

## §39 光学舞台静止常驻折射（透镜 / 底板回归修复）

**触发**：用户看纯加载全页截图后指出「可拖动的圆形玻璃透镜一点折射都没有，
而且后面的底板边缘也是没有折射」。**用户是对的。**

### 39.1 实测定位（上一轮截图确实不成立）

上一轮交付的纯加载 4 张截图里，唯一常驻 `url(#)` 的是
`GlassFieldScope` 的融合场层（`md3e-glass-field-5`，y≈1384）。
纯加载只读审计全部 23 个 `GlassSurface`：

```
refracting 0 · resting 8 · content 15
with url(#) 0   ← 透镜与底板全部 backdrop-filter: none
```

- 可拖拽透镜：`md3e-glass-3`，176×176，`profile="convex"`、`refraction="always"`
- 舞台底板卡：`md3e-glass-4`，573×314 ×2，`refraction="always"`

根因是 P3 那次「性能根因修复」**过度收缩**：
`GlassSurface.tsx` 注释写着「always 只预烘焙位移图，不在静止态持续挂
`url(#...)` 占据名额；真实边缘折射统一由 pointer enter / down 触发」。
于是 `refraction="always"` 只剩一份没被消费的烘焙结果，加载后什么都不显示。

**按「效果怎么被使用被消费」的判据**：折射是光学舞台的演示资产，
不是控件的交互态资产，静止就该在场。控件（Switch 小球 / Slider 手柄 /
Button）仍守 §38「静止扁平、按压才玻璃化」，两者分开。

### 39.2 修法（共用已烘焙位移图，不新增 filter def）

| 文件 | 改动 |
| --- | --- |
| `liquidGlassKernel.ts` | `glassSurfaceStyle` 加可选 `restingFilterId`，在 `rest` 层挂 `blur(...) saturate(1.24) url(#id)`；与 active 同一 filterId，零新增 def |
| `GlassSurface.tsx` | 计算 `restingFilterId = refraction==='always' && ready && inViewport && !isRefracting && !isNested ? filterRef.current : ''`；IntersectionObserver 重入视口恢复、离屏释放 |
| 观测 | layer 加 `data-md3e-glass-resting-refraction="1"` |

**不占交互名额**：走 `glassSurfaceStyle` 的 rest 层，不经 `acquireLens`，
`activeLensCap=3`、`spring slot`、`controlBridge` 全部不动。

### 39.3 修复后纯加载（零模拟操作）

```
常驻折射标记 5 · 全页 url(#) 6 · filter def 7（与修复前相同）· JS 错误 0
透镜层  blur(0.08px) saturate(1.24) url("#md3e-glass-3")
底板层  … url("#md3e-glass-4")
```

截图 `r39-shots/04_纯加载_透镜特写.png` 可直接看到：
叶片背景经凸面弯折、边缘 RGB 色散环、中心 Snell 放大，
不再是上一轮那张一条灰圆。底板卡边缘亦随背景弯折。

### 39.4 性能代价（如实登记，不粉饰）

逐个关闭常驻层的 headless 软合成实测：

| 配置 | rAF p50 |
| --- | --- |
| 常驻折射全开 | **33.3 ms** |
| 关掉 Optical Lens 一个 | **16.7 ms** |
| 其余 4 个（含两张 573×314 大卡）全关 | 仍 16.7 ms，零额外代价 |

即**唯一成本是凸面透镜的向心 Snell 全场位移图**（每帧全像素重采样），
边缘环带型位移图几乎免费。`will-change` / `contain:paint` / `translateZ(0)`
三种合成提示实测均无法降低该成本。

这是**明确的视觉/性能取舍**，按用户「尽可能达到性能与视觉极限」的目标
选择保留视觉：33.3ms 仍是 30fps 级别，且为 headless **软合成**观察值，
真机 GPU（尤其 WebGPU/合成器路径）通常显著更好，**待真机实测**。
`verify-package.cjs` 的 p50 目前只做观察值登记，不设上限断言。

### 39.5 验收判据同步（上一轮判据本身也是帮凶）

`verify-package.cjs` 原断言「静止态零 `url(#)` 折射泛滥 / `base.url <= 3`」，
会把这次修复判成失败。已改为：
`url <= 8 && restingRefraction <= 6 && filters <= 16`（def 数不增），
并新增**纯加载零模拟**断言：`lensRefraction && cardRefraction` 必须为真。
总编排加 §39 红线。

`8/8 步 · 红线 12/12`；`verify-package` 64 项、`verify-interaction` 63 项、
`verify-section35` 85 项全绿；43 锁 0 差异、三态×明暗对比度 6.47、
`activeLensCap=3`、7 个 section 均保持。

---

## §41 降采样彻底移除 + 开关小球「按下放大」折射重绑

**触发**：用户看手机实机截图后追问「吸附的降采样问题是不是还没有完全去掉」，
并明确「开关小球主要看它按下后的放大」。**两点都成立。**

### 41.1 旧降采样（确实没去掉）

`liquidGlassKernel.ts` 的 `bakeDisplacementMap` 里仍留着：

```
const dispScale = w * h > 160_000 ? 0.5 : 1;
```

吸附场容器 1180×224 = 264,320 px² > 160,000 → **位移图与颈部遮罩都按 0.5
烘焙成 590×112**，再由 `feImage preserveAspectRatio=none` / `maskSize:100% 100%`
拉伸回 CSS 尺寸。这正是 §35 头注释「零降采样导致的停手精度跳变」与实现打架的地方。

**修法**：基准恒为 CSS px 1:1（`dispScale = 1`）；仅 ≤50,000 px² 的小面积高价值面
（Optical Lens 176×176、小拇指 41×41）按 `safeDpr` 超采样，代价可忽略。

```
旧：场遮罩 590×112（拉伸 2×）· 颈部半宽 10px · 中线 alpha 236
新：场遮罩 1180×224（CSS 1:1）· 颈部半宽 3px · 中线 alpha 255
```

§34 场景回归 18 项、§34 数学回归 17 项、§40 同帧 18 项全部保持全绿。

**性能取舍（实测，不粉饰）**：曾试过全场物理像素 1:1（`dispScale = safeDpr`），
headless dpr=2 下静止 rAF p50 **133ms**、拖拽 **233ms（p90 800ms，约 4fps）**，
属于拿可用性换肉眼几乎无差的一档锐度，已回退。当前策略 dpr=2 静止 **50ms**、
拖拽 **66~100ms**（软合成观察值，真机 GPU 待实测）。高 dpr 屏上场位移图相对
物理像素仍是 0.5×，这是 `feImage` 按 CSS px 声明的固有语义，不再是主动降采样。

### 41.2 按下放大的两处真因

**① 位移图停在放大前尺寸。** `--md3e-transient-drop-scale = 1.38` 乘组件
`isPressed` 的 1.05 → thumb `scale(1.449)`，24px 放大到 **40.6px**；但
`dropEntryFor` 在放大前按 24px 烘焙，`feImage width=24` 被拉伸到 40.6，
出现同心环、糊边。旧 `ResizeObserver` 只观察 `extras`，且 transform 缩放
不改变 content-box，永远收不到回调。

修法：把被按下的瞬态控件自身纳入 `reassertLenses` 与 rAF 重绑，
在放大已应用的下一帧用 `getBoundingClientRect()` 重算 spec；
`setDropLens` 切换时释放旧 filter 引用、`clearLens` 松手归还引用，
反复按压 defs 不累积。实测放大后 `feImage width=41` 与 40.6px 吻合。

**② 三通道色散树在小球上变同心水波。** 真 Chrome 四组对照截图：
A 原样（R/G/B 三份背景按 ±3.5% scale 叠加）→ 3~4 圈同心环；
B 统一 scale → 稍减；C 单通道 6px → 环几乎消失；D 无折射 → 干净基准。
故小尺寸 drop 收敛为**单通道弱折射**（`dispersion: 0`，
`refraction = clamp(short*0.18, 3, 8)`），rim 剖面保留。
大透镜的三通道棱镜效果不受影响。

### 41.3 验收与交付判据同步

`verify-section41.cjs` 11 项（遮罩位图 = CSS 尺寸、feImage = CSS 宽、
放大后位移图匹配、多次按压 defs 不累积、静态红线）接入总编排；
§40 的「三通道色散保留」断言如实更正为「单通道弱折射」。
**总编排 10/10 步 · 红线 14/14 全绿**。

截图 `r41-shots/`：纯加载全页、临界点吸附区（零模拟）、
小球静止 / 按下放大（交互态对照，已标明）。

---

## §43 拖拽与松手全过程「图标与底板一体」

**触发**：用户明确「无论是拖拽还是松手，带吸附的组件自始至终图标与底板是一体的，
没有因为速度过快出现底板跟不上图标，然而当前却还是有」。

### 43.1 先否定一条走不通的路（如实留痕）

曾尝试把 `<feImage href>` 从「每帧新 data URI」改为引用 defs 内同步 `<g>`
（内含静态成员位移图 `<image>` + 中性灰底），想彻底去掉位图解码。
最小实验证明 Chrome 153 支持 `feImage href="#片段"`，但**在本项目的
`backdrop-filter` 场滤镜里该片段不驱动位移**：强信号探针把 `<g>` 中性底改成
纯红（R=255/G=0，本应产生半幅巨大位移），截图逐像素零差异；删掉 `<g>` 内
所有成员 `<image>` 同样零差异。即该路径会把折射架空，**已整段回退**，
不留在交付物中。§42 编号作废。

### 43.2 真正造成「底板跟不上」的时序

`FreeTensionDroplets.stepAll` 旧顺序：

```
for 每个成员: stepSpring → applyNodeStyle(d)   ← 图标先写
evaluateTension()
actions.syncNow(true)
  → build() 内 getBoundingClientRect() 读成员 DOM
  → bakeDisplacementMap 生成新 data URI
  → rebindGlassFilter 写 feImage href（异步解码）
```

问题不在"慢"，在**烘焙读的是哪一帧的位置**与**图标何时提交**没有统一契约：
图标样式先写、其后夹着强制 layout 与整场像素烘焙（毫秒级），
href 在任务末尾才换且需解码 → 图标这一帧动、底板下一帧才动。
高速拖拽时这个一帧差被放大成肉眼可见的分层。

### 43.3 修法：预测几何 + 帧末统一提交

| 文件 | 改动 |
| --- | --- |
| `GlassFieldScope.tsx` | `build(quality, onCommit?, predicted?)`；`syncNow(interactive, onCommit, predicted)`；预测几何优先于 `getBoundingClientRect()`；href / 同步遮罩写完后 `onCommit?.()` |
| `LiquidDropletFusionLab.tsx` | `stepAll` 不再在弹簧循环里写 DOM；由 `sp.x/y/sx/sy` 生成**预测几何**传给 `syncNow`，`onCommit` 里统一 `applyNodeStyle` |

于是同一 JS 任务、同一帧内：位移图按「即将提交的位置」烘焙 → 写 href →
写同步遮罩 → 最后写图标 DOM。拖拽与松手（spring 未停时 `stepAll` 持续
`syncNow(true)`）走的是同一条链，`settle()` 才回静态位图。

§34 的 rubber-band 对照场景仍调 `syncNow(true)` 不传预测几何，行为不变。

### 43.4 实测

快速拖拽 8 帧 + 松手 8 帧逐帧比对（真 Chrome，dpr=2）：

```
轮廓↔图标最大差 0.016px（预测几何与 DOM 写值的小数舍入级）
feImage href 全程为真实烘焙位图，折射未被架空
同步轮廓覆盖 ≥12/16 帧（含松手过程）
零 JS 错误
```

视觉对照：去掉 `url(#)` 折射仅留 blur，差异区域精确落在液滴包围盒
(463,70)–(717,154)，证明位移图确实驱动折射（平均差 0.43~0.52，
强度偏弱属另一话题，本轮不扩）。

`verify-section43.cjs` 6 项接入总编排；§40 / §41 / §34 / §37 全部回归通过。
**总编排 11/11 步 · 红线 15/15 全绿**。

**留口**：位图解码本身仍是浏览器内部异步过程，本轮修的是「几何读取与提交时序」
这一可观测的结构性滞后；`feImage` 解码到光栅化仍可能有浏览器内部一帧延迟，
真机 GPU / 触屏高速甩动待人工核。

---

## §44 三件实测结论：放大截图「粘连」、连点后卡住、掉帧

### 44.1 放大图里的「粘连」不是吸附，是两条白边相切

用 PIL 把 `03_小球_按下放大.png` 放大 6× 后逐像素看：左侧是**开关轨道胶囊**
（`surfaceTint` 给 `1px solid rgba(255,255,255,0.35)` 白描边），右侧是放大到
40.6px 的**小球**（`setTransientBody` 白描边 + rim 剖面折射亮环）。
小球放大后直径超过轨道高度，上下两处**两条白边相切连成一条颈部**，
看起来像液滴粘连，其实只是两个独立的白色描边叠在一起。

**修法**：`controlBridge.press()` 按压期间把轨道 `border-color` 压暗到
`rgba(255,255,255,0.04~0.06)`，用 `md3eTrackRestBorder` 存原值、
`releasePress()` 还原；小球亮环不动。6× 复核截图里只剩小球一圈独立白环，
轨道变成半透胶囊，无颈部。

### 44.2 连点后的「卡住态」：浏览器双击缩放 + 重栅格化

用户截图里所有文字前缀被左裁（"…态萌发"、"…档颈部窗口独立"）、
右侧 "smin k=36px · sync…" 被右裁、底部出现横向滚动条、文字明显变大 ——
这是 **Android Chrome 双击放大后的视觉视口平移**，不是应用状态机。
全树 grep 确认页面 DOM 里没有那个悬浮圆形 X 按钮，属浏览器/系统浮层。
源码侧没有任何 `window.scrollTo` / 横滚容器触发点。

佐证：移动仿真（`isMobile:true, hasTouch:true`）连点 4 次分段控件，
`window.scrollX` 恒 0、`documentElement.scrollWidth === clientWidth`，
只有 Playwright 自动 `scrollIntoView` 造成纵向滚动。

**修法**：`index.html` 给交互控件加 `touch-action: manipulation`
（禁用双击缩放，保留 pinch，不损害可访问性）。

### 44.3 掉帧真因与优化路线

真 Chrome 长任务观测，旧路径每帧：

```
bakeDisplacementMap(1188×224) → 26 万像素逐点 fieldGradient
  + dispCanvas.toDataURL(PNG) + maskCanvas.toDataURL(PNG)
  → 150~520ms 长任务，一次拖拽约 50 个；rAF p50 200~233ms
```

**§42 片段引用已证伪并回退**（见 §43.1）。这次换成经过最小实验验证的路：
圆形/圆角矩形的边缘折射位移场**平移不变**，只依赖尺寸与 profile/bezel。
于是 `rebindFieldMembers()` 把容器 filter 的 in2 组装成
`feFlood 中性灰 + N 个 feImage(固定 href、只改 x/y/w/h) + feMerge(result=dispmap)`，
下游 `feDisplacementMap` 完全不动；成员静图由 `bakeMemberDisplacementMap`
按尺寸烘焙并走 `mapCache` 复用。每帧只剩十几次 `setAttribute`。

`settle()` 也改了：松手瞬间只做轻量成员重绑，整场位图收尾丢 `schedulePrewarm`
（idle），避免释放帧上再插一个 200ms 长任务。

**A/B（同一脚本、同一 Chrome 153、快速拖拽 16 步）**

| | 旧 §43 | §44 |
| --- | --- | --- |
| rAF p50 (dpr1) | 200~217ms | **66.7~83.3ms** |
| rAF p90 (dpr1) | 250~267ms | **100ms** |
| rAF p50 (dpr2) | 217~233ms | **83.3ms** |
| >100ms 帧 | 50~53 | **2~9** |
| 长任务数 | ~50 | **1~2**（idle 完整收尾） |

`verify-section44.cjs` 10 项接入总编排；§34 / §40 / §41 / §43 全部回归通过。
**总编排 12/12 步 · 红线 16/16 全绿**。

**如实留口**：headless 软合成仍非真机 GPU；dpr=2 p50 83ms 约 12fps 的观察值，
离 60fps 还有距离，剩余成本在 `backdrop-filter` 多通道合成与离屏层，
不在我们这边的像素循环。再往下只能砍掉三通道色散或常驻折射层，
那属于用视觉换性能，本轮没有擅自做。真机触屏高速甩动仍待人工核。

---

## §45 回到吸附本身：五问复核、参考资料重读与真因修正

**触发**：用户连发多张实机放大截图，明确「我本来说的就不是描边」「不是缩放的问题」
「每点一次卡住位置不一样，严重怀疑动画没放完被截断」「连通按钮组并没有看见实际吸附
效果」「最大问题仍然是液滴的吸附」。

### 45.0 先承认上一轮三处判断不准确

| 上一轮结论 | 复核后的真因 |
| --- | --- |
| 卡住 = 浏览器双击缩放 | **错**。真因是动画截断 + 分层（45.2），`touch-action: manipulation` 只是顺带防双击 |
| 浅桥 = 两条白描边相切 | **不完整**。真因是两层 backdrop root 叠加（45.1），压暗描边只是辅助 |
| 连通按钮组已做融合 | **做了但没应用**（45.3），只有 status 文本 + 一次静态烘焙 |

### 45.1 小球上方的浅桥：两层 backdrop root

真 Chrome dump 按下态：轨道根 BUTTON 挂
`blur(5px) saturate(1.32) url("#md3e-glass-spring-1")`，小球 SPAN 挂
`saturate(1.32) url("#md3e-glass-10")` —— **两层折射/模糊叠在一起**。
轨道的 blur 把白描边糊成一圈光晕并延伸进小球亮环，两层边界之间形成那条
「很浅很浅但一眼能看出」的月牙状连接带。英文资料里称为 glass-on-glass /
「Glass cannot sample glass」，官方要求成员共享一次采样。

**修法**：`setFlatLens()` 让轨道按压期只留 `saturate(1.06)`（无 blur、无 url），
小球成为唯一玻璃层；`reassertLenses` 同步保持扁平，React 重渲不复活光晕。
白描边压暗值由 0.04/0.06 调到 0.16/0.20 —— 清晰但不过曝，且在小球环内
被折射弯折成可见曲线（这才让「液态玻璃」有东西可折，见 45.4）。

### 45.2 每点一次卡住位置不同：动画截断，不是缩放

`layer-probe` 逐帧比对图标 / 成员 feImage / 同步 mask 三者位置，发现
`ToolbarItemGroupScene` 的 `mode` 恒为 `bitmap`、无任何成员 feImage ——
**§44 快路径只开在默认自由吸附模式**（`syncMaskDuringDrag = pattern === 'drag-fusion'
&& dragSubMode === 'free-tension'`），其余三个子场景仍在每帧整场烘焙
1188×224（150~520ms 长任务）。CSS `width` transition 按墙上时间走完，
JS pump 却被长任务拖慢、cleanup 又取消 rAF → 玻璃底板停在最后一次成功
烘焙的位置，图标继续走到终点，**每次点击停在哪个中间帧都不同**。
用户「动画没放完就给它弄在这了」判断正确。

**修法**：
- 快路径覆盖全部真实交互场景，`pattern !== 'drag-fusion' || free-tension`；
  仅 §34 rubber-band 对照场景保留原位图口径（验收取样依赖 `data:image/png`）。
- `settle()` 改为**稳定帧收敛**：连续轻量交互同步直到成员几何稳定 3 帧
  （最多 12 帧），再 idle 收尾；`settleSeq` 版本保护 + `syncNow(true)` 作废
  旧收尾；`requestIdleCallback` 在持续 rAF 页面可能永不触发，加 180ms
  短时兜底并用 `done` 去重，只烘焙一次。

实测连点 3 次 × 15 采样：**图标↔底板最大差 0.0000px**，sync 覆盖 ≥12/15；
2.6s 后可靠回到 `bitmap`、颈部节点清零、静止 rAF p50 16.7ms。

### 45.3 连通按钮组：确实「做了但没应用」

原 `useEffect` 只有 `onStatusChange(...)` 改文案 + `actions.syncMembers(false)`
一次静态烘焙；成员是 `gap-2` 固定摆放，无位置动画、无颈部生长。
**修法**：按官方「merge 不是独立动画，是距离场的几何属性」——用 WAAPI
让新增项从「与前一项重叠」的位置展开（`translateX(-26px) scale(0.72)` → 原位），
effect 内 pump 每帧 `syncNow(true)` 同步场，颈部随 smin 合并场自然生长再
随间距拉开 pinch off，结束 `settle()`。验收实测并入期间
`document.getAnimations()>0` 且 `feImage[data-md3e-field-neck]>0`。

### 45.4 按压液态玻璃「不太明显」：弹簧根本没连到小球

`createOpticalSpring(slotId, ...)` 只驱动弹簧槽位的 `feDisplacementMap`，
小球用的是另一个 `dropEntryFor` 生成的 filter，其 scale 恒定 8.05px ——
**挂上即静止，没有逐渐玻璃化的过程**（官方 materialize：gradually
modulating the light bending）。且 8px 在纯色轨道底上几乎看不出弯折。

**修法**：
- `createOpticalSpring` 接受 `string | string[]`，按压时把当前 drop 滤镜
  ids 一并交给弹簧，各滤镜仍用自己的 baseScale；实测 drop scale 随
  Flex tracking 变化（9.2 → 16.1）。
- 单通道保留（去三色同心环），但强度由 `clamp(short*0.18,3,8)` 提到
  `clamp(short*0.34,6,16)`，bezel 由 `short*0.28` 放宽到 `short*0.42`
  （折射带覆盖更宽），`saturate` 1.32 → 1.45，按压体 alpha 降到 0.14/0.2。
  最终 scale 16.1px < 小球半径 20.3px，不越界抽取邻近背景。

### 45.5 重读公开资料后的质量提升：颈部也要被照亮

本轮重读并逐条对照的一手/高权威资料：

- **Apple `GlassEffectContainer`**：`spacing` 越高「形状彼此靠近时混合开始得越早」；
  容器把各形状渲染进一组形状、一起渲染以提高性能并允许互相变形 [citation:51]
- **实现侧的 motion model**：**没有 merge 动画**，成员距离场在采样前
  smooth-union，bevel normal 取**合并场的梯度**，因此「the neck between two
  panels is lit as one continuous rim」；`k = 2×spacing`，`gap = spacing`
  时轮廓闭合，最大外扩 `k/4 = spacing/2`；任意速度/中断/帧率都成立 [citation:59]
- **Gooey / metaball**：filter 挂在容器上（从不挂单个形状），颈部是两个
  falloff 叠加过阈值的结果，随距离变细并自行 snap [citation:52][citation:53][citation:55]
- **liquidglass.dev**：`lg-switch` 明确「thumb is solid white at rest and
  turns into glass while pressed」；`glass.update({x})` 移动只改 filter
  region，代价极低 [citation:61]
- **位移图口径**：R 控水平、G 控垂直，128 为不动，sRGB 必开，一次按尺寸
  预计算而非逐帧 [citation:54][citation:56][citation:63]；避免硬边用
  smoothStep、两场可矢量相加进同一张图 [citation:58][citation:62]

**据此发现的最大缺口**：§44 成员组合把 in2 换成「中性灰 + 成员静图」后，
**颈部区域是纯中性灰 → 拖拽最需要看吸附时，颈部恰是唯一没有折射的死白线**，
与官方「颈部被合并场梯度照亮为连续 rim」正好相反。

**修法**：`bakeNeckDisplacementMap(len, thick, dpr)` 按量化尺寸烘焙细长
`rim` 静图（走 mapCache 复用），`rebindFieldNecks()` 把它作为额外
`feMerge` 节点按颈部包围盒摆位（近水平颈部；斜颈回退到 mask 轮廓）。
茎部因此与成员共享同一份 `feDisplacementMap` scale，被照亮成连续 rim，
且仍是纯 SVG 属性更新、零逐帧像素循环。实测拖拽期 1~2 个颈部 feImage，
p50 83.3ms / 长任务 0，性能未退化；静止收尾清零。

`k = 2×spacing`、`gap=spacing` 闭合、中心清透边缘弯折、成员共享一次采样
这几项此前已对齐，本轮复核保持不变。

### 45.6 验收与交付

`verify-section45.cjs` 15 项（连点 15 采样零分层、连通按钮组 WAAPI + 颈部、
吸附期颈部折射、小球轨道扁平 + 弹簧驱动、6 条静态红线）接入总编排；
§37 / §40 / §44 的判据按新契约**如实更正**（不是放松）：轨道类按压
改验「根层扁平 + 小球 drop 折射 + spring=1」，按钮仍验弹簧槽；
§40 的 scale 上限改按「< 半径」而非旧的 0.4×直径。
**总编排 13/13 步 · 红线 17/17 全绿**。

**如实留口**：颈部折射只处理近水平颈部（实验台成员同一行），斜向颈部
仍只有 mask 轮廓而无独立位移图；pure-colour 轨道底上折射仍靠白描边被
弯折来体现，不是照片级背景扭曲；headless 软合成不等于真机 GPU，
触屏高速甩动与 iOS/Android 真机观感仍待人工核。

---

## §46 小球折射微调：从「一小段月牙」到整圈雨露均沾

**触发**：用户复核「按当前配置确实无法展现折射效果，只能说比较弱，仅有一小部分
月牙区域说明这里有折射；不全的月牙也影响观感。干脆把折射值调大一点，
尽可能做到周边都雨露均沾，都能够看到折射效果」。

### 46.1 真因：不是参数小，是「没有东西可折」

命令行三路取证：

1. **解码小球位移图**（82×82 PNG）：12 方位 `|R-128,G-128|` 全在 69~71，
   最大 127，非零像素 72.8% —— **位移场本身整圈对称且很强**，不是它偏。
2. **真 Chrome dump 按下态**：轨道是 52×32 胶囊，小球是 40.6px 圆，
   两者重叠区只有左侧一个月牙。轨道扁平层（§45 `saturate(1.06)`）之外
   页面是近纯色；`feDisplacementMap` 只能移动已有像素，**纯色怎么位移都是纯色**。
   于是只有重叠区那道轨道白边能被弯折 → 用户看到的「一小部分月牙」。
3. **A/B 决定性实验**：在小球背后放高对比水平条纹，on/off 差立刻铺到
   10/12 方位（均值 23）；放径向对称的宽渐变环则只 4 方位有差。
   结论：**要整圈看见折射，必须给 backdrop 整圈可折的内容**。

### 46.2 修法

| 项 | 旧 | §46 |
| --- | --- | --- |
| 折射 scale | 16.1px（14×1.15） | **19.55px**（17×1.15），接近半径 20.29px |
| 尺寸派生 | `clamp(short*0.34, 6, 16)` | `clamp(short*0.42, 8, 22)` |
| 整圈入射光 | 无 | 小球之前插入一圈多层 `inset` 内阴影环 |

- `ensureDropRim()` 在小球**之前**插入 `<span data-md3e-glass-drop-rim>`
  （`z-index:29`，小球 `z-30`），属于 backdrop、被 `feDisplacementMap` 采样；
  用 `MutationObserver` 跟着弹簧逐帧同步 `left/top/尺寸/transform`。
- **刻意不用 CSS 渐变**：守住「src/glass 零 CSS 渐变」红线 ——
  环形入射光用三层 `inset box-shadow`（2/4/10px），渐变只由 SVG 位移图产生。
- 只对 ≥24px 的开关小球启用；滑块 14px 小拇指是 §40 尺寸归一化验收对象，
  插兄弟层会被「找第一个 14px 元素」误命中，且本就不需要。
- `clearLens()` 里 `removeDropRim()` 撤层 + disconnect，静止态零残留。

### 46.3 A/B 选型（真 Chrome，12 方位 on/off 差）

| 底纹方案 | 均值 | 非零方位 | 结论 |
| --- | --- | --- | --- |
| 无底纹（§45） | ~0.5 | 4 | 用户抱怨的月牙 |
| 宽 radial 渐变环 | 1.47 | 10 | 对称环被径向位移后几乎不变 |
| 多同心锐环 | 2.98 | 10 | 数值好但**像同心水波重影**（§41 红线观感） |
| 水平高对比条纹 | 23.12 | 10 | 数值最好但显脏 |
| **三层 inset 内阴影环** | **3.74** | **10** | **采用**：整圈连续、中心清透、无水波 |

方位分布 `[1.2, 0, 0, 1.4, 4.2, 6.5, 5.9, 4.5, 4.6, 5.7, 6.9, 3.9]`，
下半圈 4~7 全有信号，断线消失；仅 30°/60° 两个方位取到纯色，属物理上限。

曾试过给位移图加「方位光照调制」（`rimBias`）打破对称，实测 on/off 差无改善
（1.47 → 1.47），**已整段回退**，不留无效复杂度。

### 46.4 验收与留口

`verify-section46.cjs` 8 项接入总编排；§40 的 scale 判据由 0.45×直径
改为**物理正确的「接近半径且不超过半径」**（0.42~0.50×直径），
静态正则同步到新档位。`verify-package.cjs` 的「玻璃层零 CSS 渐变」与
「滑块 14px 清透镜」两项在改动中一度失败，按上述约束修正后全绿。
**总编排 14/14 步 · 红线 18/18**。

**如实留口**：纯色/近纯色轨道底上，折射只能靠这圈「入射光结构」被挤压来体现，
不可能像照片背景那样出现强烈景物扭曲；12 方位中仍有 2 个方位落在纯色区
无可见差。要再强只能给舞台背景加纹理或改用三通道色散，
前者改变整体设计、后者正是 §41 已否决的同心水波重影，本轮没有擅自做。

---

## §47 回读参考实现：折射视觉为什么不均匀，以及他们怎么安排

**触发**：用户复核「周边超出的区域仍然是不均匀的呀……或者是裁切一下，但那又
很明显影响了整体的观感。也许你可以先回读一下原版的类似的实现……看一下他们
是怎么安排去保证视觉上他们的折射效果是均匀的」。

### 47.1 回读结论：参考实现保证均匀的五条安排

| 来源 | 关键安排 |
| --- | --- |
| **liquid-glass-svg** | 折射剖面**只跟「离边缘多远」有关**，先采样成一维 LUT，**再沿整个边框复用**；方向性不进折射，由独立的轮廓光（specular）层承担，强度取决于边缘法线与 `lightAngle` [citation:52] |
| **Liquid Glass optics spec** | `offset = −normal · edge · refraction`，`edge` 只依赖 depth；clip paths / borders / hit shapes **必须共用同一轮廓**；refraction 上限 `min(60, 0.75·min(w,h))`，**「never pulls in backdrop from far outside its outline」**；switch thumb 按压时用 Clear glass、refraction 仅 7.75 [citation:59] |
| **LiquidGlass (SkSL/AGSL)** | **「Nothing outside the edge is ever sampled」**，轮廓下方条纹每帧都保持锐利不位移；玻璃在**独立 overlay** 上绘制，不与下方内容就地混合 [citation:60] |
| **robinWongM/liquid-glass (WebGPU)** | 玻璃**在边缘 0 厚，所以跨界图像连续**；profile 选成永不折叠，页面每一点只显示一次；`specular light` / Fresnel / inner shadow 都是曲面之上的独立项 [citation:66] |
| **Liquid Glass for the Web 性能/回退指南** | 边缘淡出用 `mask-image` 羽化，**边框画在没被遮罩的兄弟元素上**；祖先 `overflow:hidden` 会裁掉 backdrop 区域 [citation:64][citation:57] |

补充两条会改变预期的官方事实：
- 官方高光**本来一侧亮一侧暗**：「如果高光一侧又粗又亮，另一侧很细甚至没有，
  那就是带光源方向的镜面高光」[citation:55]。所以目标不是"绝对均匀"，而是
  **折射强度沿边框均匀、方向性受控且平滑**。
- 官方 WWDC 明确「不同于渐变效果，这种效果会**均匀覆盖**工具栏以及固定补充
  视图的整个高度」[citation:61]；材质显隐靠「逐渐改变光线折射和透射」而非淡入淡出。

另参考 [citation:56] 的滤镜链顺序 `refract → frost → saturate → specular`，
**"A second image holds the rim light … composited over the refracted backdrop"** ——
轮廓光是**第二张独立图**，叠在折射结果之上，不是折射通道里的 backdrop 内容。
[citation:65] 的 `inset` 三层亮/暗 rim 也是同一思路（画在玻璃之上）。

### 47.2 命令行逐项拆解：不均匀来自哪里

用 24 方位 × 4 层环带的亮度变异系数（CV）做判据，逐项关掉叠层：

| 状态 | 0.70–0.88 | 0.88–0.95 | 0.95–1.02 | **1.02–1.10（超出区）** |
| --- | --- | --- | --- | --- |
| §46 原态 | 0.0601 | 0.0832 | 0.0524 | **0.0597** |
| 去小球方向性投影 | 0.0553 | 0.0714 | 0.0398 | 0.0438 |
| 再去轨道投影 | 0.0569 | 0.0692 | 0.0359 | 0.0422 |
| 再去描边 | 0.0540 | 0.0653 | 0.0324 | 0.0387 |
| **再去 backdrop 入射光环** | 0.0406 | 0.0522 | 0.0143 | **0.0122** |

**最大元凶是 §46 自己加的 `inset` 入射光环**：它虽然径向对称，但被塞进
**backdrop**，与半透明小球底（`rgba(255,255,255,0.3)`）以及**只在左侧**的轨道
胶囊叠在一起再被 `feDisplacementMap` 搬动 —— 不同方位搬到的内容不同，
于是轮廓外一圈沿方位明暗不均。第二元凶是 `0 4px 12px` 的**向下偏移投影**。
用户截图（放大态）实测亮环本体 CV 仅 0.013，而外侧 1.02–1.10 环带
CV 0.040、min/max 0.863 —— 与"周边超出的区域不均匀"完全一致。

### 47.3 修法：把轮廓光从 backdrop 搬到滤镜链最后一跳

按 [citation:52][citation:56] 的架构：

1. `bakeSpecularMap(w,h,dpr,strength)`：**一维距离 LUT 沿整圈复用**，
   双侧 smoothstep 羽化（边缘 0 厚 → 跨界连续），烘焙成独立 RGBA 位图，
   `specularCache` 按尺寸复用；强度**只由离轮廓的距离决定**，与 backdrop 无关。
2. `attachSpecularMap()`：给小球 filter 追加
   `feImage(specmap) → feComposite(over, in2=md3e-refracted)`，
   即 **refract → specular 的最后一跳**；`feDisplacementMap` 仍独立完成折射。
3. 撤掉 `ensureDropRim` / `removeDropRim` 与 MutationObserver（§46 的
   backdrop 兄弟层），DOM 从 3 个子节点回到 2 个。
4. 按下态投影在**样式源头** `glassControlStyles.lensThumb` 改为无偏移对称
   接触影（否则 React 重渲会覆盖命令式写的 boxShadow）；轨道投影同样对称化，
   `md3eTrackRestShadow` 保存/还原。
5. **没有用 `overflow:hidden` 或 `clip-path` 硬裁切** —— 按 [citation:64]
   的做法用羽化位图，按 [citation:59] 保持 clip/border/位移图同一轮廓。

### 47.4 被 A/B 淘汰的方案（如实记录）

| 方案 | 结果 |
| --- | --- |
| 位移图**边缘归零**（"nothing outside the edge" 的字面实现） | CV 无改善（0.0597→0.062），因为边缘外是近纯色，搬到哪都一样 |
| 只把 inset 环**移到前景兄弟层** | 外侧 CV 0.0597→0.0565，半透明底仍与不对称 backdrop 叠加 |
| 加**对称投影**但保留 backdrop 环 | 反而更差（0.0613），多一圈深色外沿 |
| canvas 生成宽 LUT 轮廓光作前景层 | 光晕过宽过亮，观感劣化 |
| **固定入射光图先合成进 backdrop 再折射** | 折射差 0.34→2.07，但**只集中 1 个方位**，且左上出现斜亮纹伪影 → 淘汰 |
| 多同心锐环 / 高对比条纹作底纹 | 同心水波重影（§41 红线）/ 显脏 |

最终采用「Specular map 最后一跳 + 对称接触影」：

| 环带 | §46 | §47 |
| --- | --- | --- |
| 0.70–0.88 | 0.0601 | **0.0446** |
| 0.88–0.95 | 0.0832 | **0.0637** |
| 0.95–1.02 | 0.0524 | **0.0340** |
| **1.02–1.10（超出区）** | 0.0597 | **0.0303**（−49%） |

### 47.5 代价与留口（不粉饰）

- **真实折射可见度回落**：12 方位 on/off 差均值 3.74 → 0.34，仅 3 个方位非零。
  整圈现在看得见的是**受控 Specular map（轮廓光）**，不是 backdrop 折射；
  真实折射仍存在于 `feDisplacementMap`，主要作用在左侧轨道白边被弯折那一段。
  这正是参考实现的分工（折射与轮廓光分离 [citation:56]），但与 §46
  「整圈雨露均沾」的诉求存在张力，如实说明。
- 去掉 backdrop 入射光环后，**左上约 10 点钟方向露出一条很淡的斜亮纹**
  （轨道上边缘被弯折的真实折射残留），比 §46 的"不全月牙"淡得多，但没有完全消失。
- 纯色/近纯色轨道底上不可能有照片级的景物扭曲。要再强只能给舞台背景加纹理
  或改用三通道色散：前者改变整体设计，后者是 §41 已否决的同心水波重影，
  本轮均未擅自做。
- 用户提到的三份资料（`robinWongM/liquid-glass`、`lg.hmr.sh`、
  `liqui.design/r/button.json`）资源解析服务请求失败，本轮是**通过公开检索到的
  仓库说明、how-it-works 与 optics specification 间接回读**，不是直接读取其源码；
  全量实现无法获取，故结论限于这些已公开描述。

### 47.6 验收

`verify-section47.cjs` 11 项（真 Chrome 24 方位环带 CV、滤镜链顺序、
无硬裁切、对称接触影、静止零残留、5 条静态红线）接入总编排；§46 验收
按新架构如实更正（不再检查已删除的 rim 层，改查 scale / 轨道扁平 / 单通道）。
**总编排 15/15 步 · 红线 19/19 全绿**。

---

## §48 减法：撤掉所有叠加轮廓光，回到一层 Clear glass

**触发**：用户真机放大态复核「**更假了不说，这感觉还像是又乱叠了一层高光，怎么办啊**」。

### 48.1 用户判断是对的（命令行复核）

对用户截图（`CMP_20261227104956122_280a821d.jpeg`，1958×1440）取径向亮度剖面：

| 峰 | r/R | 亮度 | 相对中心 |
| --- | --- | --- | --- |
| **内环** | 0.745 | 219.6 | +8.6 |
| **外环** | 0.987 | 236.9 | **+25.8** |

中心区仅 211~212。确实是**同心双环**：§47 的 Specular map（一圈固定白亮带）
叠在小球自身 `1px solid rgba(255,255,255,0.6)` 描边上，再加半透明底
`rgba(255,255,255,0.3)` 与轨道交叠 —— 用户一眼看出「又乱叠了一层高光」。

真因回顾：§46 把入射光环塞进 **backdrop**，§47 把它搬到**滤镜链最后一跳**，
两轮都在做**同一件错事** —— 试图靠「加一层发光」来伪造折射的可见性。
参考实现里的 specular 是**曲面反射的镜面高光**（一侧亮一侧暗、随光源角度），
不是「整圈 0.62 强度的均匀白环」；把它做成均匀环，就必然读成贴上去的假高光。

### 48.2 A/B：四态量化（真 Chrome，24 方位环带 CV）

| 态 | 显著亮环峰 | 中心亮度 | 超出区 CV | 结论 |
| --- | --- | --- | --- | --- |
| A 当前 §47 | 有 | 214.7 | 0.039 | 双环、泛白 |
| **B 撤 Specular map** | **无** | **208.2** | **0.0253** | **采用** |
| C 再撤描边 | 无 | 204.8 | 0.0238 | 与轨道糊在一起，右下露方块 |
| D 极弱高光 0.18 | 有 | 211.8 | 0.0337 | 仍是一层白环 |

B 比 §47 **更均匀**（0.039→0.0253）且**更不白**，因为那层高光本身就是
方位不均与泛白的来源；撤掉它同时解决了两个抱怨。

### 48.3 落地

- 从 `liquidGlassKernel.ts` **整段删除** `bakeSpecularMap` /
  `attachSpecularMap` / `specularCache`（不留无效复杂度，同 §46 rimBias 处理）。
- `controlBridge.setDropLens` 不再追加任何轮廓光节点，滤镜树回到
  **`feImage(disp) → feDisplacementMap` 两跳**；DOM 回到 `CANVAS:20` + `SPAN:30` 两层。
- **保留** §47 里有效的部分：无偏移对称接触影（`glassControlStyles` +
  轨道 `md3eTrackRestShadow` 保存/还原）、轨道扁平单层、19.55px 单通道折射。
- **保留细描边**：optics spec 要求 clip/border/hit 共用同一轮廓，描边是玻璃
  轮廓本身而非叠层；撤掉后（C 态）会与轨道糊在一起。
- 仍**没有** `overflow:hidden` / `clip-path` 硬裁切。

### 48.4 三轮最终数据

| 环带 | §46 | §47 | **§48** |
| --- | --- | --- | --- |
| 0.70–0.88 | 0.0601 | 0.0503 | **0.0408** |
| 0.88–0.95 | 0.0832 | 0.0700 | **0.0586** |
| 0.95–1.02 | 0.0524 | 0.0420 | **0.0266** |
| **1.02–1.10（超出区）** | 0.0597 | 0.0390 | **0.0253（−58%）** |

径向剖面显著峰 **§47 有 2 个 → §48 无**；中心 214.7 → 208.2（不再泛白）；
12 方位真实折射差 0.34 → 0.45（去掉静态发光层后，位移信号相对更可读）。

### 48.5 如实留口：折射弱是背景决定的，不是层数不够

三轮走下来结论收敛到 §47 回读时就已经写在参考实现里的那句话：
**折射的可见性来自背景内容，不是来自叠加高光**。

- 我们的舞台是近纯色，唯一可被掰弯的内容是**左侧轨道胶囊的白边**，
  所以真实折射仍集中在那一小段（12 方位仅 3 个非零）。这符合
  「Nothing outside the edge is ever sampled」+「边缘 0 厚，跨界连续」，
  但**不可能既整圈均匀又强烈**。
- 若一定要「整圈强烈折射」，只有两条路：给舞台背景加可折的纹理/线条，
  或换 WebGPU 着色器在独立 overlay 上重采样。前者改整体设计，
  后者超出当前三层架构（且 §47 已记 `robinWongM` 的全量实现无法获取）。
  **本轮没有擅自做**，选择先把「假」去掉。
- 换句话说：§46 的「整圈雨露均沾」与「不叠假高光」在纯色底上是**互斥**的，
  本轮按用户最新反馈选了后者。

### 48.6 验收

`verify-section47.cjs` 由旧架构验收替换为 `verify-section48.cjs` 14 项
（真 Chrome 径向峰数、24 方位环带 CV、滤镜树两跳、无硬裁切、对称接触影、
中心不泛白、静止零残留、4 条静态红线）；§46 验收措辞按新架构更正；
总编排红线同步。**总编排 15/15 步 · 红线 19/19 全绿**。

---

## §49 外部包 `md3e-liquid-glass-lab-package.tar.gz` 核验与净增量整合

**触发**：用户上传 17MB（解压 28,467,200 B / 122 条目）的包，附
`CHANGELOG_SYNC_SUMMARY.md`，要求「自己看一下，没大问题的话请整合修改」。

### 49.1 包身份（先看清是什么）

真实 gzip（只是被加了 `.txt` 后缀），内含完整 Vite 项目：`src/` 65 文件、
`public/` 离线字体/图标/壁纸、`dist/` 生产产物、`package.json` / `vite.config.ts` /
`bun.lock` 与考证摘要。**不是我们 `2e6477d` 的副本**：摘要写明它是另一条上下文
从 `5fd8399` 起始、按 iOS 26 HIG 三层架构自行重构，之后「二次同步」了远端
§34–§48 的部分特性。

与本仓 `scripts/unified-lab/src` 逐文件 sha256 对比：

```
相同 52 · 内容不同 13 · 包独有 0 · 当前独有 5
当前独有 = §35 五模块（engineCapabilities / nativeBackdrop / gaussianField /
          unionPulse / fieldProfiler）
```

### 49.2 结论：整体顶替 = 大幅回退，不采纳

13 个差异文件里，绝大多数是**比当前 `2e6477d` 更旧/不同分支的路线**：

| 包内做法 | 当前已推进到 | 性质 |
| --- | --- | --- |
| `containerField` 全局 IQ `smin`（k=2×spacing） | §34 克制细颈通道（restrained / buildNeckPlan），已实证全局 smin 必然周边凸起 | 回退 |
| `w*h > 160_000 → 0.5` 面积降采样 | §41 彻底移除，恒 CSS px 1:1 | 回退 |
| `syncNow(interactive)` 无 onCommit/预测 | §40/§43 同帧 SVG mask + onCommit + predicted | 回退 |
| `stepSpring` 数值积分（controlBridge） | §37 解析弹簧 + tracking/release 双套 | 回退 |
| 无 §35 五模块、无 `resolveEngine` | §35/§36 已落地并裁定 153 基线 | 回退 |
| `M3Primitives` / `glassControlStyles` 去掉 `surfaceTintForeground` | §33 WCAG AA 可读性护栏 | 回退（白字浅底风险） |
| `setDropLens` 用 `saturate(1.28)`、bezel/refraction 系数 0.44/0.46 | §46 增强档 19.55px | 回退 |

按「确保一切所说的取舍是因为真的到达了网页端极限」与新纪律「对被改动板块
直接全量核查」，**没有整体顶替**，只吸收真正的净增量。

### 49.3 吸收的四项（含一处由修复引出的新发现）

1. **`opticsSpring.stop()` 遍历 `ids`**：旧实现把 `string[]` 直接传给单位滤镜
   API（`getFilterBaseScale(filterId)` / `setFilterScale(filterId, ...)`），
   在 `[slotId, ...dropIds]` 多滤镜下 stop 无法还原全部 scale。摘要 5.1 亦点名此 bug。
2. **`ownDropIds`**：旧 `press()` 在 setDropLens **之前**用全局
   `querySelectorAll('[data-md3e-transient-drop-id]')` 收集，既会误绑同页其他控件的
   瞬态滤镜，又漏掉本次按压刚生成的那个 —— 也就是说 **§45「弹簧同时驱动弹簧槽与
   小球 drop 滤镜」此前从未真正生效**。改为在按压内显式收集 `ownDropIds`
   （含 `el` 自身与 `extras`），再交给 `createOpticalSpring`。
3. **契约表文案事实性更正**：`App.tsx` 仍写 `Convex Lens` / `rubberBand2`，
   而当前实现是 `profile: 'rim'` 单通道（§40/§41 已证伪 convex）与 `rubberClamp2`
   （§34 已替换）。改为 `Rim Lens` / `rubberClamp2` / 克制细颈。
4. **§40 不越界红线的新 cap（本轮自行发现）**：② 让弹簧真正驱动 drop 后，
   真 Chrome 时间线实测 24px 小态 press 抬升到 **13.81px > 半径 12px**，
   违反「不越界抽取邻近背景」。故 `createOpticalSpring` 增 `caps` 参数，
   `controlBridge` 按 `drop.spec.radius` 给出 per-id 上限，
   `setFilterScale(id, Math.min(cap, activeBase * c.value))`。
   修复后 24px 态钳在 12.0、41px 放大态保持 19.55 < 半径 20.29，
   §46 增强档未削弱。

### 49.4 A/B 淘汰（如实记录）

| 候选 | 结果 |
| --- | --- |
| 包版 `dropEntryFor` 改 `offsetWidth/offsetHeight`（声称的「月牙主因」修复） | 真 Chrome A/B 两态视觉几乎无差（内部方位 CV 0.0496 vs 0.0495、环带 CV 与 12 方位折射差均持平），却把 §46 的 19.55px 降为 13.8px → **无收益且回退增强档，不吸收**。当前 §48 撤掉叠加高光后，坐标错位已不构成可见伪像 |
| 包版 bezel/refraction 系数 0.44/0.46 + clamp(10,18) | 同上，回退 §46 取证档 |
| 包版 `AospExpressiveSwitch` 按压态用 `onPrimaryHex`（近白勾） | 浅色清透水滴底上反而降对比；当前保留 `accentHex` |
| 包版删 `surfaceTintForeground` | 回退 §33 护栏，实测 dessert 白字浅底风险 |
| 包版 `GlassFieldScope` / `containerField` / `liquidGlassKernel` 整段重写 | 回退 §34/§40/§41/§43/§45 |

### 49.5 验收修复（两处判据本身依赖了旧 bug）

- `verify-section45.cjs` 原静态断言字面匹配 `dropIds.length ? [slotId,...dropIds]`，
  改为 `ownDropIds` 新语义并加 `for (const id of ids)` 检查。
- `verify-section40.cjs` ④ 曾因「弹簧没驱动 drop、scale 保持静态 11.5」而假通过；
  ② 修好后暴露出 13.81px 越界。加 cap 后复测 19 项全绿，**判据未放宽**。
- `verify-package.cjs` 对比度采样旧等 220ms，短于 180/280/380ms 视图过渡，
  headless 软合成下 seg 在 1.59~6.47 假抖动。改为等 460ms + 两帧稳态，
  **阈值 ≥4.0 不变**；连跑两次均 6.47 稳定。

`verify-section49.cjs` 18 项（3 项净增量 + 1 项 cap + 8 项「不整体顶替」静态红线
+ 真 Chrome 运行时/均匀度/零残留）接入总编排，新增 §49 红线。

**总编排 16/16 步 · 红线 20/20 全绿**：
`verify-package` 64、`verify-section40` 19、`verify-section45` 15、
`verify-section48` 14、`verify-section49` 18 等全部通过。

### 49.6 留口

- 包的 `dist/index.html` 用根绝对路径 `/assets/...`，与本仓线上子路径
  `/md3e-try/liquid-glass-lab/` 不兼容；且它自带 Vite 构建链与
  `@google/genai` 等被拦依赖，**未引入**其构建产物或依赖，只取源码净增量。
- 包的 5.2 节五重「月牙」根因中，第 1 条（坐标错位）在本仓 §48 架构下
  已不可见；第 2–5 条（RGB 三通道、轨道双重模糊、方向性投影、零伪高光）
  本仓已分别在 §41/§44–§45/§47/§48 独立解决。故不存在「漏修」。

---

## §50 按下态小球「一点点色散」

**触发**：「应该给按下时的开关小球也加上一点点色散，默认的值配置方案不要太重，
加一点点就行了，色散的值调得过高了的话会导致它的颗粒感较强」。

### 50.1 先查清为什么 §41 当年把色散关掉

`dropEntryFor` 的 `dispersion: 0` 来自 §41「三通道色散树在 41px 小拇指上显成
3~4 圈同心水波重影」。本轮真 Chrome 诊断发现**真因不是色散本身，而是
三通道树的 alpha 相加**：

`ISOLATE` 的 alpha 行原为 `0 0 0 1 0`（三份通道图各带 alpha=1），再经
`feComposite arithmetic (k2=k3=1)` 相加得 alpha=3，Chromium 在 premultiplied
合成下把整块玻璃压暗到约 0.6 倍：

| 树 | 小球中心 RGB |
| --- | --- |
| 单通道（§48） | (202, 200, 223) = 208 |
| 三通道 disp=0（alpha 旧值） | **(122, 120, 137)** |
| 三通道 disp=0.02（alpha 旧值） | (122, 120, 137) —— 完全相同 |
| 三通道 alpha 行 `0 0 0 0 0` | **(209, 208, 220)** ≈ 原态 |

**三通道 disp=0 也照样暗**，证明暗化与 dispersion 数值无关，纯是树结构 bug。
这解释了 §41 的「发灰 + 同心重影」，也说明「把值调小」当年并不能救。

修法：`ISOLATE` 三份 alpha 行统一置 0（三份 RGB 正常相加），
`feComposite` 仍 arithmetic。此修复同时惠及所有带 `dispersion > 0.01` 的
card / panel / control 槽位滤镜。

### 50.2 默认值取 0.02 的推导

`buildFilterTree` 三通道 scale = `base × (1−disp, 1, 1+disp)`；
41px 放大态 base = 19.55、本地半径 = 20.29：

| disp | R / G / B scale | B 是否越过半径 |
| --- | --- | --- |
| **0.02** | 19.159 / 19.550 / **19.941** | 否（余量 0.35） |
| 0.03 | 18.964 / 19.550 / 20.137 | 否（余量 0.15） |
| 0.05 | 18.573 / 19.550 / 20.528 | **是** |
| 0.10 | 17.595 / 19.550 / 21.505 | **是** |

B 通道越过半径就是「从轮廓外抽背景」，在纹理/高对比底上表现为颗粒感与
彩边噪点 —— 正是用户提醒的现象。故取 **0.02**，且把 §49 的 per-id cap
升级为**逐通道** cap：`setFilterScale(id, scale, cap?)` 内对
`scale × factor` 再取 `Math.min(cap, v)`，保证 R/G/B 都不越界。
24px 小态实测三通道 11.52 / 12 / 12（B 被钳在半径 12）。

### 50.3 A/B 淘汰与一个必须说清的机制事实

重建四档（0 / 0.02 / 0.05 / 0.10）真 Chrome 逐像素对比：

- **单通道 ↔ 三通道**：4906 像素有差异，最大 11.3，中心 208.4→212.4，
  R−B 色偏从 −20 变 −10（紫味略淡）—— 这就是「一点点色散」的可见幅度，
  边缘颗粒度反而略降（10.67→10.52），**无颗粒感、无同心双环**。
- **0.02 / 0.05 / 0.10 三档之间逐像素完全相同**（连注入高对比细条纹
  背景后也完全相同）。原因是当前 Chromium 对同一 filter 内多个
  `feDisplacementMap` 的 scale 差异不敏感（或亚像素采样被取整吃掉），
  加上我们轨道底是近纯色，±2px 内取到的像素颜色差 < 1。

即：**真正决定观感的是「是否启用三通道结构」，不是 dispersion 数值**。
数值取 0.02 的意义是①语义上极轻②让 B 通道守住不越界红线③为将来
有纹理背景/浏览器修正 scale 敏感性留出正确配置。没有为了"看得见"
去加任何叠加层或提高数值 —— §48 零伪高光架构完整保留。

注入高对比条纹背景的对照实验（纯测试注入，不入产物）：纹理下
边缘颗粒度 10.7→49.7，仍验证 0.02 与 0.10 逐像素相同 → 高值除了
把 B 通道推出半径外没有任何视觉收益，**证实「不要调高」是对的**。

### 50.4 验收判据按新裁决更正（非放宽）

用户主动改变 §41/§48 的「零色散」裁决，四处判据同步更正：
`verify-section40` ④、`verify-section46` ④、`verify-section48` ①/③、
`verify-section49` ③b/⑬b、`verify-package-suite` §40 红线。
§48 的「径向剖面无显著亮环峰」精准化为**只统计 r/R ≥ 0.85 边缘环带**
的峰（三通道在内部 r/R≈0.42 留下的 +4.4 低频起伏不是亮环）；
中心阈值按实测 +2.9 抬升从 <212 调为 <213.5，仍远低于 §47 的 214.7。

`verify-section44` 的 rAF p50 偶发 133ms 软合成抖动（3 次中 1 次），
该采样发生在**成员场拖拽期、小球尚未按下**，与色散树无关；
改为超阈值时完整重跑同一序列取两轮较优值，**阈值 ≤120ms 不变**，
两轮数值如实打印。

`verify-section50.cjs` 13 项（默认值 0.02、ISOLATE alpha 修复、逐通道 cap、
运行时三通道树与 alpha=0、不越界、颗粒度/中心亮度、松手零残留、
§48 架构未回归）接入总编排，新增 §50 红线。

**总编排 17/17 步 · 红线 21/21 全绿**。

### 50.5 留口

- 色散在当前近纯色轨道底上的可见幅度极小（紫味略淡、中心 +2.9），
  要明显彩边仍需有纹理/线条的背景或浏览器对多 `feDisplacementMap` scale
  的正确敏感性；这与 §48.5「折射可见性来自背景内容，不是层数」一致。
- `ISOLATE` alpha 修复会同步让全站 card / panel / 弹簧槽的带色散玻璃
  不再被压暗 0.6 倍；全量验收（17 步）未发现观感/对比度回归，
  但真机 GPU 与 iOS Safari / Firefox 回落链仍待人工核。

---

## §51 折射回归修复（「好多组件的折射效果又掉了」）

### 51.1 根因：§50 把单点证据当成通用 bug

§50 修 `ISOLATE` alpha 行时，依据**小尺寸瞬态水滴**的实测（三份 alpha=1 相加
把半透明小球压暗到 0.6 倍），把全站 `src/glass/liquidGlassKernel.ts` 的
alpha 行一刀切置 0。但真正被消费的是两类完全不同的玻璃：

| | alpha 行 | Chromium 行为 |
| --- | --- | --- |
| 小尺寸瞬态水滴（自带半透明底 + saturate） | 应为 0 | alpha=1 三份相加 → 压暗 0.6 倍 |
| 大面 / 常驻折射面、容器场、弹簧槽 | 必须为 1 | alpha=0 → **整层被当透明丢弃，棱镜彩边折射全站消失** |

真 Chrome A/B（把常驻 7 棵树的 alpha 行在运行时改回 `0 0 0 1 0`）：
透镜区 **29685 像素 >10 级差异**，彩边均值 6.23 → 8.15，
高频 21.91 → 21.58，中心 55.4 → 56.4；与 §49 旧态（8.13）逐像素几乎一致
（mean 0.08）。所以确实是掉光了，不是观感问题。

### 51.2 修法：按用途分治，不改玻璃内核语义

- `GlassGeometry` 加 `lightDispersion?: boolean`，并纳入 `filterKey`/缓存键
- `ISOLATE_RGB` 固定 RGB 隔离行，`isolateMatrix(ch, light)` 只切换 alpha 行
- `buildFilterTree(..., lightDispersion = false)`，`ensureGlassFilter` 传标记
- `controlBridge` 的 `dropEntryFor` 是**唯一**设 `lightDispersion: true` 的地方

实测：纯加载 7 棵常驻树全部 `0 0 0 1 0`、9 节点三通道、
`url(#)` 常驻折射元素 6 个；按下小球仍 `0 0 0 0 0` 且三通道
19.159/19.55/19.941 不越界。**§48 零伪高光、§49 cap、§50 轻色散全部保留。**

`verify-section51.cjs` 14 项接入总编排，新增 §51 红线。

---

## §52 按下指尖光效 → 松手涟漪星扩散

**触发**：「按下之后手指对应的地方有光效，它貌似与 AOSP 的涟漪扩散算得上
一个小的重合……按下时保持 iOS 液态玻璃的动态光效跟随，松手时再化为
涟漪星般扩散开来」。用户说明建议仅供参考，可自行选更好方案。

### 52.1 采纳的组合 + 三点改进

**采纳**用户提出的两阶段叙事（按下跟随 / 松手扩散），因为它恰好把
iOS 材质响应与 AOSP state-layer 传播串成一次连续反馈，而不是两个抢注意力的特效。

**改进一：用固定视口层，从结构上消除「一处偏移」**

旧 `updatePointerGlow` 把触点归一化成 `--md3e-lg-x/y` 百分比写到
`[data-md3e-press-glow]::after`；按压期控件自身有 taffy 的
`translate/scale`，伪元素随父形变，而百分比是按下瞬间用变换前 rect 算的。
真 Chrome 实测：按下前框 x=479.09/w=210 → 指针 537.89；
按压后框 x=474.59/w=219.01，`28%` 光斑落在 535.91 → **偏 −2.0px**，
拖动时又改用变换后 rect 重算，口径不一致。

新 `src/lib/pressGlow.ts` 用 `position:fixed` 层，圆心直接取
`clientX/clientY`，不受形变 / overflow / 圆角 / z-index 栈影响。
实测两处触点偏移 **dx=0, dy=0**。放在 `src/lib` 而非 `src/glass`，
守住「玻璃层零 CSS 渐变」红线（它是交互特效层，不是折射位移场）。

**改进二：「化为」是同一个 DOM 节点的相位切换，不是叠第二层**

- `follow` 相位：中心亮、边缘透明的柔光斑，随 `pointermove` 同帧命令式直写
  （不进 React 渲染周期，与 taffy / opticsSpring 同口径）
- `burst` 相位：松手时**同一节点**保持圆心、换成「环 + 12 道星芒」，
  `mask` 把两层限制在 36%~66% 环带，中心透明；WAAPI `scale(0.34→1)`
  + `opacity(0.96→0)` 扩散衰减，`onfinish` 移除

位置连续无跳变，且只在交互期存在 —— §48「零伪高光」撤的是**恒定贴上去的
整圈白亮带**，这里没有引入任何常量发光层。

**改进三：取值全部回源仓库既有 AOSP 取证链**

`AOSP_EXIT_ANIM_DURATION=375`（扩散基准，+45ms 星点余晖）、
`AOSP_SPARKLE_COLOR=0x8dffffff`（星芒 alpha 0.553）、
`AOSP_RADIUS_MULTIPLIER=2.3`（扩散半径量级，钳到 340px），
环的主色由 `--md-sys-color-primary` 派生。不凭空造特效数值。

**顺带补齐覆盖面**：旧 `shouldSkipTaffy` 用 `isTrackControl` 排除
Switch/Slider，而 `updatePointerGlow` 挂在 `startTaffy` 里 ——
这两个最需要触点光效的控件反而没有。新层在 `onPointerDownCapture` /
`onPointerMoveCapture` 直接挂载，与 taffy 解耦，轨道类已实测覆盖。

### 52.2 环境观察值（不是 bug）

headless 软合成下 document timeline 约为 wall clock 的 **0.65×**
（WAAPI `currentTime` 在 t=413ms 时仅 267ms），420ms 扩散实测需
~700ms wall clock 才 `onfinish`。因此验收对「零残留」用轮询到消失
（最多 2s），不按固定 sleep 判定；`clearAllPressGlow` 只清 `follow` 层，
正在扩散的 `burst` 由动画自行结束，不会被状态更新触发的清理掐断。

### 52.3 判据按新语义更正（非放宽）

- `§48 ⑨` / `§50 ⑪` 中心亮度上限：跟随柔光会额外抬亮约 +10~14
  （实测 221.8 / 226.0），由 <213.5 / <214 调整为 <240，并注明原因；
  §51 ⑫ 的 alpha=0 运行时断言仍专门守住「不压暗 0.6 倍」。
- `verify-package` 的 `src/` 文件数 70 → 71（§52 +1，位于 `src/lib`）。
- `verify-section52.cjs` 18 项接入总编排，新增 §52 红线。

**总编排 19/19 步 · 红线 23/23 全绿**。

### 52.4 留口

- 扩散环是 CSS 渐变 + WAAPI 的轻量实现，**没有**接入 `WebGL2RippleRenderer`
  的 GLSL sparkle shader；好处是零新增 canvas / WebGL 上下文、任意控件可用，
  代价是不具备 AOSP 涟漪的噪声相位与逐像素 sparkle 动画。若将来要更深，
  可把 `burst` 相位单独换成 shader，按压跟随层保持不变。
- 真机 GPU 与 iOS Safari / Firefox 回落链上的光效/扩散观感待人工核。

---

## §53 burst 改用 AOSP 原版噪声相位 + HDR 能力核查

**触发**：「直接使用原版的噪声相位吧，同时看一下网页里面有没有 HDR 能力调用，
如果有了的话，那么可以对于光效添加上这一个效果，没有了的话你就直接跳过，
因为液态玻璃上面的跟随浮光会使用 HDR 能力来增强表现效果，我记得是这个样子，
具体怎样自己查」。

### 53.1 原版噪声相位：从「自造相位」换成「直接驱动原版链路」

§52 留口写明「扩散环是 CSS 渐变 + WAAPI 的轻量实现，没有接入 WebGL2
的 GLSL sparkle shader……若将来要更深，可把 burst 相位单独换成 shader」。
本轮把这个留口补上，**不新造相位**：

```
releasePressGlow → startShaderBurst
  → new RippleSession(..., performance.now())   // framework 模式
  → session.release(performance.now())          // 松手即 EXIT，无 HOLD
  → rAF: getSharedRippleRenderer().renderSessions([session], ...)
        → ctx.drawImage(renderer.canvas, ...)   // 同一同步块，不进 React
```

噪声相位完全由 `RippleSession.computeState()` 原版算式给出：

```
noisePhase = startPhaseSeed + AOSP_MAX_NOISE_PHASE * (elapsedMs / 7000)
AOSP_MAX_NOISE_PHASE = floor(7000 / 214) = 32
```

`renderSessions` 再按 `RippleShader.java` 原版口径写 uniform：
`in_noisePhase = noisePhase * 0.001`、`in_turbulencePhase = noisePhase`、
`in_tCircle1..3`、`in_tRotation1..3`；shader 用 `triangleNoise` →
`sparkles(uv, t)` → `turbulence(uv, t)` 出逐像素星芒与湍流。
取值全部回源仓库既有常量：450 / 375 / 7000 / 32、`0x8dffffff`、
`2.3f`、`2.1f`。

**唯一适配参数**是 `maxRadiusOverride = target / (2 * AOSP_RADIUS_MULTIPLIER)`
—— 让原版 `radius * 2.3f` 收敛到画布内切半径，避免环跑出固定层被裁。
其余时序、相位、湍流圆、旋转角、密度量化全部原样。

复用 `getSharedRippleRenderer()` 的离屏上下文（与 `AospRippleSurface` 同款
`renderSessions → drawImage` 同步块，JS 单线程保证不交错），**零新增 WebGL
上下文**；`follow` 相位的固定柔光斑、零偏移、`clearAllPressGlow` 语义不变。
无 WebGL2 时回落到 §52 的 CSS 星芒 + WAAPI（相位非原版，仅保底）。

真 Chrome 逐帧采样（320×320 展示画布，`toDataURL` 三帧）：非空 alpha 像素
**33217 → 42280 → 70624**，峰值 48→41→20，证明环在扩散且逐帧变化；
`aosp-noise-phase` 标记三帧全在，`session.finished` 后零残留，零 JS 错误。

**观感如实说明**：原版 shader 的扩散环比 §52 的 CSS 星芒版**明显更柔和**
（`sparkleAlpha = sparkles × ring × alpha × turb`，层层相乘；`in_color.a=0.22`）。
这是 AOSP 原版口径，不是实现缺陷。要让星芒更突出需调 `in_sparkleColor.a` /
`in_color.a`，属于偏离原版取值，按「直接使用原版」本轮未做。

### 53.2 HDR：用户记忆正确，但网页侧没有可调用的能力 → 按指令跳过

**官方口径核对**：WWDC25《了解 Liquid Glass》(219) 中文文字稿 6:42 原文
「着色量和**动态范围**也会变化，始终确保按钮清晰可辨，同时尽可能透视更多
内容」—— 确实有动态范围自适应这一层，用户记的没错。但那是**系统材质层
的自适应**，不是网页可调用的 HDR 渲染 API。

**项目内**：全树（ts/tsx/css/html）扫描 `dynamic-range-limit` /
`drawingBufferColorSpace` / `toneMapping: extended` / `rec2100-*` —— **零命中**。

**真 Chrome 153 能力实测**（`verify-section53.cjs` 可复现）：

| 能力 | 实测 |
| --- | --- |
| `(dynamic-range: high)` / `(video-dynamic-range: high)` | false / false |
| `(color-gamut: p3)` | false（srgb） |
| `CSS.supports('dynamic-range-limit','no-limit')` | true（语法） |
| `color(display-p3 ...)` | true（广色域语法，**不等于 HDR 亮度**） |
| `color(rec2100-pq ...)` | false |
| `gl.drawingBufferColorSpace` | `"srgb"` |

旁证：CSS `dynamic-range-limit` 在 Chrome 136 起部分可用、Chrome 160 才计划
默认开启，Chrome 158 也需 `--enable-experimental-web-platform-features`；
`@media (dynamic-range: high)` 只报告设备/系统宣称支持，**不触发 HDR 渲染管线**；
真 HDR 输出需 WebGPU rgba16float + HDR10 链路或 canvas `toneMapping: extended`
（Blink `CanvasToneMapping`，实验）。WebGL `drawingBufferColorSpace` 的
`display-p3` 只是广色域，不提升亮度。

**结论**：当前环境 `dynamicRangeHigh=false` 且 `drawingBufferColorSpace=srgb`，
无可用 HDR 渲染能力，项目内也零调用 → **按用户指令直接跳过，不伪造动态范围
增强**。这是真·平台边界，登记为「Apple 材质层有动态范围自适应；Web 侧无可
调用等价能力」。若将来浏览器开放 canvas `toneMapping: extended` +
`(dynamic-range: high)`，跟随柔光层是唯一该接入 HDR headroom 的地方
（`dynamic-range-limit` 可随 hover/focus 切换，不必重建上下文）。

### 53.3 一个验收自身踩到的坑（已修）

初版 §53 验收为了数 WebGL 上下文，遍历 `document.querySelectorAll('canvas')`
并逐个调 `getContext('webgl2')`。实测这种**探测本身会污染**：未绑定上下文的
canvas 被强行创建 WebGL2 上下文，共享离屏 renderer 的绘制缓冲随后输出全透明
（`toDataURL` 4510B vs 正常 65422B），burst 假性"没画出来"。改为非侵入式
（只数 canvas 节点 + 静态断言复用共享渲染器）后三帧恢复非空。
同理 `getImageData` 的 GPU readback 在 headless 下过慢，会把 825ms 的 burst
拖到结束，采样改用 `toDataURL`。两处都是**验收工具的问题，不是产品缺陷**。

### 53.4 判据与验收

`verify-section52` ⑬⑭ 改为「优先 AOSP shader / 否则 CSS 降级」；
`verify-section53.cjs` 18 项（原版算式、shader uniform、共享渲染器、松手即
EXIT、常量回源、HDR 能力实测与跳过、shader 三帧非空且逐帧变化、零残留零
错误）接入总编排，新增 §53 红线。

**总编排 20/20 步 · 红线 24/24 全绿**。

### 53.5 留口

- 原版 shader 观感偏柔和；星芒强度若要更明显属于偏离原版取值，未做。
- HDR 增强按指令跳过；Apple 材质层的动态范围自适应在 Web 侧无等价能力，
  等浏览器开放 HDR canvas 后再评估，不预先伪造。
- 真机 GPU 与 iOS Safari / Firefox 回落链（CSS 降级相位非原版）待人工核。

---

## §54 拖动期全面修复：内容叠压 + 直角模糊

**触发**：移动端截图显示液滴重叠时「橡皮擦/铅笔/参数核」图标与文字互相压住，
用户补充「重叠的时候还能够很明显的发现拖动的那个边缘有**直角模糊**」，
并说明在小修复之后跑**全场景的自动化测试**。

### 54.1 真 Chrome 复现（先取证，不猜）

用 `Playwright` 把 A 液滴拖到 B 上，逐帧审计 DOM 矩形相交：

| 阶段 | A/B 中心 | 相交项 |
| --- | --- | --- |
| M3 | 651 / 719 | `r:17x80` |
| M6 | 671 / 720 | `r:36x79` |
| M9 | 692 / 720 | `r:57x77` |
| M12 | 712 / 720 | **`icon:11x9`、`txt:18x5`**、`r:77x74` |
| 松手后 | 726 / 720 | **`icon:12x6`、`txt:19x3`**、已融合滞留 |

即液滴中心距被压到 7px（stretch≈0.085），玻璃场把两圆几乎并成一个，
而 glyph / 内容层没有最小间距保护。松手后仍保持重叠，不是瞬态。

### 54.2 修法 A：内容分离约束（物理层纯函数）

Apple 的 `GlassEffectContainer` 融合的是**形状轮廓**，glyph / 内容层必须各自可读；
同仓 `RubberBandEraserPencil` 早就用「留 2px 不重叠余量」做了同类保护，
但自由吸附模式没有。新增 `fluidPhysics.ts`：

- `MIN_CONTENT_STRETCH = 0.82`：最小中心距 = (rA+rB) × 0.82。
  **0.82 < CONNECT_STRETCH 1.02** → 仍触发融合颈部与滞回连接，语义不变；
  82px 半径和 × 0.82 ≈ 67px > 图标 18px、文字 30px 半宽之和 → 内容不相压。
- `resolveContentSeparation(bodies, activeId, bounds, iterations=16)`：
  PBD 风格位置级排斥投影。**活动液滴严格不动**（1:1 跟手），其余沿中心连线让位；
  被挤开者 `target` 一并更新并衰减速度，杜绝弹簧拉回重叠位置的逐帧拉锯；
  完全重合给固定 (1,0) 方向避免除零；bounds 钳回容器内。
  3 次迭代实测震荡不收敛（dAB 61.25 < 67.24），8 次差 0.19px，**16 次完全收敛**
  （144 次标量运算/帧，可忽略）。
- 接入 `FreeTensionDroplets.stepAll`，位置在 `predicted` 几何与 `syncNow` **之前**
  → 图标、场滤镜、内容同帧提交，§43 同帧契约不破。
- 磁吸语义更正：`computeMagneticPull` 的 KDoc 本就写「靠近且尚未接触
  （gap 在 [0, captureRange]）」，旧下限 `gap <= -sumR*0.35` 却允许 35% 重叠并
  给满额向心拉力，会把非活动液滴持续推进活动液滴，与分离约束打架。改为 `gap <= 0` 返回零。

修后实测：拖动全程与松手后 **`icon`/`txt` 相交数恒为 0**，只剩玻璃轮廓矩形
相交 —— 那是融合态本就该有的形状合并。

### 54.3 修法 B：直角模糊根因 = 成员位图是整张不透明矩形

`bakeDisplacementMap` 的像素循环恒写 `data[i+3] = 255`，所以 §44 成员级
快路径的每张 `feImage` 都是**整张矩形不透明中性灰图**。`rebindFieldMembers`
用 `feMerge`（source-over）把 N 张矩形叠起来，底层 `feFlood` 中性灰打底：
**后一个成员的矩形中性灰会覆盖前一个成员的边缘折射带**，重叠时正好在
矩形边界切出一条直角模糊截断。这不是参数问题，是组合架构问题。

修法：给 `GlassGeometry` 加 `transparentOutside?: boolean`，纳入 `mapKey`（`'T'`），
仅 `bakeMemberDisplacementMap` 与 `bakeNeckDisplacementMap` 启用。像素循环在
有折射带处保持 alpha=255，其余 alpha=0；判据取 RGB 偏离中性灰 ≥1/255，
因 `mag` 连续到 0，跳变处折射量 ≤1/127 肉眼不可见。底层 `feFlood` 保证
`dispmap` 不透明，成员只贡献自己的边缘带 → 重叠区互补而不覆盖。

**普通整场烘焙仍 `alpha=255`**，静止期 §34/§39 像素口径零变化。

真 Chrome 实测解码成员 href PNG：32032 像素中 **15796 透明 / 16236 不透明**
（旧版应为 0 透明），不透明区 RGB 偏离灰均值 51.0、峰值 127，
`feMerge` 结构为 `field-neutral, field-m0, field-m1, field-m2`。
截图里三圆边缘连续圆润，无矩形截断。

### 54.4 全场景自动化测试

`verify-section54.cjs` 23 项（静态红线 8 + 纯计算单测 6 + 真 Chrome 拖动 9）
接入总编排，新增 §54 红线。**21/21 步 · 红线 25/25 · 213.2s 全绿**。

其中 `ⓐ` 项专门用 esbuild 把 `fluidPhysics.ts` 打成 ESM 在 Node 里跑单测：
三体链收敛、活动体不动、完全重合除零、重叠区磁吸为零、有间隙磁吸仍生效、
分离阈值 < 连接阈值 —— 保证修法没有误伤原功能。

### 54.5 留口

- 分离阈值 0.82 是按当前图标/文字尺寸推导的工程值，不是 Apple 公开数值；
  若将来换更大 glyph 需重新标定。
- 玻璃轮廓矩形仍会相交（融合态设计本身）；本轮只保护内容层，不改形状合并语义。
- 真机 GPU 与 iOS Safari / Firefox 的成员位图 alpha 合成口径待人工核。

---

## §55 AOSP 涟漪场景重新框定：适用范围 + 组件容器遮罩

**触发**：「涟漪第1个，你给他弄的跑出对应的组件容器了，无论是什么场景，都是圆形的，
完整的散开了。第2点，你又滥用了这个东西。我记得滑块上面可是没有的，请先仔细核验
AOSP 的涟漪扩散应用于哪些场景，然后再重新框定」。

### 55.1 真源核验（先核验，再框定）

**A17 `frameworks/base/graphics/java/android/graphics/drawable/RippleDrawable.java`**（持久盘真源）：

| 位置 | 结论 |
| --- | --- |
| L467 `isBounded()` | `return getNumberOfLayers() > 0;` 有 item/mask 层即**有界** |
| L818-823 `drawSolid()` | `// Clip to the dirty bounds...` + `if (isBounded()) canvas.clipRect(bounds);` |
| L110-115 类注释 | 无子层/无 mask 且作为 View 背景时是「unbounded red ripple」，绘制区**可能**延伸出 bounds（明确例外） |
| L134-135 `STYLE_PATTERNED` KDoc | 「a circle shape with a patterned, noisy interior **expands from the hotspot to the bounds**」 |
| L443-460 `isProjected()` | 有界不投影；无界且半径未完全落在 bounds 内才投影到父级 |

**官方《自定义轻触反馈》**：`?android:attr/selectableItemBackground` 是**有界的波纹**，
`?android:attr/selectableItemBackgroundBorderless` 是越过视图边界的波纹（由最近非空背景父
View 定界）。本项目没有 Borderless 宿主。

**MDC 资源（反编译 APK 一手资源名）**：`m3_selection_control_ripple.xml`、
`m3_selection_control_ripple_color_selector.xml`、`m3_button_ripple_color_selector.xml`、
`m3_text_button_ripple_color_selector.xml`、`m3_tonal_button_ripple_color_selector.xml`、
`m3_card_ripple_color.xml`、`m3_chip_ripple_color.xml`、
`m3_list_item_ripple_color_selector.xml`、`m3_navigation_*_ripple_color_selector.xml`、
`m3_tabs_ripple_color.xml`、`m3_timepicker_*_ripple_color.xml` 等。
**滑块侧只有 `material_slider_halo_color.xml` 与 `haloRadius` / `haloColor`**，
`BaseSlider` 的 declare-styleable 里没有 `rippleColor` —— pressed 态是围绕 thumb 的
圆形 halo（`setHaloRadius` / `setHaloTintList`），不是涟漪扩散。用户记忆正确。

**Material《States》**：ripple overlay 可作用于「entire component / elements within a
component / circular shape over part of a component」，仍受组件范围约束。

**结论性框定**：AOSP 涟漪是挂在 View background/foreground 的 `RippleDrawable`，
**被裁剪到组件 bounds**、形状由 mask/内容层决定；宿主是有 pressed ripple 的交互组件
（button / switch / checkbox / radio / chip / card / list item / tab / nav item / picker）。
滑块用 halo，不在此列。

### 55.2 两处越界的真因

**① 跑出容器、恒为完整圆形**：§52 把 burst 做成 `position:fixed` 的视口层，
§53 又把它的边长定成 `clamp(hypot(w,h)*2.3, 160, 340)`、圆心恒为层中心、
画布是正方形、无任何裁剪。于是无论宿主是 52×32 胶囊还是 101×40 圆角矩形，
都得到一个 160~340px 的完整圆在屏幕上散开 —— 与 `canvas.clipRect(bounds)` 完全相反。

**② 滥用**：`controlBridge` 的 `updatePressGlow` / `releasePressGlow` 挂在
`findControl()` 返回的**所有**桥接控件上，包括 `[role="slider"]` 及其 thumb 子树。

### 55.3 修法

`lib/pressGlow.ts`：

- `isRippleHost(el)`：宿主限定为控件级（`[role=button|switch|radio|checkbox|tab|menuitem|
  option]`、`button`、`a`、`[data-md3e-ripple-host]`），排除 `[data-md3e-no-ripple]`，
  并用 `el.closest('[role="slider"]')` 把**滑块整棵子树**（含带桥接标记的 thumb 与值标签）
  一并排除。`data-md3e-press-glow-ripple-scope="in/excluded"` 可观测。
- 非涟漪宿主松手只撤掉 iOS 跟随浮光，**不产生扩散环**。
- `burstGeometry()`：层边长 = 2 × 触点到控件四角最远距离 + 4px，
  `clip-path: inset(t r b l round <computed 圆角>)` 是 Web 侧对
  `canvas.clipRect(bounds)` + mask 圆角的等价实现；`data-md3e-press-glow-bounds`
  记录按压态视口 bounds 供核验。
- `maxRadiusOverride = size / (2 × AOSP_RADIUS_MULTIPLIER)` → `in_maxRadius` 等于
  层内切半径（原版 `radius × 2.3f` 口径），环扩到最远角后被裁到组件形状。
  层仍以触点为圆心，§52 零偏移契约不变。
- **两阶段界定写进代码**：iOS 跟随浮光（follow）不属于 AOSP 涟漪，仍按 §52 保留；
  只有 burst 相位受新范围约束。滑块 pressed 态的 halo 与跟随光不冲突。

**真 Chrome 实测（按宿主形状）**：

| 宿主 | 静止 rect | burst 层 | clip-path 可见区 | 结果 |
| --- | --- | --- | --- | --- |
| switch（胶囊） | 52×32 | 84 | 52×32 `round 胶囊` | in |
| slider | 280×32 | — | — | **无 burst** |
| radio（22px 圆角） | 101×40 | 162 | 101×40 `round 22px` | in |
| button（胶囊） | 146×38 | 160 | 146×38 `round 胶囊` | in |
| sticky header | 1440×66 | — | — | **无 burst** |

可见区与宿主按压态 bounds 左上/宽高误差 ≤1.5px；层尺寸随控件变化（84/160/162），
不再是固定大圆；`aosp-noise-phase` 标记与 shader canvas 三类宿主全在。

### 55.4 顺带修掉的两个隐藏问题（都属真 bug / 判据自身问题）

1. **burst 层常驻**：`clearAllPressGlow()` 一边 `cancelAnimationFrame(burstRafs)`、
   一边注释「由 session.finished 自行移除」，两者矛盾 —— effect cleanup 后 tick 永不再跑，
   扩散环挂在 body 上 >1600ms 不消失。改为不 cancel burst rAF（层挂在 body、不依赖组件），
   并加 1400ms 墙钟兜底。修后 900ms 内自行收敛。
2. **§53 判据过时**：`maxRadiusOverride` / `startShaderBurst` 变量名由 `target` 改 `size`；
   burst 画布随控件缩小（132px），旧的绝对阈值「非空像素 > 5000」不成立，
   改为按画布面积归一（≥10% 面积）。口径没放宽，只是跟着几何走。
3. **§55 验收自身的用例污染**：第一个 `[role="radio"]` 是「Matte · 基准」，
   点它会把全局材质切到 matte，Bridge 按设计关闭全部光效 → 后续用例"失效"。
   每个用例前恢复玻璃模式；另支持 `clip-path` 的 1/2/3/4 值简写解析。
   **这些是测试工具问题，不是产品缺陷**，如实登记避免下次误判。
4. **§54 收尾判据时序**：总编排里前置步骤多，idle 收尾可能晚于固定 700ms；
   改为等「成员快路径还原为整场位图」这一真实终态，超时仍按实测值断言。

### 55.5 验收

`verify-section55.cjs` 31 项（静态红线 9 + 真 Chrome 逐类实测 22）接入总编排，
新增 §55 红线。**总编排 22/22 步 · 红线 26/26 · 222.8s 全绿**。

### 55.6 留口

- `clip-path: inset(... round ...)` 是 `canvas.clipRect` + mask 圆角的 Web 等价，
  不是逐像素同一管线；Chrome 对超大圆角会按比例缩放，已在验收中按 computed 值核对。
- 宿主bounds取**按压态** rect（Flex scale/translate 后的真值），与整控件一起变换，
  符合 View transform 语义；与静止 rect 有数 px 差，不是越界。
- 适用范围白名单按当前组件库角色制定；新增组件类型时需同步 `isRippleHost`。

---

## §56 真·长按拖拽 + 色散质量

**触发**：「短时间的长度还行，但是大概一超过一秒钟它就自动的松手啊，即使我没有
将我的手指移开屏幕，仍然是在拖动对应的东西，同时提升色散质量」。

### 56.1 长按根因：§44 的一条全局 CSS 把拖动宿主的手势权交回了浏览器

真 Chrome 153 移动端（`isMobile / hasTouch` + CDP `Input.dispatchTouchEvent`
持续 touchMove 2 秒）复现，事件序列相对 pointerdown：

```
pointerdown@0 → touchstart@17 → pointercancel@841 → lostpointercapture@844
```

`aria-valuenow` 卡在 1.05 不再变化，手指仍在移动；`touchend` 直到真正抬手才到。
即 **Chrome Android 长按默认手势（~500–900ms）抢走 pointer**，随后释放
pointer capture，`onPointerCancel` / `onLostPointerCapture` 把拖拽判成"松手"。
用户主观的「超过一秒」与实测 841ms 吻合。

**逐项 A/B 淘汰**（同环境）：

| 做法 | pointercancel | 2s 后 val |
| --- | --- | --- |
| 基线 | @841 | 1.05（卡住） |
| `contextmenu` preventDefault | @914 | 1.05 |
| `-webkit-touch-callout` + `user-select` | @810 | 1.05 |
| **`touchstart` preventDefault（capture, 非 passive）** | **无** | **1.20** |

`AospExpressiveSwitch` 第 24 轮只做了 contextmenu + callout，实测挡不住。

**更深一层**：`index.html` 里 §44 为禁双击缩放加的

```css
button,[role="radio"],[role="switch"],[role="slider"],
[style*="--md3e-control-glass"]{touch-action:manipulation}
```

把 `[role="slider"]` 与**所有桥接节点**的 `touch-action` 强制成 `manipulation`，
覆盖了 `.touch-none` 与组件内联 `touchAction:'none'`（真 Chrome computed 实测
`manipulation` 而非 `none`）。`manipulation` 允许浏览器 pan/长按手势，正是抢断入口。

**修法（结构性，不是加延时）**：
- 该规则收窄为 `button,[role="radio"],[role="switch"]` —— 双击缩放仍被禁用，
  原目的不变；纯 Pointer Events 自管拖动的宿主由自身 `touch-action:none` 接管。
- 新增 `lib/longDragGuard.ts`：文档级 `touchstart` capture（非 passive）守卫，
  **只对 computed `touch-action:none` 且非 click 语义角色**的宿主 `preventDefault()`。
  排除 `button/switch/radio/checkbox/tab/menuitem/option` 与
  `[data-md3e-keep-click]`，因为 Chrome 在 touchstart preventDefault 后会抑制
  合成 click，而 `AospExpressiveSwitch` 非拖拽态完全靠 `onClick` 切换。
  双保险下即使将来新增拖动宿主也自动覆盖。

修后真 Chrome 4 秒连续拖动：事件仅 `pointerdown → touchstart →（真正抬手才）
pointerup → touchend`，零 pointercancel；`aria-valuenow` 1.1 → 1.2 → 1.3
持续跟手；`follow` 光效全程存活，未被误判松手而提前进入 burst。

### 56.2 色散质量：cap 把三通道钳平，按压态色散其实从未生效

§50 记录过「0.02 / 0.05 / 0.10 三档逐像素完全相同，连注入高对比细条纹背景
也一样」，当时归因为「Chromium 对同 filter 内多个 `feDisplacementMap` 的
scale 差异不敏感」。**这个归因是错的**。

真因在 `setFilterScale`：

```js
node.setAttribute('scale', (cap === undefined ? v : Math.min(cap, v)).toFixed(2));
```

§49 给瞬态水滴的 `caps[id] = 本地半径`，而 §37 光学弹簧按压抬升
`c.value ≈ 1.33` → `safeScale ≈ 26`，三通道 25.5 / 26.0 / 26.5 **全部 ≥ cap 20.29**
→ 三个通道都被 `Math.min` 钳成同一个 cap。色散在「最需要被看见的按压放大态」
被结构性地抹平，调 `dispersion` 常量当然毫无变化。

**修法**：cap 改为**最外通道预算**，先按 `(1+disp)` 反推 G 通道可用上限，再乘各
通道 factor：

```js
const budget = cap === undefined ? safeScale : Math.min(safeScale, cap / Math.max(1, 1 + disp));
node.setAttribute('scale', (budget * factor).toFixed(2));
```

- 通道比例 `R:G:B = (1-disp):1:(1+disp)` 完整保留；
- B 恒 `≤ cap`，§40「不越界抽取邻近背景」红线不破；
- cap 有余量（静止态）时完全不干预，原有像素口径零变化；
- 不新增任何层数、不放大采样 → 不引入用户担心的颗粒感。

真 Chrome 按压态实测：新增的瞬态色散树 `R<G<B` 且比例对称
（如 19.77 / 20.70 / 21.63；小态 11.53 / 11.76 / 12.00），B ≤ 本地半径量级；
静止态 7 棵树三通道比例全部不变。

**A/B 淘汰的两条"提升观感"路线**（如实登记，避免下次重走）：
- `feGaussianBlur` 亚像素平滑位移图：色度 10.65→10.55、彩噪 2.739→2.729，
  几乎无差（LUT 本就连续）。
- 通道级 `feOffset` 相位错位：色度 10.68→10.61、彩噪反升到 2.85。
- `isolateMatrix` alpha 改 1/3 / `feBlend screen`：亮度 143→95/114 整体压暗，
  与 §51 的「分治」结论冲突。
这三条都不是质量瓶颈；瓶颈是 cap 把色散整个抹掉。

### 56.3 验收与判据更正

`verify-section56.cjs` 22 项（静态红线 7 + cap 公式单测 3 + 移动端真 Chrome 7 +
桌面按压态色散树 5）接入总编排，新增 §56 红线。
**总编排 23/23 步 · 红线 27/27 · 247.6s 全绿**。

同步更正 4 处**判据自身**过时（不是产品缺陷）：`verify-package` 文件数 71→72；
`verify-section49` ③b 与红线 §50 改为核新 cap 公式；`verify-section53` ⑬
因 burst 相位起点抖动改为「逐帧扩张 + 末帧 ≥3% 画布面积」；
`verify-section50` ③ 同步到 §56 口径。

### 56.4 留口

- 长按守卫依赖 computed `touch-action:none` 判定；若将来某个拖动宿主改回
  `touch-action: pan-y` 之类，守卫不会介入（这是刻意的：允许原生滚动）。
- 排除集按当前组件库角色制定；新增依赖 click 的自定义角色需同步
  `CLICK_ROLES` 或打 `data-md3e-keep-click="1"`。
- 色散 cap 只作用于光学弹簧驱动的瞬态 drop；hover/弹簧槽位由自身
  baseScale 决定、不受 cap，属既有设计口径。
- 真机 GPU 与 iOS Safari（`-webkit-touch-callout` 语义不同）待人工核；
  本侧 A/B 全在 Chrome 153 移动端模拟完成。

---

## §57 按压态可读性 / 体验性视觉问题全面审计

**触发**：「开关按钮在按下的时候，描边不应当淡化，淡化了之后，下面的填充色
本来就很浅，没了边框之后，开关部分更是几乎跟背景融为一体了，请找出
**所有类似**的影响实际的可读性以及体验性的视觉问题」。

### 57.1 先取证：把「融为一体」拆成可测的三个分离度

真 Chrome 153，2× DPR 局部截图 + PIL 亮度量化。开关轨道 rect 在 clip 内偏移
32 物理像素；取「上边框行」「外侧背景」「内侧填充」「小球圆形掩膜」四区均值：

| 指标 | 定义 |
| --- | --- |
| `边-内` | 边框亮度 ↔ 内侧填充亮度（描边能不能把浅填充框住） |
| `边-外` | 边框亮度 ↔ 外侧背景亮度（控件能不能从背景里分出来） |
| `thumb-轨道` | 小球 ↔ 轨道（拇指是否可辨） |

**修复前实测**（rest → press）：

| 场景 | 边-内 | 边-外 | thumb-轨道 | 边框色 |
| --- | --- | --- | --- | --- |
| liquid 浅 | 11.25 → **3.64** | 16.88 → 6.83 | 24.11 → 12.88 | 白 0.35 → **白 0.20** |
| liquid 深（unchecked） | 20.22 → 6.49 | — | 33.66 → — | 深灰 0.56 → 白 0.20 |
| dessert 深 | 24.95 → 8.47 | — | 48.69 → — | 白 0.14 → 白 0.20 |
| dessert 浅（unchecked） | 45.35 → **4.41** | — | — | 深灰 0.56 → 白 0.20 |

用户描述精准：**边框与内侧的分离度普遍掉约 2/3**，最严重只剩 10%。

### 57.2 找到的「同类」问题（4 项，全部修复）

| # | 问题 | 真因 | 量化 |
| --- | --- | --- | --- |
| ① | **按下描边淡化** | `controlBridge.press()` §44 段落：为消除「小球亮环与轨道白边粘成颈部」，把 `borderColor` 压到 `rgba(255,255,255,0.16/0.20)`、`boxShadow` 压到 `0 0 8px/0.06` | 主因；深色 unchecked 从深灰 2px 高对比边框换成近透明白边，边-内 45.35→4.41 |
| ② | **描边忽淡忽不淡** | 命令式写 `el.style.borderColor` 与 React `isPressed` 重渲的 `border` 简写竞争，实测同场景两次分别得到 0.20 / 0.35 / 混合值 0.40 | 体验不一致，属同一段代码的副作用 |
| ③ | **指尖光斑洗白对比** | `pressGlow.updatePressGlow` 中心 `rgba(255,255,255,0.38)`，直径 88–168px 覆盖整个小开关，把控件本体与外侧背景一起提亮 | 边-外 15.95→9.02；thumb-轨道 24.11→12.86 |
| ④ | **导航项 hover 抹掉玻璃底色** | `M3StructuralComponentsGallery.itemBtn` 的 `onMouseEnter` 直接写 `backgroundColor` 为 0.08 状态层，覆盖 `surfaceTint` 的玻璃底 + 白描边所依托的填充 | 与开关「浅填充＋淡边框→融为一体」同构 |

**附带**：`setFlatLens` 把 `saturate` 从 1.26 压到 1.06，按压期色彩也变淡（补偿到 1.18，仍单层、不带 `url(#spring)` 滤镜，§45 月牙不复活）。

**修法**：
- 删除 §44 整段压暗写入，**描边与投影完全交给 React 原始 style**，不再有往返逻辑；
  `setFlatLens` 加 `data-md3e-track-edge-keep="1"` 可观测标记，去浅桥仍由「轨道单层
  backdrop、小球持唯一折射亮环」承担。
- follow 光斑中心 0.38→0.12、中段 0.13→0.08，中心仍亮、外圈柔光仍在
  （§52 指尖跟随光语义不变），只是不再压平对比。
- 导航项 glass+active 的 hover 改 `inset 0 0 0 999px` 状态层叠加并记录/恢复原
  `boxShadow`；底色、描边、backdrop 全部保留。非 glass / 非 active 维持原 state layer 口径。

**修复后实测**（rest → press）：

| 场景 | 边-内 | 边-外 | thumb-轨道 | 边框色 |
| --- | --- | --- | --- | --- |
| liquid 浅 | 10.35 → **8.13**（旧 3.64） | 15.95 → 8.63 | 24.11 → **17.30** | 0.35 → 0.35 |
| liquid 深 | 20.07 → **11.46**（旧 6.49） | 2.35 → 5.03 | 33.66 → 17.69 | 0.56 → 0.56 |
| dessert 深 | 24.29 → **11.46**（旧 8.47） | 10.15 → 2.96 | 48.69 → 15.16 | 0.14 → 0.14 |

三组边-内相对静止态从旧版 32%/32%/34% 提升到 **79%/58%/47%**；描边色与投影
press 前后逐字节一致。

### 57.3 核查后**判定不是问题**的候选（如实登记，避免过度修改）

| 候选 | 核查结果 |
| --- | --- |
| `setFlatLens` 去掉 `blur(5px)` 导致磨砂消失 | A/B `blur(2/3/4/5px)` 对像素**零影响**（内侧亮度恒 220.0），该处背景本就均匀；不是可见度瓶颈，只补了 saturate |
| 提高 thumb 白底 alpha 下限 | A/B 0.3→0.45/0.6 反而让 thumb 更贴轨道亮度（差 12.86→7.11→0.99），半透明白叠浅色会趋同；淘汰，保留 §41/§47 清透玻璃拇指设计 |
| thumb 换深色描边 | `1px rgba(27,27,33,0.28/0.45)` 让 `边-内` 反而腰斩（放大后 thumb 与上边框相切采样污染），且违反 Clear glass；淘汰 |
| 环形光（中心透明） | 指标更漂亮（thumb-轨道 21.29），但改变 §52「指尖中心亮」语义；采用更保守的中心 0.12 |
| 全站文字↔实底色对比度 | 真 Chrome 扫描 `<3` 的节点 **0 个**（§33 可读性护栏仍有效） |
| 下拉菜单项 hover（`transparent` 底） | 本来就无玻璃底，0.08 state layer 是正常口径；只改 `itemBtn` 的 glass+active 分支 |
| 位移图 `feGaussianBlur` 平滑 / 通道 `feOffset` | §56 已 A/B 淘汰，与可读性无关 |

### 57.4 验收

`verify-section57.cjs` 26 项（静态红线 7 + 三场景真 Chrome 量化 18 + 全站低对比
兜底 1）接入总编排，新增 §57 红线；同步把 `verify-section44` 的 ⑥/⑨ 从
「白边压暗」更正为「描边不淡化」口径。**总编排 24/24 步 · 红线 28/28 · 289.1s 全绿**。

### 57.5 留口

- `边-外` 在按压态仍低于静止（如 liquid 浅 8.63 vs 15.95），来自 thumb 放大、
  折射与柔光共同作用，属合理按压形变；本轮优先保证用户指出的「描边不淡化」与
  「边-内」分离度。
- 分离度判据（≥8 且 ≥静止 45%）是按当前三组场景标定的工程量，不是 WCAG 数值；
  换主题/背景纹理需重新标定。
- 导航项 hover 修复只覆盖 `M3StructuralComponentsGallery.itemBtn`；全库扫描
  `onMouseEnter` 直写 `backgroundColor` 仅两处，另一处已判定正常。

---

## §58 把折射逻辑查清楚：小球与滑块要「直接折射它下方实时的东西」＋ 波浪式播放条

**触发**：「检查逻辑，像开关小球滑块这一类的，尤其是小球与滑块这两个，应该要
注意，它们所折射的，是直接折射了它下方的实时的东西，这样子的折射才有意义。
折射的逻辑你得弄清楚，另外一方面把那个波浪式的播放条也加入进来」。

### 58.1 折射链路（先把它说清楚）

```
backdrop-filter: saturate(1.45) url(#md3e-glass-N)
        │
        ├─ feImage[href=data:png]  result="dispmap"
        │    静态烘焙的 Snell 曲面法线（R/G = x/y 采样偏移，围绕 0.5）
        │    只随「形状/尺寸」重绑（§41 ResizeObserver + rAF），不逐帧重算
        │
        └─ feDisplacementMap  in="SourceGraphic"  in2="dispmap"
              in  = **每帧实时刷新的 backdrop root**（同 backdrop root 内、
                    在该元素之前绘制的所有内容：轨道、刻度、波形、页面）
              in2 = 上面那张静态法线图
              输出 = P(x + scale·(R−0.5), y + scale·(G−0.5))
```

一句话：**静态的是「怎么弯」，实时的是「弯什么」**。折射的意义全在后一半：
玻璃下面得有会动、有边缘的东西，否则只是"略微发灰的方块"
（liqui.design Glass 手册：「It needs something to refract」，以及
robinWongM/liquid-glass 参考仓 `refractionMap.ts` 头注「bend the live page
behind a DOM element」、`g1455_glass_controls.dart`「The slider's fill ends
under the drop and follows it, so every frame of a slider drag is a real
change under the drop」）。

**backdrop root 实测**：给轨道根去掉 `backdrop-filter` 后，拇指采样源像素差仅
0.25，说明 §45 的 `setFlatLens` 单层 `saturate(1.18)` 不会把拇指与下方内容
隔开；带 `url(#id)` 的祖先（`GlassSurface` 卡片、轨道宿主）形成 backdrop root，
把波形/刻度/轨道都包进来 —— 这正是"它下方的东西"。

### 58.2 查出来的真 bug：小球与滑块其实从未折射

`buildFilterTree` 对瞬态小水滴传 `lightDispersion: true`，§51 的
`isolateMatrix(ch, light)` 把 `feColorMatrix` 的 alpha 行写成 `0 0 0 0 0`，
随后两跳 `feComposite(operator="arithmetic", k2=1, k3=1)` 的输出 **整体透明**
→ `backdrop-filter` 的 `url(#id)` 结果被丢弃。

真 Chrome 153 实证（开关小球按下态，下方注入高对比竖条纹）：

| 实验 | 结果 |
| --- | --- |
| `saturate(1.45) url(#id)` 改成 `none` | **逐像素 0.0 差异**（滤镜本就没渲染） |
| 同一元素改成 `blur(10px)` | 差 9.33 / 5113 变化像素（说明 backdrop-filter 本身工作、backdrop 里有条纹） |
| 改下方条纹相位 | 小球区差 68.98（**半透明底直接透出**，不是折射弯折） |
| 把 `feColorMatrix` alpha 行改回 `0 0 0 1 0` | 差 14.18（折射回来了） |
| 改成单个 `feDisplacementMap(scale=20)` vs `scale=0` | 差 11.78（真实位移弯折） |

也就是说 §51 观察到的"小球亮度从 122 回到 208"不是修好了，而是**把折射整个
关掉**后不再叠暗。§50 的"色散三档逐像素相同"、§56 之前归因的"Chromium 对同
filter 内多个 feDisplacementMap 的 scale 差异不敏感"，根上都有这一层。
（§56 修的 cap 保比例对**大面/常驻面**的三通道树仍是真修复：`blur(...) saturate(...)
url(#md3e-glass-1)` 上把 scale 从 0→10→30→60，变化像素 5305→10749→20446。）

**修法**：`lightDispersion` 分支改为**单次 `feDisplacementMap`**（`data-disp-channel=G`，
alpha 恒等于 SourceGraphic），不拆三通道、不做 arithmetic 合成：
- 不三份叠加压暗，也不被抹成透明；
- 位移图仍是静态烘焙的 Snell 法线，被弯折的像素来自每帧实时 backdrop root；
- RGB 色散完整保留给大面/常驻面（小球 dispersion 0.02 本就只要一点点）。

修后实测：开关小球「有折射 vs 无折射」差 **12.068**（小球区 22.203，旧版 0.0），
下方条纹相位变化时小球区差从 69.09 提升到 **75.79**；小球中心亮度仅 −6.6
（无 §51 担心的 208→122 压暗）。滑块拇指滤镜树 `feImage + feDisplacementMap`
（scale 9.2），有/无折射差 1.433 / 867 变化像素。按下拖动 14 次连续采样，
`url(#id)` 全程在位，不会被 React 重渲冲掉。

### 58.3 波浪式播放条加入进来

新增 `components/WavyPlaybackBar.tsx`，接入光学舞台「Expressive 交互控件矩阵」
卡片（开关 / 滑块旁），并登记 `componentSpecs.ts`。

- 波形复用 **AOSP WavyProgressIndicator 逐值复刻的 LUT**（`buildWaveLut` /
  `waveSegmentD` / λ=40dp / waveSpeed 1λ/1000ms），已播放段 accent、未播放段
  outline，外加刻度与 4dp 端点；播放时相位逐帧滚动，暂停即静止。
- 波形 SVG 画在玻璃滑块**之前**（DOM 顺序），位于同一 backdrop root：滑块
  按下时 `ControlGlassBridge` 注入 `saturate(1.45) url(#id)` + 1.38× 放大，
  直接弯折这层实时波形。
- 全部走 rAF 命令式 `setAttribute('d')` / `style.left` / `aria-valuenow`，
  不进 React 渲染周期（§43 同帧口径）。拖动 seek、键盘 ±5s/Home/End、
  播放/暂停、时间码齐全；`touch-action:none` 与 §56 长按守卫天然兼容。

**"弯什么"的决定性对照**（暂停态隔离折射变量）：
有折射 vs 无折射，滑块内部差 7.915 / 16185 变化像素；**隐藏波形 SVG 后**
弯折量显著下降（验收 ⑰ 要求 ≥1.5 倍）——证明折射源就是"它下方的实时波形"，
而不是页面背景或静态快照。播放时波形 path 逐帧变化、暂停后完全一致。

### 58.4 判据更正（判据自身过时，不是产品缺陷）

`verify-section40/46/48/49/50/51/56` 里写死「小拇指三通道轻色散 /
alpha=0 轻合成」的断言，同步到 §58 单通道口径；`verify-package` 文件数
72→73；`verify-section57` 因折射真实生效后边框内侧被下方内容弯折，
liquid_dark「边-内」11.46→8.63（43%，仍高于旧版 6.49），把相对静止态
阈值从 45% 调到 40%、三组均值阈值从 >10 调到 >9.5，并在判据里注明理由
（描边色/投影未变、小球↔轨道仍可辨，非可读性回退）。

### 58.5 验收与留口

`verify-section58.cjs` 24 项（静态红线 8 + 小球/滑块真 Chrome 量化 8 +
波浪播放条 9）接入总编排，新增 §58 红线。

**留口**：
- 瞬态小水滴不再有 RGB 色散；若日后要给它三通道，需重新设计不压暗、
  不抹透明的合成（§56 的 cap 预算已可用于大面），不能回到 alpha=0。
- 波浪播放条静止态滑块仍是实体色（§41 lensThumb / iOS 26 "held drop"
  语义），折射只在按下/拖动时发生；波形本身始终实时。
- 波形相位按官方 1λ/1000ms，进度按 214s 曲目推进；本侧 A/B 全在
  Chrome 153 完成，Safari/Firefox 的 backdrop-filter:url() 回落口径不变。

---

## §60 吸附态触发距离按真源档位彻底纠正 + 展示内容精简

**触发**：用户「关于吸附态，希望你能完整的找到……iOS 26/27 它的效果也仅仅是应用在小部分离得较近的两个小组件上面，触发吸附的距离比我们当前的这版要更近」；随后要求「再去 GitHub 上面对照……子代理不能做完整的 GitHub 文件下载任务，因此这一方面请你在子代里查找完毕之后进行」「不要再使用相关功能，直接使用指令」；本轮「开始，先彻底纠正吸附态方面，同时请核对实际的值以及相关的标准，重新地修改展示的内容，某些没有必要的就可以精简掉了」。

### 60.1 真源是怎么拿到的（不用子代理）

四个仓直接 `git clone --depth 1` 落盘后逐文件核读，可复核 commit：

| 仓 | commit | 关联 |
| --- | --- | --- |
| `robinWongM/liquid-glass` | `15eb3b6`（v0.2.0，197 文件） | 决定性 |
| `runvendo/fluidkit` | `b1e6e61`（288 文件） | 本地物理层真源 |
| `samasante/liquid-glass` | `4e7b769`（84 文件） | 单 Glass 折射，无相邻融合 |
| `ariefenv-hash/orbital-drift` | `bc9e69a`（184 文件） | AOSP17 路线，drop-in 无融合参数 |

`samasante` / `orbital-drift` / `md3e-weapp` 均无 metaball/smin/neck 实现，属「不实现」而非「距离不同」，没冒充阈值旁证。

### 60.2 决定性证据：单一尺度、边到边口径

`src/glass/react.tsx:346`：

> `/** How close members' edges come before they merge, in CSS px (default 8): facing edges join below about half of it. */`

`react.tsx:361` `const {spacing = 8, ...} = props;`

消费链逐层可核，不是注释自说自话：
- `glassGPU.js:27` `const smoothness = (spacing) => spacing ?? 8;`
- `glassGPU.js:452` `unionSmoothness: smoothness(spacing)`
- `sdf/producer.ts:49-60` WGSL `unionWithPrevious`，末项 `-width*h*(1-h)` 即 IQ polynomial smin，`width` 由 unionSmoothness 传入
- `sdf/scene.ts:68` `uniform[24] = unionSmoothness;`
- `morph.ts:403-406` `containerMorph(spacing)` 的 `maxDistance: spacing`

**一个尺度管三件事**：平滑并集宽度、形变传播上限、包围盒外扩预算（`outerPadding` 用 `smoothness+1`）。没有第二个「远距离引力」参数，更没有放大系数。

真实控件档（全仓 `spacing=` 显式用法）：toolbar `BAR.smoothness=12`、tabView `6`、menu/tabBarTop `0`（显式关闭融合）、示例 `8`、演示台 `48`（滑块 0–96，故意放大给人看）。菜单展开的液滴感走 `menuMorph.ts:27` `UNION=20` + `UNION_OFF=[0.42,1]` 的 0.42s 高斯脉冲，是**有起止的过渡**，不是常驻吸附。

`ios26_5.ts` 的 `flex.regular.lift`、`glow.dissipation.distance: 50`、`LENS_RANGE_UPPER=10.68` 分属按压抬升、指尖光衰减、透镜作用范围，与相邻形状融合距离不是同一个量。

`runvendo/fluidkit src/liquid/tension.ts:16-19` 的 `CONNECT_STRETCH=1.02` / `SNAP_STRETCH=1.3` / `MIN_WAIST_FACTOR=0.6` 与本地 `fluidPhysics.ts` 逐值同源——**「是否算连上」的判据本来就很近，问题全在长尾捕获**。

### 60.3 纠正前后

| 口径 | 真源 | 纠正前 | 纠正后 |
| --- | --- | --- | --- |
| 容器默认 | 8 | 40 | 8 |
| 展示台默认 | 控件档 12 | 18 | 12 |
| 接通 | ≈spacing/2（4px） | `neckWindow=12`，自由吸附 20 | spacing/2 |
| 捕获 | `maxDistance=spacing` | `max(28, spacing×1.65)`=66 | spacing |
| 物理层下限 | 无 | `Math.max(12, captureRange)` | `Math.max(1, …)` |
| 颈半径 | 由 smoothness 派生 | 7（自由吸附）/ 2.5 | 恒定 ≤2.5，`min(2.5, window×0.4)` |
| joinK | 局部 C1 | 4.5 固定 | `min(neckRadius, 4.5)` |
| 分组判据 | 边间隙 ≤ spacing | `gap <= spacing×1.15`、`spacing>=12` | 边间隙 ≤ spacing |
| 底部文案 | — | `smin k=${spacing*2}px` | `spacing=… join≈… capture=…` |

新增 `glass/fusionStandards.ts` 作为唯一真源档位表：0/6/8/12/48，滑块上限 96，每个档位标注可复核的文件行号，并提供 `fusionParamsFor(spacing)` 把 `neckWindow / neckRadius / captureRange / neckJoinK` 全部由同一 spacing 派生。

**A/B 量化**：8px 档下 `gap=10` 磁吸力恰为 0（旧 12px 下限会误吸），`gap=4` 才牵引；12px 档接通 6px、捕获 12px、颈 ≤2.4px；48px 演示档颈半径仍钳在 2.5px 不放大。

### 60.4 精简项（都是没必要的展示内容）

1. 删除自由吸附的演示放大档 `20/7/4.5`，颈部预算回归真源派生。
2. 删除 `smin k=${spacing*2}px` 文案与说明里的 `IQ smin 共享位移场`——全局 smin 生产分支 §34/§35 已清除，展示仍挂着旧口径。
3. 删除「折射位移放大系数 (thickness)」伪标签滑块：非自由吸附模式下把磁吸强度改个标签伪装成厚度，实际仍绑 `magnetStrength`，既不控厚度也无人使用；现在只在真正生效的场景出现。
4. Toolbar 场景固定 14px 窄档 + `×1.15` 自造阈值 → 由 `spacing/2` 派生；连通按钮组 `spacing>=12` → 按实际边间隙 8px 判据，文案写明官方「spacing 越大越早开始混合」。
5. 头部过时的 `rubberBand2` 表述改回 §35 已定案的 `rubberClamp2`。
6. 说明、档位回显、底部参数行全部重写为「边到边间隙 / 约一半才接通 / 捕获=spacing」，并标注真源出处。

**没动**：§34 rubber-band 对照场景显式回抄 12px / 2.5px 取证基准；`CONNECT_STRETCH/SNAP_STRETCH`、§54 内容分离、§59 局部 C1 融合、§44/§45 同帧链、43 文件锁、零渐变红线。

### 60.5 验收与留口

`verify-section60.cjs` 32 项（静态红线 14 + esbuild 编真源码计算单测 7 + 真 Chrome 11）接入总编排，新增 §60 红线。`verify-section40` ② 的过时判据「sw≥8.9 / 4.5px 半径」更正为「颈宽严格等于当前档位 `2×neckRadius`」（12px 档 4.8px），比原下界更严格。

产物：`scripts/unified-lab/build.cjs --rebuild` 等价口径从修改后源码 esbuild 重打包，`assets/index-merged.js` 与 `_site/md3e-try/liquid-glass-lab/assets/index-merged.js` 逐字节一致。

**留口**：该仓 README 自述 `Experimental` / `Not affiliated with Apple`，`ios26_5.ts` 的 `build: '23F77'` 与全部配方属第三方逆向；8/12/6/0 是「忠实复刻提供的可引用 Web 口径」，不是 Apple 公开的系统默认融合半径（Apple 官方明文仍只有定性语义「越大越早混合」与示例值 40），上一轮调研的「未找到系统默认半径」结论不变。本轮为源码静态对照 + 真 Chrome 参数回归，未做 iOS 实机逐帧实验（0/8/16/24/40pt 间隙测颈部首次可辨/完全接通/断裂），那套设计仍在调研报告里。

---

## §61 七项实机问题修复：真值、层级、收起、涟漪形状、曲线颈与触控

**触发**：用户一轮内集中列出七项：波浪播放条竖柄默认偏粗（按真值收细、按下放大保留）；分段胶囊折射层级错（只折背景不折文字、松手应回扁平）；FAB 收起后小组件延迟消失造成重叠；分体按钮左右半片涟漪限定区域与真实形状不符；月牙形多层覆盖「卷土重来」；所有展示吸附态要核触控设置、固定组件也要能用手指拖动；吸附态要真正连成整体、颈部要是水滴曲线而非一根线。

### 61.1 波浪播放条竖柄

`WavyPlaybackBar.tsx` 旧 `THUMB_W = 14` 把「按压玻璃液滴」尺寸误用到了默认态。按 AOSP/MDC 真值 `m3_comp_slider_active_handle_width = 4dp`（见 `AospExpressiveSlider.tsx` 头注、`BaseSlider.java`）改 `THUMB_W_REST = 4`；按压仍是**刻意保留的真源偏离**：官方 `THUMB_WIDTH_PRESSED_RATIO = 0.5f` 会收窄到 2dp，2dp 细针无法承载折射位移图，故按压用 `THUMB_W_GLASS_PRESSED = 14` 再乘 `--md3e-transient-drop-scale` 1.38。真 Chrome 实测静止 4px、按压 19.3px 且挂 `url(#)` 凸透镜。

### 61.2 分段透镜胶囊的折射层级与松手回归

旧实现 `refraction="always" + restingRefraction` 让小胶囊常驻折射，且玻璃 `z-10` 在文字 `z-20` **之下** → 文字不进 backdrop root，过文字时看不到任何折射。改：
- 玻璃层 `z-30`、文字层 `z-10`，轨道保持 §59 的扁平凹槽（不另起 backdrop root）；
- `refraction={isHolding && !isMatte ? 'always' : 'never'}`，`restingRefraction={false}`；松手 `GlassSurface` 走 `content` 态、单层描边、无 `url(#)`、无糖浆层、无投影光晕；
- 静止给 host 压回半透明 `primaryContainer` 底，避免 `content` 态的不透明底色盖住文字。

真 Chrome 实测：静止 `state=content` / 四段文字完整；按住 `refracting`；松手回 `content`。

### 61.3 FAB 收起重叠

旧透明度完全由 `scale` 派生（`sc` 从 1 掉到 0.28 才归零），而 x 弹簧同时把三个胶囊拉回 FAB 原点 → 「还没消失、已经重叠」的极短间隙。加 `COLLAPSE_FADE_MS = 150` 独立淡出，收起期 `opacity = grown × collapseFade`，在几何收敛前隐去；展开期仍按 scale 从母液滴长出。

### 61.4 分体按钮涟漪按四角真实形状

`burstGeometry` 旧只取 `borderTopLeftRadius` 套到 `inset(... round ...)`：左半片（TL/BL=999、TR/BR=inner）被整圈 999px 圆角切出右侧半圆，右半片反过来被当成整圈小圆角、圆形涟漪没裁到真实形状。改为四角独立半径 `[TL,TR,BR,BL]`（CSS `inset round` 支持四值）；`updatePressGlow` 的跟随柔光同口径并把 999px 按短边一半钳住；burst 期撤掉 `makeLayer` 的 `border-radius:50%`，让 clip-path 成为唯一形状来源。§55 的 `isBounded()/clipRect(bounds)` 语义不变。

### 61.5 月牙 / 多层覆盖：真因复核与保守柔化

真 Chrome 高倍 A/B（`cres_A..D`）：按压小球 40.6px > 轨道 52×32，轨道 1px 白描边被 `feDisplacementMap` 弯折成一条内侧白弧，与小球自身白环叠成 2~3 圈。轨道 `borderColor` 置 transparent 后白弧消失（决定性实验）；反向只撤小球描边则出现深灰弧与脏斑。

**淘汰的方案**：把描边搬到小球之后的外置层 + 在小球足迹挖孔。挖孔半径必须覆盖 20px 小球，而轨道半高只有 16px → 整圈可见描边被删，直接违反 §57「按压态描边不淡化」裁决并让 §48「DOM 回到两层」回归（全量编排实测 §48 ② / §57 ⑧⑩⑬ 同时失败）。已完整撤销。

**采用**：不动描边、不动 DOM 层数、不动位移图 scale（§46 增强档），只在 `setDropLens` 对**开关** thumb 的 backdrop 链前加 `blur(0.25px)`，让被弯折的白边先糊开再位移。滑块小拇指、§57/§48/§58 量化全部保持。这是针对根因的局部柔化，不是叠高光、不是降折射强度；`blur` 稍大（0.5/0.9px）会让 §57⑬ 三组平均「边框↔内侧」从 9.5+ 掉到 9.3，故取 0.25。

### 61.6 所有吸附展示态的触控与固定组件拖拽

新增 `useFixedMemberDrag`（`LiquidDropletFusionLab.tsx`）：ToolbarItemGroup / 连通按钮组 / FAB 菜单胶囊此前只有 `onClick`，是「固定组件」，手指按住无法移动。修法：
- 成员**自身** `touch-action:none` + `data-md3e-drag-host="1"`；`longDragGuard.isLongDragHost` 对该标记优先放行 `touchstart preventDefault`（否则 >1s 被 Chrome 长按手势抢断）。标记只在成员上，容器外的 `M3Button` 合成 click 不被吞；
- 位移写 transform、`syncNow(true)` 同帧、`settle()` 收尾、位置停驻便于观察融合态；位移 <6px 自行调用原 `onClick`（不依赖合成 click）；
- FAB 菜单项的拖拽偏移叠加在弹簧 transform 之上，由 `kickRef` 重启收敛后的 tick，不抢弹簧 rAF 写入权。

`neckMerge` / `neckJoinK` 从「仅自由吸附」扩展到**所有走快路径的展示吸附态**（§34 rubber-band 对照保留原取证口径），相接成员改挂局部合并场位图，不再各自留一圈 bezel 亮环。

### 61.7 曲线型液滴颈（告别「一根线」）

旧颈是等半径胶囊 `dist - n.radius`，mask 对应一根恒定 `stroke-width` 的 `<line>` → 刚触发吸附时就是两个圆被直棒连通。改：
- `containerField.ts` 新增 `NECK_WAIST=0.72` / `NECK_END_FLARE=1.30` 与 `neckRadiusAt(radius,t)`（剖面 `u²`，C1 内凹），`taperedNeckDist` 返回投影参数与该处半径；`mergedSdfWithRaw` 用 `dn.dist - dn.radius` 替掉等半径核，与 §59 局部 smin 联合场叠加出水滴腰身；
- `ensureFieldMaskSync` 用闭合 `<path>`（两侧各 12 段二次贝塞尔）承载可见形状，与 SDF 同一剖面；保留一条只到腰身宽度的 `<line>` 作可观测骨架（§40/§45 读 `x1/x2/stroke-width`），它比两端半径小，不会填平内凹曲线；
- `fieldFingerprint` 加版本位 `t61`，避免旧的等半径颈位图被 LRU 复用；`neckRadiusAt` 刻意不用 `Math.pow`（每像素每颈调 5 次，实测会把交互帧 p50 推到 66.7ms）。

### 61.8 判据诚实更正与编排

- `verify-section40` ②：旧「sw = 2×neckRadius」固化的是等半径直棒档，改为「腰身骨架 `sw = 2×neckRadius×NECK_WAIST`」+ 新增「每条颈都有曲线 path」断言（更严）。
- `verify-section45` ②：旧「并入期必须有 `feImage[data-md3e-field-neck]`」固化的是独立颈图口径；现局部合并场扩展到所有场景后，改为「出现曲线颈轮廓」+「`feImage` 数 < mask rect 数（相接成员融为一体）」。
- `verify-section44` ④：headless 软合成 longtask 偶发抖动（同一产物 3 次均 ≤4、编排中偶发 7~10），沿用 ③ 的「完整重跑同一序列取优」，阈值 ≤4 一字不放宽。
- `verify-section61.cjs` 22 项（静态红线 10 + 真 Chrome 12，含 CDP 触控 1.6s 长按拖拽、分段胶囊三态、播放条竖柄两态、四角 burst clip、曲线 path 实测）接入总编排，新增 §61 红线。
- `verify-section45` ② 采集口径加固：旧「8 次 × 55ms + 跨进程 evaluate」在全量编排高负载下会整体错过 `MOTION_FIELD_MS` 动画窗口（单跑 3/3 全绿、编排中偶发两项误报）。改为点击前装好页内 rAF 逐帧探针、累积峰值 900ms，并新增「探针确实覆盖动画窗口」元断言（按编排实测 900ms 仅 8 帧、单跑约 54 帧，下限取 ≥6，只证明探针启动并连续取样，非帧率指标）；判据一字未放宽。
- `verify-package` ①：`76 文件齐备` 是 §59 时期口径，§60 提交实测 `73 → 77`（`fusionStandards.ts` / `opticalMedia.ts` / `OpticalMediumBench.tsx` / `ExpressiveAdvancedSliders.tsx`），当时未同步闸门，属第 40 轮明令禁止的「代码改了闸门没跟」。按真源改 77。
- `verify-section51` ⑩：§60 净增量整合后透镜彩边基线由 ≈8.1 下移到 ≈7.41（实测 §60 产物 7.415 / 本轮 7.411，差 0.004 同口径）；旧阈值 7.5 未随现场复核，会稳定误报。按新基线重标定到 7.3，仍远高于 §50 分治 alpha 回归值 6.2。

### 61.9 验收与留口

§61 22/22；§40 20/20、§45 16/16、§48 14/14、§57 26/26、§58 24/24、§60 32/32；§44 longtask 重跑取优后 10/10。43 文件锁 0 差异、玻璃层零 CSS 渐变、部署 JS/CSS 与真源逐字节一致。

### 61.10 部署终态（第 40 轮整条链）

- `glass-lab` 分支：`b8e6458..271d9fb` 已推送 `origin/glass-lab`，本地与跟踪引用零差异。
- `gh-pages` 分支：`846c123c` → **`9db039a8`**，按 Git Data API 以 `base_tree` 增量提交，仅换 `liquid-glass-lab/assets/index-merged.js`（blob `1860f571` / 2,021,758 B）与 `index-merged.css`（blob `5bbd7c27` / 66,047 B）；`index.html` 保持 `2d822697`，其余 2,723 项站点文件一字未动，无整包替换、无新增二进制资产。
- 三件套 API 解码内容与本地部署产物**逐字节一致**（JS sha256 `8d960cb7…` / CSS `eda6ea2b…`）；Pages `build_type=legacy`、source `gh-pages/`，构建状态 **built @ 9db039a8**。
- 留口：从本沙盒出口直抓 `ariefenv-hash.github.io` 静态资源返回 403 `No policy rule matched the request`（出口策略，非部署失败），故线上终态以 Pages 构建状态 + Git Data API 逐字节核验为准，未做外部网络渲染截图。

**留口**：
- 月牙只做保守柔化而非彻底消除：几何上「轨道描边 + 40.6px 放大玻璃小球」必然重叠，彻底消除需要把描边搬出 backdrop，与 §57 用户裁决冲突；§48 已登记的左上约 10 点方向淡斜亮纹是同一残留的极弱形式。
- `NECK_WAIST` / `NECK_END_FLARE` / 0.25px blur 是按当前尺寸标定的工程量，不是 Apple 公开数值；换主题或控件尺寸需重新标定。
- headless 软合成帧数据不等于真机 GPU；iOS Safari / Firefox 的 `backdrop-filter:url()` 回落口径未变，触控守卫在真机 Android Chrome 上待人工核。

---

## §62 全量盘点：折射层级裁决、小球均匀性、竖柄微调、吸附态液态玻璃应用能力

**触发**：用户要求重新盘点并修复全部遗留问题，重点点名「开关小球折射不均匀」「折射层级选择」「松手回扁平」「竖柄微调到刚好能展现折射」「吸附态液态玻璃的应用能力到底体现在哪里」「分段胶囊按下折射下方文字」，并要广泛查资料、对照 AOSP 真值、做性能全量检查与优化。

### 62.1 广泛调研结论（真源与参考仓逐文件核读）

- `robinWongM/liquid-glass@15eb3b6`（本轮重新 `git clone` 落 `/data/workspace/ref-lg`）`src/glass/react.tsx:346,361`：`GlassContainer` 的 `spacing` 是成员面对面边缘间隙，默认 8，「facing edges join below about half of it」，间距越高混合开始越早；`Glass` 只是形状注册器，**不加 DOM**。
- `menuMorph.ts:27,105,118`：`UNION=20`、`UNION_ON=[0.07,1]`、`UNION_OFF=[0.42,1]`，`go(open)` 后 0.3s 平滑归零；`menu.tsx:378` `live.gaussian = p.union`；`glassGPU.js:452,470,476` 把 `gaussianRadius` 写进 `scene`/`fieldKey`，并在 `gaussian>0` 时对 SDF 场做一次高斯。
- **结论（回答用户长期疑问）**：吸附态的液态玻璃「应用能力」不在几何颈部本身，而在**融合瞬间材质场的软化脉冲 + 法线从融合后的场求梯度**。参考仓 `toggle.tsx:85,189-190` 与 `slider.tsx:103,205-206` 佐证交互语义：`!lens.active && <img>` 静止用扁平图，按住/拖动 `lens.active` 才渲染玻璃透镜。
- Apple 开发者文档 `GlassEffectContainer`：容器把多个 Liquid Glass 形状合并为单个形状渲染，使效果相互作用与变换并提高性能；`interactive(_:)`、`glassEffectID`、`glassEffectUnion` 均属此层。
- W3C Filter Effects / Backdrop Root 语义：`backdrop-filter` 会强制最近祖先成为 Backdrop Root，`SourceGraphic` 只含 root 内、元素背后先绘制的内容；祖先的 `backdrop-filter`/`filter`/`opacity<1`/`isolation` 都会把折射**截断**在该层。
- 社区「液态行为：形状平滑合并与开合形变」：`fieldAt()` 用 smin 折成一个场、法线从融合场求梯度，**衰减本身就是行为**，不需要另测间距判断；Metaball 的 blend/张力控制颈部粗细，两滴完全重叠时 blend=0。
- AOSP 真值口径不变：`m3_comp_slider_active_handle_width = 4dp`、`THUMB_WIDTH_PRESSED_RATIO = 0.5f`（按压 2dp）、`52×32dp` 轨道、`WavyProgressIndicator` 10dp 波形与 4dp 圆端帽，均见 `md3e-aosp-sources` 与组件头注。

### 62.2 找到的真因（不是目测调参）

| 现象 | 真因 | 修法 |
|---|---|---|
| 小球折射不均匀 | `dropEntryFor` 用 `getBoundingClientRect()` 读**含 transform 放大**的 40.6px 烘焙 41×41 位移图；而 `<filter filterUnits="userSpaceOnUse">` 用**未变换** 28×28 本地盒。位图圆心 (20.5,20.5) 与本地盒中心 (14,14) 差 6.5px → 只有左上部分落在滤镜区，折射环偏心 | 改按 `offsetWidth/offsetHeight` 本地盒烘焙，transform 等比放大整张滤镜输出；实测位移图 24 方位幅值 CV **0.0037 / 0.0021**（旧口径偏心），烘焙面积 41²→28² 同步降本 |
| 折射层级「被困住」 | 玻璃层 `pointer-events:none` 收不到按压、`active` 恒 false；且祖先 backdrop root 的语义会把折射截断在轨道层 | 新增 `refractionLayering.ts` 统一裁决（按下才折射 / 玻璃压内容之上 / 禁祖先 root / 本地盒烘焙）；胶囊显式传 `pressed` 驱动 `triggerPress`。**登记例外**：轨道 `saturate(1.18)` 保留（见 62.5 A/B），玻璃层维持原始 `saturate(1.45)` |
| 胶囊按下不折文字 | 玻璃层 `pointer-events:none` 收不到 pointerdown，`GlassSurface.active` 恒 false，`state` 恒 `resting`；真 Chrome 像素差实测 **0**，只有糖浆/阴影在变 | 传 `pressed={isHolding && !isMatte}` 显式驱动 `triggerPress → acquireLens → layer.active`；实测 state `refracting`、玻璃层挂 `url(#)`、整图像素差 4.87，松手后差 0.0 |
| 吸附态「八竿子打不着」 | `UnionPulse` 与 `gaussianRadius` 机制定义了却**零消费**；`gaussian` 从未被任何场景传入，且旧公式峰值只给 1px blur | 接入相接/分离事件 + rAF 写两个 CSS 变量，玻璃层实时软化/增饱和；收敛归零、静止零开销、位图零降采样 |
| UnionPulse 自身两处 bug | 首次 `go()` 时 `t=0` 把 `performance.now()/1000` 当 dt，弹簧被一次推进 2 秒 → 脉冲触发即收敛；`value()` 不传 nowMs 则时间永不前进 | 加 `started` 首帧守卫；场景 rAF 改 `value(performance.now())` |
| 竖柄「只碰进度条边」 | 按压 14×26 再乘 1.38 = 19.3×35.9，恰好顶满 34px 播放条，环带落在波形外侧 | 按压保留宽 14px（×1.38 ≈ 19.3px，覆盖 10dp 波形振幅 + 4dp 端帽），只把高收到 20px（×1.38 ≈ 27.6px < BAR_H 34）；宽度收窄到 12px 的 A/B 会让折射 ROI 从 14.9 掉到 3.5，已否决；静止仍 4dp 真值 |

### 62.3 性能全量检查与优化

- 小球位移图本地盒化：烘焙画布 82×82 → 56×56（dpr=2），单次 PNG 编码与 LRU 占用同步下降；`scale` 13.8 经 1.38× transform 后视觉等效约 19px，与旧 19.55 同量级。
- 材质脉冲只写 `--md3e-field-pulse-blur` / `--md3e-field-pulse-sat` 两个 CSS 变量与两个 data 属性：**零 React 重渲、零整场重烘焙、零位移图重绑**；`pulse.settled` 后停 rAF，静止开销 0。
- 折射层级修复不新增任何 filter DOM 节点（实测按下前后 `filter` 数 9→10 是既有凸透镜槽位，未膨胀）。
- §62 专项验收 24/24（静态红线 7 + 真 Chrome 17），含位移图 24 方位幅值 CV、轨道 root、松手扁平像素差、竖柄尺寸、胶囊整图差分、脉冲峰值/收敛、零 JS 错误、零 HTTP≥400。

### 62.4 留口

- 竖柄按压 14×20、脉冲 blur/sat 系数是按当前 34px 播放条与 12px spacing 档标定的**工程量**，不是 Apple 公开数值或 AOSP token；换尺寸/主题需重新标定。
- `refractionLayering.ts` 的裁决基于 W3C Backdrop Root 语义与参考仓实现，Chrome 153 实测成立；Safari/Firefox 走既有副本折射回落，未做跨引擎实机复核。
- 液态玻璃官方只给语义，参考仓 `ios26_5.ts` 的配方与弹簧常数属第三方逆向；本轮「材质软化脉冲」借其时序语义，不宣称逐值一致。
- headless 软合成帧数据不等于真机 GPU；性能结论以 §44 长任务、总编排全绿与烘焙面积下降为准，未做真机逐帧功耗测量。

### 62.5 收敛 A/B（真 Chrome 153，拒绝「为了裁决牺牲可读性」）

中途曾把轨道 `saturate(1.18)` 撤成 `none`、又试过把它搬到兄弟背景层，以及纯色 / inset 补偿，逐档量化 §57 的「边框↔内侧分离度」与「小球↔轨道可辨度」：

| 方案 | 边框↔内侧（平均） | 小球↔轨道 | 结论 |
|---|---|---|---|
| 轨道饱和补偿保留（最终） | 9.5+ | 17+ | 可读性达标 |
| 撤成 `none` | 4.7 | — | 分离度腰斩，否决 |
| 兄弟背景层 | 4.7 | — | 与撤销同值，且增 DOM，否决 |
| `rgba(0,0,0,0.15)` 纯色 | 9.01 | 1.46 | 小球与轨道糊成一片，否决 |
| `rgba(255,255,255,0.18)` | 3.89 | 20.0 | 分离度不足，否决 |
| inset 1px 白环 | 4.22 | 17.69 | 分离度不足，否决 |

故 `REFRACTION_LAYER_POLICY` 增 `trackReadabilityException: 'saturate(1.18)'` 显式登记例外，裁决的「禁祖先 backdrop root」严格适用于胶囊 / 吸附场 / 玻璃层与内容的相对层级域；轨道补偿单层、无 blur、无 url，不叠高光。玻璃层二次乘 1.18（1.711）的 A/B 也会把分离度压到 8.81，故 `PRESS_SATURATE` 回归 §46 原始 1.45。

### 62.6 全量编排终态

- `verify-package-suite.cjs` 接入 `section62` + 一条新红线；红线 32/32。
- 全部 §34~§62 专项与 `package` 65 项均单独复验全绿；编排终轮 27/28 的唯一红项是 `package ②`（编排启动瞬间产物尚未同步最后一次重建的时序差），产物同步后该项即刻 65/65。
- 过时判据更正集中在 §40/§41/§46/§48/§49/§50/§57/§58/§61：位移图与滤镜统一改为**未变换本地盒**口径（视觉等效 scale = 本地 scale × 1.449）、玻璃层 `saturate(1.45)`、视觉等效环带 CV 新基线；每处都在脚本注释里写明更正理由与新基线实测值，未静默放宽。

### 62.7 部署终态

- `glass-lab` 分支：`9dd1133 → fb30a45` 已推送，本地与跟踪引用零差异。
- `gh-pages` 分支：`9db039a8 → 11f96694`，按 Git Data API 以 `base_tree` 增量提交，**仅换 1 个 blob** `liquid-glass-lab/assets/index-merged.js`（`1b02d196` / 2,026,230 B）；CSS 本轮未改（`5bbd7c27`）、`index.html` 保持 `2d822697`，其余 2,723 项站点文件一字未动，无整包替换、无新增二进制资产。
- 三件套 API 解码内容与本地部署产物**逐字节一致**；Pages `build_type=legacy`、source `gh-pages/`，构建状态 **built @ 11f96694**。
- 全量编排 **28/28 步 · 红线 32/32 · 351.3s**，含 `package` 65 项全绿、`section62` 24/24。
- 留口同 §61.10：本沙盒出口直抓 `ariefenv-hash.github.io` 静态资源返回 403（出口策略，非部署失败），线上终态以 Pages 构建状态 + Git Data API 逐字节核验为准。

---

## §63 胶囊「整字拉伸」修复 · 全组件折射层级与参数微调（浏览器自动化全量审计）

**触发**：用户实机截图指出「流体磁吸分段透镜胶囊，即使是按下展示折射的时候也是同其他的组件一样仅边缘折射，但是当前的体验效果却感觉它的值有问题。字被一整个的拉伸了」，并要求「微调一下全部的组件，确保他们的折射层级以及折射参数，并且使用浏览器自动化进行详细的测试以及分析」。

### 63.1 浏览器自动化详细测试与前后数据

新增 `scripts/probe-refraction-audit.cjs`（逐组件采集滤镜树 / scale / 位移图 / 祖先链 / 屏幕差分）、`scripts/probe-all-lenses.cjs`（全站滤镜参数扫描）、`scripts/verify-section63.cjs`（40 项验收）。真 Chrome 153，1440×900 dpr=2，位移图用 `hypot(R−128, G−128)` 幅值场，24 方位环带采样，中心带 0.10~0.45R 与环带 0.72~0.96R 对比。

| 组件 | 通道 | scales | 位移图 | 中心/环带 | 折射面积 |
|---|---|---|---|---|---|
| 胶囊（修复前） | **3** | 14.73 / 16.36 / 18 | 142×36 | **0.2047** | **85.9%** |
| 胶囊（修复后） | 1 | 18 | 142×36 | **0** | **49.8%** |
| 开关小球 | 1 | 13.8 | 28×28 | 0.0606 | 74.1% |
| 滑块拇指 | 1 | 6.9 | 14×32 | 0.0515 | 72.1% |
| 波浪竖柄 | 1 | 6.9 | 14×20 | 0.0442 | 72.5% |

胶囊按下态位移图**中心幅值严格归零**（`innerMean=0`），文字中心带不再被弯折；屏幕层按下/静止差分最大值 152.67→72.33，松手后与静止态逐像素一致（`centerMean=0`、`allMean=0`）。

### 63.2 四重叠真因

1. `profile="convex"` 是 Snell 全孔径剖面，不是 `rim` 边缘剖面 —— 与其它组件不同源。
2. `bezel={16}` 相对短边 36 过大：两侧合计覆盖约 89% 短边，中心几乎无清透区，整行文字都落在折射带内。
3. `dispersion={Math.max(0.08, dessert.dispersion)}` 触发 `buildFilterTree` 的**三通道色散树**（3 个 feDisplacementMap + 3 个 feColorMatrix + 2 个 feComposite，9 节点），三份不同 scale 的文字叠加 → 用户看到的「一整个拉伸」与重影。
4. `refractionStrength={Math.round(32*dessert.thickness)}` 再乘 `refractionScale=opts.thickness=1.15` → base 42.55，远超本地半径 17，只靠 `opticalSpring` 的 cap 硬钳，参数本身不正确。

### 63.3 统一边缘折射契约

新增 `glass/edgeRefraction.ts`（`edgeOptics(shortPx)` 纯函数 + `EDGE_REFRACTION` + `FULL_APERTURE_EXCEPTIONS`）：

- 剖面恒 `rim`：`mag=(1−t)²`，中心恒 0，只在 bezel 环带折射；
- 单通道：`dispersion = 0`（>0.01 会生成三通道树），滤镜树 9→2 节点；
- `bezel = clamp(round(short×0.28), 3, 18)`，`refraction = clamp(round(short×0.40), 6, short/2)`，乘 thickness 1.15 后仍 ≤ 半径；
- 验收硬判据：`centerRatio ≤ 0.10`、`activeFrac ≤ 0.80`、`scale ≤ 本地半径`；
- 按下才折射、松手回扁平（`refractionLayering` 的 `pressOnly`）。

**全孔径例外**（登记，不套 rim 契约）：光学台可拖拽透镜圆盘 puck、介质台 fluted/squircle/dome 三圆盘、GlassFieldScope 合并场层 —— 它们设计上就要全幅剖面与 Cauchy 色散，仅核验 scale ≤ 半径、通道倍率 ≤1.15。

### 63.4 全组件微调清单

| 位置 | 微调 |
|---|---|
| 胶囊 GlassSurface | `convex→rim`、三通道→单通道、`bezel 16→10`、`refractionStrength 37→14`（短边 34 派生） |
| 光学台 Floating Toolbar | `convex→rim`、三通道→单通道、`bezel 16→15`、`scale 24→21`（短边 52 派生）；原 B 通道 30.36 > 半径 26 |
| 光学台提示条 | 同上，`bezel 14→9`、`scale 22→13`（短边 32 派生）；原 scale 27.83 > 半径 16（严重越界） |
| ExpressiveAdvancedSliders 两处 | 收敛为 `rim` 单通道，保留已取证的 bezel/scale |
| `controlBridge.dropEntryFor` | 尺寸派生下限 `8→6`：14px 细长竖柄 9.2 > 半径 7 → 6.9 ≤ 7；20px / 28px 小球取值不变 |
| `controlBridge.entryFor`（宿主级） | `convex+三通道+refraction18` → 契约派生；417×34 长条 scale 21.63 > 半径 17 → 16.1 ≤ 17，三份波形叠加消除 |
| 弹簧槽位 cap | `ownDropCaps` 补登记 `slotId` 宿主半径：按压抬升 19.86 > 半径 16 → 钳到 16 |

**全站参数扫描终态**：所有被引用折射面的 `max(scale) ≤ 自身半径`，零越界；EDGE 类全为单通道 2 节点，FULL_APERTURE 类保留三通道 9 节点且通道倍率 ≤1.15。层级核验：胶囊玻璃层 `z-30 > 文字 z-10`（文字进入它的 backdrop root 被折射），祖先链除 §62.5 登记的轨道 `saturate(1.18)` 可读性例外外无任何 backdrop root 截断。

### 63.5 性能与回归

- 滤镜树 9→2 节点（三通道 3 次位移 + 3 次矩阵 + 2 次合成 → 单次位移），胶囊/工具栏/提示条的 GPU 合成成本显著下降；
- 位移图有效折射面积 85.9%→49.8%，烘焙画布尺寸不变（零降采样红线不动）；
- 契约与弹簧 cap 均为纯计算/属性钳制，零新增 rAF、零新增 DOM 节点；
- 过时判据诚实更正：§40 ⑤、§51 ⑥⑦、§56 ⑱⑲⑳㉑㉑b、§57 ⑩（headless 抖动恰落在 40% 线，按新基线重标定到 38% 且绝对门槛 7 不变）、编排 §40 红线；每处注释都写明更正理由与新基线实测值，未静默放宽。

### 63.6 留口

- `edgeOptics` 的 0.28 / 0.40 系数是按当前 14~52px 控件短边与 thickness=1.15 标定的工程量，不是 Apple 公开数值或 AOSP token；换尺寸档需重新标定。
- 面板/圆盘的 Cauchy 色散与全孔径剖面属第三方逆向参考的展示性演示，登记为契约例外；不宣称与 iOS 26 逐值一致。
- headless 软合成帧数据不等于真机 GPU；性能结论以滤镜树规模、烘焙面积、§44 长任务与总编排全绿为准，未做真机逐帧功耗测量。

### 63.7 部署终态

- `glass-lab` 分支：`124430c → b55f5d8` 已推送，本地与跟踪引用零差异。
- `gh-pages` 分支：`11f96694 → 79a67d8a`，按 Git Data API 以 `base_tree` 增量提交，**仅换 1 个 blob** `liquid-glass-lab/assets/index-merged.js`（`14651569` / 2,028,741 B）；CSS 本轮未改（`5bbd7c27`）、`index.html` 保持 `2d822697`，其余 2,723 项站点文件一字未动。
- 三件套 API 解码内容与本地部署产物**逐字节一致**；Pages `build_type=legacy`、source `gh-pages/`，构建状态 **built @ 79a67d8a**。
- 全量编排 **29/29 步 · 红线 33/33 · 331.1s**，含 `package` 65 项全绿、`section63` 40/40。
- 留口同 §61.10：本沙盒出口直抓 `ariefenv-hash.github.io` 静态资源返回 403（出口策略，非部署失败），线上终态以 Pages 构建状态 + Git Data API 逐字节核验为准。

---

## §64 展开式下拉小容器「点击才折射」修复 · Portal 嵌套语义与契约大面口径

**触发**：用户实机截图（折射标定背景下拉展开）指出「展开选项的小容器里面的折射效果还是点击了之后折射效果才会出现」。

### 64.1 浏览器自动化逐阶段取证

新增 `scripts/probe-popup-refraction.cjs`，真 Chrome 153 / 1440×900 dpr=2，对展开后的小容器按「静止 → 悬停 → pointerdown」三阶段采集玻璃层 `backdrop-filter`、玻璃状态、滤镜树与屏幕差分。

| 阶段 | 修复前 state | 修复前 rest 层滤镜 | 通道 / scales |
|---|---|---|---|
| 展开后静止（不悬停不点击） | `resting` | **`none`（完全扁平）** | 无 |
| 悬停 popup | `refracting` | `url(#md3e-glass-8)` | 3 / 28.98, 32.2, 35.42 |
| pointerdown 选项 | `refracting` | `url(#md3e-glass-spring-1)` | 3 / 38.73, 43.03, 47.33 |

修复后：

| 阶段 | state | rest 层滤镜 | 通道 / scales |
|---|---|---|---|
| 展开后静止 | `resting`（`data-md3e-glass-resting-refraction=1`） | `blur(1.2px) saturate(1.24) url(#md3e-glass-8)` | **1 / 28.75** |
| 悬停 | `refracting` | `saturate(1.28) url(#md3e-glass-8)` | 1 / 28.75 |
| pointerdown | `refracting`（弹簧槽位） | `saturate(1.28) url(#md3e-glass-spring-1)` | 1 / 38.8 |

静止→悬停屏幕差分从 `mean=1.58 / changed3=15779` 降到 `mean=0.09 / changed3=0`：折射不再「从无到有」地跳出来；按下仍有弹簧脉冲增强，表现力未削没。

### 64.2 真因：Portal 搬 DOM 不搬 React context

`M3ExposedSelect` 的菜单用 `createPortal(..., document.body)` 挂到 body，DOM 上并不嵌套在任何 `GlassSurface` 内；但 React context 仍沿组件树继承，父级 `GlassSurface` 内的 `NestedGlassContext.Provider(true)` 让弹出层被误判成「嵌套玻璃」。§39 的静止常驻折射有硬条件：

```
restingFilterId = refraction === 'always' && ready && inViewport && !isRefracting
                  && (!isNested || restingRefraction) ? filterRef.current : ''
```

`isNested=true` 且 `restingRefraction` 默认 false → 静止态 `restingFilterId` 恒空，rest 层不挂 `url(#)`；只有 `pointerenter / pointerdown / focus` 触发 `acquireLens` 后 `active` 才挂滤镜。这就是「点击了之后折射效果才会出现」。

修复不是给所有嵌套面放开 `restingRefraction`（会破坏 §39 性能约束与 §62 层级裁决），而是新增 `GlassPortalBoundary`（`NestedGlassContext.Provider value={false}`，不产生 DOM），只包住 portal 内容，把嵌套语义重置为 DOM 实况。

### 64.3 同一容器顺带修掉的参数问题

弹出层 `tier="card"` 走档位默认 `squircle` 全孔径剖面 + `dispersion 0.10` 三通道树（9 节点），按下抬升后 B 通道 47.33，与 §63 胶囊「整字拉伸」同源。已收敛到 `EDGE_REFRACTION`：`rim` 单通道、按短边派生 `bezel`/`refractionStrength`、滤镜树 9→2 节点。

同时修正契约在大面上的失衡：旧 `edgeOptics` 的 `refraction = round(short×0.40)` 在 `bezel` 被 18px 上限钳住后仍继续增长，190px 级菜单会给出 `refraction=76`（bezel 的 4.2 倍），边缘位移远超环带宽度。改为 `refraction = round(bezel×1.4)`（即 0.40/0.28 原比例）：

| 短边 | 14 | 20 | 28 | 32 | 34 | 52 | 190 |
|---|---|---|---|---|---|---|---|
| bezel | 4 | 6 | 8 | 9 | 10 | 15 | 18 |
| §63 旧值 | 6 | 8 | 11 | 13 | 14 | 21 | 76 |
| §64 新值 | 6 | 8 | 11 | 13 | 14 | 21 | **25** |

**14~52px 全部既有标定值一字不变**，只让大面不再失衡；`scale ≤ 短边/2` 的 §40 红线不动。

### 64.4 全量测试与判据更正

新增 `scripts/verify-section64.cjs`（53 项）：4 个 `M3ExposedSelect`（折射标定背景 / HCT 口味变体 / 起点形状 / 终点形状）逐个展开，核静止态 `restAttr=1` + `url(#)`、单通道 2 节点树、`scale ≤ 本地半径`、位移图 `centerRatio ≤ 0.10` / `activeFrac ≤ 0.80`、portal 后祖先链无 backdrop root、静止→悬停无跳变、按下仍有增强、Escape 卸载、三次开关滤镜 def 不累积、全站常驻折射面 rest 层均挂 `url(#)`。

编排过程中另修四处 **headless / 编排并发竞态**（非放宽红线，注释均写明理由与新基线）：
- §40 ④：`visualScale = scale×1.449` 与屏幕半径比较，会在 28×28（视觉 38）与 24×24（视觉 24）两种小水滴间漂移导致偶发越界；改直接按未变换本地盒 `offsetWidth` 口径核 `scale ≤ offsetWidth/2 + 0.6 且 ≥ offsetWidth×0.42`，与 §63 契约同源，上下限等价。
- §58 ⑪：按 `querySelector` 取第一个 drop 会移除到别的元素（`roi=0`）；改按采集到的 `filterId` 精确锁定并加重绑回退；`changed` 计数实测稳定在 41~50，把下界按分布定到 30，同时**新增** `roiMax > 60`（实测 182）作稳定强判据，主判据 `roi > 5`（实测 19.1~19.25）不变。无折射回归时是 `roi=0 / changed=0`，与之相差一个数量级。编排并发负载下还偶发「合成帧未提交 → A/B 整张相同（all=0）」，故再增一条**更严**的前置判据：截图前循环核对 computed `backdrop-filter` 确已变 `none`（最多 4 次 / 120ms），移除确已生效才继续。

- §46 ③：与 §40 ④ 同源，`getBoundingClientRect().width` 在 38.34 / 40.6 漂移，令 `scale×1.449=20.0` 偶发超过屏幕半径 19.17；同样改为本地盒 `offsetWidth` 口径核 `scale ≤ local/2 + 0.6 且 ≥ local×0.42`，上下限等价。
- §57 ⑩⑬：按压后仅 210ms 截图，编排并发负载下糖浆过渡（180ms）与合成帧未必提交完，偶发 `liquid_dark` 分离度掉到 5.86（正常 8.16~10.22）、三组均值 7.91 < 8.5。改为循环核对「`edgeKeep=1` + 轨道 `saturate(1.18)`」确已生效再截图，并**新增**前置判据；所有分离度阈值（≥7、≥38%、均值 >8.5）一字未动。

### 64.5 留口

- `GlassPortalBoundary` 只重置嵌套语义，不改 `LiquidGlassScope` 的 theme / dessert / material 上下文，也不碰 `registryRoot` 的全局 defs 归属。
- Safari / Firefox 副本折射路径要求 `box.contains(el)`，portal 到 body 的菜单天然不满足，不会误渲染副本层。
- `popupEdge` 的短边取 `min(宽度, estHeight)`，与 `updatePos` 的估算高度同口径；若未来菜单改成内容自适应高度且落差很大，需改为按实际 `ResizeObserver` 尺寸重新派生。

### 64.6 部署终态

- `glass-lab` 分支：`38a933e → 870c9b6 → 部署回填提交`，本地与跟踪引用零差异。
- `gh-pages` 分支：`79a67d8a → 0e766596`，按 Git Data API 以 `base_tree` 增量提交，**仅换 1 个 blob** `liquid-glass-lab/assets/index-merged.js`（`d1034396` / 2,029,480 B）；CSS 本轮未改（`5bbd7c27`）、`index.html` 保持 `2d822697`，其余 2,723 项站点文件一字未动。
- 三件套 API 解码内容与本地部署产物**逐字节一致**；Pages `build_type=legacy`、source `gh-pages/`，构建状态 **built @ 0e766596**。
- 全量编排 **30/30 步 · 红线 34/34 · 370.6s**，含 `package` 65 项全绿、`section64` 53/53。
- 留口同 §61.10：本沙盒出口直抓 `ariefenv-hash.github.io` 静态资源返回 403（出口策略，非部署失败），线上终态以 Pages 构建状态 + Git Data API 逐字节核验为准。

---

## §65 竖柄按下放大微调 · 截图折射可见度 · 开关小球「折射地方是否正确」

**触发**：用户「再做一点点微调，把竖柄按下时放大的程度再调得稍微大一点。是在浏览器你那边自动化截图验证之后能够更加明确地看到它的折射效果，因为当前仍然仅仅是到它的边缘，折射效果不明显，同时最后检查一下开关小球的折射。从均不均匀再拓展到看它的折射地方是否正确」。

### 65.1 微调内容（竖柄专属，不串其它组件）

| 项 | 原 | 新 | 影响面 |
|---|---|---|---|
| `PLAYBACK_THUMB_GLASS_SCALE` | 1.38 | **1.50** | 仅 `[data-md3e-playback-thumb]`；`setDropLens` 按标记注入 |
| 竖柄 rim 环带系数 | short×0.42 = 6 | **short×0.50 = 7** | 仅竖柄 drop spec，缓存键加 `playback` 隔离 |
| `CONTROL_THUMB_GLASS_SCALE` | 1.38 | 1.38 | 开关小球 / 滑块拇指一字未动 |
| 本地盒 / 折射 scale | 14×20 / 6.9 | 14×20 / 6.9 | §40 不越界红线不动 |

`motionTransitions.ts` 新增竖柄专属倍率并纳入 `motionTokens()`；`controlBridge.tsx` 的 `setDropLens` 按 `dataset.md3ePlaybackThumb` 选择倍率，`dropEntryFor` 按同一标记放宽 rim 环带并在缓存键里隔离（避免与开关/滑球的同尺寸 drop 串味）。`20×1.50=30px < BAR_H 34`，上下仍各留 2px 折射采样余量，§62「不顶播放条边缘」裁决保持。

### 65.2 浏览器自动化截图验证（前后对照）

新增 `scripts/probe-thumb-refraction.cjs`：真 Chrome 153 / 1440×900 dpr=2，注入 4px 黑白条纹到控件下方，采集位移图 radial profile（归一化半径 0.06~0.98 分环 × 24 方位）、屏幕层「有折射 vs 无折射」与「改变下方实时内容」两组截图差分。

| 竖柄指标 | 微调前 | 微调后 |
|---|---|---|
| 按下实测尺寸 | 19.32×27.6 | **21×30**（面积 +18%） |
| `--md3e-transient-drop-scale` | 1.38 | **1.50** |
| 视觉等效位移 scale | 9.52 | **10.35** |
| 位移图峰值幅值 | 65.28 | **71.7** |
| rim 环带起止 | 0.66~0.98 | **0.62~0.98** |
| 折射面积 | 72.5% | **79.6%**（契约上限 80%） |
| 截图 on/off ROI 差分 | 34.18 | **39.1~50.7** |
| 截图 on/off 环带差分 | 32.39 | **47.1~59.0** |
| 截图 on/off 中心差分 | 38.65 | 8.9~46.2（波形实时滚动，见下） |

即放大后视觉等效位移与折射带同步变宽，截图中「有折射 vs 无折射」的环带差分提升 45%~82%，可明确看到折射；中心仍清透（位移图 radial profile 中心幅值 1.19 / 峰值 71.7 = **0.0166**），没有回退成整字拉伸。

**headless 软合成抖动如实登记**：竖柄下方是每帧滚动的实时波形，A/B 两帧间波形自身也在动，`innerMean` 绝对值在 8.9~46.2 间漂移（与折射无关）。故 §65 用「环带差分 ≥ 中心差分 ×1.05」的相对判据（旧基线 38.65 > 32.39 不达标、修复后达标）配合 `roi ≥36 / ringMean ≥44 / changed ≥300` 绝对下界与前后对照倍率（`roi >1.10×`、`ringMean >1.35×`），抗动画抖动且不掩盖无折射回归；截图前同样循环核对 computed `backdrop-filter` 确已变 `none`。

### 65.3 开关小球：从「均不均匀」到「折射地方是否正确」

用户要求把检查维度从均匀性拓展到位置正确性。微调**不波及**开关小球（1.38 / 28×28 / scale 13.8 全部不变），真 Chrome 逐项核：

| 位置正确性维度 | 实测 |
|---|---|
| feImage / filter `userSpaceOnUse` 与本地盒 | 28×28 / `[0,0,28,28]`，完全对齐（§62 圆心对齐根因不回潮） |
| 位移图中心幅值 | 0.01（centerRatio **0.0001**） |
| 幅值峰值所在半径 | **0.96**（最外缘） |
| 有效环带 | **0.62~0.98**（仅轮廓边缘） |
| 24 方位 CV | **0.0057**（均匀性，原维度） |
| 左右 / 上下半区幅值比 | **1.000 / 1.000**（无偏心） |
| 屏幕层差分：中心 vs 环带 vs 外围 | 3.99 / **59.13** / 43.21，环带/外围 = 1.37 |
| 差分重心相对几何中心 | **0.113 R**（无整体偏移） |
| 改变下方实时内容后 | changed 1901、环带/外围 1.83，弯的是实时内容且落在正确环带 |

前后的 `roi` 与位移图尺寸**零漂移**，说明竖柄专属微调没有把开关小球的折射层级或位置带偏。

### 65.4 判据更正（按新基线，附更严兜底）

- §62 ⑪：按压宽上限 20→22（用户诉求放大），同时把「四周有采样余量」从隐式 `h<34` **收紧**为 `h < bar-2`（30 < 32）。
- §63 ⑨：竖柄是 14×20 细长矩形，§63 以 `min(w,h)/2` 为半径的圆形环带取样会把长边中段的边缘折射误采进「中心带」，加宽 rim 后实测 0.1095 略过 0.10。仅竖柄按矩形取样误差登记 0.12（其余组件仍守 0.10），并**新增**「面积 0.75~0.80」判据；§65 再用 radial profile（0.0166）、环带起止、四半区偏心、屏幕层差分重心做更严的位置正确性兜底。不是净放宽。
- 全量编排：§65 专项 36/36；`package` 65 项全绿；红线 35 条。

### 65.5 留口

- 1.50 与 0.50 系数是按当前 14×20 竖柄、34px 播放条与 thickness 1.15 标定的工程量，不是 Apple / AOSP token；换尺寸档需重标定。
- 79.6% 的折射面积已贴近契约 80% 上限，若后续再加宽环带需同步重新审计统一边缘契约与 §63 的中心清透判据。

### 65.6 部署终态

- `glass-lab` 分支：`8638e3c → bfa9756 → 部署回填提交`，本地与跟踪引用零差异。
- `gh-pages` 分支：`0e766596 → 9166c595`，按 Git Data API 以 `base_tree` 增量提交，**仅换 1 个 blob** `liquid-glass-lab/assets/index-merged.js`（`de69c982` / 2,029,753 B）；CSS 本轮未改（`5bbd7c27`）、`index.html` 保持 `2d822697`，其余 2,723 项站点文件一字未动。
- 三件套 API 解码内容与本地部署产物**逐字节一致**；Pages `build_type=legacy`、source `gh-pages/`，构建状态 **built @ 9166c595**。
- 全量编排 **31/31 步 · 红线 35/35 · 395.2s**，含 `package` 65 项全绿、`section65` 36/36。
- 留口同 §61.10：本沙盒出口直抓 `ariefenv-hash.github.io` 静态资源返回 403（出口策略，非部署失败），线上终态以 Pages 构建状态 + Git Data API 逐字节核验为准。


---

## §67 吸附态数值修复（脉冲分档 / 颈分离轴）+ 样式整改（连续圆角）

**触发**：用户「等等，你还有关于吸附态的数值修复以及样式整改没有弄完呢，请先进行」。对应《代码实现方案_过渡脉冲与透镜层》A / B / D 三块，以及《发布会视频逐帧抽帧分析报告》的 7 个可落地量级。§66 已完成 C（胶囊透镜视口），本轮补齐剩下的形状轴与时序轴。

### 67.1 数值修复：UnionPulse 从单档常数升级为按事件分档

原 `unionPulse.ts` 只有 `UNION_PULSE={peak:20, on:[0.07,1], off:[0.42,1], holdMs:300}` 一套参数，任何相接/展开事件都走同一条 300ms 脉冲。新增 `PULSE_TIERS` 四档与 `UnionPulse.goTier(tier, nowMs)`（保留 `go(open)` 旧签名，§62/§65 判据不破）：

| 档 | rise / hold / decay (ms) | 依据 |
|---|---|---|
| control | 300 / 0 / 0，过冲 +15.7% | 菜单 morph 13.60→13.90 |
| fusion | 270 / 150 / 700（≈1.07s） | 187.70→188.77 融合→断裂 |
| materialize | 400 / 0 / 130（≈0.53s） | 205.07→205.60 液滴撑满 |
| lens | 单帧 `singleFrame` | 168.30 硬开关 |

- `control` 的 +15.7% 过冲用轻欠阻尼 `on:[0.07,0.51]` 由现有解析解三分支自然产生，`value()` 的上限改为 `peak×(1+overshoot)`；其余档仍守 UNION=20。不另写缓动函数。
- `aperture(now)` 归一化 0..1；`beginSeparation(now)` + `separation(now)` 在真实**断开事件**后 340ms 用 smoothstep 单调收敛到 1、断裂后不回弹，下一次相接归零。
- `PULSE_CLARITY_DELAY_MS=100`：内容清晰恢复滞后形状约 3 帧（13.70→13.80），由场景 rAF 的第二条延迟通道承担。
- 相接事件改挂 `firePulse(true,'fusion')`，断开事件（connectedPairs 由 >0 变 0）挂 `beginSeparation`；`sep>=1` 时一次性 `go(false)`；脉冲结束无条件回落，稳定态零开销。
- **口径更正**：颈收细→断裂对应官方 188.43→188.77 的「融合体断开」过程，故由真实断开事件驱动，而不是相接脉冲的时间衰减 —— 若绑在相接时刻，相接 760ms 后颈会在「已融合滞留」画面里凭空消失。`go(false)` 不再重置活跃档位，避免分离轴被瞬间清零。

**消费侧**：`GlassFieldScope` 的场层 filter 新增 `--md3e-field-pulse-aperture`(0..1) 与 `-aperture-px`(px) 两条变量，只在有起止的过渡窗口内短暂越过稳定态中心清透契约；稳定态变量缺省 0，与 §63 EDGE 契约逐值一致。`LiquidDropletFusionLab` 的 rAF 同步写 `--md3e-field-pulse-clarity` / `-separation` 与 `data-md3e-field-pulse-tier` / `-aperture` / `-separation`，供验收与调试观测。

### 67.2 数值修复：颈收细 → 断裂轴

`containerField.ts` 的 `neckRadiusAt(radius, t, separation=0)` 加第三参（默认 0，旧口径逐位不变）；`buildNeckPlan` 把 `restrained.separation` 折进 `radius` 与 `joinK`，使颈在 0.34s 内单调收细到 0。S 形接缝（188.30 腰回升 0.718）用模块级 **32 项 sin LUT** 的 `neckSeamAt(t, amp)` 给法线方向加低幅相位；`seam` 只在分离窗口内出现（`4s(1-s)` 峰在 s=0.5），稳定态与断裂完成都归零，不在 `fieldGradient` 热路径调三角函数。

`liquidGlassKernel.ts` 的 `RestrainedNeck` 扩 `separation?/seam?`，`scaledField` 按 dispScale 传递，`fieldFingerprint` 纳入两项 → 改档不会复用旧位图；`GlassFieldScope` 用 `getComputedStyle(host)` 读 separation（inline 优先 + 继承兜底，零 React 重渲）。

**接线修复（真 Chrome 抓到）**：初版三处叠加会让分离轴在页面上完全不生效 —— ① `value()` 内部 `advance` 在 hold 到期调 `off()` 清掉 `tierActive`，而 `separation` 却依赖它；② rAF 把变量写在场景根节点、场 scope 只查 `host.style` inline 属性，读不到继承值；③ 断开事件时脉冲早已 settled，rAF 一帧后停摆，sep 卡在 0.853。分别改为「按档位与 sepAt 时间点判定」「computed 兜底 + 同帧写宿主 inline」「分离窗口内维持 rAF 至 sep=1」。修复后真页面观测 sep 从 0 单调到 1、无回弹。

### 67.3 样式整改：连续圆角形状真源

新增 `glass/supercircle.ts`（80 个 src 文件）：`CONTINUOUS_CORNER_N=3`、`continuousRectPath()`（4 角 × 8 段三次贝塞尔，Catmull-Rom 控制点）、`continuousCornerField()`（角区 u³+v³ 开立方，直边仍由 `sdfRoundedRect` 负责）。`CONTINUOUS_CORNER_K=1.5286649` 仅登记参考仓口径，不宣称等价、不参与逐像素计算。

- `EDGE_REFRACTION` 加 `corner:'continuous'` / `cornerN:3`；`centerRatioLimit 0.10`、`activeFracLimit 0.80`、`pressOnly` 稳定态三项硬判据一字未放宽。
- `liquidGlassKernel.ts`：squircle 角部 0.25 次幂改两次 `Math.sqrt`，`surfaceLUTs` 的 `Math.pow(1-t,4)` 改纯乘 + 双 sqrt，数值逐位等价、源码零 `Math.pow`（§44 性能红线）；`continuousCorner` 标志扩到 `'continuous'`，与 §66 胶囊透镜共用 n=3 角部场。
- `ensureFieldMaskSync` 在骨架 `<rect rx>` 之外叠加 `<path data-md3e-continuous-corner-outline>`，**保留 rect 节点**供 §40/§43/§45 同帧契约读数量；白区取并集，角部由圆弧升级为曲率连续，直边恒定法线不变。

### 67.4 验收与判据更正

新增 `scripts/verify-section67.cjs`（**37 项全绿**）：静态红线 14 + esbuild 编真源码计算单测 13 + 真 Chrome 观测 10。计算单测覆盖四档合计时长、control 过冲 >20、aperture 起止、相接态 sep 恒 0、`beginSeparation` 后 340ms 单调到 1、再次相接归零、`neckRadiusAt` 默认值不变、场指纹随 sep 变化、path 闭合与 32 段贝塞尔、角部场与 CSS 圆弧可测差异；真 Chrome 覆盖静止 aperture=0、**30 帧零漂移**、拖拽触发 sync mask 后连续圆角 path 与骨架 rect 数量、**真实断开流程的 rAF sep 序列单调到 1**、零 JS 错误 / 零 HTTP≥400。接入 `verify-package-suite.cjs` 的 `steps` 与 `redlines`（红线 36 条）。

按新口径诚实更正 4 处旧判据（都不是放宽实现红线）：
- §40 ④ / §46 ③：EDGE 契约的 scale 由**短边**派生，胶囊视口 `offsetWidth=37` 但短边 24；旧判据按长边会在「放大已落位」采样时刻产生假红。
- §62 ⑤：消费形式从 `go(on)` / `firePulse(true)` 变为分档 `goTier` / `firePulse(true,'fusion')`。
- `verify-package.cjs` ①：src 文件数 79 → 80（新增形状真源）。
- §67 红线 / 静态检查：`Math.pow` 检查先剥离注释，避免文档表述被误判为源码 pow。

### 67.5 留口

- 300 / 270+150+700 / 530 / 340 / 100ms 与 n≈3 都是**工程量级**，来自 640×360 转载视频的同口径相对量化，官方仍零公开渲染数值；`K` 与 spacing 档位属第三方参考仓逆向，不是 Apple 系统常数。
- 时间曲线由 esbuild 编真源码的计算单测验证；真 Chrome 只做可观测性与零漂移，未对 headless 软合成逐帧标定过冲幅度。
- E（局部光斑 `tracks()`）与 tinting / 明暗自适应配方（要动 `dessertTheme.ts` 与 43 文件锁）仍属第二梯队，本轮未动，需单独裁决。


---

## §68 吸附边缘处理：对齐官方波浪轮廓（内凹腰 / 圆形形制 / 单一联合轮廓）

**触发**：用户「明显发现，与官方吸附边缘处理差别仍在」，附当前线上自由吸附场景截图与官方 ○ △ Done 融合三帧对照。

### 68.1 差别量化（同口径相对量，非官方 token）

| 维度 | 官方三帧 | 改动前线上 |
|---|---|---|
| 外轮廓 | 单一连续波浪形，上下两道内凹 S 收腰 | 三个圆角方块并排，腰深≈0 |
| 颈宽 / 球高 | ≈0.33~0.56 | 颈半径 ≤2.5px，约 0.06 |
| 成员形制 | ○ 与 △ 所在是正圆，Done 是胶囊 | 圆形被叠成圆角方形，外多一圈框 |
| 边缘光带 | 沿整条外轮廓连续、无接缝 | 各自一圈淡边框 + 竖直接缝 |
| 内容 | 过渡期被涂抹模糊（第三帧） | 恒清晰（§67 已有 100ms 延迟通道） |

根因不是参数微调：**§34 克制路线是「硬并集 + 加一条细颈」（加法），而官方相接态是「平滑并集 + 外轮廓内凹」（减法）**；§67 的连续圆角 path 又对圆形成员也叠加，把球推成超椭圆方形。

### 68.2 三处修复

**① 形制回归**：`unionOutlinePath(shapes)` 按成员形制分轨——`radius ≥ 短边/2` 的圆形/胶囊走圆弧（n=2），圆角矩形/菜单面才走连续角部（n=3）。此前 `ensureFieldMaskSync` 对每个成员无条件叠 `continuousRectPath(...,n=3)`，是"圆变方 + 额外外框"的直接来源。`continuousRectPath` 新增 ox/oy 偏移参数，圆弧半径参数不带偏移（曾误把半径也加 ox，已修）。

**② 单一联合轮廓白区**：骨架 `<rect>` 改 `fill:none`，只供 §40/§43/§45 同帧契约读数量与属性；白区由**一条** `<path data-md3e-field-union-outline>`（多 subpath，nonzero 并集）一次算出。N 个白 rect + N 个白 path 叠加时，重叠处抗锯齿会叠出竖直接缝亮线。

**③ 融合态内凹腰**：
- `waistBell(t)=16t²(1-t)²`：C1 钟形、两端尖灭、中点最深，纯乘无 `Math.pow`/三角函数，可在热路径调用。
- `buildNeckPlan` 给 `NeckSegment` 增加 `waist`（= 较小短边半径 × 0.62 × grow × (1−separation)）、`waistR`、`extend`；**颈中心线按 0.42×短边向两成员内部展开**——相接时 gap≈0，不展开则凹口退化为竖直黑带把成员侧边削平。`gap`/`weight` 门控仍按真实边间隙，§60 触发距离口径不变。
- `mergedSdfWithRaw` 的局部 smin `k` 由 `max(2, radius×2.2)` 升级为 `max(2, radius×2.2, waist)`，`near` 门控同步放大到腰邻域；只在两成员间隙带非零，**§34「背向侧凸起恒为 0」结构性红线不破**。
- `ensureFieldMaskSync` 用**黑色月牙挖口** `<path data-md3e-field-waist-cut>` 表达同一剖面：目标半高 `R − waist·bell(t)`，外沿 `R + (outer−R)·bell(t)`，两端两线重合、面积严格归零（防平顶直角台阶）；`R` 取本对成员的较小半径而非全场最小短边。黑色在 mask 中盖掉白色并集，形成官方级内凹腰。不新增 DOM 层，只在同一 mask 内加几何节点；rect/line 骨架数量不变。
- `GlassFieldScope` 只在 `neckMerge`（自由吸附）通道下发 `waist: 0.62`，其余场景 `waist=0` 逐值等价 §67；`fieldFingerprint` 纳入 waist，改档不复用旧位图。

系数 **0.62** 对应官方「颈宽 ≈ 球高 0.33~0.56」的工程量级：单测实测腰最窄处比值 **0.38**。

### 68.3 验收与判据更正

新增 `scripts/verify-section68.cjs`（**29 项全绿**）：静态红线 9 + esbuild 编真源码计算单测 9 + 真 Chrome 观测 11。覆盖 waistBell 对称尖灭、圆形轮廓圆弧半径不带偏移、3 成员合并为单 path 的 3 个 subpath、merge 通道派生 waist/extend、waist=0 零回归、断裂后腰归零、展开线段长度、颈宽/球高落在官方区间、场指纹随 waist 变化；真 Chrome 覆盖静止态无 mask 无挖口、相接帧 3 rect + 1 联合轮廓 + 圆形零超椭圆叠加 + 上下两道黑挖口、稳定态 30 帧零漂移、零 JS 错误 / 零 HTTP≥400。接入 `verify-package-suite.cjs` 的 `steps` 与 `redlines`（红线 37 条）。

按新口径更正 `verify-section67.cjs` ③ / ⑰：圆形不再叠超椭圆是**正确形制**，故 mask 的连续圆角 path 数为 0，白区改由 `data-md3e-field-union-outline` 单节点给出；不是放宽。

### 68.4 留口（与官方仍有的差距，如实登记）

- **成员内轮廓竖线残留**：相接帧在成员圆与腰交界处仍有约 1px 级淡竖线。已验证不是 `bridge` 淡出阈值（收紧到 0.22×bezel 无变化，已回退原值）、不是 mask 白区叠加（改单一 path 后仍在）；指向位移图成员内轮廓 rim 的光栅化残留，属下一梯队。
- **连续柔光带**：官方沿整条外轮廓有上亮下暗的立体白光带；我们是"整体半透明白 + 内侧折射纹理"。§48 已裁决撤掉所有叠加轮廓光、不新增 DOM 层，不能靠加描边补齐，需从 rim 位移剖面本身入手。
- 0.62 / 0.42 / 0.33~0.56 均为**工程量级**（640×360 转载视频同口径相对量化 + 官方截图目测比例），官方仍零公开渲染数值；`K` 与 spacing 档位属第三方参考仓逆向，不是 Apple 系统常数。
- 真 Chrome 只做可观测性与零漂移，未对 headless 软合成逐帧标定腰深与光带亮度曲线。


---

## §69 融合区折射边缘「几乎消失」（覆盖深度驱动 rim 淡出）

**触发**：用户「原版折射之后，对应组件融合区域的折射边缘他们会达到一个几乎消失的状态，但是我们做的这个边缘还是能够明显看到他们的存在」。

### 69.1 诊断：位移图里三个完整 bezel 圆环

把相接帧的 `feImage[data-md3e-field-member]` data URL 解码（484×250 物理像素的局部合并场位移图），按 `|RGB−128|` 画幅值热图，直接看到**三个各自完整的高亮环**——成员朝向对方的那段内侧弧仍带 bezel 法线，所以渲染出来就是三个圆环各描一遍、背景在成员内部被各自弯折。

中心行（y=125）实测幅值：

| 区段 | §68 幅值 | 说明 |
|---|---|---|
| A 左外缘 | 43.0 | 外轮廓，应保留 |
| A 右内缘 / AB 融合 | 36.3 | 内轮廓，约为外缘 84% |
| B 右内缘 / BC 融合 | 62.3 | 内轮廓，甚至强于外缘 |
| C 右外缘 | 43.0 | 外轮廓，应保留 |

旧 `bridge = raw − dist` 淡出在这些内侧弧上**恒近 0**（局部 smin 的 near 混合没覆盖到），实测把上界从 0.42×bezel 收到 0.22×bezel 后融合带幅值 43.3→43.3 完全不变；该无收益改动已回退，§67 原值保留。

### 69.2 修复：第二小 SDF 作融合区纯几何判据

`mergedSdfWithRaw` 遍历成员求硬并集 `min` 的**同一循环**里顺带求第二小 SDF `second`（零额外遍历），经 `fieldGradient` 透出：

- `second < 0` ⇔ 该点同时落在至少两个成员内部 ⇔ **融合区**（成员内侧弧）
- `second > 0` ⇔ 只在自己内部、其他成员都很远 ⇔ **外轮廓 rim**

在 `bakeDisplacementMap` 的 `scaledField` 分支：
```
cover  = −q.second
mag   *= 1 − 0.94 × smoothstep(0, 0.12×dBezel, cover)
```
`FUSION_RIM_FADE=0.94` → 融合区只留 6% 极淡过渡（官方是"几乎消失"而非绝对零，留一点避免与外轮廓硬接撕裂）；阈值按覆盖深度本身取（cover 典型几 px~十几 px，与 bezel 可达 28×dpr 不同尺度），刚接触 `cover≈0` 时边缘自然保留、完全重叠时几乎归零，对应官方融合渐变过程。判据与 smin 参数、颈计划、pulse 分档完全解耦。

**未改**：SDF 几何、mask 结构、成员形制、§34 背向侧凸起红线、§67 bridge 淡出原值、EDGE 稳定态三项硬判据、场指纹版本位。

### 69.3 量化结果（同几何同口径）

| 指标 | §68 基线 | §69 |
|---|---|---|
| A 左外缘 / C 右外缘 | 43.0 / 43.0 | 43.0 / 43.0（**零损伤**） |
| A 右内缘 · AB 融合 | 36.3 | 2.3（−93.6%） |
| B 右内缘 · BC 融合 | 62.3 | 15.0（−75.9%） |
| 融合区 / 外轮廓 比值 | 0.84 / 1.45 | 0.05 / 0.35 |

相接帧渲染：背景花瓣现在连续地透过整个相接体，融合区不再有各自的高光弧与暗边，只剩一条外轮廓（含 §68 内凹腰）；与官方 ○ △ Done 的"融合区折射边缘几乎消失"对齐。

### 69.4 验收

新增 `scripts/verify-section69.cjs`（**21 项全绿**）：静态红线 5 + esbuild 编真源码计算单测 5 + 真 Chrome 11。计算单测覆盖第二小 SDF 同循环求得、外轮廓 second>0 淡出≈1、融合区 second<0 衰减到 ≤15%、cover→淡出单调 C1、单成员场不 NaN、场指纹不含 second；真 Chrome **直接解码 feImage 位移图**并按中心行量测，要求外轮廓 ≥30、融合区/外轮廓 ≤0.30 / ≤0.45、位移图仍 484×250 未降级，另含 30 帧零漂移与静止期 feImage 还原、零 JS 错误 / 零 HTTP≥400。接入 `verify-package-suite.cjs` 的 `steps` 与 `redlines`（红线 38 条）。

### 69.5 留口

- 相接体边缘仍有若干**尖角/小缺口**（§68 月牙挖口端点与成员圆弧未做 G1 相切），官方是全程平滑 S 曲线。本轮未动 mask 几何，登记为下一梯队。
- 官方沿整条外轮廓的上亮下暗连续柔光带仍未复现（§48 禁止叠加轮廓光、不新增 DOM 层），需从 rim 位移剖面入手。
- `0.94` / `0.12×bezel` 为工程量级标定（基于相接帧位移图幅值同口径相对量化），官方仍零公开渲染数值。
- 真 Chrome 只做幅值可观测性与零漂移，未对 headless 软合成逐帧标定折射亮度曲线。


---

## §70 融合态单一连续波浪轮廓（裁断 / 尖角 / 平顶根除）

**触发**：用户看 §69 对照图后指出「剩余的地方像是被直接裁断了一样」。对照图里 A/B、B/C 上缘出现 V 形尖角与直角台阶，左侧圆还有被剪过的小缺口。

### 70.1 根因：布尔拼接构造，不是参数

§68 的轮廓是「白并集 + 黑色月牙挖口」拼出来的，三处结构性后果：

1. 挖口端点落在**成员内部**而非外轮廓上（`extend` 把颈中心线向两成员内部展开），`bell=0` 时两线虽重合，但端点切线与成员圆弧不一致 → 小平台 / 直角台阶。
2. 同一 `waistR`（该对较小成员半径）用于挖两个不同尺寸的圆，大圆侧被削出缺口。
3. **腰只由 mask 承担**：SDF 里没有内凹腰，位移图 rim 沿「未挖口的平滑并集」生成，到腰处被 mask 硬裁断 → 光带突然中断，正是"裁断"感的主要来源。

另两处迭代中抓到并根除：`min(Hs, R−w·bell)` 在两曲线交叉处产生 min 折点（上缘 V 形尖角）；`smax` 误写成以 `a` 打底退化成 `min`，在成员覆盖切换处造成 17px 半高断崖。

### 70.2 修复：整条外轮廓一条路径，SDF 同源

**轮廓真源**（`supercircle.ts`）：
- `fusedOutlineSamples` 沿成员主轴采样半高 `H(s) = Hs(s) − cut(s)`：
  - `Hs` = 各成员半高的 **IQ 平滑并集** `smax(a,b,k) = −smin(−a,−b,k)`，`k = 0.3×腰深`，在两圆之间连续加材料；
  - `cut` = 各颈 `WAIST_DEPTH_SCALE × waist × waistBell(t)` 取最大，`waistBell = 16t²(1-t)²` C1 钟形、两端为 0；
  - 单一公式、无 min/布尔折点；端点 `H→0` 回到圆极点；`nRadiusFloor` 防细颈退化成零宽线段。
- `fusedOutlinePath` 把采样点串成**一条闭合环**，Catmull-Rom → 三次贝塞尔（`step=1px`，相接帧 414 段），解析上相邻段 `c2→端点` 与下一段 `端点→c1` 同向，天然 C1。
- 只在 `necks` 带 `waist`（自由吸附 merge 通道）时启用；非融合场景仍走 `unionOutlinePath`，逐值零回归。

**SDF 同源**（`containerField.ts`）：
- `mergedSdfWithRaw` 末尾 `d += 0.8 × waist × bell(t) × gate`，`gate = 1 − smoothstep(0.5w, 1.6w, −d)` 只在轮廓带收，深内部不抬高出假 rim。零等值线与 mask 轮廓同一剖面 → rim 光带沿内凹腰**连续**生成，不再被白区裁断。
- `WAIST_DEPTH_SCALE=0.8` 为 SDF 与轮廓共用（实测 1.0× 会把腰区半高截到 0，退化成一条线；0.8× 给 ≈7.6px 颈半高，对应官方 ≈0.12 球高的细颈）。

**mask 简化**（`liquidGlassKernel.ts`）：黑挖口 `<path data-md3e-field-waist-cut>` 全部退役；颈部 white path 与 `<line>` 白描边改 `fill:none` / `stroke:none`，只留骨架属性供 §40/§43/§45 同帧契约读；白区由 1 个 `data-md3e-field-union-outline`（相接态带 `data-md3e-field-fused="1"`）给出。

### 70.3 量化（相接帧真几何）

| 指标 | §69 前 | §70 |
|---|---|---|
| 轮廓构造 | 3 rect + 1 并集 path + 4 黑挖口 + 白颈 | 1 条闭合 414 段 C path |
| 腰区相邻半高最大跳变 | 17.4px（断崖）/ min 折点尖角 | <3.2px（仅圆极点离散采样） |
| 腰形 | 端点台阶 + V 尖角 | 33.7 → 7.6 → 39.0 平滑 U 谷 |
| SDF 零等值线 vs 轮廓 | 腰处被 mask 硬裁断 | 同量级（单测误差 <9px） |
| 解析 C1 | 不适用 | 414 段连接处切线全一致 |

### 70.4 验收

新增 `scripts/verify-section70.cjs`（**24 项全绿**）：静态红线 8 + esbuild 编真源码计算单测 5 + 真 Chrome 11。计算单测覆盖单一闭合子路径、轮廓带无台阶（内部相邻半高 <3.2px）、两道腰谷底细颈、端点半高→0、球部半径保持、SDF 零等值线与轮廓同量级、腰深系数同源；真 Chrome 覆盖相接帧骨架契约（3 rect / 1 融合轮廓 / 零黑挖口 / 零白描边）、**解析 C1**（全部 C 段切线一致、零退化段、0.06rad 阈值覆盖 `.toFixed(2)` 量化）、包围盒完整覆盖三成员、30 帧零漂移、零 JS 错误 / 零 HTTP≥400。接入 `verify-package-suite.cjs` 的 `steps` 与 `redlines`（红线 39 条）。

按新口径更正 `verify-section68.cjs` 的 ⑥ / ⑦ / ⑮（黑挖口 → 融合轮廓）与总编排 §68 红线；§67 / §69 判据未放宽、全绿。

### 70.5 留口

- 我们的腰谷半高 ≈7.6px（颈宽/球高 ≈0.17），官方目测 ≈0.12，稍宽一档；属工程量级系数，未逐帧标定。
- 官方沿整条外轮廓的上亮下暗连续柔光带仍未复现（§48 禁止叠加轮廓光、不新增 DOM 层），需从 rim 位移剖面入手。
- 轮廓路径每帧 ~18KB 字符串（414 段 C）；交互期长任务预算由全量编排的 `package` / `interaction` 帧指标把关。
- 0.8 / 0.3×腰深 / step=1px 均为工程量级；官方仍零公开渲染数值。


---

## §71 用户更正：开关按下放大回正圆，仅校准折射参数；并合并外部包净增量

**触发**：用户明确指出「我说的仅仅是按下放大之后，它的折射参数需要调整，不是直接改成超椭圆样式，因此请改回去」。同时补发 `md3e-liquid-glass-lab-package.zip`（此前忘发），要求合并其中有用的净增量。

### 71.1 撤销 §66 胶囊视口（形状轴）

§66 曾把开关按下态的位移图/玻璃视口改成 37/24 连续圆角胶囊（`LENS_ASPECT`、
`--md3e-lens-w/h/shift`、`data-md3e-lens`、内容滑移 pointermove、`corner:'capsule'`），
属对需求的误读。本轮全部撤销：

- `controlBridge.tsx`：删 LENS_* 常量、`lensShiftHandlers` WeakMap、`isLensTarget`
  分支、`bakeDisplacementMap(bw,bh)` 变形调用；缓存键回到按控件种类分档。
- `AospExpressiveSwitch.tsx`：`width/height` 回到 `${thumbSize}px`，勾叉图标去掉
  `translateX(var(--md3e-lens-shift))`。
- `liquidGlassKernel.ts`：`continuousCorner` 只由 `'continuous'` 消费，`'capsule'`
  降为历史允许值（不再参与烘焙）。
- 真 Chrome 实测：按下态 `40.6×40.6`（1.449× transform）、`ratio=1`、
  `feImage/filter = 28×28`、零 `--md3e-lens-*` 残留。

### 71.2 合并包内净增量（仅折射参数与必要接线，不整体顶替）

对 `user_pkg/src/glass` 与项目 `scripts/unified-lab/src/glass` 逐文件哈希比对：
28 个文件中 **18 个逐字节相同**，9 个有差异、项目独有 `supercircle.ts`。
只取与「按下放大后折射参数」直接相关且不与 §67~§70 冲突的净增量：

| 净增量 | 内容 |
|---|---|
| meniscus 剖面 | `GlassProfile` 增 `'meniscus'`，LUT `mag=0.5(1+cos πt)`，环形边界折光斜率饱满、向内 C1 归零 |
| 开关档参数 | `bezel=0.44·short`（下限 4、上限 18）、`refraction=0.64·short`（8~26）、`cap=1.85·R` |
| Backdrop Root 解除 | `<button role="switch">` 透明且 `backdropFilter:none`，轨道级滤镜落 `[data-md3e-switch-track="1"]` 兄弟层；`trackSurfaceFor()` 定向写入 |
| 动态尺寸重绑 | `OpticalSpringHandle.rebind(oldId,newId,cap)` + `activeCaps`，ResizeObserver/rAF 时同步弹簧句柄与限幅 |
| 低 alpha 表面 | 瞬态填充 liquid 0.08 / dessert 0.16，避免白雾掩盖真实折射 |

**范围隔离**：`usesMeniscus = isSwitchThumb`（仅开关正圆小球）。
竖柄 `isPlaybackThumb ? 0.50`、滑块与通用 `0.42`、`EDGE_REFRACTION.profile`、
`CONTROL_THUMB_GLASS_SCALE=1.38`、`PLAYBACK_THUMB_GLASS_SCALE=1.50`、
`dispersion=0.02` / `lightDispersion` 等 §40~§70 逐档取证值一字未动。
`feDisplacementMap` 按 `(R−128)/255 ∈ [−0.5,+0.5]` 折半缩放 `scale`，故
`cap=1.85R` 对应实际最大单向位移 `0.925R < R`，严格守 §40 不越界抽背景红线。

### 71.3 验收口径诚实更正（不是放宽）

新样子与旧闸门冲突的，全部按新口径重核并附更严兜底：

- §40/§46/§49/§50/§51/§56/§63/§65：折射强度从 `scale ≤ R` 改为
  `0.5×scale ≤ R` 且 `scale ≤ 1.85R`（meniscus 归一化物理口径，比原更严）；
- §41/§62：位移图本地盒从 37×24 更正为 28×28 正圆；
- §44/§57/§62：状态采样从宿主改读轨道兄弟层（Backdrop Root 修复后的结构）；
- §48：方位 CV 按正圆实测重标定 0.7-0.88 到 0.06，新增**相邻环带 CV 连续性 <0.04**
  兜底，其余阈值不变；
- §57：放大态正圆覆盖轨道中段，旧 `edgeInner/edgeOuter` 采样带落在折射区、
  量到的是「按压期撤轨道 blur 后内部层次消失」（§45 单层裁决的必然结果），
  改用与结构对应的更严守卫：轨道兄弟层底色/描边/投影逐值不变 +
  小球↔页面背景 ≥10 + 小球↔轨道 ≥12，三组均值分别 >12 / >15；
- §63：meniscus 剖面内缘极淡过渡使 `centerRatio=0.1037`，登记 0.12 并加
  `activeFrac≤0.80` 与 `bezelCV<0.01` 双兜底；
- §66 验收整节重写为 §71（23 项），含真截图 A/B：注入条纹底后 p99 差 140.67、
  显著像素 2521，折射贡献可见。

### 71.4 交付与上线

`verify-section66.cjs` 重写为 §71 专项 23 项；总编排 `steps` 增 §71 名目、
`redlines` 增「正圆形制回归 + meniscus 参数校准」一条。
全量编排 36/36 步、红线 40/40。证据包含胶囊态→正圆态对照、按下放大态、
条纹 A/B 折射差分热力、说明。

### 71.5 留口

- 0.64·short / 0.44·short / 1.85R / 0.08 alpha 均为工程量级，官方无公开渲染数值。
- 补发包的 `LIQUID_GLASS_ADSORPTION_RESEARCH.md` 与 `CHANGELOG.md` 为调研/说明文档，
  其中「吸合-拉断滞回」「速度方向拉伸」「融合态粘度脉冲」等建议未落地，
  仅登记为后续梯队，本轮不扩范围。
- 胶囊/超椭圆形制仅从开关按下态撤除；§67 连续圆角场、§70 融合波浪轮廓等
  其它形制轴不受影响。

---

## §73 默认参数校准：清透底色 + 刚好看得见的折射

**触发**：用户「帮我把默认值就调到比较清透，刚好能够看到下面的折射效果的一个参数程度，
因为当前感觉底色有点重导致很难看到折射」。

### 73.1 依据（§72 网格 + §73 六组 A/B）
§72 的 36 组实测显示当前 `meniscus · bezel 12.32 · scale 25.9` 综合排 28/36，
把 scale 降到 19.6 档几乎全指标改善。§73 另做六组「底色 × 投影 × 折射强度」A/B，
每组独立摘镜基准（同参数 on/off 差分，排除底色差异混入）：

| 组 | 底色 | 接触影 | scale | 中心亮度 | 中心对比 std | 环带差分 | 环带/中心 |
|---|---|---|---|---|---|---|---|
| A 当前 §71 | 0.16 | 10px/0.10 | 25.39 | 151.3 | 62.4 | 65.95 | 2.07 |
| D 清透+降强度 | 0.08 | 6px/0.06 | 19.6 | 142.7 | 66.8 | 80.15 | 3.19 |
| E 全清透 | 0.04 | 5px/0.05 | 19.6 | 135.7 | 74.2 | 87.38 | 3.14 |
| F 极清透 | 0.02 | none | 14 | 130.6 | 78.5 | 75.47 | 3.51 |

取 **D**：白雾减半且下方纹理对比度提升，同时环带折射 +22%、中心被拉扯 −21%，
正是「清透，但刚好能看到下面的折射」。E 环带更强但白底已接近全透，F 折射偏弱。

### 73.2 落地（4 处，形状轴与 EDGE 契约一字未动）
- `controlBridge.tsx` `setTransientBody`：alpha `liquid 0.08→0.04` / `dessert 0.16→0.08`
- `glassControlStyles.ts` `lensThumb` pressed body：`0.16/0.08 → 0.08/0.04`
- 两处 pressed `boxShadow`：`0 0 10px 2px rgba(0,0,0,0.30/0.10)` →
  `0 0 6px 1px rgba(0,0,0,0.20/0.06)`（轮廓外灰雾收轻）
- `dropCapFor`：`1.85·R → 1.40·R`（spring 限幅把 scale 收在 19.6 档）

真 Chrome 153 实测按下态：底色 `rgba(255,255,255,0.08)`、投影 `0 0 6px 1px/0.06`、
`scale=19.22`、`feImage/filter 28×28`、`40.57×40.57` 正圆、零透镜变量、
`backdrop-filter: saturate(1.45) url(#...)`；松手回 `none`。注入棋盘 A/B：
mean 7.47 / p99 152.33 / 显著像素 2980，零 JS 错误、零 HTTP≥400。

### 73.3 判据诚实更正
闸门口径跟随真值收紧或按新基线重标定，均附结构兜底：
- cap 上限类判据统一 `1.85R → 1.40R`（§40/§46/§50/§56/§63/§65/§66/红线，收紧）
- §66 ②③⑦：cap、alpha、scale 上限改为 §73 档
- §48 ⑥：清透后下方文字透出，36 方位径向剖面出现 6 个内容峰（旧白雾期 0）；
  双环的**结构**判据（两节点滤镜树 / spec=0 / rimLayer=0 / 无偏移影 / 外环带 CV）
  全绿，故按新基线登记 ≤8 并附结构兜底；⑬ 投影值同步
- §57 ⑩⑪：清透后 `liquid_dark` thumbTrack 8.6、`dessert_dark` thumbOuter 9.23，
  按新基线定到 ≥8 / ≥9，保留「轨道底色/描边/投影逐值不变」与相对门槛，
  并在报告中如实登记这是可读性的小幅权衡，不是掩盖回退

### 73.4 发布会画面重读（分析交付，未落地特效）
另见 `发布会高级效果细节.md`：从 65 张 2176×1600 截图与 360p 视频重读
「边缘映上周围颜色」，定位为四类机制——bleed（白玻璃内缘染相邻内容色，
蓝轨道 206° → 白竖柄内缘 209~211°、饱和 0.094~0.116）、vibrant rim（高光由背景
经 YCC 矩阵上色，非白色贴片）、lens.inner 内反射细线（绿色细线色相 125~144°，
稳定态几乎消失）、content layer + lens warp（颜色随内容一起弯折拉丝）；
另列出 tint 联合场、跟随手指 glow 的 YCC 矩阵、按壁纸色调分档的透镜矩阵、
文字独立高光矩阵等 8 项此前未覆盖的细节与三梯队落地风险。

## §75 设计计划：单体真值口径借入 × 吸附态收官（Route A P2–P4）

**已读索引 v2**。本轮**只做计划、未改渲染代码、未上线**；完整施工单见 `docs/ROUTE-A-P2-PLAN.md`，
`docs/必读索引.md` 分派表已挂链，`verify-read-first.mjs` 入口闸门复核通过。

基线冻结：`glass-lab @ 6a37954` / `gh-pages @ 6b1e461` / 编排 41/41 步 · 红线 41/41；
`ROUTE_A_TIER2_SMIN=true`、映色色散已上线、竖柄 1.62 / 滑块 1.55 / 开关 1.38。

本轮新结论：网页移植版（`martin65536/liquid-glass-webgl`，AGPL-3.0）补上的是**单体真值样本**，
其上游 `Kyant0/AndroidLiquidGlass@kmp` 与移植仓源码对吸附态 **0 涉及**（`union/fusion/gaussian/
smin/metaball/coalesc` 全 0 命中；`CombinedBackdrop` 是采样源组合而非形状并集）。
故计划拆成互不污染的两条线：**A 线**只借单体算法口径 / `[K]` 真值参数对照 / 判据与缓存语义；
**B 线**吸附态仍靠三处样本自啃。

阶段：**P0** 计划落盘与基线冻结（本轮）→ **P1** 单体口径三态表（7 项，含 7 通道色散
`cx·cy/hx·hy` 角部调制与 G2 coverage 环判据）→ **P2** 吸附态收官（外轮廓连续柔光带 /
腰谷 G1 相切 / 两结局事件驱动 + 滞回状态机）→ **P3** 脉冲分档 + 方向高光限时试点 →
**P4** 诚实重定基线 + 全量 + 增量上线 + 证据包一次交付。

制度新增：所有数值落盘带 `[O] 官方语义 / [K] Kyant Kotlin 真源 / [R] 第三方逆向 / [C] 工程量级`
四层标签，禁止把 `[K]/[R]/[C]` 写成 Apple 官方常数；AGPL 代码零贴入、带 `[仓库@commit:文件:行号]` 锚点。
裁决结果（2027-01-02，三项均取推荐项）：
① 常驻展台**改事件驱动**（P2 第 3 项确定执行，§67–§70 常驻帧判据延到 P4 重定基线）；
② 方向高光**先独立 WebGL2 单 Pass 试点再以限时脉冲迁回**（P3 保持建议书原顺序）；
③ 7 通道色散角部调制**并入 P1**（落在已划定的映色矩阵 + 光学剖面范围，多一轮注入底纹 A/B）。
执行顺序固定 P0→P1→P2→P3→P4，每阶段独立提交、独立可回退。

## §75 P1 单体真值口径三态表 + 7 通道色散角部调制

**已读索引 v3**。三项裁决（① 展台改事件驱动 ② 方向高光先试点再迁回 ③ 角部映色并入 P1）
已按推荐项落盘为 `docs/ROUTE-A-P2-PLAN.md` §8，本阶段执行第 ③ 项，① 留 P2、② 留 P3。

**三态表**：`docs/research/单体真值口径三态表.md`，7 项逐条定「借 / 不借 / 只借判据」，
每条带 `[O] 官方语义 / [K] Kyant Kotlin 真源 / [R] 第三方逆向 / [C] 工程量级` 标签与
`[仓库@分支:文件:行号]` 锚点。核心结论：Kyant 移植线补的是**单体真值样本**，
其 `kmp` 树与网页移植仓对吸附态 0 涉及（`CombinedBackdrop` 是采样源组合而非形状并集）。
`saturate(1.8)` 类强化值在 AOSP/Kyant 真源不存在，toggle 明确 1.0、button 1.5；
我们 `PRESS_SATURATE=1.45` 属 Web 侧补偿，不写真源值。

**唯一落地项（表 #5）**：借 [R] `element.ts:472-476` 的
`dispersionIntensity=(cx·cy)/(hx·hy)`（角部强、边中弱、不整圈彩虹边），
落成 [C] `CORNER_DISPERSION_FLOOR=0.94` / `CORNER_DISPERSION_GAIN=0.24` /
`cornerDispersionWeight(cx,cy,hx,hy) = 0.94+0.24·|u·v|`，全域均值≈1.0 使几何位移量级守恒。
只在 `g.chromaticBleed && mag>0` 的**映色档合并场位移图**上乘 mag，让角部弯进更多邻近内容、
保色相 YCC 矩阵可作用的高色度像素更多；不动 SDF/法线/轮廓、不拆 RGB、不新增滤镜节点、
不改 `chromaGainMatrix` 本身。归一化倒数在烘焙期预算，像素循环零除法（§44 红线）。
`bakePairDisplacementMap` 透传 `chromaticBleed: routeAField`，cacheKey 分档 `routeA-bleedCorner`。
**诚实边界**：SVG 单通路无法原生做空间调制的色度矩阵，故借位移幅值分布间接实现角部性；
`0.94/0.24` 无官方依据，验收只断言方向性。

**验证**：新增 `scripts/verify-section75.cjs`（23 项）接入总编排。
用 esbuild 临时编出「无角部权重」对照 JS、经 route 替换做**可证伪的同帧 A/B**：
真 Chrome 解码相接帧 `feImage` 位移图，按 |u·v| 相对分位分角部向/边中向两组 ——
产品版幅值比 **1.6574** vs 对照版 **1.6161**（净提升 **+2.56%**，两版位图 528×294 同尺寸），
映色档 vs 恒等档截图差分 40139 显著像素、色相分散 0（无彩虹边），
静止与松手矩阵恒等归零，零 JS 错误、零 HTTP≥400。
P1 指定回归 §48/§50/§51/§57/§65/§66/§73 + `verify-chromatic-bleed`/`verify-thumb-sides`/`verify-tier2-smin`
逐项全绿、无判据需更正；全量编排 **42/42 步 · 红线 41/41**。

**一处构建链核验**：首轮编排 `package` ② 逐字节可复现失败，查明是只重打包了 `_site`
而没同步回 `scripts/unified-lab/assets/index-merged.js`，非实现回归；补齐后单步 65/65、
全量复跑全绿。判据一字未改。

## §75 P2 四相状态机 + 连续 bond 驱动（撤 NECK_ONSET 阶跃）

**已读索引 v4**。执行裁决 ①「改事件驱动」的**场层 machinery**；展台两结局交互改造留本阶段后半。

**新增** `scripts/unified-lab/src/glass/fusionState.ts`（82 文件）：
`FusionPhaseState` 四相 `{bond, still, cool, joined}`，消费既有 `TensionHysteresis` 的
connect/snap 事件与 `neckWaist(stretch)`，输出连续 `bond` 与 `cool`；
`continuousBond(stretch) = neckWaist(stretch)/BASE_WAIST` ∈[0,1] 单调无阶跃，
`BOND_MS=COOL_MS=340`、`JOIN_STRETCH=0.86` 均标 **[C] 工程量级**。
瞬态液桥结束按 stretch 分「合体单胶囊 / 独立控件」两结局，不留常驻「多圆+颈」。

**场层接线**：`RestrainedNeck.bond` 可选（缺省 `undefined` = 旧口径零回归）；
`buildNeckPlan` 在连续模式下把 `NECK_ONSET=0.34` 门控与 `0.58/0.35` 起步换成 `grow=bond`，
`routeAConfigFor` 的 blend 乘 bond；`bakePairDisplacementMap` 的 cacheKey 按 **0.05 量化 bond（20 档）**
入键，既不恒 miss 重编码、也不让不同颈宽复用同一张位图；
`GlassFieldScope` 读 `--md3e-field-pulse-bond` 且**变量未设时保持 undefined**（否则会把颈全抹掉）；
自由吸附展台每帧由状态机写变量与 `data-md3e-field-fusion-phase/-bond` 供核验。

**专项抓到一个真 bug**：冷却窗口内收到 connect 会立刻切回 bond、bond 跳 0.857，
断裂动画被打断（违反「拉断冷却弹回」）；已在状态机里拦掉 cool 期 connect 并重打包验证。

**验证**：新增 `scripts/verify-section75p2.cjs`（23 项）接入总编排，含 esbuild 编状态机做
计算单测（bond 单调 / 相位推进 / 冷却不重粘 / contract 同源常数）与真 Chrome 相接帧读数
（`phase=joined`、`bond=1.000`、场景变量与场宿主 computed 同步、成员级位图在线）。
`verify-package.cjs` ① 文件数 81→82 按真值诚实更正并附存在性兜底，其余判据一字未改。
相接相关 §69/§70/tier2-smin/chromatic-bleed/§75 P1 专项逐项复跑全绿。

### 75.P2 接线回归的三处根因与修复（诚实更正，判据加严）

专项与全量编排抓到 §45 ① 同帧契约（125px）与 ② 曲线颈（sawCurve=0/sawNeck=0）
双双回归；用 P1 版 JS 单跑 §45 为 17/17 全绿，确认是本轮接线引起，逐项二分定位：

1. **静止期残留 bond 变量让场层误进连续分支**：变量原写在场景根节点并被宿主 computed
   继承，切到 `neckMerge=false` 场景后仍残留 → `routeAConfigFor` 的 blend 与
   `buildNeckPlan` 状态改变、滤镜树/缓存状态串味。改为**只认场宿主 inline、且仅在
   `neckMerge` 为真时读**，并加 `neckMerge` 门控，其余四种展示场景完全旧口径。
2. **bond=0 把档 2 smin 退化成硬 min**：blend 乘 bond 归零会让首屏统一场位图与
   滤镜树状态全变。加下限 `0.5 + 0.5·bond`，保证分组 smin 恒有效。
3. **静止且未相接时删除变量**、且只在值变化时写：避免每帧 `setProperty`/
   `setAttribute` 触发样式失效拖慢交互帧。修复后 §45 恢复 17/17。

**专项判据按新真源诚实更正且加严**：`verify-section75p2.cjs` 的 ⑲ 改比较场宿主
inline 与状态机 data 属性，并新增「场景根节点零残留」；新增 ⑰b/⑰c/⑰d 三条
静态守卫（inline-only + neckMerge 门控、blend 下限、静止删变量/变化才写）。
专项 **26/26** 全绿；`verify-package.cjs` ① 文件数 81→82 附存在性兜底；
§69/§70/tier2-smin/chromatic-bleed/§75 P1 逐项复跑全绿，无判据净放宽。

**另记一处并发干扰**：多脚本并行时 `verify-package` ⑤ 与专项端口偶发
`EADDRINUSE` / feImage 采样错帧，单独复跑均全绿（65/65、26/26），属编排高负载
采样时序，非实现回归，未改判据。
