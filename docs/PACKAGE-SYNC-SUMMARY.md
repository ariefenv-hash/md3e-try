# MD3e × Liquid Glass Lab — 全量考证、远端同步与架构重构摘要

- **远端同步基线**：`origin/glass-lab`（`https://github.com/ariefenv-hash/md3e-try`，commit `5fd8399`，涵盖 §22–§32）。
- **交付归档**：`md3e-liquid-glass-lab-package.tar.gz`（位于工作目录 `/app/applet`，内含完整源码、离线字体/图标/壁纸资产、生产构建产物 `dist/` 与本设计考证摘要文档；已排除 `node_modules`、`.git` 等临时或冗余目录，页面内无下载链接）。

---

## 一、对远端 `origin/glass-lab` (`5fd8399`) 的深度审校与批判

在逐文件同步并比对 Apple iOS 26 Liquid Glass 官方设计指南（WWDC25 *Meet Liquid Glass* / *Adopting Liquid Glass*、SwiftUI `glassEffect(_:in:)` / `GlassEffectContainer` / `glassEffectID` / `glassEffectUnion`）与 Material Design 3 Expressive（AOSP `android-17.0.0_r1` / MDC-Android `1.14.0`）规范后，发现远端最新版在核心架构与液体吸附实现上存在以下 **6 项根本性失范**：

1. **违反「控制层 vs 内容层（Content vs Control）」第一性原则（全站模糊污染与静止滤镜泛滥）**
   - **远端缺陷**：远端引入 `CONTROL_GLASS_REST_VAR` 为 100+ 静止态卡片与内嵌按钮常驻 `url(#...)` SVG 滤镜引用，同时全站展示画廊中数十张静态内容卡片（`Cell`、`RomAndAospPortSuite`、`OnlineFontLibrary` 等）默认开启 `refraction="interactive"` 或 `refraction="always"`，在平铺背景上叠放模糊层与高频观察器。
   - **iOS 26 HIG 原版精髓**：Apple 官方明确规定 **Liquid Glass 仅属于浮动导航栏、工具栏、胶囊按钮、滑块手柄、拖拽透镜与模态浮层（Control & Navigation Layer），绝不施加于静态列表与阅读内容区（Content Layer）**，否则产生“玻璃上再叠玻璃（Glass-on-Glass）”失焦与无效功耗。

2. **「液体的吸附（Liquid Adsorption）」在远端被拆分乱用、强行绑定假回弹与非 MD3e 控件**
   - **远端缺陷**：远端在保留自由实验室的同时，额外堆叠 `FusionComponentScenarios.tsx` 重复造轮子，用浏览器原生 `<button>` 做切换标签（违背全站 100% MD3e 约束），把通用水滴融合强行改造成只能单轴松手回弹的 `Eraser/Pencil` 玩具，直接阉割了 **表面张力滞回吸附（靠近吸附、拉远断颈）** 的真实流体特性；同时用 `left/width` 静态 CSS 过渡伪造 `FAB → 菜单` 形态变形，完全失去了同源位移场中从母体内部“萌发分芽（Budding）”的液态连续性。

3. **Slider 滑块在 `2px` 细针下“隐形折射”的物理失效**
   - **远端缺陷**：远端将 Slider 拇指膨胀锁在一个默认关闭的测试开关之后，导致 `liquid` 与 `dessert` 模式下按住 Slider 手柄宽度仅有 `2px`（MDC 按压压扁态）。在 2px 宽度下，SVG `feDisplacementMap` 根本无足够光学采样面积，用户看不到任何透镜凸起与背景弯折。

4. **`ControlGlassBridge` 全局 `symmetric: true` 抹杀独立控件果冻手感，且过度清除边界亮线**
   - **远端缺陷**：远端一刀切地关闭所有控件的跟手轻微位移倾角（`symmetric: true`），令浮动按钮、Icon Button 在手指拖按时僵死不动；同时删除透明胶囊的 `1px` 光学亮边并让 `ControlGlassBridge` 将高频状态塞进 React Context，每次点击按钮都触发外层重渲染。

5. **Switch 拇指双 `transform` / CSS `scale` 碰撞引发 `6.6px` 垂直漂移**
   - **远端缺陷**：`AospExpressiveSwitch` 将交互液滴缩放直接写在内联 `scale` 与 Tailwind `-translate-y-1/2` 上，拖拽脉冲与定位偏移叠加后导致拇指在轨道内偏离中线约 `6.6px`。

