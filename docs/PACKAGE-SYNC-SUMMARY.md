# MD3e × Liquid Glass Lab — 同步与修复摘要

- **同步来源**：`https://ariefenv-hash.github.io/md3e-try/liquid-glass-lab/` 对应的源分支 `glass-lab`（commit `814838043df049e0aef5ae09fe11369999138561`，路径 `scripts/unified-lab/` 与 `drop-in/glass/`）。
- **交付包名**：`md3e-liquid-glass-lab-package.tar.gz`（含完整源码、离线字体/图标/壁纸资产、生产构建产物 `dist/` 及本摘要文档；已排除 `node_modules`、`.git` 等无关目录，页面内未添加下载链接）。

---

## 一、同步自 `glass-lab` 分支的核心更新（P1 – P4）

1. **P1 · 组件本体接入共享折射场（`src/glass/controlBridge.tsx`、`LiquidGlassScope.tsx`、`glassControlStyles.ts`）**
   - 新增 `ControlGlassBridge` 并在 `LiquidGlassScope` 内统一包裹子节点。
   - 静止态控件使用小面积 `blur() saturate()`（零活跃 `url(#...)` 折射），悬停/聚焦/按压时按元素尺寸从共享注册表复用向心 Snell 位移图与 SVG `<filter>` 树，受 `CONTROL_LENS_CAP = 3` 与 LRU 64 约束。
   - 将 `ComponentGallery`、`M3StructuralComponentsGallery`、`StretchOverscrollDemo`、`WavyCircularProgressDemo`、`WavyLinearProgressDemo` 的 `../glass` 聚合入口改为直连具体文件，消除循环依赖风险。

2. **P2 · 独立弹簧槽位、速度形变与预算降档**
   - 按压时从 `SPRING_SLOT_CAP = 4` 池借用独立弹簧槽位，通过 `createOpticalSpring` 驱动 `M3_SPRING_EXPRESSIVE_FAST` 的 `+28%` scale 脉冲，避免同尺寸兄弟控件串味。
   - 引入 `createMotionWarpBridge()` 速度形变桥，按拖拽速度矢量写入 `--md3e-warp-sx/sy/skew`。
   - 接入 `dom` / `refract` / `copy-refract` 三模式分流、`80ms` 静默期节流、`full` / `frosted` 降档以及 `prefers-reduced-motion` / `prefers-reduced-transparency` 无障碍降级。

3. **P3 · `GlassSurface` 与 `withLiquidGlass` 静止折射常驻根因修复**
   - `refraction="always"` 调整为仅预烘焙位移图、静止态不再持续占用 `acquireLens` 名额与 `url(#...)` 滤镜；真实边缘折射统一由交互路径按需申请。
   - `finishRelease` 无条件调用 `releaseLens` 并重置 `active`，防止松手/离屏后滤镜泄漏。

4. **P4 · 零伪高光 / 零材质渐变统一**
   - 从 `dessertTheme.ts`、`liquidGlassKernel.ts`、`componentSpecs.ts`、`GlassSurface.tsx`、`withLiquidGlass.tsx`、`glassControlStyles.ts`、`AospExpressiveSlider.tsx`、`OpticalRefractionStage.tsx`、`index.css` 中移除全部伪高光与材质渐变：`specularLightUrl` / `specularDarkUrl` 双图烘焙、`.md3e-glass-specular` 样式、`rimShadow` / `bleed` / `rimAlpha` / `rimRGB` / `blendTertiary`、`inset` 亮边描边与 `linear-gradient` 滑块手柄高光。
   - 同步修正 `App.tsx` 与 `OpticalRefractionStage.tsx` 中的过时高光描述文案（含此前遗漏的 Hero 副标题「色散高光层」文案）。

---

## 二、针对源分支不足之处的进一步修复与特性补全

1. **补全速度形变 `--md3e-warp-*` 的真实 CSS 消费**
   - 源分支 `controlBridge.tsx` 与 `liquidGlassKernel.ts` 仅写入 `--md3e-warp-sx/sy/skew` CSS 变量，未在样式层绑定，导致拖拽时无实际果冻缩放反馈。
   - 在 `src/index.css` 新增 `[data-md3e-warping="1"]` 规则，使用 CSS Transforms Level 2 独立属性 `scale: var(--md3e-warp-sx, 1) var(--md3e-warp-sy, 1)`，与现有 `transform: translate(-50%, -50%)` 等定位互不冲突；并在 `createMotionWarpBridge()` 活跃期挂载、收敛后彻底清除属性，确保静止态零开销与 0px 几何偏移。

