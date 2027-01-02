# asset-drop → md3e-try · 资源清单

> 本仓为**资源中转仓**，与 `ariefenv-hash/md3` 完全隔离。md3 本侧已停工。
> 归档内容**原样保留、未做任何修改**。
> **第 43 轮（2026-12-13）配色方案选择 4 → 10 变体（与 sandtrix-vite 第 11 轮同源）**：
> ① MCU 全量 6 变体（monochromatic/rainbow/fidelity/content/fruit_salad/cmf）按
>    `material-color-utilities @ e7dd2e6` 的 `ColorSpec2021.java L1283-1466` 与
>    `SchemeCmf.java L54-90` 逐值接进 `buildSchemePalettes`；
> ② `McuTemperatureCache` / `McuDislikeAnalyzer` 逐值重写（`temperature_cache.ts` /
>    `dislike_analyzer.ts`），供 FIDELITY 补色、CONTENT 邻色第三色；
> ③ `THEME_STYLE_SPECS` / `THEME_STYLE_LABELS` / `STYLE_ORDER` 扩至 10，
>    四象限预览卡由 4 → 10（grid 自动换行，布局未改）；
> ④ `inspect/src/aosp/` 镜像同步；drop-in 仍 44 文件；A13 四风格基线数值一字未动；
> ⑤ 交叉验证 195+5 已标注差异/0 失败 · 温度 10/10 · 预览 200/200；
> ⑥ 两仓真源 sha：`656c95576bc5e340…` / `64c7f5aa2a3cf6e8…`；
> ⑦ 第 40/33 轮「rainbow/fruit_salad 不并入」的判据在头注中改写为已消除。
> 注：本轮只改 `drop-in/` 与 `inspect/` 源码及文档，`archives/` 双包与 gh-pages
> 静态导出**未重建**（沿用既有轮次产物），故「归档内容原样保留」仍成立。
>
> **第 40 轮（2026-11-29）全量核查 + 显示修复 + drop-in 自包含包**：
> ① 箭头对齐（`ctx.arc` 半径统一到真源 `arcRadius = centerRadius + strokeWidth/2`）；
> ② 几何加载圈形状索引钳制，消除弹簧 overshoot 造成的「圆角突变尖角且频繁变」
>    （探针证明 `asCubics` 连续，真因在索引不在数学）；③ 主题色圆盘改四象限，
>    `colors[1]` 不再丢弃（A17 `ColorOptionIconView.kt L124-142`）；
> ④ QS 图标/文本 bounce 按 A17 两段 keyframes 补齐、激活图标圆角 14→16dp；
> ⑤ 字体游乐场轴区四组重排、全部展开且保持 AospExpressiveSlider 手柄；
> ⑥ 新增 `drop-in/` 自包含包（41 源 + README + example，复制一个子目录即用）；
> ⑦ 新增 `DISCIPLINE.md` 全量核查纪律 + `docs/audits/…-r40-motion-tokens…`
>    动画取值逐值考证表；⑧ 资源圆体释义补进组件注释。
> 验证：tsc 零 · eslint 零 · vite build EXIT=0。
> 归档双包滚动：src 14,691,713 B / `80fecc0c5c84`、dist 11,451,878 B / `c1f476a118c2`；
> gh-pages `ee2bec1`（基于 `3701550` fast-forward）：新 bundle `index-Bagjdpx9.js` 651,311 B / `index-Bp_c5nPn.css` 51,278 B，旧 bundle `IpwCCP9s`/`Cp_f99NA` 清除；`index.html`、`PACKAGE-INFO.txt`、页脚 `aosp-ripple-port-src.zip` 同步至 src40 14,691,713 B（包内含 `drop-in/` 43 文件）；`.nojekyll` 保留；逐位核验 dist 2532 文件一致 2532 / 差异 0 / 缺失 0，线上只多 `.nojekyll` + 页脚 zip；Pages build status = **built @ ee2bec1**（legacy · gh-pages / root）。

> **第 42 轮（2026-12-06）· 两仓 drop-in 全量核查收口**：
> ① `drop-in/lib/publicPath.ts` 改宿主无关（Vite BASE_URL → `<base href>` → 空前缀），
>    裸宿主 `TS2339` 修复前 1 错 → 修复后 `tsc` 0 / `vite build` 0；
> ② 新增零依赖自检 `drop-in/verify.mjs`（43 文件 / 149 import / 39 导出 / 0 悬空 / 0 别名 / 0 孤岛）；
> ③ `publicPath` 三份、`verify.mjs` 两份、README 两份逐字一致；
> ④ `src.zip` 重打包 2813 → **2814 条目**（新增 verify.mjs），仅 3 处内容变化，
>    其余 **2810 条目解压内容逐字节一致**，`14568154 B` / `3892e0ded9e20efc`；
> ⑤ gh-pages 页脚 `aosp-ripple-port-src.zip` 同步至新 src.zip，`PACKAGE-INFO.txt` 同源；
> ⑥ Chrome 153 + Playwright 两仓合计 **27 断言全绿**（含「只复制 drop-in 到全新项目」
>    的裸宿主：SVG 加载指示器 / 自定义 role=slider / 零原生 range / 键盘联动 34%→35%）。
> ⑦ **未改 dist 静态产物**：publicPath 在 Vite 部署形态下取值逐值等价；
>    本轮曾尝试整包重建 dist，Tailwind v4 扫描 2769 文件停在转换阶段，
>    按「不强等」口径保留原 bundle 并如实留口（见 R42 报告 §五）。
> 完整报告 `docs/audits/2026-12-06-r42-dropin-final.md`；
> 证据 `docs/verify-r51-browser.json`（MD1 仓）/ 截图 `r51-md3e-bare.png`。