6. **按压状态泄露与 `interactive` 拖拽下采样本模糊**
   - **远端缺陷**：`findControl` 未排除 `<svg>` 非 `Element` 子节点导致释放阶段偶尔丢失槽位；拖拽 `GlassFieldScope` 时低分辨率降采样使动态融合颈部边缘出现锯齿颗粒感。

---

## 二、正确的组合方案与设计选择（为什么这样组合）

针对上述问题，我们决定不盲目照搬远端，而是将 **远端有价值的数学物理组件** 与 **iOS 26 HIG 真谛 + MD3e 控件规范** 重新梳理成严格的三层融合架构：

### 2.1 三层玻璃架构（Three-Tier Glass Hierarchy）

| 层级 | iOS 26 HIG / MD3e 对应角色 | 真实折射与材质策略 | 工程实现位置 |
| --- | --- | --- | --- |
| **Layer 1 · Floating Optical & Control Layer**<br>（浮动光学舞台、导航与模态浮层） | iOS 26 工具栏、浮动胶囊、弹出菜单、对话框、拖拽棱镜与可融合水滴集群 | **完整光学折射 + 棱镜色散**：在背景壁纸/标尺之上启用向心 Snell `feDisplacementMap`、1px 光学亮边与 `R/G/B` 棱镜色散，支持 `copy-refract` 跨浏览器副本折射兜底 | `App.tsx` 顶栏与 `#materials` 三态同台卡片；`OpticalRefractionStage` 悬浮工具栏/提示条/Draggable Lens/舞台卡；`FluidSegmentedLensPill` 透镜；`LiquidDropletFusionLab` 舞台；`M3ExposedSelect` 与 `DialogDemo`/`MenuDemo` 浮层 |
| **Layer 2 · Transient Hybrid Controls**<br>（静止 MD3e × 按压瞬态清透液滴） | iOS 26 `Slider` / `UISwitch` 交互时蜕变为透明液滴透镜；MD3e `Switch` / `Slider` / `Button` / `SplitButton` | **静止 crisp、按压蜕变（Morph-on-Press）**：静止期保持 MD3e 鲜明不透明与高对比度（零静止 `url(#...)` 占用），按压与拖动瞬间扩展为 **Clear Optical Lens（`alpha = 0.20~0.30` + `1px` 折射亮边 + `1.38×` 瞬态凸透镜）** 并在松手按 `M3_SPRING_EXPRESSIVE_FAST` 回弹 | `controlBridge.tsx`（`CONTROL_LENS_CAP=3`, `SPRING_SLOT_CAP=4`）；`glassControlStyles.ts`（`lensThumb`, `semanticPill`, `translucentPill`）；`AospExpressiveSlider.tsx`（Matte `2dp` / Liquid·Dessert `14px` 清透水滴）；`AospExpressiveSwitch.tsx`；`M3Primitives.tsx` |
| **Layer 3 · MD3e Content Layer**<br>（内容阅读区、参数卡与 26 个移植展示面板） | iOS 26 底层可滚动内容视图 + MD3 `surfaceContainer*` 表面阶梯 | **严格 `refraction="never"` 零叠糊**：展示画廊卡片仅随三态主题切换通透/糖浆表面色调与轮廓线，完全不挂载 SVG 位移图与 `ResizeObserver`/`IntersectionObserver`，保证高信息密度与全页面 60fps 帧率 | `OpticalRefractionStage` 外层参数台与容器外框；`m3GalleryShared.tsx` (`Cell`)；`App.tsx` 技术契约表；其余 16 个组件画廊外层卡片 |

### 2.2 本次吸收与改良的核心物理模块

1. **`src/glass/dragPhysics.ts`（Apple 双曲橡皮筋与软限位）**
   - 保留远端纯正 Apple `rubberBand` / `rubberBand2`（`c = 0.55`）与 `dragTravelLimit(initialGap, spacing)`（`380ms` 回弹曲线），用于可交互橡皮筋模式与边界拖拽阻尼。
2. **`src/glass/motionTransitions.ts` & `src/glass/semanticPill.ts`（动态视图过渡与 WCAG AA 对比度护栏）**
   - 同步 `180/280/380ms` 动效曲线并驱动 `App.tsx` 组件分类切换时的视图入场过渡；引入 `resolveSemanticForeground` 与 `SEMANTIC_CONTRAST_FLOOR = 4.5`，保证 `semanticPill` 保持 Monet `primary` 真实色相的同时永远满足 WCAG 2.1 AA 对比度。