2. **修复 `ControlGlassBridge` 四处运行时细节缺陷**
   - **悬停按压 cap 泄漏**：此前在悬停状态下按下并松开，`releasePress` 无条件清空 `backdrop-filter`，但未移除 `activeControlLenses` 名额；现改为若仍处于悬停持有状态则恢复共享悬停滤镜，仅在离开后统一清空与归还。
   - **弹簧槽位属性滞后**：`data-md3e-control-glass-spring` 原为渲染期读取 ref，按下/松开不更新；现改为命令式同步 DOM 属性。
   - **Observer 重复注册**：为 `IntersectionObserver` + `MutationObserver` 增加 `WeakSet<Element>` 去重，避免 DOM 变动时反复 observe 未变更节点。
   - **`matte` 模式切换残留**：切回 `matte` 时立即释放所有活跃共享滤镜、弹簧槽位、速度形变实例并重置 `activeCount` 与 `quality`。

3. **补齐容器级共享位移场（`containerField.ts` + `GlassFieldScope.tsx`）并接入交互演示**
   - 源分支 `controlBridge.tsx` 注释引用了 `GlassFieldScope / containerField`，但 `scripts/unified-lab/src/glass/` 内未实际并入与展示。
   - 新增 `src/glass/containerField.ts`（IQ polynomial `smin`、精确圆角矩形 SDF、`smoothstep` C1 淡出、宽 epsilon 梯度、`FIELD_MEMBER_CAP = 8`）及 `src/glass/GlassFieldScope.tsx`。
   - 在 `liquidGlassKernel.ts` 中将 `smin` 合并场接入向心 Snell LUT（`128 - nx * mag * 127`，修正向外涂抹问题），并在同一分块循环中烘焙抗锯齿轮廓遮罩 `maskUrl`。
   - 在 `GlassFieldScope` 容器坐标系上渲染单一合并光学折射层（使用 `rebindGlassFilter` 原位重绑，避免滑动调节时销毁重建 `<filter>` DOM），让多胶囊间隙自然呈现出连续融合的液态玻璃颈部。
   - 在 `OpticalRefractionStage.tsx` 新增「容器级共享位移场 · IQ smin 平滑并集（GlassEffectContainer）」交互卡片，全部使用原生 MD3e 控件（`AospExpressiveSlider` 控制 `spacing` 与 `gap`，`AospExpressiveSwitch` 切换 `glassEffectUnion`）。

4. **增强 Optical Lens 拖拽手感**
   - 为 `OpticalRefractionStage.tsx` 中的可拖拽放大镜圆盘接入 `createMotionWarpBridge()` 速度形变反馈，拖动与松手时具备自然弹性。

5. **统一导出补全**
   - 更新 `src/glass/index.ts`，补齐 `containerField`、`controlBridge` 与 `GlassFieldScope` 导出。

---

## 三、构建与静态检查结果

- `tsc --noEmit`（`lint_applet`）：通过，0 错误。
- `compile_applet` / `npm run build`：构建成功，产物输出至 `dist/`。
- 静态红线扫描：
  - `src/` 下静态伪高光残留（`specularLightUrl` / `specularDarkUrl` / `md3e-glass-specular` / `rimShadow` / `rimAlpha` / `rimRGB` / `blendTertiary`）：0 命中。
  - `src/glass/` 下 CSS 渐变：0 命中（指尖按压微光仅在 `src/index.css` 的按压瞬态伪元素上定义，静止态 `opacity: 0`）。
  - `src/` 下原生 `<select>` / `<input type="range">` / `<input type="checkbox">`：0 命中（仅注释声明）。
  - `src/components/` 下 `../glass` 循环聚合导入：0 命中。
- 本地开发服务健康检查：`http://localhost:3000/` 返回 HTTP `200`。

---

## 四、iOS 26 液态玻璃进阶物理特性调研、GitHub 参照与冲突说明

### 4.1 调研与参照的开源仓库

