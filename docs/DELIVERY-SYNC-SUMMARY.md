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
  - `src/` 下伪高光残留（`specularLightUrl` / `specularDarkUrl` / `md3e-glass-specular` / `rimShadow` / `rimAlpha` / `rimRGB` / `blendTertiary`）：0 命中。
  - `src/glass/` 下 CSS 渐变：0 命中。
  - `src/` 下原生 `<select>` / `<input type="range">` / `<input type="checkbox">`：0 命中。
  - `src/components/` 下 `../glass` 循环聚合导入：0 命中。
- 本地开发服务健康检查：`http://localhost:3000/` 返回 HTTP `200`。
