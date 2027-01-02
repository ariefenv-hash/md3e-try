# asset-drop（已更名 **md3e-try**）· 资源文件中转仓

> ⛔ **提改动前先读根目录 [`形状库与加载器滥用禁令.md`](形状库与加载器滥用禁令.md)**：
> M3E 35 形状库只作按钮 / 头像 / hero 等元素自身底板，不是背景墙纸；
> 形变只在交互时发生；秒开场景禁用多重形变加载器。与 `DISCIPLINE.md` 全量核查纪律配套。

独立仓库，与 `ariefenv-hash/md3` 完全隔离；md3 本侧已停工，不再改动任何文件与分支。
**2026-11-28 起仓库更名：`ariefenv-hash/asset-drop` → `ariefenv-hash/md3e-try`**（GitHub 自动重定向旧地址；Pages 站点迁至 https://ariefenv-hash.github.io/md3e-try/ ，dist 已按 `/md3e-try` 前缀重新构建）。

## 四层关系（第 64 轮收敛轮 · 权威源记账，长期有效）

> 从 main clone 后请**先读本节**，避免把展示壳误判为权威树、把镜像误判为完整源码树。

| 层 | 是什么 | 不是什么 |
|---|---|---|
| `main` | 纪律、考证、drop-in 组件与审计的**唯一权威树** | 不是线上展示页的构建产物 |
| `gh-pages` | legacy 静态展示壳（`97f83e21`，§73 已与 `glass-lab 72b2aa59` 同步；`assets/` bundle），自带 `glass-lab/` / `liquid-glass-lab/` 独立开发线，`docs/` 为 0 | 不是 main 的部署副本，不是漏部署/待合并分支 |
| `inspect/` | 11 份引擎镜像 + 工程配置 | **不是完整 `src/` 树**；main 无 `src/`，不存在「全仓 tsc」这一项 |
| `archives/` | 双包 `aosp-ripple-port-web-{src,dist}.zip` | 第 55 轮起声明**无法从 main 重建**，不整包覆盖 |

配套机械口径（见 `docs/verify-discipline.mjs` 第 ⑲ 项）：
**引用必写版本**（1.5.0 GA / 1.6.0-alpha03 / androidx-main / MDC 1.14.0 / AOSP r1·r2）；
**A/B/C 分层裁决**（A 层真源逐值不受十项标准/`<300ms`/禁 ease-in 约束）；
**文件状态 / 通道状态双表**（`求索失联清单.md`：文件已补齐但沙盒出口 403 仍为通道状态）。

统一验收闸门见 [`docs/主分支后续升级计划.md`](docs/主分支后续升级计划.md) §五；
历史轮次报告保留当时结论、只加更正指针，当前口径以本文件、MANIFEST 与
`求索失联清单.md` 为准。所有已声明的取舍与留口汇总见
[`docs/留口交付清单.md`](docs/留口交付清单.md)。

## 第 43 轮（2026-12-13）· 配色方案选择 4 → 10 变体（与 sandtrix-vite 第 11 轮同源）

- **限制消除**：第 40/33 轮头注记「上游包 `STYLE_ORDER` 另有 rainbow/fruit_salad
  二风格，本仓 `buildM3Theme` 未接线，按工作纪律不并入（避免可点但全站主题不切换的
  假演示）」。本轮把 MCU 全量 6 变体接进调色板引擎后，该判据不再成立。
- **真源**：`material-color-utilities @ e7dd2e6`（Apache-2.0）
  `java/dynamiccolor/ColorSpec2021.java L1283-1466`（5 个 palette 的 Variant 分支）、
  `java/scheme/SchemeCmf.java L54-90`（SPEC_2026 自定义 palette）、
  `typescript/temperature/temperature_cache.ts` / `dislike/dislike_analyzer.ts`
  （FIDELITY 补色 / CONTENT 邻色第三色）。
- **改动**：`drop-in/aosp/dynamicColor.ts`（`ThemeVariant` 扩 10、6 个 palette 分支、
  `McuTemperatureCache` 逐值重写）、`drop-in/aosp/monetStyleSpec.ts`（`THEME_STYLE_SPECS`
  与 `THEME_STYLE_LABELS` 扩 10）、`drop-in/components/AmbientBackdrop.tsx`
  （`STYLE_ORDER` 4 → 10，预览卡自动换行）；`inspect/src/aosp/` 两份真源镜像同步。
  **drop-in 文件数仍为 44**，未新增文件。
- **前 4 项基线一字未动**：A13 `ColorScheme.kt L136-186` 的 TONAL_SPOT / SPRITZ /
  VIBRANT / EXPRESSIVE 数值保留；已知口径差异（VIBRANT a1：A13 MaxOut 130 vs MCU 200）
  写进分支注释，不悄悄统一。