| 仓库 | 参照模块 / 核心思想 | 本项目转译与落地 |
| --- | --- | --- |
| **`zakisheriff/Liquid-Glass`** (React / Next.js) | `src/engine/press.ts`（太妃糖拉伸 + 尾端微钉 + 跟随倾角 + 面积自适应微胀 + 指尖光照坐标）与 `src/engine/selection.ts`（长按选区防护） | 转译进 `src/glass/fluidPhysics.ts`（`rubberband`、`computeTaffyPress`、`editsText`、`guardSelection`），并接入 `controlBridge.tsx` 全局控制桥 |
| **`runvendo/fluidkit`** (React) | `src/liquid/tension.ts`（双阈值滞回水滴融合状态机：`CONNECT_STRETCH = 1.02`、`SNAP_STRETCH = 1.30`、粗颈部保持 `MIN_WAIST_FACTOR = 0.60`） | 转译为 `TensionHysteresis` 与 `computeMagneticPull`，落地在 `LiquidDropletFusionLab.tsx` 可拖拽水滴吸附融合实验室 |
| **`bilalgursen/liquid-glass`** (React / WebGL2) | 交互式液态玻璃参数实验台与分段透镜控件（Segmented Control Lens）交互体验参考 | 参照设计 `FluidSegmentedLensPill.tsx`（按住抬升、折射厚度脉冲、速度拉伸、越界阻尼、弹性吸附落位） |
| **`lzq20121022-tech/the-best-liquid-glass`** (WebGL2 零依赖) | 弹簧跟随拖拽、果冻形变、橡胶边界阻尼与液滴融合联动思路 | 统一使用项目既有 `M3_SPRING_EXPRESSIVE_FAST`（`k=800, ζ=0.6`）阻尼谐振子求解器驱动，避免额外物理库依赖 |

### 4.2 新增与升级的核心特性

1. **长按 / 按压拖动「跟随手指位移 + 果冻形变」（`src/glass/fluidPhysics.ts` + `controlBridge.tsx` + `src/index.css`）**
   - 采用标准 Apple / iOS `UIScrollView` 渐近软限位公式：`rubberband(offset, dim, c=0.55) = (1 - 1 / (|offset|·c / dim + 1)) · dim · sign(offset)`。
   - **太妃糖方向拉伸 + 面积守恒压扁**：按指针偏移方向分量 `cx = (dx/dist)²`、`cy = (dy/dist)²` 计算 `ex` / `ey`，缩放 `sx = base·(1 + ex - ey·0.35)`、`sy = base·(1 + ey - ex·0.35)`，同时尾端微钉并产生克制的朝指尖轻倾（全局控件 `lean = 7~8px`，避免兄弟按钮互相遮挡）。
   - **面积自适应按压微胀**：`natural = clamp(9 / sqrt(w·h), 0.05, 0.16)`（鼠标 `0.75×`，触控 `1.0×`）。
   - **CSS Transforms Level 2 无冲突合成**：`[data-md3e-warping="1"]` 同时绑定独立属性 `translate` 与 `scale`，不覆盖组件原有 `transform: translate(-50%, -50%)` 等布局定位；松手通过 `stepSpring` 弹性回弹并彻底移除属性与变量，**静止态仍回归 0px 偏移**。
   - **跨边界拖拽与防误选**：按下后挂载窗口级 `pointermove` / `pointerup` 监听，并调用 `guardSelection`（自动跳过 `<input>` / `<textarea>` / `[contenteditable]`）。

2. **可拖拽液态水滴吸附融合实验室（`src/components/LiquidDropletFusionLab.tsx` + `GlassFieldScope.tsx`）**
   - 三个可自由拖拽的液态玻璃水滴（A / B / C）共享同一个 `GlassFieldScope`，新增 `live` 模式，在拖拽期间以 **rAF 节流** 原位调用 `rebindGlassFilter` 更新唯一一张向心 Snell `feDisplacementMap` 与 `smin` 抗锯齿轮廓遮罩，实现 **60fps 实时光学颈部融合**。
   - **磁吸牵引 + 双阈值滞回**：靠近未接触时由 `smoothstep` 曲线产生柔顺向心牵引；`stretch <= 1.02` 触发融合与弹性脉冲；拉远至 `stretch >= 1.30` 才会弹性断开并产生明显的果冻回弹（避免在临界距离处高频抖动闪烁）。
   - 全部调节器（融合反应范围 `spacing`、磁吸强度、`磁吸牵引` 开关、`glassEffectUnion` 开关、复位按钮）均采用原生 MD3e 组件。

