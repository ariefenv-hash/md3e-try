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