>
> **第 39 轮（2026-11-29）在线字体馆融合进可变字体游乐场**：用户单页
> 「全集收录 · Google 系统字体 & 中文艺术/可变字体展示馆」42 项 CDN 字体
> （Google 系统 6 / 中文非黑体可变 6 / 优雅宋韵 16 / 潮流创意 14）并入
> `VariableFontPlayground` 所在的 `#typography` section——新增
> `src/components/ripple/OnlineFontLibrary.tsx`（805 行：分组 tab / 搜索 /
> 测试文字 / 字号字重滑块 / 逐卡预览 / 复制 CSS），字体 CSS 按分组懒注入、
> 不下载二进制；滑块一律 AospExpressiveSlider。来源单页存档
> `docs/reference/online-fonts/gallery-source.html`。原「本地 fvar 实测多轴
> 实验室」与「CDN 在线字体馆」共用主题、互补分工。
> 验证：tsc 零 · eslint 零 · vite build 28.48s EXIT=0（58 modules）。
> 归档双包滚动：src 14,401,974 B / `5d408ffc3431`、dist 11,450,845 B / `0950efff407b`；
> gh-pages `3701550`（基于 `4fe9b76` fast-forward）：新 bundle `index-IpwCCP9s.js` 649,390 B / `index-Cp_f99NA.css` 51,110 B，旧 bundle `BEZcmJi1`/`BNIJoG6S` 清除；`index.html`、`PACKAGE-INFO.txt`、页脚 `aosp-ripple-port-src.zip` 同步至 src39 14,401,974 B；`.nojekyll` 保留；逐位核验 dist 2532 文件一致 2532 / 差异 0 / 缺失 0，线上只多 `.nojekyll` + 页脚 zip；Pages build status = **built @ 3701550**（legacy · gh-pages / root）。
>
> **第 38 轮（2026-11-29）取舍标注全量复核落地轮**：依据 `md3e-aosp-sources`
> README 3.8 节对 204 行 / 30 文件标注的 A~E 分类，落实六项：① `WavyCircularProgressDemo`
> 接入 `src/aosp/materialShapes.ts` 的官方 `RoundedPolygon.star` + `Morph`，极径余弦近似退役；
> ② 撤 4 处假 ◇（scrim `m3_comp_scrim_container_opacity=0.32` / dialog 28dp /
> tooltip `mtrl_tooltip_cornerSize=4dp` / preset stub APK 数据源）；③ SplitButton 与
> MaterialButtonGroup 的涟漪未接线、`OVERFLOW_MODE_MENU/WRAP`、逐角弹簧、
> `getTextLayoutWidth()` 改述为范围裁剪 / 接线粒度；④ M3Core/M3Structural 图例与 9 处
> 「规范默认」统一改述为「源码未 token 化」，与真 Web 平台适配分开；⑤ `edgeStretch.ts`
> 头注释同步第 35 轮逐元素 `computeReverseOverscroll` 真值，消除自相矛盾；
> ⑥ A 类 6 条真平台边界原样保留、WebGL2 降级守卫判定为分支文案非缺口。
> 归档双包滚动：src 14,390,773 B / `5f1938ea9570`、dist 11,443,286 B / `14cdbd433483`；
> **第 38 轮部署终态（归档轮完成 ≠ 部署完成，本行随卷落到当轮 HEAD）**：
> 取舍落地提交 main = `711d525`；本次补记提交为 main 当前 HEAD。
> gh-pages = `4fe9b761`（基于 `5b621508`，fast-forward）；
> 新 bundle `index-BEZcmJi1.js` 625,916 B / `index-BNIJoG6S.css` 49,033 B，
> 旧 bundle `B191SjrC` / `B-Qll-Li` 清除；`.nojekyll` 保留，
> 页脚 `aosp-ripple-port-src.zip` = src38 `14,390,773 B`。
> 逐位核验：dist 2532 文件与 gh-pages tree 一致 2532 / 差异 0 / 缺失 0，
> 线上多出仅 `.nojekyll` + 页脚 zip；index.html 与新构建逐字节一致。
> Pages build status = **built** @ `4fe9b761`（legacy · gh-pages / root）。
> 验证：tsc --noEmit 零错误 · eslint --max-warnings=0 零 ·
> `VITE_BASE_PATH=/md3e-try/ vite build` 36.70s EXIT=0（57 modules）。
> gh-pages 按新 dist 全量替换并同步页脚 src zip，Pages 构建核验。
> **第 37 轮（2026-11-29）故障恢复重放轮（SwipeRefresh 时序回源 + Morph 滑条铁律回归 + 预测返回左右合一）**：上一并行会话 r37 完成后沙箱失效、修改全丢（远端停在 r36 终态）——本会话按其交付汇报逐项重建落实：①**SwipeRefreshCard 三处回源**（真值 androidx SwipeRefreshLayout.java 1454 行 + CircularProgressDrawable.java 953 行落盘 /tmp/truth/androidx/）：drag 期 rAF 逐帧 alpha 驱动（首帧 alphaP≈0 全透明根因，源码 AlphaAnimation L107/L578-585 等价回源）；to_trigger 重写=200ms 位移（L109）与 mFinishing 666ms（CPD L451-452，ANIMATION_DURATION 1332/2）并行 + applyFinishTranslation L513-527 弧收拢（startTrim→startingEndTrim−MIN，rotation→floor(starting/MAX)+1）+ 箭头保持骑弧端 + repeat 快照 L603-610 转正常轮（旧实现错置停止刷新路径 setArrowScale(1−p) L1373 + 清弧跳过 finishing 段）；触发线终点 −boxSize+64（旧 64−boxSize×0.5 差 20px 实证）。②**Morph 滑条铁律回归**：原生 range 圆点 → AospExpressiveSlider 竖条手柄（WORKLOG 第三轮硬性指令「即使是设置滑块也带手柄，绝不用默认圆点」）。③**预测返回左右合一**：删「左侧滑/右侧滑」按钮组，pointerdown 起手边动态决定镜像（edge 快照进 dragRef 同步安全，SystemUI EdgeBackGestureHandler 左右同回调语义）。④**App.tsx 修正表升级**：densityScale/0.8 方法论错误定谳（density=DisplayMetrics.java L324 运行时字段非常量；dp→px 唯一换算处 setSizeParameters CPD L148-158 KDoc "in dp"）。⑤**纪律精简落盘** DISCIPLINE.md 8 条 + WORKLOG 第 37 轮（docs/ 与工作区双落盘防沙箱失效）。验证：tsc/eslint 双零 + VITE_BASE_PATH 构建通过（浏览器级实测未复跑——上会话已实测通过同款修复，本窗为真值公式逐行对照重放，如实披露）。取代第 36 轮归档。
> **第 36 轮（2026-11-29）归档滚动更新（Vite 迁移 + MaterialShapes 35 底板 + 全部逐值复核轮）**：用户裁决迁回 Vite + React + TS（Next App Router 壳退役，index.html/main.tsx/vite.config base，全相对 URL 子路径免注入，构建 1.2s 级）；MDC-Android 1.14.0 MaterialShapes.java 全部 35 公开形状逐值并入（官方 tag zip 原文二次核对，repeatAroundCenter 镜像算法逐行对齐，单一实现线 aosp/materialShapes.ts）+ Morph 演示卡；全部逐值复核闭环（EdgeEffect L498 ×13——套件卡 ×0.45 私改系数移除；ViewConfiguration 50–8000dp 钳制 + 40px/s 门槛退役；Switch.kt L159 FastSpatial k=800 ζ=0.6 实时弹簧 + 松手速度衔接，250ms bezier 退役；Wavy/LoadingIndicator 全值与 r35 一致无冲突）；上一轮存疑项 ×0.45 就此闭环。取代第 35 轮归档。
> **第 35 轮（2026-11-29）归档滚动更新（近似找真值升级轮）**：用户令牌 + 「等等近似找真值升级实现」——开关小球按下涟漪偏右修复（spawn 坐标参照系统一 border-box 系，unchecked border-2 包含块偏移 2px 根因）；诚实声明①形变升级为 StretchEffect.cpp computeReverseOverscroll 逐元素源码映射（单容器 scale 线性近似退役）；②甩动回源 SplineOverScroller 真值（100 点样条全常量表，复用 edgeStretch.ts 单一实现线，边界残速→onAbsorb）；r34 Snackbar 修复随本轮一并推送。取代第 34 轮归档。
> **第 34 轮（2026-11-29）归档滚动更新（Snackbar 大屏居中缺陷修复轮）**：Snackbar 布局居中 + 纯纵向 slide 动画回源（BaseTransientBottomBar.startSlideIn/OutAnimation 250ms FAST_OUT_SLOW_IN），根除 Tailwind v4 `translate` 属性与 keyframes `transform` 双重横向叠加（大屏动画期 −100% 自宽先偏左、结束才弹回居中）；出场滑下 250ms + 内容 fade 75ms / 进场 alpha 150ms@100ms 补齐；RadioSvg 存量 lint 错按第 33 轮 rAF 先例修。取代第 33 轮归档。
> **第 33 轮（2026-11-29）归档滚动更新（组件单一实现收敛轮）**：第七条铁律落库（每组件一条权威实现线）；Checkbox 收敛 MdcCheckboxAvd 唯一实现（MDC 1.14.0 六迁移真值表）；SwipeRefresh 四处渲染回源修复（androidx 全常量表）；QS 磁贴三套收敛为一套；配色三合一置顶（ThemePicker 预览球根除「正方形未填满圆形容器」缺陷）；指示器去重；旧 demo 删除留痕。取代第 32 轮归档。
> **第 32 轮（2026-11-29）归档滚动更新（升级拓展轮）**：并入用户上传上游包 aosp17-md3e-source（AOSP M3 Expressive · Android 17 & Near-Stock ROM Port Lab，Apache-2.0）的 ROM 系统级移植核查套件——RomAndAospPortSuite 五卡片（Predictive Back / Pixel UDFPS 驻留+Auth+充电涟漪 / Expressive QS + LineageOS Caffeine+NetworkTraffic + GrapheneOS PIN 乱序 / WebGL2 GPU StretchEffect × SplineOverScroller / androidx SwipeRefresh 真值）+ aosp/romSystemModules.ts + DwellRippleShader/Stretch 渲染依赖 + 官方图标 6 枚；渲染审计修复 dispose 复用缺陷（暗色切换画布空白）。取代第 31 轮归档。
> **第 31 轮（2026-11-28）归档滚动更新（合并轮）**：拉平并行实例分叉——以对方已推树为基底逐文件三方合并，合并入本侧「Checkbox/Radio 官方动画（MDC-Android 1.14.0 ASLD/AVD + AppCompat animated-selector）+ 还原基准声明落库 + 全盘去网页版核查 + PWA 化（manifest/sw/图标）+ Google Sans Flex wdth=25 最窄字形图标」，对方第 29/30 轮工作全部保留（9 引擎重考据/细节动画三件套/可变字体 6 枚）。取代第 30 轮归档。
> **第 30 轮（2026-11-28）归档滚动更新**：细节动画三件套（SwipeRefresh 逐值移植 androidx SwipeRefreshLayout+CircularProgressDrawable / SpringLab 转译 androidx object Spring 劲度表 / CheckboxDraw 转译 MDC-Android AVD 三态动画，全部真实源码逐值取证）+ 可变字体多字体多轴化（4 英文 × 5 中文：新增 Roboto Flex 13 轴 / Recursive 5 轴 / Fraunces 4 轴 / MiSans VF / 资源圆体 CN VF 双轴子集内置；GSF opsz 考据修正 6→1–144）。取代第 29 轮归档。
> **第 29 轮（2026-11-28）归档滚动更新**：9 个 aosp 引擎文件全量重考据——反推值清零（SystemUI 时长 3000/750、最大扩散 0.725/0.68 均查无源码依据，按真实调用方取值表修正），核对一致项补真实文件+行号出处；仓库更名 asset-drop → **md3e-try**（Pages 前缀随构建变量切至 /md3e-try）。取代第 28 轮归档（第 18/21/23/24/25/26/27/28 轮历史数据见本文件后半与 git 历史）。
> **第 28 轮（2026-11-22）归档滚动更新**：开关小球勾叉字形修复（图标渲染器 inline style 压类名实根因 + 真机逐像素取证定档）+ 页尾新增「还原边界 · 使用须知」。
> **第 27 轮（2026-11-22）归档滚动更新**：在承接第 22-26 轮基础上，完成全站去 npm 化（运行时依赖收敛到 react/react-dom/next 三个；lucide-react 卸载 → Material Symbols 官方路径数据内联自研图标模块；shadcn/Radix/Prisma 死代码出库）。

> **第 37 轮部署补记（2026-11-29 11:23 · 故障恢复重放轮的漏推修复）**：main `409c1f14`
> 已归档第 37 轮 dist.zip（11,432,932 B / 2,692 条目），但 gh-pages 仍停在 r36 `75924d5a`，
> 线上 index.html 仍引用 `index-BpyV0d8G.js` / `index-ClVmaxZH.css`——SwipeRefresh
> 时序回源、Morph 滑条铁律回归、预测返回左右合一三项**均未上线**。本轮补推 `5b621508`：
> gh-pages 按 dist.zip 全量替换（dist 2,532 文件逐位一致、旧 bundle 清除、新 bundle
> `index-B191SjrC.js` / `index-B-Qll-Li.css` 就位），页脚 `aosp-ripple-port-src.zip`
> 同步为第 37 轮归档 14,379,051 B；Pages build #22 success / status built。
> **纪律补记：归档轮完成 ≠ 部署完成；每轮「推送终态」行必须随卷落到当轮 HEAD，
> 否则下一轮重放会照着旧终态再漏一次。**

## 一、两份原始归档（第 37 轮）

| 文件 | 大小 | sha256 |
|---|---|---|
| `archives/aosp-ripple-port-web-src.zip` | 14,697,110 B | `d7eeee419921d51b0f0a5a61cf459c031f0a7de220e5916fc1ac390a6b676919` |
| `archives/aosp-ripple-port-web-dist.zip` | 11,453,794 B | `41b0d0ccdf5596a72d4a7f167b2e44356d1504df73f258976a91009079ea8b2f` |

两份均通过 `zipfile.testzip()` 完整性校验（无损坏条目）；**三包同源同哈希**：dist 内嵌页脚 ZIP（`aosp-ripple-port-src.zip`）= 归档 src zip = `download/` 同名包（脚本断言校验）。第 36 轮 src 条目 2,599（第 35 轮 2,603，−4：Next 壳文件退役 + Vite 形态新增）；dist 条目 2,533（第 35 轮 2,560，−27：Vite 产物单 bundle 化）。
## 〇0、第 36 轮（Vite 迁移 + 35 底板 + 全值复核轮）：迁回 Vite + MaterialShapes 35 + 全部逐值复核（2026-11-29）

- **触发**：用户上传 Gemini 分支新包并指令「主要是把这 35 种的几何形状做进去就完事了」；
  偏好请求裁决 ①迁回 Vite + React + TS ②全部逐值复核；备注点名上一轮「说找不到值，
  人家随便翻翻就翻到了，很可疑」——本轮取证一律直接落盘源码原文、逐值引用行号。
- **技术栈迁移**：Next 壳（page.tsx 7 行 + layout.tsx 132 行 + api route + next.config
  双模式 + postcss.config）退役；index.html（fonts/@font-face/manifest/PWA 全相对 URL）
  + main.tsx + vite.config.ts（base=VITE_BASE_PATH / @ 别名 / tailwindcss v4 插件）+
  publicPath→import.meta.env.BASE_URL（调用点零改动）+ eslint 换 typescript-eslint +
  react-hooks（豁免清单原样保留，双零基线不变）；.next 640 文件 + out 2559 文件清出
  git index，.gitignore 落 dist/.next/out。
- **MaterialShapes 35 底板**（MDC-Android 1.14.0 官方 tag zip 全量原文逐位核对）：
  35 公开常量 CIRCLE…HEART 逐值并入 aosp/materialShapes.ts（与 Gemini 分支同源扩展段
  收编，共享核心 diff 逐行一致）；repeatAroundCenter 镜像算法逐行对齐；MaterialShapes
  Gallery（分类网格 + Morph 演示卡）挂入新增组件区；SourceInspector 新增 35 底板审计
  页签；加载指示器 7 形线沿用本库 id/label（UI 文案零变化）。
- **全部逐值复核**（真值文件：aosp-mirror main EdgeEffect/OverScroller、androidx-main
  Switch/MotionScheme/ExpressiveMotionTokens/Wavy/Tokens/graphics-shapes 五件套）：
  ①EdgeEffect.java L494-499 stretch onAbsorb mVelocity=velocity×13——套件卡外部 ×0.45
  私改系数移除（双重缩放退役，上一轮 35.6 存疑项闭环）；ViewConfiguration 50–8000dp
  钳制落入 scroller.fling、40px/s 残速门槛移除；②Switch.kt L159 FastSpatial（Expressive
  MotionTokens L28-29 k=800 ζ=0.6）——250ms bezier 退役，实时弹簧（复用 spring.ts
  M3_SPRING_EXPRESSIVE_FAST 单一实现线）+ 松手速度衔接 + border-box 坐标统一（命令式
  路径 2px 偏移顺修）；③Wavy 20/40/15dp、3/1.6dp、1.0Hz 与 LoadingIndicator 7 形/650ms/
  50+90/200-0.6/γ2.2 全值与 r35 一致无冲突；④滚轮 120ms onRelease / reduced-motion
  TYPE_NONE 维持如实声明的 Web 适配。