- **交叉验证**：5 种子 × 10 变体 × 4 角色的 palette hue/chroma 195 通过 + 5 处已标注
  基线差异 + 0 失败；温度第三色 10/10；预览圆四色 200/200 逐 hex 一致。
- **两仓同源**：`dynamicColor.ts` sha256 `656c95576bc5e340…`、
  `monetStyleSpec.ts` `64c7f5aa2a3cf6e8…`，sandtrix-vite 与实验田三处检出逐位相同。
- CMF 仅移植 palette 定义（2026 角色 tone 映射未接），属明确范围裁剪；未复制任何
  ColorBlendr GPL-3.0 源码。详见 `docs/audits/2026-12-13-r43-color-scheme-variants.md`。

## 还原基准声明（铁律 6 · 用户 2026-11-28 指令，长期有效）

> 「声明不是复刻网页版，网页版也有取舍，请直接按照 AOSP，安卓 17 版本的源码来
> 按照 kt 或者 Java 文件来，而不是 web 版的二次改造。」

- 本仓归档内容（src zip / dist zip）的还原基准为 **AOSP / Android 17 对应源码的
  Kotlin、Java 与 XML 资源文件**（AOSP framework / SystemUI / MDC-Android /
  androidx Compose material3），**不是 @material/web 网页版的二次改造**；
  dist 里的 `official-md-ripple/` 目录仅为页内「官方对照」区展示用素材。
- Android 侧两套官方缓动令牌（勿混淆，均系 Android 源码）：MDC-Android 1.14.0
  View 体系 tokens（decelerate 0.1,0.7,0.1,1 / accelerate 0.3,0,0.8,0.2）与
  androidx Compose material3 Expressive MotionTokens（0.05,0.7,0.1,1 /
  0.3,0,0.8,0.15），按被移植组件的源库取值，出处见各组件注释与 WORKLOG。
- 后续使用 / 二次开发本归档时请先读本节与 `PACKAGE-INFO.txt` 首部同名声明，
  防止新环境把网页版取舍误当还原基准。

### ⛔ 2026-12-05 升级为全局铁律（跨仓库）

## ⛔ 全局基准铁律（用户 2026-12-05 二次强调 · 长期有效 · 跨仓库通用）

**一切参照基准 = AOSP 源码，版本锁定 `android-17.0.0_r1`（tag `94b4c163`，26Q2-release）。**

1. **官方 Web 版不是基准**：`@material/web`、Material Design 3 官网的 Web 组件 / 曲线 / 令牌表，是**为浏览器做过取舍的二次改造**（官方 Web conversion table 只是「用曲线尽量模拟弹簧」的等效近似）。可看效果、找线索，**不得当作真值，不得据此判定「源码就是这样」**。
2. **真值来源**：AOSP `frameworks/base`（含 `packages/SystemUI`、`packages/EasterEgg/landroid`）、`packages/apps/ThemePicker` / `WallpaperPicker2`、MDC-Android、androidx Compose material3、MCU 的 **Kotlin / Java / XML / res** 原文；常量、状态机、动效 spec 逐字照抄。
3. **类原生系统也可看**：Pixel 出厂实现、LineageOS 等类原生 ROM 的 framework / SystemUI 实现属同源旁证，可交叉验证；与 AOSP 冲突时**仍以 AOSP 17 为准**。
4. **取证通道**：国内镜像 TUNA / USTC / **BFSU** 的 `git ls-remote` + `git clone --filter=blob:none` 按需取 blob；`android.googlesource.com` / `cs.android.com` 被出口策略 403，不走 Gitiles / `?format=TEXT` 单文件接口；GitHub `aosp-mirror` 停更（2025-11-12）且无 17 tag，不可用于 A17。
5. **已落地的本地真源**：`ariefenv-hash/md3e-aosp-sources` → `A17_SOURCES.tsv` / `aosp17/`（103 文件，逐文件 sha256 见 `manifest.a17.sha256`）。
6. 语义冲突（如「平滑不突兀」与源码 spring 过冲）时：**先按源码落地并标注差异**，交用户裁决；不擅自用 Web 版或自创参数替换。

> 本条覆盖并升级 `md3e-try` README「铁律 6」（2026-11-28）。所有新会话、新仓库、新移植一律先读本条。

## 已归档（第 36 轮 · 2026-11-29 滚动更新，Vite 迁移 + 35 底板 + 全值复核轮）

- `archives/aosp-ripple-port-web-src.zip` — AOSP 涟漪移植展示 **第 36 轮** Vite + React + TS 工程源码（迁回 Vite：Next 壳退役、index.html/main.tsx/vite.config、全相对 URL；MaterialShapes 35 底板逐值并入 + Morph 演示；×0.45 私改系数移除 + ViewConfiguration 钳制 + Switch FastSpatial 实时弹簧，见 MANIFEST）
- `archives/aosp-ripple-port-web-dist.zip` — 对应 **GitHub Pages 静态产物**（`VITE_BASE_PATH=/md3e-try/` vite build，资源路径含 `/md3e-try` 前缀，解压即站点；PWA 可安装）

