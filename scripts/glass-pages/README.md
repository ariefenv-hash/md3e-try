# Glass Lab Pages（按原版 UI 布局稍改）

`glass-lab` 分支的展示页：**布局 1:1 沿用原版 `App.tsx` 的 Top Bar Contract**
（sticky 顶栏三区 + `main.mx-auto.max-w-7xl.px-6.py-10.space-y-16` + hero + 表格区 + footer 四栏），
只把文案 / 导航 / 主区内容换成玻璃实验室口径，顶栏 `backdrop-blur-md` 改纯色不透明底
（贴合静止零 `backdrop-filter` 契约）。主区直接嵌入 `scripts/dessert-tasting` 的 `TastingApp`，
调试条与本地 Vite 版同源。

部署形态：现有 GitHub Pages 站点新增子路径 `glass-lab/`，**gh-pages 原有文件零改写**：
`https://ariefenv-hash.github.io/md3e-try/glass-lab/`

构建（产物只写入 gh-pages 工作树的新目录）：

```bash
node scripts/glass-pages/build.cjs /tmp/md3e_pages/glass-lab /tmp/md3e_pages/assets/index-DQSsSasI.css
cd /tmp/md3e_pages && git add glass-lab && git commit && git push
```

产物：`glass-lab/index.html` + `glass-lab/assets/glass-pages.js`（IIFE，esbuild 打包）+ 主站
Tailwind CSS 的同站副本。字体 / 图标走 `../fonts` `../icons` 相对路径，无新增图片资产。

**口径**：调试条三滑块 / 三态 / 明暗 / 两组下拉一律由组件填充样式渲染
（`AospExpressiveSliderGlass` + `resolveDessertAppearance` 派生的 HCT 糖浆填充），
零原生 `input[type=range]` / `<select>` / 默认按钮外观；三滑块等宽共享同一 filter，
`<filter>` DOM 守住 ≤7 预算。甜品玻璃为 D 层 Web 光学材质增强，非 AOSP 17 源码真值；色值只读派生自
`buildM3Theme`；零渐变、零硬编码糖果色 HEX、零降采样、零 npm 运行时依赖。
CSS 副本与主站 hash 产物同源，主站若重构样式需同步刷新该副本（诚实留口）。