- **验证（铁律 5）**：tsc/eslint 双零；浏览器逐帧实测——Morph 路径连续形变、开关弹簧
  ζ=0.6 回弹过冲（1200→1176.61→稳定 1178）、Snackbar 中心=视口中心且纯纵向滑动
  （ty 72→5.7、X 恒 0）、全局拉伸 scale3d(1,1.032,1)+回弹归零、加载指示器形变运行中；
  console/page error 零。
- **打包**：scripts/package_zips_r36.py——src zip 14,218,069 B / 2,599 entries / sha256
  `0e90a7c0f80e1376378700be9d343707b06fc213a1479d6382c48069d5fb1640`；dist zip
  24,880,047 B / 2,533 entries / sha256
  `3b50361dfec7eea7dddda53677631d96660d3914d133cb308e1097d1e3a6e36b`；VITE_BASE_PATH
  构建通过；三包同源同哈希断言 ✓。
- **推送终态（哈希以 git log 为准）**：main = a1d06ae（父 cea0d15）；gh-pages = 75924d5
  （父 69e3f51）；Pages built @ 75924d5；线上复测全绿（/md3e-try/ 200 · bundle 探针
  index-BpyV0d8G.js 200 · manifest/sw.js 200 · 线上页脚 ZIP 14,218,069 B 与 archives
  归档 zip 逐位一致）。

## 二、内容概览（来自 PACKAGE-INFO.txt）

- **构建时间**：2026-11-28（**第 29 轮**）
- **基线**：AOSP main 分支（联网取证）· `@material/web 2.5.0`（pkg/ 原文内联运行）· MDC-Android 1.14.0（tag 联网逐值核对）· androidx graphics-shapes（androidx-main）· Monet CoreSpec = `packages/SystemUI/monet/ColorScheme.kt`（aosp-mirror android-13.0.0_r1，第 25 轮联网核对）
- **src**：Next.js 预览工程源码（9 个 aosp 引擎文件 + 15 个组件文件（含自研图标模块 icons/）+ 官方对照 iframe（pkg/ 原文 + vendor/ lit 3.3.2）+ evidence/ 取证转储）
- **dist**：**`NEXT_EXPORT=1 NEXT_BASE_PATH=/md3e-try` 静态导出产物（GitHub Pages 直托形态）**，资源根路径已注入 `/md3e-try` 前缀（第 29 轮起随仓库更名切换）
- **第 29 轮变更（全量重考据：反推值清零）**：详见上文「〇、第 29 轮全量重考据」——SystemUI 时长 3000/750 → 真实取值表（1750/1500/800）；最大扩散 0.725/0.68 → setMaxSize 真实调用方语义；引擎头注全部落真实文件+行号；@types/node 补齐
- **第 28 轮变更（开关小球勾叉修复 + 页尾还原边界说明）**：
  - **图标渲染器尺寸语义修复（"小球勾叉大一圈"实根因）**：icons/index.tsx 的 size 原先经 inline style（默认 24px）写入，内联样式压过 Tailwind 尺寸类——第 27 轮起全站 6 处类名定尺寸图标（开关小球勾叉 h-4、页头明暗切换与源码对照复制/成功 h-3.5、暗色演示 Sun h-5）实际全被撑成 24px；改 width/height 属性写入（lucide 同款语义），类名可覆盖，无类名时仍默认 24dp
  - **字形档位真机取证**：Android 16 Expressive 系统设置截图（Audio sharing 页两处开关）逐像素实测 X 宽/小球直径 = 0.355~0.387 ↔ 官方默认 close 字形 @16dp 图标盒 = 8.77/24 = 0.365 吻合；check_small/close_small 小号变体（0.256）明显小于实机——小球维持官方默认 check/close 字形，图标盒保持官方 spec 16dp（m3.material.io switch specs）；lucide 时代遗留 stroke-[2.75/2.5] 笔画类清除（对实心剪影本就无效）
  - **icons 模块补录**：check_small/close_small 官方小号变体原样内联（60→62 枚）备用，取证结论记录于模块头注
  - **页尾「关于本项目」三栏扩四栏**：新增「还原边界 · 使用须知」（用户要求）——仅展示从系统源码中可找到、可考据的部分；实现可能有所取舍，部分细节未与主代码一一对应（移植到网页不可避免）；组件只是基础，后续动画还需进一步补充
- **第 27 轮变更（全站去 npm 化：运行时依赖收敛到 react/react-dom/next）**：
  - **图标体系源码化**：14 个组件文件卸载 lucide-react，新增 `src/components/icons/`——google/material-design-icons 官方 Material Symbols Rounded/Outlined fill1 24px 路径数据【原样内联】（60 枚，单 path 无变换，viewBox 官方口径 `0 -960 960 960`，fill=currentColor），与 AOSP SystemUI / M3 官方同源同风格；"复制/粘贴/剪切" content_copy/content_paste/content_cut 对号入座，SplitButton 手绘感叹号换官方 error
  - **死代码出库**：src/components/ui（shadcn/Radix 全套，仅 Toaster 曾被挂载且演示从未派发 toast）、src/hooks、src/lib/db.ts（PrismaClient 唯一引用点）、prisma/、components.json、src/lib/utils.ts
  - **package.json 收敛**：dependencies 仅剩 next/react/react-dom；devDependencies 仅剩 typescript/@types/react/@types/react-dom/tailwindcss/@tailwindcss/postcss/eslint/eslint-config-next；移除 65 组直依赖（radix 全家/lucide/prisma/sharp/z-ai-sdk/framer-motion/tanstack 等脚手架残留）
  - **样式与字体**：globals.css 摘除 tw-animate-css（全站零引用）；@theme font-sans/font-mono 映射改指真实混排栈；layout.tsx 摘除 Toaster 与 Geist/next-font；tsconfig exclude 补 skills/scripts
- **第 26 轮变更（承接）**：全项目降采样排查收官（effectiveRasterDpr 共享口径 + 小画布 cap8/舞台 cap4）· 开关状态层"偏下+松手跳一下"根修（calc(50% - 半径)）
- **第 25 轮变更（承接）**："剪切" content_cut 图标还原 · 形变画布清晰度（撤 2.5 上采样顶）· 导航抽屉纵向滚动锁定（w-full 横溢根因）· 导航三件套胶囊/角标锚定精确 24×24 图标盒 · ThemeVariant 扩 styleList 全集（AOSP-13 CoreSpec 联网取证）· 配色圆形预览 8 颗可点击应用（行=明暗/列=风格）· 打包时序修正（三 zip 同源同哈希）
- **端到端自测（第 28 轮实测）**：`tsc --noEmit` 零错误 · `NEXT_EXPORT=1 NEXT_BASE_PATH=/asset-drop` 静态导出通过 · 浏览器断言——开关小球 svg 实测盒宽 16px（0 处 24px 残留）、字形 d 与官方默认 check/close 逐位一致 · 全站类名定尺寸 svg 实宽与类一致（h-3.5→14 / h-4→16 / h-5→20，共 50 处抽检）· 页尾四栏文案齐备 · 控制台零错误 · 三包同源同哈希 ✓（第 27 轮实测项：127 枚官方 viewBox/badge 锚定/抽屉锁定/配色预览联动——未受本轮改动影响）
- **第 22-25 轮变更（承接，详见 git 历史）**：对照页 404 根因修复（basePath 构建期内联）· vendor/ 内联 lit 3.3.2 · switch 按压涟漪源码实证（40×40 state-layer）· 涟漪滥用修正 · 按压微放大/拖拽/吸附 · 页尾三栏说明 · 第 24 轮自审加固（click 抑制窗口/rAF 覆盖/pointercancel/键盘/reduced-motion/WebGL 兜底/仓库卫生）· 第 25 轮（图标还原/画布清晰度/抽屉锁定/锚定/四风格可点击）

## 三、体积与归档取舍（如实说明）

| 包 | ZIP 内条目 | 处理 |
|---|---|---|
| src | 2,600 文件 | 原始 ZIP 归档；**不再内嵌页脚源码包**（自引用排除，终止逐轮滚雪球） |
| dist | 2,557 文件 | 原始 ZIP 归档；内容即 gh-pages 全量（第 31 轮 ZIP 21,131,636 B，解压后约 31 MB，内嵌页脚 ZIP 与 src zip 同哈希；PWA 可安装） |

- **dist 形态变化说明**：第 18 轮 dist 为 `bun run build` 的 **standalone 产物**（93 MB / 4,553 文件，含 73 MB node_modules），仅适合容器内 `bun server.js` 运行，GitHub Pages 无法托管。第 21 轮起 dist 更换为 **`NEXT_EXPORT=1` 官方静态导出**（纯静态无 node_modules），与 gh-pages 分支同源同哈希路径规则，解压即站点（第 22-28 轮前缀 `/asset-drop`，第 29 轮起随仓库更名切至 `/md3e-try`）；standalone 形态可随时由 src 包复现。第 22 轮 dist 增至 11.5 MB，主因 `official-md-ripple/vendor/`（lit 3.3.2 运行时 7 包）首次随包分发。

## 四、与评估报告的静态对照（第 18 轮结论 → 第 21 轮实测更新）

| 报告第七章缺陷 | 第 18 轮 | 第 21 轮（本轮实测） |
|---|---|---|
| 高 · esbuild ^0.25 撞 vite 8.3 peer | ✅ 已消失 | ✅ 保持（Next.js 16 + `bun.lock`） |
| 中 · 页脚两个 ZIP 链接 404 | 🔶 仅 src 链接在 | ✅ **已修复**：页脚链接 + `public/aosp-ripple-port-src.zip` 同名文件齐备（SSR 与文件系统双重核验） |
| 中 · SystemUI 750ms 旧值 | 🔶 750/3000 并存 | ✅ **已修复**：`DEFAULT_RIPPLE_EFFECT_DURATION = 3000`（A17 值），750ms 旧值仅存于「修正记录」表内的对照说明，并暴露 A17/旧版切换 |
| 低 · AI Studio 模板残留 | ✅ 已清 | ✅ 保持 |
| 低 · 字体双份 | ✅ 单份 | ✅ 保持（`public/fonts/GoogleSansFlex.ttf` 唯一） |
| 低 · 自创参数未标注 | 🔶 未核 | ✅ **已修复**：`hypot×1.65` → `max(w,h)`（视图最大边）；`densityScale` 改取 devicePixelRatio 并标注 Web 适配近似（页面「修正记录」表明示） |

**第 22 轮补充（部署形态 404，非报告清单项）**：Pages 线上页面自身的 iframe / zip / 字体引用因缺 `/asset-drop` 前缀而 404（assetPrefix 不改写手工路径），已以 `NEXT_PUBLIC_BASE_PATH` 构建期内联修复，并在本地子路径模拟部署中复现-验证闭环；官方对照页 lit 运行时缺失（importmap 指向不存在路径）同轮修复。

**第 24 轮补充（非报告清单项，全面自审产出）**：派生 click 抑制标志在 pointercancel 场景残留（真 bug，吞掉下一次点击）；拖拽 rAF 在松手后覆盖吸附落位（真 bug，快速操作"卡在中途"）；pointercancel 被误当松手处理（误触发切换）；键盘 repeat 涟漪 session 堆积；未响应 prefers-reduced-motion；WebGL2 不可用时零反馈；构建/缓存产物入库（5,366 文件脏跟踪）。同轮全部修复，浏览器断言逐项通过。