完整清单、sha256、dist 形态变化说明与逐条考据结论见 **MANIFEST.md**。

## 第 36 轮要点（Vite 迁移 + MaterialShapes 35 底板 + 全部逐值复核轮）

- **迁回 Vite**（用户裁决）：Next App Router 壳退役，恢复原生 Vite + React + TS；
  构建分钟级 → 1.2s 级；eslint 双零基线保持
- **35 底板**：MDC-Android 1.14.0 MaterialShapes.java 全部 35 公开形状逐值并入
  （官方 tag zip 原文二次核对；repeatAroundCenter 镜像算法逐行对齐）+ Morph 演示卡
- **全值复核**：EdgeEffect L498 ×13（套件卡 ×0.45 私改系数移除，上轮存疑项闭环）；
  ViewConfiguration 50–8000dp 钳制 + 40px/s 门槛退役；Switch.kt L159 FastSpatial
  k=800 ζ=0.6 实时弹簧 + 松手速度衔接（250ms bezier 退役）；Wavy/LoadingIndicator
  全值与 r35 一致无冲突
- **用户疑点闭环**：上一轮「找不到」的值全部找到并逐行落盘（13× 系数、FastSpatial
  真值文件、20dp 波长等）

## 第 35 轮要点（近似找真值升级轮：声明①②回源 + 开关涟漪修复）

- **开关涟漪偏右**：spawn 坐标参照系统一 border-box 系（padding-box 包含块 +2px 根因），
  键盘路径同口径；两态 canvas 几何实测逐位对齐
- **声明①（形变）**：单容器 scale 线性近似退役 → StretchEffect.cpp
  computeReverseOverscroll 逐元素采样（每行/每胶囊独立形变，近锚边强远端弱非线性真值，
  与 GPU 逐像素同一映射函数）
- **声明②（甩动）**：指数衰减退役 → SplineOverScroller 真值（100 点样条全常量表，
  复用 AospSplineOverScroller 单一实现线；残速→onAbsorb；ViewConfiguration 50/8000dp；
  密度 = devicePixelRatio 已标注）
- **声明③④**：滚轮 idle=Web 适配（Android 无滚轮过滚语义）/ reduced-motion=TYPE_NONE
  对齐，保持并更新措辞

## 第 34 轮要点（Snackbar 大屏居中缺陷修复轮：布局居中 + 纯纵向 slide 回源）

- **根因**：Tailwind v4 translate 工具类（`translate` CSS 属性）与旧 keyframes
  `snackbar-in` 的 `transform: translate(-50%,…)` 按 CSS 规范先后叠加，动画期横向
  合计 −100% 自宽——大屏（520px 档）先弹在偏左位、结束才弹回居中
- **修复**：居中移交全宽 fixed 容器 flex justify-center（= SnackbarLayout
  match_parent + gravity 布局语义），条体摘除 translate 工具类；动画回源
  `BaseTransientBottomBar.startSlideIn/OutAnimation`（translateY calc(100%+24px) ⇄ 0、
  250ms FAST_OUT_SLOW_IN，getTranslationYBottom = 条高+底边距）
- **补齐**：出场滑下 250ms + 内容 fade-out 75ms（源码有而 web 版缺失）、内容进场
  alpha 150ms/延迟 100ms（SnackbarContentLayout.animateContentIn）；phase 状态机
  对齐 BaseTransientBottomBar 生命周期
- **验证**：1280×800 平板视口逐帧采样进场四帧中心偏移恒 0（修复前 −260px 量级）、
  出场 2800ms 居中在场 / 3100ms 卸载；tsc/eslint 双零（含 RadioSvg 存量 lint 错按
  第 33 轮 rAF 先例修）

## 第 33 轮要点（组件单一实现收敛轮：四组收敛 + 渲染回源修复）

- **第七条铁律**（每组件一条权威实现线 / 合并上传包=替换 / 冲突裁决只认原始源码 /
  强项互补 / 删除留痕）写入根 README + WORKLOG 〇++++ + 上手指南 1.4
- **Checkbox**：MDC-Android 1.14.0 六迁移 AVD 逐文件取证 → MdcCheckboxAvd 全站唯一
  实现；包版卡收编（弃 clipPath x 序揭示、0.72 自造透明度）；CheckboxDrawDemo 删除
- **SwipeRefresh**：androidx-main 全常量表核对，四处渲染回源修复（箭头定位 /
  storeOriginals / 末 25% 颜色渐变 / alpha 双目标动画）；黑白版独立 demo 删除
- **QS 磁贴**：三套收敛为 ROM 套件 Android 17 Expressive QS 一套；RowSqueeze 去 QS
  化保留 Bounceable 机制