3. **iOS 26 流体磁吸分段透镜胶囊（`src/components/FluidSegmentedLensPill.tsx`）**
   - 支持点击直达或按住滑块水平拖动：拖动时滑块**轻抬放大（`1.09×`）**、**动态增强 Snell 边缘折射（`20 → 32`）**、按拖动速度做面积守恒果冻拉伸、越过两端触发 `rubberband` 渐近阻尼，松手按 `M3_SPRING_EXPRESSIVE_FAST` 吸附落位。

4. **Optical Lens 圆盘物理升级（`src/components/OpticalRefractionStage.tsx`）**
   - 升级为弹簧跟随拖拽、速度果冻缩放、按住增强折射带与厚度、按压期间呈现指尖微光，并标注 `data-md3e-skip-taffy="1"` 避免与全局桥双重形变。

### 4.3 与既有纪律的冲突说明与取舍理由

根据本次用户明确授权（“如果与旧的纪律有一定冲突了的话，先不用管，直接在对应的 Markdown 文档里面说明即可，不过要确保对应的理由”），以下 4 项调整有意放宽了早先 `glass-lab` 的严格限制：

| 原先旧纪律 | 本次新实现 | 冲突点 | 工程与体验取舍理由 |
| --- | --- | --- | --- |
| **不做邻居引力 / 吸附态状态机**（`containerField.ts` 原注） | 引入 `TensionHysteresis` 双阈值滞回状态机与 `computeMagneticPull` 柔顺磁吸牵引 | 在纯几何 `smin` 之上叠加了面向交互手感的吸附/断开逻辑 | 纯静态 SDF 并集在鼠标快速拖过临界点时会缺少“表面张力黏连与崩断回弹”的物理反馈，且易在临界线反复闪烁；引入 `1.02 / 1.30` 滞回与柔和牵引能真实还原 iOS 26 水滴靠近吸附、拉扯断颈的标志性触感，同时提供独立 MD3e 开关可随时关闭对比。 |
| **0px 几何偏移原则** | 按压与长按拖动期施加 `translate`（`--md3e-pull-x/y`）与 `scale`（`--md3e-warp-sx/sy`）弹性偏移 | 交互活跃期间元素会轻微向手指倾倒与拉伸 | iOS 26 液态玻璃的“活物感/果冻感”核心正是长按拖拽下的微位移与面积守恒形变；我们通过 `rubberband` 渐近限位将位移克制在 `7~8px` 以内（防止邻居碰撞），并在弹簧松手收敛后**彻底删除全部内联变量与属性**，保证静止排版几何偏移依然严格为 `0px`。 |
| **P4 零伪高光 / 零渐变** | 仅在按压/拖拽接触瞬态启用指尖跟随径向微光（`src/index.css` `[data-md3e-press-glow="1"][data-md3e-pressed="1"]::after`） | 在伪元素上使用了一层跟随 `--md3e-lg-x/y` 的瞬态 `radial-gradient` | P4 反对的是“静态烘焙死板高光贴图”与“到处堆砌假渐变描边”，但真实触控时玻璃折射曲率改变会在手指位置形成随动亮斑。本实现将微光**严格限定在按压期间出现（松手即刻淡出至 `opacity: 0`）**，且完全不污染 `src/glass/` 内核与 PNG 烘焙管线，兼顾光学通透度与指尖反馈。 |
| **拖拽/高频变动期尽量冻结位移场（idlePrewarm）** | `GlassFieldScope` 新增 `live` 模式，拖拽水滴期间以 rAF 节流调用 `rebindGlassFilter` | 高频拖动时会按帧重新烘焙位移图并更新 `feImage href` | `requestIdleCallback` 在持续拖拽中会被推迟，导致融合颈部严重掉帧甚至静止脱节；我们通过 `live` 仅开启于 3 滴小尺寸实验容器（`dispScale` 自动保护 + 原位重绑不重建 `<filter>` DOM + 单一 rAF 锁），既实现 60fps 液态颈部跟随，也不影响页面其它静止卡片的零开销策略。 |