**新观察（非报告内容）**：工程名仍为模板名 `nextjs_tailwind_shadcn_ts`；依赖含 shadcn/Radix、Prisma 等演示无关项（预览平台工程壳，如实保留）；aosp 引擎 9 个 + `m3GalleryShared.tsx` 共享壳层（第 21 轮去重收敛）；`public/official-md-ripple/` 为官方 `@material/web` 同台对照资源。

> 第 18 轮为纯文本静态核验；第 21 轮已升级为**实构建（双模式）+ 实运行（SSR + 无头浏览器桌面/移动双视口）**核验。

## 五、目录

```
md3e-try/（原 asset-drop）
├── archives/   # 两份原始 ZIP（第 32 轮）
├── inspect/    # 从 src ZIP 提取的关键文本（PACKAGE-INFO / 根配置 / 11 个 aosp 引擎）
├── MANIFEST.md
└── README.md
```

## 六、Pages 部署（gh-pages 分支）
- **线上复测（2026-11-29，已推送 cea0d15 / 69e3f51，第 34+35 轮）**：Pages status=built
  @ 69e3f51；`/md3e-try/` 200（336,006 B，r35 导出）；内容探针 3/3 命中（snackbar-slide-in /
  computeReverseOverscroll / SplineOverScroller）；manifest.webmanifest 200 · sw.js 200 ·
  页脚 ZIP range 探针 206 且 contents API size=14,231,603 B 与本地 src zip 一致；推送过程
  gh-pages 首推遇 GnuTLS -110（既知 TLS 抖动口径）重试成功；令牌内联用后即清、临时克隆已删。

- 站点：**https://ariefenv-hash.github.io/md3e-try/**（2026-11-28 随仓库更名迁移） · 数据源 `gh-pages / root` · legacy 模式
- 第 29 轮 gh-pages 为 `NEXT_BASE_PATH=/md3e-try` 全量重导出（与归档 dist zip 同源）
- **第 26 轮 gh-pages 更新**：由 `NEXT_EXPORT=1 NEXT_BASE_PATH=/asset-drop` 从源码官方静态导出全量替换（2,556 文件 + `.nojekyll`），与 `archives/aosp-ripple-port-web-dist.zip` 同源；含第 22-26 轮全部修复（全站栅格化口径统一/开关状态层居中根修/第 25 轮导航锚定与四风格可点击/第 24 轮自审加固）
- **线上复测（2026-11-22，已推送 51be518 / 40c7151）**：首页 200 · `official-md-ripple/index.html` 200 · 页脚 ZIP 200 · GoogleSansFlex 字体 200；线上 HTML 核验为第 24 轮构建（iframe/zip 均带 `/asset-drop` 前缀）；对照页 md-switch 升级断言在沙盒无头浏览器中卡于 interactive，经三重判别（curl 全 200 / Python 12 线程并发拉全模块图 8.5s 全 200 / 同构建本地子路径模拟 5/5 升级）定论为沙盒浏览器到 github.io 的 TLS 连接不稳（同轮 git push 亦先报 GnuTLS -110 后 HTTP/1.1 重试成功），非部署缺陷
- **线上复测（2026-11-22，已推送 a19197e / c588315，第 28 轮）**：Pages status=built（legacy · gh-pages / root）；线上 index.html（337,901 B）的 11 个 _next 资源引用集合与本地第 28 轮构建完全一致（部署即本轮产物）；**新增页尾「还原边界 · 使用须知」关键文案线上可见**（三段探针全命中）；图标数据 chunk 53a7906935f94c18.js 线上与本地 sha256 逐字节一致（406fdb62…e4a48，默认 check/close 勾叉字形在线）；归档双 zip 经 contents API 元数据核验——src 7,455,172 B git-blob-sha1 `510d4178…17f2e1` ✓ · dist 11,597,032 B git-blob-sha1 `58835882…95e580f` ✓（与本地 git hash-object 双向一致）；网络抖动与令牌判读如实留档（clone 129s 超时/GnuTLS -110 重试成功；只读令牌 push 被拒后写令牌换用成功，均未落盘，临时克隆已删）
- **线上复测（2026-11-22，已推送 7ccc99b / eb4efff，第 27 轮）**：Pages status=built（legacy · gh-pages / root）；`/` 200 · `/official-md-ripple/index.html` 200；线上 index.html 的 8 个 _next chunk/css 路径集合与本地第 27 轮构建完全一致（部署即本轮产物），**线上已无 geist 任何残留**（next-font 摘除生效实证）；iframe/页脚 zip 引用均带 `/asset-drop` 前缀；归档双 zip 经 GitHub API raw 通道实测哈希——src 7,453,298 B sha256 `415d9c02…c449e` ✓ · dist 11,594,468 B sha256 `faae48c5…5b05` ✓（github.io 大文件直连沿用既定 TLS 不稳口径，API 通道互证）；令牌善后：一次性 URL 注入，临时克隆已删除，无 credential.helper 残留，令牌未写入任何项目文件
- **线上复测（2026-11-28，已推送 33a3fe6 / 309a88c，第 29 轮）**：Pages status=built（legacy · gh-pages / root）；`/md3e-try/` 200（338,526 B）· `/md3e-try/official-md-ripple/index.html` 200 · 页脚 ZIP 200（github.io 大文件直连沿既定 TLS 不稳口径，完整字节经 API 通道互证）；线上 index.html 的 6 个 _next chunk 路径集合与本地第 29 轮构建完全一致（含 toggle 文案 chunk `e43487d8…js` sha256 前缀逐位一致）——部署即本轮产物；线上 0 处 `/asset-drop/` 残留（21 处 `/md3e-try/_next` 引用全就位）；页尾「RIPPLEVIEW 默认 1750ms」/「SystemUI 最大扩散尺寸」/「WiredChargingRippleController」三探针全命中；归档双 zip 经 contents API 元数据核验——src 7,483,644 B git-blob-sha1 `dd841a89…` ✓ · dist 11,607,214 B git-blob-sha1 `f25a7f3f…` ✓（与本地 `git hash-object` 双向一致）
- **线上复测（2026-11-28，已推送 c2b6deb / a27aee1，第 31 轮）**：Pages status=built（legacy · gh-pages / root · 构建 commit=a27aee18）；`/md3e-try/` 200（345,052 B，与本地第 31 轮构建**逐字节一致**）· 线上 9 个 `_next` chunk/css 集合与本地构建一致 · manifest.webmanifest 200（index.html 内联 ×2）· sw.js 200（scope 自解析 + 离线回退，逐字节一致）· icons/icon-512.png（31,343 B）/ maskable-512.png / favicon.ico 200 · 对照区 200 · 页脚 ZIP 200（github.io 大文件直连 TLS 中断沿既定口径，字节经 contents API 互证——src 12,232,891 B git-blob-sha1 `6f38cb75…` ✓ · dist 21,131,636 B git-blob-sha1 `cb19ca13…` ✓ 与本地 `git hash-object` 双向一致）；页尾「还原基准声明」探针命中（线上=本地同文）；css chunk `55d8ed4a…` 逐字节一致且含 m3cb-/m3radio- 动画 keyframes 全组——**PWA 可安装形态与 Checkbox/Radio 官方动画上线**
- 第 31 轮推送即 27.5 清单全项执行（令牌到位后一次性完成 main + gh-pages + Pages + 复测 + 善后；过程见 WORKLOG 27.6 节）
- 第 22-23 轮修复版曾因令牌失效滞留本地（第 18 轮令牌已按约定用后撤销），本轮新令牌到位后 main + gh-pages 一次性推送
- 第 18 轮 gh-pages 为「standalone 产物静态化拼接」，存在预渲染 HTML 与客户端不一致导致的 React #418 hydration 警告与部分交互不完整；第 21 轮改为**官方 `output:"export"` 源码级导出**，预渲染即构建期产出、组件树与客户端 bundle 同源，该已知局限按导出机制预期消除（线上复测以 Pages 发布后无头访问为准）
- 资源路径 `/md3e-try/_next/...`（第 29 轮起；构建期注入，非拼接）；`.nojekyll` 保住 `_next/` 目录

## 七、第 18 轮归档留存记录（原样保留的溯源信息）

| 文件 | 大小 | sha256 |
|---|---|---|
| `archives/aosp-ripple-port-web-src.zip`（第 18 轮） | 9,479,884 B | `41741d29b7c8184ddf94cd69801de591a5d56833d1b21b295320198f15af1445` |
| `archives/aosp-ripple-port-web-dist.zip`（第 18 轮） | 33,994,730 B | `38f5644769d80337355416e8501f4be452de0c94694bc09c152ac19dfca67a61` |

- 第 18 轮 gh-pages 提交 `eda2f02`（3,223 文件）；已被第 21 轮导出全量替换
- 第 18 轮取证通道矩阵：`raw.github` / `api.github` / WebFetch / `dl.google.com` AAR 可用；`googlesource` 阻断；第 21 轮新增 codeload tarball（通道 F）与 jsdelivr 双 CDN（通道 G）定论


## Wavy Circular C1 终态修复（2026-12-05）
- 根因：活动弧使用 Morph LUT 的折线采样，折点相对圆角特征滑动；Hermite 二次拟合仍保留重采样，不是官方 Cubic。
- 终态：直接保存并裁切 Morph.asCubics() 原生 Cubic，弧长只用于定位与 t 反解，输出 6 位小数 C 命令。
- 验证：tsc/eslint/build 通过；Chrome+Playwright 100 帧 C1 maxJoin 0.00°~0.01°、>6° 跳变 0/99；离散曲率 >6° 跳变 0/99；旧线上分别 65/99 与 75/99。
- 同步：main 归档 zip、drop-in 根文件、gh-pages 部署产物一并更新。

## 第 41 轮 · drop-in 别名回潮修复（2026-12-06 · 全量核查收口）
- 根因：`35b4c892` 同步 Wavy 原生 Cubic 时把主仓 `@/aosp/*` 拷进 drop-in，
  漏「仅重写 import 路径」一步；裸宿主编译 `TS2307` ×3。
- 修复：WavyCircularProgressDemo 2 处 / WavyLinearProgressDemo 1 处改回相对路径；
  README 依赖口径补 react-dom（AmbientBackdrop createPortal）；**零取值改动**。
- 归档滚动：src 14,697,110 B / `d7eeee419921d51b…`（2813 条目，仅 3 条变化，
  包内平级 `drop-in/` 43 文件与仓库根逐字节一致、`@/aosp/` 残留 0）；
  dist 11,453,794 B / `41b0d0ccdf5596a7…` 不含 drop-in，原样保留。
- gh-pages `befbb215a4`：页脚 `aosp-ripple-port-src.zip` 同步至 14,697,110 B、
  `PACKAGE-INFO.txt` 与 main 同源；bundle 不含 drop-in、未动；`.nojekyll` 保留。
  Pages build status = **built @ befbb215a4**（legacy · gh-pages / root）。
- 核查：import 未解析 0 / `@/` 残留 0 / 聚合导出缺失 0；drop-in 与主仓去 import
  后 37/37 逐字一致；第 40 轮四项常量消费全绿；`tsc --noEmit` 0 /
  `eslint . --max-warnings=0` 0 / `VITE_BASE_PATH=/md3e-try/ vite build` RC=0；
  修复前 3 错 → 修复后 Vite 宿主 0 错、裸宿主按 README 整行替换后 0 错。