- **配色三合一置顶**：种子色切换 + ThemePicker 预览球（根除旧 demo 圆形容器未填满
  缺陷）+ 壁纸取色并为一栏；ColorSchemePreviewDemo 删除
- **指示器**：canvas 版重复双卡删除，专用 demo 为唯一实现线

## 第 32 轮要点（升级拓展轮：并入上游包 ROM 系统级移植核查套件）

用户上传上游包 `aosp17-md3e-source`（Apache-2.0）+「升级拓展」指令，本轮落地：

- **ROM 系统级移植核查套件**（`#rom-suite`，导航「系统特性移植」）五卡片，全部
  Android 源码逐值转译：① AOSP 17 预测性返回交互窗口（DefaultCrossActivityBack
  Animation.kt：PRE_COMMIT 0.85 → POST_COMMIT 450ms EMPHASIZED 双阶段）② Pixel
  SystemUIGoogle 屏下指纹驻留（DwellRippleShader.kt phase1=3t+0.367 / phase2=
  7.2t×1.531）+ Auth/充电涟漪（AuthRippleController 800ms / WiredCharging 1750ms）
  ③ Expressive QS 2×2 Bounceable 邻格挤压（shade_dimens.xml 24dp↔50dp）+ LineageOS
  24.0 Caffeine（5/10/30min/∞）与 NetworkTraffic（4 单位格式化 + 自动隐藏阈值）+
  GrapheneOS 17 PIN 乱序 ④ GPU StretchEffect.cpp × SplineOverScroller
  （OverScroller.java L587-965，101 采样样条摩擦表）⑤ androidx SwipeRefresh ×
  CircularProgressDrawable 真值（1332ms 扫描 + 216° 组旋转）
- **渲染审计修复**（用户「注意渲染」指令）：GPU Stretch 卡 dispose 后复用已销毁
  渲染器 → 暗色切换画布空白；双层修复（组件置空 ref + 渲染器 isReady 诚实降级）；
  亮/暗双模式 × 桌面/移动视口逐卡截图 + canvas 像素探针复核全绿
- **水合适配**：PIN 键盘首帧恒序、挂载后乱序（上游纯 CSR 无水合环节，
  Next.js SSG 下随机初值触发 React #418，组件内注如实标注）
- 端到端实测：tsc 零错误 · /md3e-try 子路径冒烟 5/5 全 200 · 水合零错误 ·
  三包同源同哈希 ✓

## 第 31 轮要点（合并轮：拉平并行实例分叉，双方工作全部保留）

- **合并方法**：真基线 = 第 28 轮归档逐文件三方哈希比对；14 个共同差异文件逐一
  定位归属（7 采用对方 / 4 保留本侧 / 3 处双改手工合并：globals.css、layout.tsx、
  App.tsx），双方工作零丢失；合并后 tsc 零错误、/md3e-try 子路径模拟冒烟全 200
- **合并入（本侧第 29 轮工作）**：
  - **Checkbox 官方动画**（MDC-Android 1.14.0 checkbox ASLD/AVD）：入 = 盒/勾
    scale 0.6→1.0（350ms · emphasized-decelerate）+ fillAlpha 50ms linear + 勾
    trimPathEnd 0→1（AOSP hwui applyTrim 语义，rAF 部分轮廓重建）；出 = scale
    1.0→0.6（150ms · accelerate）+ 50ms 淡出；勾↔减号 = pathData 形变；初始静置
  - **Radio 官方动画**（AppCompat animated-selector/AVD）：off→on 498ms 三段
    （点 0→0→1.5→1.0 过冲 + 环脉冲 2→18→2 + 环 scale）；on→off 499ms 反向；
    几何闭环 btn_radio_{on,off}_mtrl.xml；is-armed 门控防加载误播
  - **还原基准声明落库**：WORKLOG 铁律 6 + 仓库根 README（本轮补齐——对方树
    未写入）+ pushctx 文档 + 页尾声明栏
  - **全盘去网页版核查**：移植代码零 import/零实现引用；AospExpressiveSwitch
    小球按压 Android 双向 100ms standard、位移 250ms AccelerateDecelerate
  - **PWA 化**：manifest（全相对 URL）/ sw.js（scope 自解析 + 离线回退）/
    PwaRegister（仅生产）/ layout metadata（图标组 + appleWebApp + themeColor）
  - **PWA 图标**：Google Sans Flex 最窄字形 **wdth=25**（fvar 轴最小值）「M3」
    黑字 + 涟漪触点装饰（icon 全家 + favicon.ico + icon.svg 同源矢量重建）
- **打包前修复**：从第 28 轮归档恢复 639 个被并行实例删减的对照区文件
  （public/official-md-ripple/pkg/ 30+ 模块 + tsconfig.check.json）
