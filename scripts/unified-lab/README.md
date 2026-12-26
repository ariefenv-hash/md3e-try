# 统一实验室 · MD3e × Liquid Glass Lab（合并收编）

来源：用户提供的 `md3e-liquid-glass-lab-package.tar.gz.txt`——文件名带 `.txt`，
实为 **gzip 压缩的 tar 包**（17.7MB → 解压 28MB，`gzip -t` 通过）。
它是**另一条实验线**的完整 Vite 工程：把玻璃做成原生容器基元 `GlassSurface`、
带 `OpticalRefractionStage` 光学折射台、法线高光双图（明/暗）与色散高光层，
并以分栏套件重排 26 个组件；`src/aosp/` 与 `drop-in/aosp/` 逐字节相同，
说明派生自同一 A 层真值基础。

## 合并口径（红线审计）

本分支的长期红线：**43 个原有 `drop-in/` 文件逐字节不变**、零 npm 运行时依赖、
零 `@/` 别名、零 CSS 渐变、零硬编码糖果色 HEX、零色散、零降采样、
`activeLensCap = 3`、静止零 `backdrop-filter`、LRU 64、D 层诚实标注。

该包与红线**存在结构性冲突**，诚实列明：

| 包内做法 | 与红线关系 |
| --- | --- |
| `GlassSurface` + `useGlassControlStyle` **侵入式改写 26 个组件本体** | 与「43 文件不变 / 外层 HOC 并列包装」相反 |
| `liquidGlassKernel.ts` 含 `dispersion` 26 处、色散高光层 | 违反零色散 |
| `App.tsx` 用 `radial-gradient` 铺 Scope 背景 | 违反零 CSS 渐变 |
| `vite.config.ts` / `tsconfig.json` 配 `@/` 别名 | 违反零 `@/` 别名 |
| `package.json` 带 `@google/genai` / `lucide-react` / `express` / `dotenv` 等运行时依赖 | 违反零 npm 运行时依赖（对 drop-in 自包含层而言） |
| 静态文案宣称 chromatic dispersion | 与「不启用 dispersion（3× filter 成本）」相反 |

**因此合并采取「独立资产 + 站点入口互通」形态，不覆盖红线区**：

1. 源码收编在 `scripts/unified-lab/`（本目录，1.4MB 源码 + 1.7MB 已部署 JS 模板 +
   Tailwind CSS 编译副本），**`drop-in/` 内 43 文件与 `drop-in/glass/` 零改写**；
2. 静态产物部署到 gh-pages 同站新子路径 `liquid-glass-lab/`
   （`https://ariefenv-hash.github.io/md3e-try/liquid-glass-lab/`），
   gh-pages 原有文件零改写；
3. 入口**合并进**已有 `glass-lab/` 附页顶栏导航、正文 `#unified` 区与页脚，
   两套实验室同站互通。

## 修复记录（原包 dist 白屏）

原包 `dist/assets/index-Cl9M1GZ9.js` 在真 Chrome 下报
`Cannot read properties of undefined (reading 'displayName')`，`#root` 为空。
定位：`withLiquidGlass(Component, baseSpec)` 顶层立即执行，而 5 个组件通过
`'../glass'` **聚合入口**导入 `GlassSurface` / `useGlassControlStyle`，
`glass/index.ts` 又导出 `wrapped.tsx`，形成循环依赖；求值时
`ComponentGallery`、`M3StructuralComponentsGallery` 尚未初始化（undefined）。

修复（仅改收编副本，不动 43 文件）：

- 5 处聚合导入改**直连文件**（与其余组件写法一致），切断所有环：
  `ComponentGallery.tsx`、`M3StructuralComponentsGallery.tsx`、
  `WavyLinearProgressDemo.tsx`、`WavyCircularProgressDemo.tsx`、
  `StretchOverscrollDemo.tsx`；
- 用 esbuild 从 `src/main.tsx` 重打包 IIFE（替代原 Rollup 产物）；
- `assets/index-merged.css` 里 10 处 `url(/fonts/…)` 改 `url(../fonts/…)`（相对 assets/）；
- `index.html` 的 `/assets/…` 根绝对路径改相对 URL（子路径部署零 404）。

## 复现与验证

```bash
# 重建已部署产物（默认复制收编模板，逐字节可复现）
node scripts/unified-lab/build.cjs /tmp/md3e_pages/liquid-glass-lab /tmp/md3e_pages
# 或加 --rebuild 从修复后源码重打包（功能等价，node_modules 相对路径注释随 cwd 变化）
node scripts/unified-lab/build.cjs /tmp/out /tmp/md3e_pages /data/workspace/.p4deps/node_modules/.bin/esbuild --rebuild
```

`node scripts/glass-pages/verify.cjs` 在与线上等价的 `/md3e-try/…` 子路径下用真 Chrome
验证两站：附页静止零 `backdrop-filter`、`<filter>` ≤ 7、试吃台 3 态/10 口味/3 滑块；
统一实验室 `header` / 4 条导航 / 7 个 section / `#stage` 齐全，
**JS 错误 0、请求失败 0、HTTP≥400 为 0**。

## 诚实留口

- 该线含色散与径向渐变、依赖构建期 npm 包，**不代表本分支 D 层红线口径**，
  仅作视觉对照与独立展示；`cmf` 等注记仍以 `drop-in/glass/dessertTheme.ts` 为准。
- CSS 为 Tailwind v4 编译产物副本，主站若重构样式需同步刷新；
  字体 / 图标 / 壁纸走同站 `../fonts` `../icons` `../wallpapers` 副本。
- 真机（iOS Safari / Android Chrome / 折叠屏）与跨引擎内核表现未验证。