- 观察项（未改）：`inspect/src/aosp/spring.ts` 仍是第 36 轮旧快照，属历史核查
  定位，不在第 40 轮「双份」口径内。

## 第 52 轮 · 设计纪律增补（2027-01-01 · 仅 C 层文档，产物零变化）
- 资料读取：《Refactoring UI》218 页全文提取 101,660 字符；`emilkowalski/skills`
  main `3ee2f065` 的 40 份文档全部取回。原文 PDF 受版权保护，**只作本地判断、不入库**。
- 新增 `docs/设计纪律增补.md`：三层裁决（A 真源移植层 / B Web 自加层 / C 纪律文档层）、
  `learn-taste` 五条硬规则、`improve-animations` 十项不可谈判标准（数值照抄 RULES.md）、
  **两条冲突边界**（HEX→HSL 不吸收；<300ms / 禁 ease-in / 频率禁令无权覆盖 A 层逐值）、
  既有纪律重合表、未落地的后续三步。
- 新增 `docs/verify-discipline.mjs`（零依赖，从仓库根 `node docs/verify-discipline.mjs`）：
  纪律文档完整性、两份 DISCIPLINE 入口、drop-in 剥离注释后的机械禁令、
  来源副本 sha256 全量校验；**显式不检查 A 层时长与缓动**。
- 新增 `docs/reference/design-skills/`：14 份可直接引用的来源副本 + 说明 + `SHA256SUMS`
  （15 条目，128 KB 级），离线可核查；标注为**旁证材料**，优先级低于真源副本。
- 两份 DISCIPLINE 补入口：精简版八条短句 → 九条（第 9 条「先分层再套规则」），
  根版「先读」节补分层裁决与自检命令。
- 验证：`node docs/verify-discipline.mjs` 0（增补 9/9 标准 · 两份入口齐 ·
  drop-in 42 文件 0 原生 range / 0 transition:all / 0 ease-in · 15 条目 sha256 全符 ·
  A 层 `scale(0)` 语义说明按分层豁免）；`node drop-in/verify.mjs` 0
  （43 文件 / 149 import / 39 导出 / 0 悬空 / 0 别名 / 0 孤岛）。
- **本轮不重打包 `archives/` 双包、不同步 gh-pages**：未改任何组件、取值或构建产物，
  线上 bundle 与页脚 zip 逐位不变；Pages 仍 built（legacy · gh-pages / root）。
  这是「归档轮完成 ≠ 部署完成」的反向澄清，不是漏部署。

## 第 53 轮 · 剩余三步闭环（2027-01-01 · 夹具/术语/interrupt）
- ① **最坏数据 + 布局位移夹具**：`docs/最坏数据与布局位移夹具.md`（接入规范、六条硬规则、
  CATALOG→断言映射、测量盲区）、自包含 `docs/fixtures/worst-case.html`
  （`?data=worst` / `?state=empty|one|worst`，零外链、file:// 可开）、
  `docs/fixtures/verify-fixture.mjs`（复用 Chrome 153 + Playwright，零新增 npm 依赖）。
- ② **术语表**：`docs/组件应用汇总注意事项.md` 追加「动画术语统一口径」，
  20 条标准词与跨仓曾混用叫法对照，注明「是术语不是取值规则」。
- ③ **interrupt 固定段**：夹具 `__fixtureProbe` 的连点 2 次 / 中途反向 / 中途关闭，
  由验收脚本复跑；`docs/verify-discipline.mjs` 新增第 ⑦ 项保证三份交付物不漂移。
- `docs/设计纪律增补.md` 第七节由「后续三步（未做）」改写为「已全部落地」并互相引用。
- 验证：`node docs/fixtures/verify-fixture.mjs` → **6 组（2 视口 × 3 状态）/ 120 断言全绿 /
  interrupt 3/3 / 零 pageerror / 零外链**；`node docs/verify-discipline.mjs` 0；
  `node drop-in/verify.mjs` 0。
- 按 `break-ui` 硬规则「先报告后修」，**本轮未对任何线上仓做修复**；夹具是独立文件，
  不挂载生产页面，dev-only 约定天然满足。同样不重打包双包、不动 gh-pages。

## 第 54 轮 · M3E 官方示范考证（2027-01-01 · 只查官方仓库）
- 用户指令「不是我名下的仓库，是去找官方的仓库」：查 `androidx/androidx`（`androidx-main`）、
  `android/compose-samples`（`main`）、`material-components/material-components-android`（`master`）。
- 新增 `docs/M3E官方示范考证.md`：截图那一幕定性为 **Floating toolbar + FAB（vibrant）**；
  官方示范行号（`FloatingToolbarSamples.kt` L614/L804/L1312、Jetcaster `Home.kt` L438–515
  的 `PillToolbar`、MDC catalog 底栏 XML）；`FloatingToolbarTokens` / `FloatingToolbarFabTokens`
  逐值表；`FloatingToolbarDefaults` 实际值；14 个新/更新组件 + 四类 expressive styles 的
  `api/current.txt` 签名命中数；可吸收项与留口。
- 两处「以源码为准」才发现的不一致：token 生成文件 `ContainerElevation=Level3` 但实现
  `Level0`/`Level1` 且带 `TODO read from token`；标准 FAB 色在 token 为 `SecondaryContainer`、
  在 `defaultFloatingToolbarStandardColors` 为 `PrimaryContainer`（同样带 TODO）。
- **官方边界写死**：M3E 没有「floating navigation bar」组件（只在概念图出现过），
  且 toolbar 与 navigation bar 不得同时显示；bottom app bar 由 docked toolbar 取代。
- `docs/reference/m3e-official/` 9 份官方副本（283,299 B）+ README + `SHA256SUMS`；
  `api_signatures.txt` 为 15 个关键名的精简签名清单，非 1 MB 全文。
- `docs/verify-discipline.mjs` 新增第 ⑧ 项校验；三件套复跑全绿。
- 本轮**只读官方仓库 + 新增文档/副本**，不动组件、取值、构建产物与 gh-pages。

## 第 55 轮 · 补全 M3E 工具栏组件（2027-01-01 · 镜像真值施工）
- **镜像优先，拉不过来的如实说**：腾讯云 Maven 镜像取到 `material-1.14.0.aar`
  （2,741,429 B / `19e8fab4…08cd`），解出 `res/values/values.xml` 与 10 份 toolbar 颜色选择器；
  jsdelivr 源码镜像 `FloatingToolbarTokens.kt` 与官方 GitHub 副本**逐字节一致**。
  USTC `platform/frameworks/support.git` 只通到 `ls-remote`，HEAD 停在 2019 清理提交；
  BFSU / 清华 AOSP 镜像、`dl.google.com` / `maven.google.com` / 阿里云 Google Maven、
  `raw.gitmirror.com` / `ghproxy.net` 全 403 或 DNS 不可达。
  **始终未使用官方 Web 版**（无 @material/web / m3.material.io Web Components / md3.io 实现 / CDN 运行时）。
- 新增 `drop-in/components/M3ExpressiveToolbars.tsx`：`M3FloatingToolbar` /
  `M3DockedToolbar` / `M3ToolbarFab` / `M3ToolbarAction` / `M3ExpressiveToolbarsGallery` /
  `M3_TOOLBAR_TOKENS` / `toolbarColorVars` / `M3_TOOLBAR_CSS`；`drop-in/index.ts` 聚合（40 条导出）。
  逐值取 MDC AAR（64dp、8dp padding、Corner.Full、Level3、docked 64dp/16dp、角色映射、
  pressed 0.1）与 Compose tokens（4dp 间距、16/24dp 外边距、40dp 阈值、56dp FAB、
  8dp gap、FastSpatial）；颜色全部走 `buildM3Theme` 派生的 `M3ThemeTokens`，不写死截图色。
- 新增 `docs/fixtures/toolbar-harness/`（4 文件）与 `docs/fixtures/verify-toolbar.mjs`：
  Vite 构建 + 本地 http + 真 Chrome 两视口 **57 断言全绿**（真值/几何/角色色/溢出/打断/滚动折叠，
  零 pageerror、零外链）。
- `docs/reference/m3e-official/` 新增 `mdc__values_toolbar.xml`（58 style + 92 dimen/macro 抽取）、
  `mdc__color_selectors.xml`（10 份 selector 原样拼接）、`AAR-SHA256SUMS`；
  SHA256SUMS 扩到 13 条目；`README.md` 说明抽取件非逐字节全文。
- `docs/M3E官方示范考证.md` 补第六节「镜像通道实况与组件落地」；`drop-in/README.md`
  组件数 26→27 并注明新组件零 Tailwind 依赖；`docs/verify-discipline.mjs` 新增第 ⑨ 项（30 项）。
- 验证：`node drop-in/verify.mjs` 0（44 文件 / 154 import / 40 导出 / 0 悬空 / 0 别名 / 0 孤岛）·
  全 drop-in `tsc --noEmit --strict` 0 · `node docs/verify-discipline.mjs` 0 ·
  `node docs/fixtures/verify-fixture.mjs` 0 · `node docs/fixtures/verify-toolbar.mjs` 0。
- **归档/部署口径**：main 是资源中转仓、不含完整 src 树，`archives/` 双包无法重建；
  gh-pages 为旧静态导出且 **bundle 不含 drop-in**，线上产物逐位不变。按第 43 轮同类先例
  （只改 `drop-in/` 与文档，双包与 gh-pages 沿用），如实标注为已声明取舍，不是漏部署。

## 第 56 轮 · 镜像源重探（2027-01-02 · 用户要求「再试一遍」）
- **两条通道这次打通，补掉上轮「拉不过来」的缺口**：
  腾讯镜像 `material-1.14.0-sources.jar`（1,361,931 B / `fde0310c…4067`，520 条目）
  解出 4 份 Java 实现层真源；jsdelivr `gh/material-components/material-components-android@master/`
  拿到 6 份 MDC 源码仓原文件；腾讯镜像 `material-1.14.0.pom` 亦 200。
- **仍拉不过来的如实保留**：BFSU/清华 AOSP 镜像（support + manifest 双路径）、
  阿里云三仓 / 华为云 / `dl.google.com` / `maven.google.com`、`statically.io`、
  `ghproxy.net` / `gh-proxy.com` / `kkgithub` / `gitee` / `git.code.tencent.com`、
  `android.googlesource.com` / `cs.android.com` 全 403 或 DNS 不可达；
  USTC `platform/frameworks/support.git` 仍停在 2019 清理提交 `ce9f51fd`。
  **依旧未使用官方 Web 版**。
- 新增源码级真值：`FloatingToolbarLayout extends FrameLayout`（`MaterialShapeDrawable` 背景；
  inset 取 `systemBars|displayCutout|ime`，默认左/右/底 true、顶 false，
  含「Top-aligned floating toolbars are not recommended」注释）；
  `DockedToolbarLayout` 为 **padding 型** `paddingTop/BottomSystemWindowInsets`（`RelativePadding`），
  与 floating 的 **margin 型** inset 不同；`OverflowLinearLayout` 的 `onMeasure` /
  `getOverflowedViews()` 语义。`styles.xml` 11 个 style 与 AAR 抽取件逐项一致，双通道互证。
- 组件补 `M3_TOOLBAR_SYSTEM_INSETS` 常量与 `data-insets="true"` 可选
  `env(safe-area-inset-*)` CSS（宿主显式启用，不改默认几何）；
  harness `vite.config.ts` 加显式 react alias，去掉对仓库根 node_modules 软链的依赖。