- 端到端实测：tsc 零错误 · /md3e-try 前缀静态导出通过 · 子路径模拟冒烟 10/10 全 200
  · 三包同源同哈希 ✓（对方第 30 轮实测项——三件套全链路/字体三通道——未受合并影响）

## 第 30 轮要点（细节动画扩容 + 可变字体多字体多轴，全部真实源码/真实文件取证）

用户指令：①添加更多细节动画丰富完善仓库；②可变字体网络搜索更多选择，
中文可变字体尽可能找到多轴的并加入。本轮落地：

- **细节动画三件套（新增组件，全部真实源码逐值转译，出处见组件头注）**：
  1. SwipeRefreshDemo —— androidx-main SwipeRefreshLayout（DRAG_RATE 0.5 /
     触发线 64dp / 圆径 40·56dp / 回收 200ms / 起始透明度 76）+ CircularProgressDrawable
     （1332ms 扫掠 / 216° 组旋转 / 弧长 0.01-0.8 前后半 FastOutSlowIn / SHRINK@0.5 /
     CENTER_RADIUS 7.5·11 / STROKE 2.5·3 / ARROW 10×5·12×6 / COLORS={BLACK}），
     拖拽→触发→spinner→finishing→列表刷新全链路实测通
  2. SpringLabDemo —— androidx compose `object Spring` 劲度/阻尼预设实验室
     （VectorizedAnimationSpec.kt L835-880：10000/1500/400/200/50；0.2/0.5/0.75/1；
     阈值 0.01）+ SpringSimulation.kt L62-68 物理方程；androidx-main 已无 Spring.kt，
     object Spring 现居 VectorizedAnimationSpec.kt（JetBrains 镜像同构核验）
  3. CheckboxDrawDemo —— MDC-Android 1.14.0 Checkbox 三态图标动画（AAR 离线取证：
     勾/横线/方块路径原文；scale 0.6↔1 @350ms/150ms emphasized 双向缓动 +
     trimPathEnd/fillAlpha @350ms/50ms；半选 pathData 形变 @350ms）
- **可变字体多字体多轴（VariableFontPlayground 重构，全部 fvar 实测）**：
  英文 4 枚本地内置（GSF 5 轴〔opsz 考据修正 6→1–144/def 18〕· Roboto Flex 13 轴 ·
  Recursive 5 轴 64 实例 · Fraunces 4 轴〔wght def=max=900，官方默认即 Black〕）；
  中文 5 枚（文渊圆体/文渊宋体/思源宋体〔zeoseven 414/415/285 保留〕· MiSans VF
  〔小米官方 VF，jsDelivr 分片，wght 150-700 内部刻度如实标注〕· **资源圆体 CN VF**
  〔wght 200-900 + ROND 0-100 双轴 33 实例——本站第一枚多轴中文可变字体；
  65MB CFF2 原件 fontTools 子集化 3913 字形 → 2.4MB woff2 本地内置〕）；
  工程改动 = +4 组 @font-face / 混排栈 var(--vf-en) 前导 / 动态轴滑块 /
  wght 交集钳位 / 混搭预设 7 条 / 全站应用支持 --vf-en
- **考据排除记录（如实留档）**：霞鹜文楷 v1.530 无 VF（fontsource axes=[] +
  GitHub release 资产逐一核实）；OPPO Sans VF 仅存于 ColorOS 系统内；
  阿里巴巴普惠体 3.0 仅静态字重家族；MiSans VF 内部 usWeightClass 为非标刻度
- 取证档案：`src-ws/evidence/round30-evidence.md`（6 枚字体 fvar 逐轴实测 +
  androidx/MDC 动画常量行号档案）
- 端到端实测：tsc 零错误 · /md3e-try 前缀静态导出通过 · 本地浏览器实测——
  新三组件全链路可交互（下拉刷新触发/spinner/finishing/列表刷新；弹簧预设切换与
  轻弹动画；勾选 draw-on 动画 dashoffset 逐帧逼近 0）· 字体按需加载三通道实测
  （本地子集/本地 TTF/jsDelivr 分片全通）· 控制台零错误 · 三 zip 同源同哈希

## 第 29 轮要点（全量重考据：反推值清零，真实源码位置全落档）

用户指令：对 9 个 aosp 引擎文件做一次完整全量查找——凡此前通过其他用法反推、
或使用近似值的位置，重新找到真实源码并做进去。本轮逐文件联网取证（MDC-Android
1.14.0 tag / androidx-androidx androidx-main / aosp-mirror platform_frameworks_base
main + blobless sparse clone 全仓 grep），结论：