3. **重写 `containerField.ts` + `liquidGlassKernel.ts` + `GlassFieldScope.tsx`（真正同源的液体吸附核心）**
   - 新增 `mergedSdfWithRaw()` 返回精确符号距离及原始未融合距离 `raw`，计算中桥消融系数 `bridge = Math.max(0, q.raw - q.dist)`：当水滴靠近在 `smin` 颈部融合成一体时，**内部节点各自边界轮廓在颈部顺滑淡出，融合成一整片连续折射光学液滴**，消除两个水滴互相穿模割裂的内部描边。
   - 新增 `BakeQuality = 'interactive' | 'final'` + 单槽位零降采样缓存：拖拽与弹簧动画逐帧以原生分辨率命令式 `syncNow(true)` 重写 DOM `maskImage` 与位移场，彻底消除锯齿闪烁，并绕过 React 渲染周期。
4. **重建统一的 `LiquidDropletFusionLab.tsx`（彻底替代远端割裂的 `FusionComponentScenarios`）**
   - 全部控制件切换、参数调整采用 **`M3SegmentedGroup`、`AospExpressiveSlider`、`AospExpressiveSwitch`、`M3Button`（100% MD3e，零原生 `<button>`）**，在单一高保真 `GlassFieldScope` 舞台内呈现 4 类真实 iOS 26 交互语义：
     1. **水滴自由拖动与吸附（双物理模式切换）**：
        - **「自由表面张力（滞回停驻）」**：3 颗独立液滴（橡皮/画笔/标尺）搭载 `TensionHysteresis`（`1.02×` 吸附 merge / `1.30×` 断颈 snap）+ 磁吸牵引，真实停驻融合成大水滴。
        - **「橡皮擦 ↔ 铅笔（松手回弹）」**：采用远端 `dragTravelLimit` + `rubberBand2`，靠近时拉起半融颈部并在松手后弹性复位，直观对照两种吸附交互哲学。
     2. **FAB 动作萌发 (`glassEffectID` Budding)**：点击右下角悬浮按钮时，3 个子动作胶囊从 FAB 母体内部原点 `(x0, y0)` 按错峰弹簧轨迹突破表面张力向外部萌发拉出并断开颈部，不再是假位置动画。
     3. **工具栏组（`ToolbarItemGroup` × `ToolbarSpacer`）**：实时调整间距触发组内多按钮边界无缝吸附与间距隔离器分离。
     4. **连通按钮组（`ButtonGroup` × `glassEffectUnion`）**：联合演示多段操作按钮在 `glassEffectUnion` 下实时融合成单一液态玻璃胶囊。
5. **非对称/对称物理分治（`fluidPhysics.ts` + `controlBridge.tsx`）**
   - 连通单选组（`role="radio"` / `SegmentedGroup`）自动启用 `symmetric: true`，仅产生对称果冻形变避免兄弟项挤碰；
   - **独立浮动按钮与交互控件** 保留克制的方向性跟随倾角（`symmetric: false`, `stretch: 0.16`, `lean: 5px`），还原 iOS 26 手指长按移动时水滴朝指尖微微倾斜的“活物感”；
   - `Switch` / `Slider` 走自身高帧率轨道物理并从 `ControlGlassBridge` 的 `isTrackControl` 路径隔离，避免双重形变；`ControlGlassBridge` 的统计属性改由 DOM 命令式写入，点击按钮零整树重渲染；`Switch` 内部采用单一 `transform: translate(-50%, -50%) scale(...)` 修复 6.6px 垂直偏移。

---

## 三、全项目组件逐一考证与归类清单