- `docs/reference/m3e-official/` 新增 10 份副本 + `verify-mirrors.mjs`（42 项零联网交叉核验：
  AAR × jsdelivr × sources.jar 三通道一致）；`SHA256SUMS` 扩到 23 条目，
  `AAR-SHA256SUMS` 补 sources.jar 凭据；`README.md` 说明新增真源。
- `docs/verify-discipline.mjs` 新增第 ⑩ 项（14 项）；考证报告补「第 56 轮重探镜像」实况表。
- 验证：`verify-mirrors.mjs` 42 项 · `verify-toolbar.mjs` **63 断言**（2 视口）·
  `verify-fixture.mjs` 120 断言 + interrupt 3/3 · `verify-discipline.mjs` 0 ·
  `drop-in/verify.mjs` 0 · 全 drop-in `tsc --strict` 0。
- 归档/部署口径沿用第 55 轮：线上产物逐位不变，已声明取舍。

## 第 57 轮 · 下载成果核验与固化（2027-01-02 · 防镜像再次抽风）
- 用户口径：后续可能还有求索文件，**拉不到就直接说没有**；先把已下载成果核验并推入考证仓。
- **核验**：本地下载物 ↔ 已入库副本逐位比对 **21/21 一致**（9 份官方源码仓副本、
  4 份 sources.jar 解出的 Java、6 份 jsdelivr 原文件、2 份原始包 sha 比对）。
  查出 3 项此前只留抽取件/凭据、**本体未入库**：AAR、sources.jar、API 全文。
- **固化**：`docs/reference/m3e-official/_archive/` 新增 6 份原始下载物——
  `material-1.14.0.aar`(2,741,429) / `material-1.14.0-sources.jar`(1,361,931) /
  `androidx__material3_api_current.txt`(1,018,639) / `material-1.14.0.pom`(5,843) /
  `aar_entries.txt`(31,052) / `sources_entries.txt`(31,448)。镜像再挂可离线解出
  AAR 774 条目与 sources.jar 520 条 Java 源码。
- 新增 `verify-archive.mjs`（**102 项零联网**：递归 SHA256SUMS 32 条、两包逐条目 CRC32 与
  解压长度、4 份 Java 逐字节一致、全文↔精简清单派生关系；Node 内置 zlib，零 npm 依赖）；
  `求索失联清单.md` 把「没有」写死：`DockedToolbar.md`、USTC 现代 androidx 源码、
  `android.googlesource.com` / `cs.android.com`、各 GitHub 代理与 BFSU/清华/阿里云/
  华为云/Google Maven 通道。官方 Web 版是禁用项，不是「没拉到」。
- `SHA256SUMS` 改**递归**覆盖（含 `_archive/` 相对路径）32 条；`README.md` 补归档节；
  考证报告补第七节；`verify-discipline.mjs` 新增第 ⑪ 项（15 项）。
- 验证：`verify-archive.mjs` 102 项 · `verify-mirrors.mjs` 42 项 ·
  `verify-toolbar.mjs` 63 断言 · `verify-fixture.mjs` 120 断言 + 3/3 ·
  `verify-discipline.mjs` 0 · `drop-in/verify.mjs` 0 · `tsc --strict` 0。
- 归档/部署口径沿用第 55 轮：线上产物逐位不变，已声明取舍。

## 第 58 轮 · 状态更新（2027-01-02 · 外部恢复包回灌）
- 用户口径：更新状态。承接第 57 轮「拉不到就直接说没有」，本轮把 2027-01-01 外部离线恢复包的
  **文件状态**与本沙盒的**通道状态**分开记账，不把外部取货环境能力写成沙盒能力。
- **独立复核**：12.26 MB / 451 文件，`sha256sum -c` 450 条全 OK、`verify-bundle.mjs`
  5780 项 0 失败；官方 `1.14.0` 组件文档 45/45、theming 5/5、master 9/9、
  Compose M3 tokens 132/132 逐字节一致；AAR / sources.jar 与 `_archive/` 腾讯云副本 sha 逐位一致；
  sources.jar 453 份 Java 覆盖官方 430 个唯一类名、缺 0。更正恢复包 README「46 份」口误为 **45 份**。
- **状态列**：`求索失联清单.md` 改双表——`DockedToolbar.md`、androidx 全量、AAR/sources.jar、
  `android-17.0.0_r2`、Google Maven 均 ✅ 已补齐；`cs.android.com` 在线检索仍 ❌；
  USTC/BFSU/清华/阿里云/华为云/各代理在本沙盒仍 403 或停更，如实保留。
- **回灌入库**：`mdc__DockedToolbar.md`、`mdc__DockedFloatingToolbars.md`、`GAP_RESOLUTION.md`、
  `MD3E_TRY_NEXT_STEPS.md`、`recovery-SOURCES_MANIFEST.tsv`、`recovery-SHA256SUMS.txt`；
  `SHA256SUMS` 递归登记。
- **两条版本注记**（考证报告第九节）：`FloatingNavigationBar.kt` 已在 `androidx-main` 立项
  但未进 1.5.0 / 1.6.0-alpha03，旧「不存在」结论只对 2025 规范成立；
  AOSP 有 `android-17.0.0_r2` 修订，`RippleShader`/`StretchEffect.cpp` r1↔r2 逐位不变，
  Web 端算法无需改动。四通道互证 3/3 + 4/4 exact_match。
- `docs/verify-discipline.mjs` 新增第 ⑫ 项（状态断言）；副本目录 README 补第 58 轮节。
- 归档/部署口径沿用第 55 轮：线上产物逐位不变，已声明取舍；大型二进制不混入 Pages 展示壳。

## 第 59 轮 · 全量解包增补包整合（2027-01-02）
- 用户口径：再整合。承接第 58 轮 `a460ab0b`，把独立增补包
  `md3e-full-unpacked-sources-2027-01-01`（11.33 MB / 1,848 文件，解包 1,844 条目 / 26,279,608 B）
  的成果收编进考证体系；原恢复包逐位不变。
- **独立复核**：`sha256sum -c` 1,847 条全 OK、`verify-unpacked.mjs` 1,847 项 0 失败；
  `MANIFEST.tsv` 1,844 行 sha256 与实物 0 不符；0 错误页、0 `@material/web` / `md3.io` 残留；
  唯一 0 字节 `compose-material3-1.5.0-full-aar/public.txt` 属官方空清单。
- **消除留口**：7 个官方包全量无损展开（MDC AAR 652 / sources 454、Compose M3 1.5.0 sources 280 /
  AAR 97、1.6.0-alpha03 sources 298、graphics-shapes 20、animation-core 43），
  MDC 453 Java + 646 XML 现可直接检索；**1,844 份展开件本体仍留在离线归档盘**，不混入展示壳。
- **入库 16 份**：3 份凭据 + `verify-full-unpacked.mjs`(1,894 项) + 12 份 `ga15__`/`a16__` 真源副本，
  按 `MD3E_TRY_NEXT_STEPS.md` P0/P1 取材；`FloatingToolbarFabTokens.kt` 与已有副本一致，不重复入库。
- **三条取证校正**（考证报告第十节）：主干↔`1.6.0-alpha03` 的 `FloatingToolbar.kt` 仅差 8 字节
  KDoc、零行为变化；alpha 的 `FloatingToolbarFabTokens.kt` 与主干副本逐位一致且 `1.5.0` 无此文件；
  Wavy / FAB Menu 在 `1.5.0` GA 与 `androidx-main` 字节数不同，引用须写明版本。
- `求索失联清单.md` 升第 59 轮状态版（新增全量展开行，通道状态原样保留）；
  副本目录 README、考证报告第十节、`verify-discipline.mjs` 第 ⑬ 项、`SHA256SUMS` 递归登记同步。
- 验证：凭据自检 1,894 项 · 归档总核验 114 项 · 交叉核验 42 项 · 纪律自检 0 ·
  `drop-in/verify.mjs` 0 · `tsc --strict` 0 · `sha256sum -c` 全 OK。
- 归档/部署口径沿用第 55 轮：线上产物逐位不变，已声明取舍。

## 第 60 轮 · 主分支后续升级计划（2027-01-02 · 计划轮，不施工）
- 用户口径：开始向主分支的后续升级进行计划。基线 `main 5fbfe1a4`。
- **本轮只出计划与记账**：不动组件、不动取值、不动构建产物、不动 gh-pages。
- 新增 `docs/主分支后续升级计划.md`：先对齐数字基线（main 168 blobs / drop-in 44 文件 /
  gh-pages 2556 blobs 且 `docs/` 为 0 / `inspect/` 非完整 src 树 / `archives/` 双包不可从 main 重建），
  再定三个目标（权威源收敛、组件与取值按真源升级、验收闸门升级）与贯穿硬口径
  （A/B/C 分层、禁用官方 Web 版、引用必写版本、通道状态不变、不吸收 HSL 化、大二进制不进展示壳）。
- **轮次编排**：R61 清债轮（P0）→ R62 组件轮（P1，FAB Menu 首选）→ R63 对齐轮
  （P2 + r2 版本注记 + 取证注释）→ R64 收敛轮（四层关系记账 + 全量闸复核）。
  每轮只做一类事，逐轮列范围 / 真源依据 / 验收闸门 / 明确不做。
- **统一闸门**：7 个零联网或浏览器核验脚本 + `sha256sum -c`；`tsc --strict` 口径限定在
  有 tsconfig 的 `toolbar-harness` 与 `inspect/`，main 无完整 src 树，不虚报「全仓 0 错误」。
- 跨仓联动（`color-notes` standard/vibrant 章、`md3e-aosp-sources` r2 注记、下游仓母版同步）
  只记入计划，不写进本仓提交；开工条件与逐轮回执格式已写明。
- `docs/verify-discipline.mjs` 新增第 ⑭ 项（计划存在性与关键口径断言）；README 补计划入口。
- 线上产物逐位不变，沿用第 55 轮已声明取舍。

## 第 61 轮 · 清债轮施工（2027-01-02 · R61）
- 用户口径：开始。按第 60 轮计划 §四 R61 开工，只清债与补凭据，不改形状序列 /
  不换弹簧参数 / 不动线上 bundle；逐项回执 `docs/核查回执-R61.md`。
- **接线（撤销两处「引擎已具备但本组件未接线」）**：`AospRippleSurface` 改
  `forwardRef<HTMLDivElement>`，新增 `ariaChecked` / `ariaExpanded` 与 4 个 pointer 透传
  （先起 ripple session 再转发）；`SplitButtonDemo` 2 个、`MaterialButtonGroupDemo` 8 个
  子按钮改接统一 WebGL 涟漪实现线，`btnRefs` 转 `HTMLDivElement`，新增 `rippleHostRefs`
  让 `writeCorners` 把圆角弹簧同步到涟漪宿主；涟漪色取内容色 α=0.24（M3 state layer 口径），
  mask 由 `readLiveCornerRadii` 读运行时 borderRadius。
- **Wavy 版本凭据**：两份头注释锁定 Compose M3 **1.5.0 GA**，逐项对照
  `ga15__WavyProgressIndicator.kt` / `ga15__CircularWavyProgressModifiers.kt` /
  `ga15__LinearWavyProgressModifiers.kt`；登记与 `androidx-main` / `1.6.0-alpha03` 的字节数差异，
  写明「引用必须写明版本」；第 38 轮官方 Morph 接线未重接一次。
