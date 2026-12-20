# glass-lab 分支 · 逐组件液态玻璃与规整化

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