- **核对后逐位一致（原样保留，头注补真实文件+行号）**：
  materialShapes 七形顶点/顺序/动画（MDC MaterialShapes.java + LoadingIndicator
  三件套，650ms · 旋转 50°+90° · 弹簧 200/0.6）、androidx graphics-shapes 全部
  公式与 epsilon（circularArc/RoundedCorner/Morph match/LengthMeasurer segments=3/
  1e-4·1e-6）、framework 涟漪全部常量（450/375/7000/214/×2.3/2.1/MAX_RIPPLES 10/
  0x8dffffff/hypot 目标半径）、SystemUI AGSL GLSL 逐字、EdgeEffect/StretchEffect
  拉伸全部常量（24.657/0.98/200/8.0/0.016×2/0.33/13/0.01/0.001/0.7）、M3 弹簧
  三组 token（1400/0.9 · 800/0.6 · 200/0.6）
- **反推值修正（实质变更）**：
  1. SystemUI 涟漪时长：旧版自创 3000ms（"DEFAULT_RIPPLE_EFFECT_DURATION"——
     AOSP main 全仓检索无此常量）与 750ms 移除 → 真实取值表 RippleView 默认
     1750ms（充电涟漪）/ 媒体触控 1500ms（MediaControlViewBinder）/ 解锁 800ms
     （AuthRippleController）；实验台时长切换改真实三档并标注出处
  2. SystemUI 最大扩散：旧版自创 max(w,h)×0.725 与 ellipse 0.68（全仓检索均无）
     → setMaxSize 调用方真实语义：圆 = 充电涟漪直径 max(w,h)×2（终态半径=视口
     最大边，铺满屏幕）；box/椭圆无 AOSP 调用方 → 按视图适配并如实标注
  3. shaders.ts 展示块 uniform 映射归属拆正（RippleShader.java L138-140/L194-199/
     L157-183，不再误挂 RippleAnimationSession.java）
  4. package.json 补 @types/node（tsc 全绿）
- 端到端实测：tsc 零错误 · /md3e-try 前缀静态导出通过 · 本地子路径模拟
  Playwright 14/14 断言全过（旧文案 0 残留/新三档可用/形变与旋转逐帧动画中/
  页脚 ZIP 200 且同哈希/控制台零错误）· 三包同源同哈希

## 还原边界 · 使用须知（第 28 轮 · 用户要求特此说明）

> 本仓库**仅展示从系统源码中可找到、可考据的部分**进行还原：实现可能有所取舍，
> 部分细节未能做到与主代码一一对应——这实际上是把组件移植到网页时不可避免的
> 差异。使用本仓库内容时请注意：这些组件**只是基础**，后续动画还需要进一步
> 补充完善，特此说明。

（站内同款声明见页尾「关于本项目 · 还原边界 · 使用须知」栏。）

## 第 28 轮要点（开关小球勾叉修复 + 页尾还原边界说明）

- **图标渲染器尺寸语义修复（"小球勾叉大一圈"实根因）**：icons/index.tsx 的
  size 原先经 inline style（默认 24px）写入，内联样式压过 Tailwind 尺寸类——
  第 27 轮换装后全站 6 处类名定尺寸图标（开关小球勾叉 h-4、页头明暗切换与
  源码对照复制/成功 h-3.5、暗色演示 Sun h-5）实际全被撑成 24px；改
  width/height 属性写入（lucide 同款语义），类名可覆盖，无类名时仍默认 24dp
- **字形档位真机取证**：Android 16 Expressive 系统设置截图（Audio sharing 页
  两处开关）逐像素实测 X 宽/小球直径 = 0.355~0.387 ↔ 官方默认 close 字形
  @16dp 图标盒 = 8.77/24 = 0.365 吻合；check_small/close_small 小号变体
  （0.256）明显小于实机——小球维持官方默认 check/close 字形，图标盒保持
  官方 spec 16dp（m3.material.io switch specs：icon size 16dp 选中/未选中同值）；
  lucide 时代遗留 stroke-[2.75/2.5] 笔画类清除（对实心剪影本就无效）
- **icons 模块补录**：check_small/close_small 官方小号变体原样内联（60→62 枚）
  备用，取证结论记录于模块头注
- **页尾「关于本项目」三栏扩四栏**：新增「还原边界 · 使用须知」（用户要求，
  文案见上方声明章节）
- 端到端实测：tsc 零错误 · NEXT_EXPORT 静态导出通过 · 断言——开关小球 svg
  实测盒宽 16px（0 处 24px 残留）、字形 d 与官方默认 check/close 逐位一致 ·
  全站类名定尺寸 svg 实宽与类一致（h-3.5→14 / h-4→16 / h-5→20）· 页尾四栏 ·
  控制台零错误 · 三 zip 同源同哈希

## 说明

- `dist` 解压后约 21.5 MB / 2,542 文件（纯静态导出，**无 node_modules**，与 gh-pages 分支同源）
- 第 18 轮 dist 为 standalone 形态（93 MB 含 node_modules），自第 21 轮起由静态导出取代；standalone 可由 src 包 `bun run build` 复现
- 需要展开时：`unzip archives/xxx.zip -d build/`（或 `source/`）
- 本仓做滚动更新与如实记录；归档均附 `zipfile.testzip()` 完整性校验
- **第 25 轮起打包脚本支持分阶段执行（src → 重建 out → dist）**，保证 Pages 页脚内嵌 ZIP 与归档 src zip 同源同哈希（此前 dist 先于 public 同步构建，页脚包落后一轮）