- **注释矛盾与假 ◇**：`drop-in/aosp/edgeStretch.ts` 与 `inspect` 镜像同步到按轴
  `touch-action` 口径（消除 `none` 矛盾）；AAR `res/values/values.xml` 复核
  `m3_comp_scrim_container_opacity=0.32` / 28dp 链 / `mtrl_tooltip_cornerSize=4dp`，
  drawer 的 `modal scrim 32%` 由 ◇ 升 ✓，56dp 因 AAR 无 drawer 专属 dimen 如实保留 ◇。
- **新增夹具**：`docs/fixtures/r61-harness/` 4 份 + `verify-r61.mjs`（2 视口 43 断言，
  含 ref 透传强证据：弹簧把 `style.width` 写入涟漪宿主、canvas 逐帧跟随）；夹具内联
  最小等价 CSS 补齐 Tailwind 原子类与 box-sizing preflight，零外链。
- `docs/verify-discipline.mjs` 新增第 ⑮ 项（21 项断言）；升级计划标 R61 完成并把
  `verify-r61.mjs` / `r61-harness` 纳入统一闸门。
- 验证：R61 43 断言 · toolbar 63 · fixture 120+3/3 · 纪律自检 0 · 归档 146 ·
  交叉 42 · 凭据 1894 · drop-in 0（44 文件 / 156 import / 40 导出）·
  `tsc --strict` 改动文件 0 / 两 harness 0 · `sha256sum -c` 全 OK。
- 留口：夹具自带等价 CSS 暴露 `drop-in` 隐含 Tailwind 依赖（README 只写 react/react-dom），
  记入 R62/R64 易迁移性核查；headless 未做涟漪逐像素比对；不动 gh-pages 与 `archives/` 双包。

## 第 62 轮 · 组件轮首项 M3FabMenu（2027-01-02 · R62）
- 用户口径：继续。先补推第 61 轮 18 文件（`92658959`，18/18 逐位一致），
  再按第 60 轮计划 §四 R62 开工；**本轮只做首选项**，2～5 项留后续。
- **新增 `drop-in/components/M3FabMenu.tsx`**：`M3FabMenu` / `M3FabMenuGallery` /
  `M3_FAB_MENU_TOKENS` / `M3_FAB_MENU_SPRINGS`；`index.ts` 聚合 +1，
  drop-in 44→45 文件 / 156→160 import / 40→41 导出 / 0 悬空，README 组件数 27→28。
- **真源锁定 Compose Material 3 1.5.0 GA**：`ga15__FloatingActionButtonMenu.kt`(32,091 B)
  + `ga15__FabMenuBaselineTokens.kt`(2,125 B) + 4 份展开件 tokens。逐值：
  CloseButton 56/28/20/8、ListItem 56/28/24/4/8/24/24、FAB 56/16/24→56/28/20、
  padding 16/8/16、Level3；颜色全走 `buildM3Theme` 派生角色，未写死截图色。
- **动画**：stagger SlowEffects 800/1.0（Int 阈值 1，自底向上 `index >= itemCount - stagger`）、
  宽度 FastSpatial 800/0.6、alpha FastEffects 3800/1.0、ToggleFAB checkedProgress
  FastSpatial；统一 `aosp/spring.ts` stepSpring，全程可中途反向。
  1.6.0-alpha03 的 35,581 B 差异登记为观察项，引用必须写明版本。
- **防抽风**：4 份 GA tokens 副本入库，`SHA256SUMS` 递归 54→58 条，
  `verify-full-unpacked.mjs` 增第 ⑤ 项（1894→1902 项，16 份入库副本逐位一致）。
- **夹具**：`docs/fixtures/fabmenu-harness/` 4 份 + `verify-fabmenu.mjs`
  （2 视口 55 断言：tokens/springs 逐值、ToggleFAB lerp 端点色、stagger 次序、
  宽度/alpha 收敛、interrupt 反向、Escape+焦点归还、Tab 接管、选择回执、零外链）。
- `docs/verify-discipline.mjs` 增第 ⑯ 项；升级计划标 R62「进行中/第 1 项完成」并纳闸门；
  逐项回执 `docs/核查回执-R62.md`。
- 验证：R62 55 · R61 43 · toolbar 63 · fixture 120+3/3 · 纪律自检 0 · 归档 146
  （SHA256SUMS 58 条）· 交叉 42 · 凭据 1902 · drop-in 0 · `tsc --strict` 四处 0 ·
  `sha256sum -c` 全 OK。
- 留口（回执 §三）：颜色 lerp 为 sRGB（Compose 走 Oklab，两端角色值同源）、
  布局宽含 Web 标签余量近似、a11y 语义为 Web 适配、Level3 用 box-shadow、
  未纳入超高滚动与 Medium/Large 重载；隐含 Tailwind 依赖留 R64 核查。
- 线上产物逐位不变，沿用第 55 轮已声明取舍。

## 第 62 轮 · 组件轮第 2 项 DockedToolbar 行为补全（2027-01-02 · R62）
- 用户口径：继续。按第 60 轮计划 §四 R62 第 2 项施工；**本轮只做这一项**，
  不新增组件文件、不动线上 bundle；回执 `docs/核查回执-R62-第2项.md`。
- **真源逐值**：Compose Material 3 **1.5.0 GA** `ga15__DockedToolbarTokens.kt`
  （`bf7437f7…`）的 ContainerHeight=64 / MinSpacing=4 / MaxSpacing=32 /
  LeadingSpace=16 / TrailingSpace=16 / CornerNone 写入 `M3_TOOLBAR_TOKENS`；
  与 androidx-main `FloatingToolbarTokens`、MDC AAR `dockedPadding=16` 并列记、不混称。
- **inset 语义分离**：新增 `M3_DOCKED_TOOLBAR_SYSTEM_INSETS`（`kind:'padding'`，
  `mdc__sources_DockedToolbarLayout.java` 196 行 `4b3148fb…` + `mdc__DockedToolbar.md`
  16,565 B 的 `padding{Top,Bottom}SystemWindowInsets`、RelativePadding 累加、
  gravity 自动、systemBars|displayCutout|ime），与 `FloatingToolbarLayout.java` 的
  margin 型严格分开；CSS 增 `.m3ft-docked[data-insets="true"]` padding 型与 4/32dp 间距边界。
- **规范层守卫**：M3 Toolbars guidelines「Toolbars & navigation bars」——
  两者同处窗口底部不应同时显示，主页面 nav、次级页面 toolbar。新增
  `M3_TOOLBAR_LAYOUT_GUARD`（`level:'spec-guideline'`）、`shouldShowToolbar` 纯函数
  与 Gallery `layout-guard` 互斥演示段；明确标注为非 A 层逐值、非官方 Web 实现来源。
- **验收扩增**：`verify-toolbar.mjs` 63→**95 断言**（每视口 +16），含 padding 型强证据
  （注入 7px inset 后 paddingBottom=7px、margin 全 0、border-box 盒高仍 64）；
  `toolbar-harness/main.tsx` 暴露新常量；`docs/verify-discipline.mjs` 增第 ⑰ 项。
- 验证：toolbar 95 · R61 43 · fabmenu 55 · fixture 120+3/3 · 纪律自检 0 · 归档 154 ·
  交叉 42 · 凭据 1902 · drop-in 0（45 文件 / 160 import / 41 导出）·
  `tsc --strict` 四处 0 · `sha256sum -c` 全 OK。
- 留口：守卫属规范层而非平台强制；32dp 只登记边界未实现动态间距算法；
  gravity 自动 inset 映射为宿主显式 `data-insets`/`data-inset-edge`；第 3～5 项未做。
- 线上产物逐位不变，沿用第 55 轮已声明取舍。

## 第 64 轮 · 收敛轮（2027-01-02 · R64）
- 用户口径：继续；若所有板块写完并收工，专门交付一份留口 markdown。
- **四层关系写进 README**：main＝唯一权威树 / gh-pages＝展示壳且自带 glass-lab 开发线 /
  `inspect/`＝引擎镜像非完整 src / `archives/` 双包不可从 main 重建；
  并写入「引用必写版本、A/B/C 分层裁决、文件/通道双表」三条机械口径。
- `docs/verify-discipline.mjs` 增第 ⑱（R62 第 3～5 项）与第 ⑲（R63/R64 收敛）项，
  全量复核 R61–R63 所改板块的注释、头注、闸门与 SHA 凭据。
- 出 `docs/核查回执-R64-全量.md`，逐条标「已处理 / 不适用 / 有异议 + 自检结果」。
- 出 **`docs/留口交付清单.md`**：按 A 层差异、Web 适配、范围裁剪、通道/部署、验证口径、
  跨仓与已关闭留口分类，逐条给「留口内容 / 出处 / 状态 / 影响面」。
- 计划 §四 R61–R64 全部标完成；§五 闸门表同步新增夹具与数字。

## 第 65 轮 · 小补丁收敛（2027-01-02 · R65）
- 用户口径：继续（按《下一阶段演进建议书 R65+》修订版开工）。
- 修 `docs/R63-取证注释对齐.md` §一 **Dialog 行张冠李戴**（原整行为 Snackbar 取值）：
  还原为 MDC 1.14.0 `surfaceContainerHigh`/28dp/`headlineSmall`/scrim 32%，补 GA `DialogTokens.kt`
  L39-64 佐证；新增 `Snackbar` 第 7 行，「六类」→「七类」。
- `action=inversePrimary` **◇ 保留不升 ✓**（MDC 实现线确未 token 化），仅并列登记 GA
  `SnackbarTokens.kt` L30 事实；避免制造第 3 处口径错位。
- 计划 §五 `verify-r61.mjs` 43→**51 断言**；11 个验证脚本补齐头部 `口径：` 行。
- `docs/verify-discipline.mjs` 新增**第 ⑳ 项 34 断言**：脚本口径行 ↔ 计划 §五 数字双向对账、
  组件名↔token 语义配对。补上「只查有没有写、不查写得对不对」的第二类盲区。
- R66 前置取证：`0.58` 焦点比在 GA/MDC 两套 carousel 源码**均无行号**，只属考证笔记线索，
  不作为参数落地；留口清单 §3.6 措辞同步。
- 验证：纪律自检 0（第 65 轮 34 项）· 归档 158 · 交叉 42 · 凭据 1906 ·
  `sha256sum -c` OK · drop-in 0；浏览器夹具按 R64 基线不退化。
- 线上产物逐位不变，两份大包 sha 未动。

## 第 66 轮 · 高价值算法留口补全（2027-01-02 · R66）
- 用户口径：继续（按修订版建议书 R66）。**第 1、2 项落地，第 3 项（可选）不做并登记理由。**
- **Carousel 接 GA 真实算法**：新增 `drop-in/aosp/carouselKeylines.ts`（1.5.0 GA
  `Keylines.kt` L44-144/L297-313 + `Arrangement.kt` L28-224 + `Carousel.kt` L110-138/L813-824
  逐式移植：`multiBrowseKeylineList` / `findLowestCostArrangement` / `fit` /
  `calculateLargeSize` / `createLeftAlignedKeylineList`）。`M3StructuralComponentsGallery.tsx`
  的 `CarouselDemo` 撤掉 `0.58 / 0.16 / 10 / 1` 写死百分比，改由算法解的大/中/小/anchor 驱动，
  并暴露 `data-carousel-*`；新夹具 + `verify-carousel.mjs` **68 断言（3 视口）**。
- **FAB Menu 颜色 lerp 升 Oklab**：新增 `drop-in/aosp/oklab.ts`（Compose
  `ColorSpaces.Oklab` 标准矩阵 + sRGB EOTF），`M3FabMenu.tsx` 删本地 sRGB `lerpHex`；
  `verify-fabmenu.mjs` 55→**65 断言**含"中点不等于旧 sRGB 插值"。留口清单 §2.1 → §7.10 关闭。