| 组件 / 模块 | 所属层级 | 最终设计决策与理由 |
| --- | --- | --- |
| `src/glass/liquidGlassKernel.ts` · `containerField.ts` · `GlassFieldScope.tsx` | **玻璃内核** | Snell `n=1.5` 128-entry 向心位移图 + 三通道色散 + IQ `smin` + 中桥边界消融 + `interactive` 原分辨率逐帧命令式同步，零 CSS 渐变。 |
| `src/glass/dragPhysics.ts` · `motionTransitions.ts` · `semanticPill.ts` · `fluidPhysics.ts` | **物理与对比引擎** | 双曲 `rubberBand` 软限位、分治 `symmetric` 果冻形变、`180/280/380ms` 视图动效、WCAG `>=4.5:1` 语义文本对比护栏。 |
| `src/glass/controlBridge.tsx` · `glassControlStyles.ts` | **全局控件桥** | 静止零 `url(#...)` 滤镜、悬停/按压按尺寸复用（`cap=3`, `springCap=4`）、Slider/Switch 瞬态 `Convex` 清透水滴（`1.38×` + 1px 亮边）、命令式 DOM 属性无重渲。 |
| `src/components/LiquidDropletFusionLab.tsx` | **Layer 1（核心吸附实验室）** | 统合自由滞回吸附、橡皮筋回弹、FAB 内部萌发、工具栏分组与按钮融合 4 大真场景；100% MD3e 控件驱动。 |
| `src/components/FluidSegmentedLensPill.tsx` | **Layer 1（磁吸透镜滑块）** | 修复 `2px` 宽度坍塌缺陷（显式 `top: 4, bottom: 4, left: 4`）；拖动时清透透镜抬升折射、`rubberBand` 阻尼与弹簧归位。 |
| `src/components/OpticalRefractionStage.tsx` | **Layer 1（舞台） + Layer 3（外框）** | 悬浮工具栏、提示条、Draggable Puck、舞台内卡 A/B 置于壁纸之上保持 `refraction="always"`；顶部参数台与外侧容器壳 `refraction="never"` 零叠糊。 |
| `src/components/AospExpressiveSlider.tsx` | **Layer 2（瞬态液滴滑块）** | 修复 2px 细针无折射难题：`matte` 严格保持 AOSP `2dp`，`liquid`/`dessert` 按压展开为 `14px` 透明水滴透镜；bridge 稳定锚定在 `role="slider"` 宿主，零九宫格抖动。 |
| `src/components/AospExpressiveSwitch.tsx` | **Layer 2（瞬态液滴开关）** | 合并定位与液滴放大为单一 `transform`（`scale: 'none'`），消除垂直 6.6px 偏移；按压时滑块蜕变为 1px 亮边清透凸透镜。 |
| `src/components/m3/M3Primitives.tsx` · `SplitButtonDemo.tsx` · `MaterialButtonGroupDemo.tsx` · `MdcCheckboxAvd.tsx` | **Layer 1/2（全套 MD3e 基础控件）** | 替代所有浏览器默认 `<select>` / `<input>` / `<button>`；`M3ExposedSelect` 与菜单弹出层保持真实折射，按钮组采用对称果冻弹性与透明质感。 |
| `src/components/M3CoreComponentsGallery.tsx` · `M3StructuralComponentsGallery.tsx` | **Layer 1（浮层） + Layer 3（展示卡）** | `DialogDemo`、`MenuDemo`、`TopAppBar`、`NavigationBar`、`NavigationRail` 保留通透/折射玻璃层级；底部统计表及 `Cell` 外壳设为 `refraction="never"`。 |
| `src/App.tsx` | **全局外壳与导航** | 顶栏与三态对比卡保持折射玻璃质感；5 大组件分类切换接入 `M3SegmentedGroup` + `playViewEnterTransition`；技术契约表设为 `refraction="never"` 并同步更新实测契约。 |
| `AmbientBackdrop` · `ComponentGallery` · `CurveAndMathPanel` · `ExpressiveControlsGallery` · `InteractiveLab` · `LoadingIndicatorDemo` · `MaterialShapesGallery` · `OnlineFontLibrary` · `RomAndAospPortSuite` · `RowSqueezeGallery` · `SourceInspector` · `SpringLabDemo` · `StretchOverscrollDemo` · `VariableFontPlayground` · `WavyCircularProgressDemo` · `WavyLinearProgressDemo` · `m3GalleryShared` | **Layer 3（MD3e 内容画廊）** | 全部外层展示卡片统一配置 `refraction="never"`，严禁在平面页面上堆叠模糊与位移图；内部各自保留完整的 AOSP `WebGL2` 涟漪、波浪进度条、GPU 边缘拉伸与可变字体真值演示。 |

---

## 四、构建、静态检查与运行验证

- **TypeScript 类型检查（`lint_applet` / `tsc --noEmit`）**：通过，0 错误。
- **Vite 生产构建（`compile_applet` / `npm run build`）**：构建成功，产物完整输出至 `dist/`。
- **架构红线复核**：
  - `src/glass/` 内 CSS `gradient(` 残留：**0 命中**。
  - `src/` 内浏览器原生 `<select>` / `<input type="range">` / `<input type="checkbox">`：**0 命中**。
  - `Layer 3` 内容展示卡片误开 SVG 位移场折射：**0 命中**（全部严格 `refraction="never"`）。
- **本地服务响应**：`http://localhost:3000/` HTTP `200` 正常服务。