## 第 27 轮要点（全站去 npm 化：运行时依赖收敛到 react/react-dom/next）

- **图标体系源码化**：14 个组件文件卸载 lucide-react，新增 `src/components/icons/`——
  google/material-design-icons 官方 Material Symbols Rounded/Outlined fill1 24px
  路径数据【原样内联】（60 枚，单 path、零变换，viewBox 官方口径 `0 -960 960 960`，
  fill=currentColor）；全站 127 处图标全部官方字形，与 AOSP SystemUI / M3 官方同源
  同风格；"复制/粘贴/剪切" content_copy/content_paste/content_cut 对号入座
  （修复了本轮替换过程中首枚内联 SVG 误匹配导致的"复制"短暂错位剪刀），
  SplitButton 手绘感叹号换官方 error 字形
- **死代码出库**：src/components/ui（shadcn/Radix 全套）、src/hooks、src/lib/db.ts、
  prisma/、components.json、src/lib/utils.ts——演示层零引用，纯脚手架残留
- **package.json 收敛**：dependencies 仅剩 next/react/react-dom；devDependencies 仅剩
  typescript/@types/react/@types/react-dom/tailwindcss/@tailwindcss/postcss/eslint/
  eslint-config-next；移除 65 组直依赖；bun.lock 同步剪除
- **样式与字体**：globals.css 摘除 tw-animate-css；@theme font 映射改指真实混排栈；
  layout.tsx 摘除 Toaster 与 Geist/next-font（Google Sans Flex 本地 TTF 不变）
- 端到端实测：tsc 零错误 · standalone build 通过 · 127 枚图标全官方 viewBox（0 遗留）·
  badge 锚定 4px/8px 与设计值一致 · 抽屉 scrollWidth==clientWidth==360 且强制横滑归零 ·
  配色预览 8 颗点击应用双轴联动实测通过 · 字体加载正常 · 控制台零错误 · 三 zip 同源同哈希

## 第 26 轮要点（用户复核第 4 弹：全项目降采样排查 + 开关状态层偏移）

- **全项目降采样排查收官**：新增共享口径 `effectiveRasterDpr(cap) = devicePixelRatio × visualViewport.scale`（捏合缩放计入，封顶防病态值）；小画布（开关状态层 40dp · 涟漪面 24-96dp · 形变指示器 48dp）全部给足真实分辨率（cap 8）；大面积 WebGL 实验区舞台 cap 2.5→4（软边涟漪下收益递减，限幅保帧率，数学叠层半径换算同步）
- **开关状态层"偏下 + 松手跳一下"根修**：绝对定位包含块为 padding box，unchecked 态 border-2 把固定 top 值整体压低 2px（实测圆心 18 vs 小球 16），checked 翻转瞬间跳变 2px；`top: calc(50% - 20px)` 后两种状态、翻转前后圆心恒与 border-box 中心重合（浏览器逐帧采样实测双向翻转全程 cy=16 无跳变）
- **顺带审计**：RippleSurface/Switch 空闲画布停在默认 300×150 属正常（tick 首帧先重设后绘制，空闲透明不可见）；共享 WebGL 渲染器画布按调用方 dpr 逐次重设，无隐藏瓶颈
- 端到端实测：tsc 零错误 · unchecked/checked delta 均为 0 · 双向翻转逐帧采样无跳变 · 实验区触发无报错 · 三 zip 同源同哈希

## 第 25 轮要点（用户复核两弹驱动）

