# 预设壁纸 404 与取舍绕道核查（第 42 轮后修正）

> 用户 2026-12-12：「md3etry 进一步考证，对于当前仍存在的取舍，找可以通过
> 绕道实现方案来直接搬迁视觉效果的项；检查预设图，貌似 404 丢失了。」

## 一、预设图「404 丢失」：**图没丢，是路径解析错，已修**

`gh-pages` 树上 3 张壁纸 `wallpapers/wallpaper_{pixel_botanical,mineral_terracotta,indigo_prism}_*.jpg`
逐位俱在（526,909 / 899,936 / 600,074 B），不是资源缺失。

真因链条：

- `index.html` 第 36 轮注释已定：「公共资源一律相对 URL，按文档基址解析，
  GitHub Pages 子路径 / 根路径两种分发形态零探测免 basePath 注入」。
- `AmbientBackdrop.tsx` 的 `WALLPAPER_PRESETS` 却用 `withBasePath('/wallpapers/...')`；
  `publicPath.ts` 在无显式 base 时 `if (!PUBLIC_BASE_PATH) return path`，
  直接返回**根绝对路径** `/wallpapers/...`。
- Vite 构建把 `BASE_URL` 内联为 `'/'`，`PUBLIC_BASE_PATH` 被裁成 `''`，上述分支必然走到；
  站点挂在 `https://ariefenv-hash.github.io/md3e-try/` 时，浏览器把
  `/wallpapers/...` 解析到 `https://ariefenv-hash.github.io/wallpapers/...` → **404**。

**绕道修法**（不动架构、不新增取舍）：无显式 base 时去掉前导 `/` 返回相对路径，
按文档基址解析——根路径站点与子路径站点同时成立，正是页面既有约定。

**实证**（Chrome 153 + Playwright，严格子路径静态服务，不做宽容剥离）：

| | 旧 bundle | 新 bundle |
|---|---|---|
| 预设图 src | `/wallpapers/...` | `wallpapers/...` |
| 3 张壁纸加载 | 404 | 1376×768 ✓ ×3 |
| HTTP>=400 | 3 | 0 |

`drop-in/verify.mjs` 新增防回归断言，禁止再退化成 `return path`。

## 二、取舍项：哪些能靠绕道直接搬视觉

逐项复核 `drop-in/` 现存标注，结论：

**已撤销 1 项（成果已落地但标注没跟上）**
`WavyCircularProgressDemo.tsx` 头注仍写「余下差异仅弧长 LUT 采样精度与起点角相位」，
但同文件【本次终态修复】已用官方 `Morph.asCubics()` 原生 Cubic 裁切消解。
属**过时声明**，改述为已消解，不再占用取舍名额。

**判定为可绕道、但本轮未接线（范围裁剪，非平台极限）**
- `SplitButtonDemo` / `MaterialButtonGroupDemo`：项目内 `AospRippleSurface` +
  `RippleEngine.ts` 已具备，两 Demo 未 import。接线即可把 Android 的
  `RippleDrawable` 按压视觉直接搬过来，无需新平台能力。
- `MaterialButtonGroupDemo` 的 `getTextLayoutWidth()`：源码遍历
  `Layout.getLineWidth()` 取 max + ceil，Web 可用 `Range.getBoundingClientRect()`
  或 `Canvas.measureText` 直译，当前简化为 label 实测宽。
- `OVERFLOW_MODE_MENU / WRAP`：源码完整在盘，当前只走 `NONE`。

**保留为真边界**
`edgeStretch.ts` 的「采样粒度 vs GPU 逐像素 warp」是 Web 无 RenderNode 位图所致；
`RippleEngine.ts` 的 `pixelDensity` 用 `devicePixelRatio` 对应
`displayMetrics.density`，数值路径等价，属最小摩擦的宿主映射，不冒充逐值直传。
`AospExpressiveSwitch.tsx` 的 stadium 中间形仍是已知简化取舍，本轮未取得可直搬的
真源 path，如实保留，不编造。

## 三、部署与验证

- `main`：`drop-in/lib/publicPath.ts` / `drop-in/verify.mjs` /
  `drop-in/components/WavyCircularProgressDemo.tsx` 同步；归档 src/dist zip 重打包。
- `gh-pages`：`index.html` + `assets/index-Bdne5J7N.js`，旧 bundle 删除；CSS hash 未变。
- `node drop-in/verify.mjs` 全绿（43 文件 / 149 相对 import / 39 聚合导出 / 0 孤岛）。
- 真浏览器：5/5 img 加载、零 pageerror、零 HTTP>=400。