- **取证结论**：`0.58` 在 GA/MDC carousel 源码无行号，属考证笔记线索；现升格为 GA
  `HorizontalMultiBrowseCarousel` 的必填入参 `preferredItemWidth`，不进算法内部。
  `itemSpacing=4dp`（宿主）与 GA 默认 `0dp` 并列登记；ArgbEvaluatorCompat 2.2 幂口径不复用。
- `drop-in` 48 文件 / 168 import / **44 导出** / 0 悬空；`docs/verify-discipline.mjs` 增第 ㉑ 项；
  计划 §五 闸门表同步并新增 §九 后续轮次执行记录。
- 验证：carousel 68 · fabmenu 65 · toolbar 95 · r61 51 · menu 51 · r63 15 · fixture 120+3/3 ·
  纪律自检 0 · 归档 158 · 交叉 42 · 凭据 1906 · `sha256sum -c` OK · `tsc --strict` 全 0。
- 留口：第 3 项 LoadingIndicator GA 口径开关未做（避免"半接 determinate"制造新错位，转 §3.10）；
  hero/uncontained keyline、Strategy 滚动态插值与 mask 过渡未移植；`1dp=1px` 为既有 Web 适配。
- 线上产物逐位不变，两份大包 sha 未动。

## 第 67 轮 · 防线升级与资产托管（2027-01-02 · R67）
- 用户口径：继续（按修订版建议书 R67「拆两步」）。
- **路径探测抽象**：新增 `docs/fixtures/_env.mjs` 收敛 `locate()` / `chromeExecutable()`；
  7 个 `verify-*.mjs` 与 **6 份 `vite.config.ts`**（评审后实测新增发现）去掉沙盒硬编码路径。
- **对比度矩阵**：`verify-r63.mjs` 15→**23 断言**，`light+dark × expressive/vibrant/tonal_spot
  × 4 极端种子 = 24 组 × 9 对 = 216 值`；分正文 4.5:1 / UI 边界 3:1 /
  装饰线仅记录三类（`outlineVariant` 不承担 3:1 职责，初版误判 24 项红后按 M3 语义修正）。
  命名纠正：`tonalSpot` → 仓内 **`tonal_spot`**。
- **CI**：新增 `.github/workflows/verify.yml`（push/PR 挂 5 套静态零联网闸门 + `sha256sum -c`
  + 6 个 harness 的 `tsc --strict`）；浏览器夹具不挂，理由写进 workflow 注释。
- **资产托管未上传**：两个 `.zip` 本体不在沙盒，只新建 `RELEASE-ASSETS.md` 登记包级 sha 前缀
  （不完整、未复算）与四步方案，明确「未执行上传、不编造 Release」。
- **`drop-in-v1.0.0` 轻量 tag 已打**于本轮收工 commit，作跨仓同步母版锚点（不含大二进制）。
- `SHA256SUMS` 60→**61 条**；`verify-archive.mjs` 口径 158→**160 项**；
  `docs/verify-discipline.mjs` 增第 ㉒ 项（20 断言）。
- 验证：纪律自检 0 · 归档 160 · 交叉 42 · 凭据 1906 · carousel 68 · fabmenu 65 ·
  toolbar 95 · r61 51 · menu 51 · r63 23 · fixture 120+3/3 · drop-in 0 ·
  `sha256sum -c` OK · `tsc --strict` 全 0。
- 留口：Release 资产上传未做（§4.9）、浏览器夹具未进 CI（§5.8）、R66 第 3 项与跨仓联动未启动。
- 线上产物逐位不变，两份大包 sha 未动。**建议书 R65–R67 三轮收工。**

## 第 68 轮 · A17 ShadeColors / Liquid Glass 增补与资产托管（2027-01-02 · R68）
- 用户口径：「看一下，然后顺带着把压缩包提到的剩余的地方也做一下增补」，上传
  `md3e-a17-shade-and-liquid-glass-supplement.zip`（94,787 B / 29 条目）。
- **先取证**：包内 `sha256sum -c` 28/28 OK、`verify-supplement.mjs` 41/0；
  `remotePins` 与远端实测一致（main `5f7d9f17` / glass-lab `72b2aa59` / gh-pages `97f83e21`）；
  两份 zip 本体本地复算 = `MANIFEST.json` 完整 sha（**前缀已回填**）。
- **整包入库** `docs/reference/a17-shade-supplement/` 29 份（报告 / 来源清单 / 3 diff /
  20 份 A17 r1·r2 原字节源码 / 包内自检 / 校验和），相对路径与包内 SHA256SUMS 一致。
- **资产托管完成**：Release `offline-archives-2027-01-01`（id `507223111`）实传 3 件
  （12,259,719 B + 11,326,141 B + 195 B 清单）；`RELEASE-ASSETS.md` 改「已托管」，
  包级清单入仓，`SHA256SUMS` 61→**62 条**、`verify-archive.mjs` 160→**162 项**。§4.9 关闭。
- **口径纠偏**（报告 §一 明确「不再停在 98490c14」）：README / 计划 §一 / 留口清单 §4.2·§8
  同步 `gh-pages 97f83e21`（§73 同步，取舍不变）；闸门数字补正
  `verify-fabmenu 55→65`、`verify-carousel 68`、`verify-supplement 41`。
- `docs/verify-discipline.mjs` 增**第 ㉓ 项**（30 断言：29 文件 / 28 清单 / 4 锚点 /
  9 报告事实 / 完整 sha 三处一致 / 回执与计划记账）。
- 验证：supplement 41 · 纪律自检 0 · 归档 162 · 交叉 42 · 凭据 1906 · carousel 68 ·
  fabmenu 65 · toolbar 95 · r61 51 · menu 51 · r63 23 · fixture 120+3/3 ·
  drop-in 0 · `sha256sum -c` OK · `tsc --strict` 全 0。
- 留口：`glass-lab` P1/P2/P3（另一分支代码级，§6.4）、两个 D 层文件
  （`BlurPanelColors.kt` / `DwellRippleShader.kt`，按「不强凑」）、浏览器夹具进 CI、
  R66 第 3 项、跨仓联动，均如实登记未做。
- 两份大包逐位不变；`gh-pages 97f83e21` 未被本轮改动；`drop-in-v1.0.0` 保留在 R67，
  资产 Release 独立打标。

## 第 69 轮 · 主分支显示问题修复 + 全面体检（2027-01-02 · R69）
- 用户口径：WavyCircular「拉满进度后变为圆形的过程中卡住」、换主题后「下拉菜单点击还是默认紫」，同时全面体检。
- **复现**：解出 `archives/aosp-ripple-port-web-dist.zip`（线上同款），真 Chrome 拖 progress 到 1.00，
  逐帧读 SVG：C=57→58、首末锚点每帧在变（相位正常）但整圈始终缺一段，**不是浏览器卡顿**。
- **根因①**：`flowerSegmentD()` 的 `guard++ < lut.cubics.length + 4`（76 轮）小于整圈取段所需的
  99–108 轮（`Morph.asCubics()` 72 条 Cubic + 起点落段内 + 段边界浮点对齐）→ 弧尾缺约 1/4 圈。
  真源码数值探针 4 振幅 × 40 相位：旧 guard 40/40 未闭合（最大缺口 37.6），
  新 `cubics.length*2+16` 0/40 未闭合；单次 0.064→0.063ms 无性能回退。
  **不新增取值、不改 Morph 与缓动**，仅抬兜底上限。三份同步（工程源码 / drop-in / 归档副本）。
- **根因②**：`M3CoreComponentsGallery.tsx` 12 处 `AospRippleSurface` 中仅 `CardsDemo` 1 处接
  `makeRipple`，其余 11 处落 `DEFAULT_WAVE_COLOR`(0.31,0.27,0.9 蓝紫)。
  现统一透传 `makeRipple(theme, config)`（color=theme.primary@0.16，与既有口径一致），
  mode/sparkle/densityScale 一并联动；**不改默认常量**。真浏览器像素差分：
  暖色主题 ΔRGB `[-12.2,-17.9,-24.7]`（B 降最多）vs 默认紫口径 `[-18.7,-18.8,-11.5]`，蓝紫像素 0.0%。
- **全面体检全绿**：静态 6 套（drop-in 48 文件 / 纪律 0 / 归档 162 / 交叉 42 / 全量解包 1906 /
  supplement 41 / sha256sum -c OK）+ 浏览器夹具 7 套（toolbar 95 · r61 51 · fabmenu 65 ·
  menu 51 · r63 23 · carousel 68 · fixture 120+3/3）+ 新增 `verify-r69.mjs` **20/20**；
  `tsc --noEmit` 0、`eslint --max-warnings=0` 0、`VITE_BASE_PATH=/md3e-try/ vite build` 成功
  （12m12s，瓶颈为 public 2508 份素材复制；新 bundle `index-CVBUK884.js` / `index-aez4Six9.css`）。
- 新增 `docs/核查回执-R69.md`、`docs/fixtures/verify-r69.mjs`；`docs/verify-discipline.mjs` 增第 ㉔ 项。
- 归档：双包重打包 + MANIFEST 回填；gh-pages 全量替换 index 与 assets（旧 bundle 清除）+ Pages built。
- 留口：外链字体 CSS/CDN 本沙盒仍失败 29 条（网络硬限制，回退栈生效）；单 chunk 671,882 B
  触发 500kB 提示沿用既有取舍；浏览器验收为典型路径与 3 视口，未遍历全部按钮状态。
- **终检补记（同轮）**：抓到并修复两处本轮自身引入的问题——第 ㉔ 项插在收口报告之后导致
  纪律自检假绿（移位并收紧关键词为 `cubics.length * 2 + 16`，故意留旧词时确实报 ❌ 证明闸门生效）；
  `verify-r69.mjs` 默认地址硬编码沙盒 8899（改归档包全量自解包 + 自起随机端口服务，零新增依赖）。
  曾试「只解最小集」得到 19/20（预设主题依赖 `wallpapers/`，缺则切色静默失效），改全量后 20/20。
  终检：main 10 / gh-pages 4 文件远端 blob sha 逐位一致，Pages built、CI 无红灯；
  `glass-lab/assets/index-DQSsSasI.css` 为独立实验页引用、非主站残留；
  三份副本本轮改动全部在位，剥离既有注释后残余差异属第 61 轮起的 drop-in 注释漂移，未强行合并。

## 收尾补记（R69 终态）· 三份副本注释漂移清零
- 用户要求「把你刚刚说的小偏差改一下」：指终检留口的 `drop-in/` 母版领先于工程归档副本的既有注释漂移。
- Wavy 两份副本补第 61 轮真源版本标注 19 行，并把工程副本残留的「余下差异仅弧长 LUT 采样精度与起点角相位」
  改为 R69 已消解口径（**属口径不一致，非纯注释**）；Core 两份副本补第 61 轮 AAR 复核链 2 段。
- 归一 import 后三份 Wavy / 三份 Core hash 完全一致（7b559b91d8ef / 1720945c1dde）；
  剥离注释后代码体逐字节一致（17,436 / 28,405 B）→ 纯注释变更，线上 bundle 不动，未重跑 build。
- 重打 src 包 14,571,354 B / 2814 条目（4 份副本逐位一致、testzip 通过），footer 包同源；dist 包未动。
- 闸门复跑全绿；详见 `docs/核查回执-R69.md` 第七节。
