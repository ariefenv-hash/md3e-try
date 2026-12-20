# 甜品玻璃 · 可视化试吃台

`glass-lab` Step 3 的**分支内独立测试资产**，位于 `scripts/dessert-tasting/`，不污染 `drop-in/`。
支持 Vite dev / build 本地打开亲手把玩：

```bash
# 在仓库根执行（装好 vite 与 @vitejs/plugin-react 后）
npm install --prefix scripts/dessert-tasting
npx vite --config scripts/dessert-tasting/vite.config.ts        # dev，默认 http://127.0.0.1:5199/
npx vite build --config scripts/dessert-tasting/vite.config.ts  # build → .tasting-dist/
```

调试条：`matte / liquid / dessert` 三态、Light/Dark、10 变体口味（`cmf` 标明「仅 palette」）、
甜度 `sweetness` / 厚度 `thickness` / 霜度 `frost` 三个实时滑块、3 个壁纸预设。
**全部控件一律应用组件填充样式，而非浏览器默认**：三滑块由 `AospExpressiveSliderGlass`
自绘并共享同一张位图/filter；口味与壁纸是组件化填充下拉（零原生 `<select>`）；
三态/明暗按钮带 `appearance: none` + HCT 外观派生的糖浆填充色。

主区：`AospExpressiveSwitchGlass`、`AospExpressiveSliderGlass`、`MaterialButtonGroupDemoGlass`、
`SplitButtonDemoGlass`，以及 `CellGlass` 构成的 Floating Bar / Card 对照。

**口径**：色值只读派生自 `buildM3Theme`（HCT A 层真值），甜品玻璃为 **D 层 Web 光学材质增强**；
壁纸预设为 HCT 令牌**纯色底**（对应 `AmbientBackdrop` 三预设语义，不引入图片资产）；
零 CSS 渐变、零硬编码糖果色 HEX、零降采样、零 npm 运行时依赖、零浏览器默认控件外观。

自动对照截图脚本：`node scripts/capture-tasting.cjs`（输出到 `../glass-step3-shots`，
不写入 `main`、不进仓库）。