- **"剪切" content_cut 矢量图标路径还原**：此前为损坏手写路径（弧线端点/圆孔半径全错，渲染畸形）；还原为 Material Icons 原版，与同组复制/粘贴一致
- **7 种几何形变加载指示器画布清晰度修复**：撤销 2.5 DPR 上采样顶 → 真实 `devicePixelRatio × visualViewport` 捏合缩放逐帧重设后备缓冲（封顶 8 防病态值）；硬边贝塞尔剪影在浏览器缩放/捏合下不再比周围 SVG/文本发虚；大面积软边 WebGL 涟漪画布维持 2.5 封顶（差异不可见，既定性能口径）
- **导航抽屉纵向滚动锁定**：滚动容器补 `overflow-x hidden` + `touchAction: pan-y` + `overscrollBehavior: contain`（standard + modal 双处）；条目按钮去掉 `w-full`——100% 宽 + marginInline 12 曾撑出 12px 横向溢出（"能左右滑"真根因），现 `scrollWidth == clientWidth`、强制 scrollLeft 恒 0
- **底部导航/侧边轨/抽屉胶囊与角标锚定修复**：激活胶囊（56×32）、hover 层与角标改锚定到精确 24×24 图标盒——内联 svg 基线排版上浮 + "图标+文字"整组居中曾使胶囊对不准图标、角标贴不上图标顶角（"下方的字把位置挤上去"实错）；侧边轨补角标演示（首页 99+，折叠/展开两形制）
- **ThemeVariant 扩展为 styleList 全集**（+spritz/vibrant）：`buildM3Theme` 调色板 CoreSpec 逐值取自 AOSP-13 `ColorScheme.kt` L136-186（aosp-mirror 联网逐字核对：Spritz 12/8/16 中性 2/2 · Vibrant MaxOut(130)/旋转表 24/32 中性 10/12）；实验区变体选择器同步扩为 4 项
- **配色方案圆形预览 8 颗全部可点击应用**：点击 = 应用该风格（全站 themeVariant）+ 该行明暗模式（行 = 浅/深 preview、列 = 四风格，与 WallpaperPicker2「点选颜色选项 = 应用方案」一致）；选中外圈 = themeVariant × isDark 联合判定；四象限加同色 0.75 描边消除扇形共享边抗锯齿发丝缝
- 端到端实测：`tsc --noEmit` 零错误；浏览器断言——胶囊对中/角标贴角 ✓、抽屉横滑禁用（scrollWidth==clientWidth==360）✓、预览点击切风格+明暗+选择器联动 ✓、形变画布 48×dpr 重设 ✓、modal 抽屉 scrim+滑入 ✓；三 zip 同源同哈希（页脚 ZIP = 归档 src zip）

## 第 22-24 轮要点（承接）

- **对照页 404 根因修复**：iframe src / 页脚 zip href / @font-face URL 全部 basePath 感知（`NEXT_PUBLIC_BASE_PATH` 构建期内联）；本地 `/asset-drop/` 子路径模拟 Pages 复现-验证闭环
- **对照页运行时修复**：`official-md-ripple/vendor/` 内联 lit 3.3.2 全家，importmap 改指 `./vendor/*`，md-switch / md-ripple / md-filled-button 实测升级
- **switch 按压涟漪源码实证**：官方 md-ripple = 小球中心 40×40 圆形状态层（switch.js L116 · _handle.scss L134-140 · pressed 0.12），永不扩散过整条轨道——用户"小区域涟漪"观察获源码证实
- **涟漪滥用修正**：移植版开关撤无界光晕 → 官方同几何约束状态层（AOSP 星斑着色器 + maskRadii 圆形裁剪）
- **开关交互增强**（Web 增强项、官方无拖拽、如实注明）：按压 24→28dp + 1.05 微放大；左右拖拽（PointerCapture + rAF 命令式写 DOM）；松手自动吸附判定（越中点/甩动切换，否则 300ms 官方过冲缓动回弹）
- **页尾新增「关于本项目」三栏说明**（项目性质/溯源/分发）
- **第 24 轮全面自审加固**：派生 click 抑制窗口残留 / 拖拽 rAF 覆盖吸附落位 / pointercancel 语义 / 键盘 repeat / prefers-reduced-motion / WebGL2 不可用 CSS 兜底 / 移动端长按屏蔽 / 仓库卫生（5,366 产物文件出库）+ 打包自引用排除

## 线上预览

**https://ariefenv-hash.github.io/md3e-try/** （gh-pages 分支；2026-11-28 随仓库更名迁移。注：github.com 仓库地址 https://github.com/ariefenv-hash/asset-drop 由 GitHub 自动重定向，但 Pages 子路径 /asset-drop/ 不重定向、直接 404——站点请改用 md3e-try 新地址）
- 第 31 轮已随本次推送同步上线：**Checkbox/Radio 官方动画**（MDC-Android 1.14.0
  ASLD/AVD + AppCompat animated-selector）· **PWA 可安装**（manifest / sw.js 离线回退 /
  Google Sans Flex wdth=25 图标全家 / favicon）· 页尾还原基准声明栏；第 30 轮细节
  动画三件套与可变字体实验室（4 英文 × 5 中文多字体多轴）保留在线
- 第 30 轮已随本次推送同步上线：细节动画三件套（下拉刷新/弹簧实验室/checkbox
  三态）与可变字体实验室 4 英文 × 5 中文多字体多轴（含资源圆体双轴），均可在线验证
- 第 28-29 轮（含全部修复）同线在线：反推值清零（涟漪时长三档真实值）、开关小球
  字形、页尾还原边界说明

## 当前计划（第 60 轮）

主分支后续升级的轮次编排、真源与版本口径、统一验收闸门见 [`docs/主分支后续升级计划.md`](docs/主分支后续升级计划.md)。本轮为计划轮，不施工；R61 起按该文档开工。
