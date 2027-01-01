# M3E 官方示范考证 · 悬浮工具栏与新增表达性方案

> 第 54 轮（2027-01-01）。**只查官方仓库，不查本人名下仓库**。
> 通道：GitHub contents API，逐文件 base64 取回，副本与 `SHA256SUMS` 在 `docs/reference/m3e-official/`。
> 官方仓库：`androidx/androidx`（`androidx-main`）· `android/compose-samples`（`main`）·
> `material-components/material-components-android`（`master`）。
> 文档口径参考 m3.material.io 与 Android Developers 的官方页面。

## 一、截图那一幕是什么

截图：浅黄**胶囊**里 4 个图标（笑脸加号 / 消息 / 位置 / 网格），右侧一块**橙色圆角方形**带铅笔。
这对应 M3 Expressive 的 **Floating toolbar（悬浮工具栏）+ FAB** 组合，vibrant 配色。

官方更新的两个示例之一就是「Floating, vibrant color scheme and paired with FAB」；
M3E 把 **bottom app bar 判为不再推荐**，由更短、更灵活的 **docked toolbar** 取代，
另外**新增** floating toolbar 用于「悬浮在正文之上、与当前页面相关的关联操作」[citation:51][citation:61]。
而「把底栏改为悬空」在官方口径里不是给 navigation bar 加一层悬浮：
**不要同时显示 toolbar 和 navigation bar**——主页面用 navigation bar，
后续带操作的页面才用 toolbar[citation:57][citation:61]。

⚠️ **一处必须说清的边界**：官方明确「floating navigation / bottom bar」这种组件
**在 M3E 中并不存在**，只在某个 M3E 概念图（mockup）里出现过；Google Chat 那种悬浮底栏
是存量实现，不是新规范组件[citation:57]。
所以截图若被理解为「导航栏悬浮化」，那是概念演示；按官方源码，它是**工具栏**。

## 二、官方仓库里的示范（路径 + 行号）

| 官方示范 | 位置 | 内容 |
|---|---|---|
| `HorizontalFloatingToolbarWithFabSample` | `androidx/androidx` · `compose/material3/material3/samples/.../FloatingToolbarSamples.kt` **L614–665** | vibrant colors + `VibrantFloatingActionButton`，`Alignment.BottomEnd` + `-ScreenOffset`、`zIndex(1f)`、`expanded` 控制折叠；FAB 点击切换 expanded |
| `CenteredHorizontalFloatingToolbarWithFabSample` | 同上 **L804–855** | 底部**居中**，`exitAlwaysScrollBehavior(exitDirection = Bottom)`，滚动时 toolbar 与 FAB 一起隐藏 |
| `HorizontalFloatingToolbarAsScaffoldFabSample` | 同上 **L1312+** | 把 toolbar 挂到 Scaffold 的 FAB 槽位 |
| `ExpandableHorizontalFloatingToolbarSample` / `Overflowing…` / `Scrollable…` | 同上 L86 / L161 / L280 | 展开折叠、溢出、滚动收起三种行为 |
| `PillToolbar` | `android/compose-samples` · `Jetcaster/.../ui/home/Home.kt` **L438–515** | 真实 app 里用 `HorizontalFloatingToolbar` **取代 tab**：Library / Discover 两个 Button，选中态容器色 `secondary`、未选中 `surfaceContainerHighest`；`expanded = true` |
| `cat_floating_toolbar_fragment.xml` | `material-components/material-components-android` · `catalog/.../res/layout/` | **底部居中的 vibrant 底栏**：`floatingToolbarVibrantStyle`、`HideViewOnScrollBehavior`、`layout_margin=16dp`、`OverflowLinearLayout` 包 9 个格式化图标按钮 |
| `FloatingToolbarMainDemoFragment.java` | 同仓 `catalog/.../floatingtoolbar/` | 左 / 右 / 底三个方位切换、`getOverflowedViews()` 点击传播 |

Jetcaster 那条就是官方「An updated floating toolbar replaces previous tabs」的实际落地[citation:55]，
也是「把底栏改悬空」最接近的**可运行官方示范**。

## 三、逐值真值（生成 token 与实现分开记）

`androidx/androidx` · `compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/tokens/FloatingToolbarTokens.kt`
（`// VERSION: 41.1.19`，GENERATED CODE）：

| Token | 值 | 与规范表对照 |
|---|---|---|
| `ContainerShape` | `ShapeKeyTokens.CornerFull` | 「Floating corner full」[citation:56] |
| `ContainerBetweenSpace` | `MeasurementTokens.Space50` = 4dp | 「Floating spacing 4dp」 |
| `ContainerLeadingSpace` / `TrailingSpace` | `Space100` = 8dp | 「Floating padding 8dp」 |
| `HorizontalContainerExternalSpace` | `Space200` = 16dp | `ScreenOffset` / margin 16dp |
| `VerticalContainerExternalSpace` | `Space300` = 24dp | 垂直 margin 24dp |
| `HorizontalContainerHeight` / `VerticalContainerWidth` | **64dp** | 容器高/宽 64dp |
| `ContainerElevation` | `ElevationTokens.Level3` | 注意：实现未接，见下 |

`FloatingToolbarFabTokens.kt`（同为 41.1.19）：FAB `ContainerHeight/Width=56dp`、
`IconSize=24dp`、Medium `80dp/28dp`、`BetweenSpace=Space100`（FAB gap 8dp）、
`ContainerShape=CornerLarge`（**圆角方形**，正对应截图右侧橙色块）、
`StandardContainerColor=SecondaryContainer` / `VibrantContainerColor=TertiaryContainer`。

`FloatingToolbar.kt` · `object FloatingToolbarDefaults`：
`ContainerSize=64dp` · `ContainerExpandedElevation=Level0` ·
`ContainerCollapsedElevation=Level0` · `ContainerExpandedElevationWithFab=Level1` ·
`ContainerCollapsedElevationWithFab=Level0` · `ContentPadding` 四边 8dp ·
`ScreenOffset=16dp` · `ScrollDistanceThreshold=40dp` ·
`ToolbarToFabGap=FloatingToolbarFabTokens.BetweenSpace` ·
`animationSpec()=MotionSchemeKeyTokens.FastSpatial.value()`（弹簧物理，非固定时长）。

### 两处「以源码为准」才看得出的不一致（不是我们抄错）

1. **高程**：token 生成文件写 `ContainerElevation=Level3`，但 `FloatingToolbarDefaults`
   注释是 `// TODO read from token`，实际 `Level0` / 带 FAB 时 `Level1`。
   规范表写「Floating elevation level 1」对应的是 `ContainerExpandedElevationWithFab`[citation:56]。
2. **标准 FAB 色**：`FloatingToolbarFabTokens.StandardContainerColor=SecondaryContainer`，
   而 `defaultFloatingToolbarStandardColors` 用 `ColorSchemeKeyTokens.PrimaryContainer`
   （L1111–1123，注释 `TODO load colors from the toolbar tokens`）；
   vibrant 两边一致为 `TertiaryContainer`（L1128–1138）。

即：**生成 token 与当前实现尚未完全对齐**，官方自己留了 TODO。
下游若要复刻，取 `FloatingToolbarDefaults` 的实际取值，并注明 token 文件是另一份口径。

## 四、M3E 新增/更新的表达性方案（官方清单 + 仓库落点）

官方口径是「**14 个 new or updated components**」加四类 expressive styles[citation:58]：

**组件**：App bars · Button groups(new) · Common buttons · Extended FAB · FAB menu(new) · FABs ·
Icon buttons · Loading indicator(new) · Navigation bar · Navigation rail · Progress indicators ·
Sliders · Split button(new) · Toolbars(new)。
Compose Material 3 **1.5.0 稳定版**又把 split buttons、button groups、shape-morphing toggle
buttons/chips、**floating toolbars**、wavy progress indicators、nested menu 与 segmented list items
一并转正[citation:53]。

在 `material3/api/current.txt` 里可逐项核到签名（命中数）：
`ToggleButton*` 159 · `LoadingIndicator` 17 · `WavyProgressIndicatorDefaults` 11 ·
`SplitButtonDefaults` 33 · `ButtonGroupDefaults` 20 · `SegmentedListItem` 8 ·
`FlexibleBottomAppBar` 5 · `HorizontalFloatingToolbar` / `VerticalFloatingToolbar` 各 4 ·
`FloatingToolbarColors` 22 · `FloatingToolbarScrollBehavior` 11 · `MotionScheme` 15。

**表达性样式**四类：
1. **Motion-physics system** —— spatial springs / effects springs，速度交接、可打断；
2. **Visually emphasized typography** —— 强调字型、可变字体轴自动调；
3. **Expanded shape library** —— 35 形状，用于裁切、头像、底板、形变；
4. **Vibrant color schemes** —— 扩展动态色角色，高饱和 accent[citation:55][citation:58]。

工具栏自身的表达性配置：**horizontal / vertical 布局**、**standard / vibrant 配色**、
**可配 FAB**、**滚动折叠**（`floatingToolbarVerticalNestedScroll` / `exitAlwaysScrollBehavior`）、
**overflow menu**、**作为相关页面间的导航控件**[citation:48][citation:50][citation:54]。

## 五、对我们这一摊的可吸收项（只列，不动线上产物）

1. **实验田缺口**：`drop-in/components/M3StructuralComponentsGallery.tsx` 已有
   NavigationBar / NavigationRail / Drawer 引导胶囊，但**没有 FloatingToolbar / DockedToolbar**。
   若要补，按 `FloatingToolbarTokens` + `FloatingToolbarDefaults` 真值做 A 层移植，
   配色沿用 `buildM3Theme` 派生角色，不写死截图里的黄与橙。
2. **讲解站可加一栏**：`color-notes` 的「取色」章正好用 vibrant 方案讲
   `primaryContainer` / `tertiaryContainer` 的角色差异，比通用色卡更有场景。
3. **纪律层**：本仓 `docs/设计纪律增补.md` 的 B 层规则（可打断、FastSpatial、
   30–80ms stagger）与官方 `exitAlwaysScrollBehavior` / `animationSpec()` 同向，
   不必新开一套口径。
4. **诚实边界**：官方「floating navigation bar 不存在」与「toolbar / navigation bar 不同时显示」
   必须写进任何讲解，别把概念图当规范组件。

## 六、第 55 轮施工：镜像通道实况与组件落地

**先说镜像拉了什么、什么拉不过来。**

| 通道 | 结果 |
|---|---|
| 腾讯云 Maven 镜像 `material-1.14.0.aar` | ✅ **2,741,429 B**，sha256 `19e8fab4…08cd`；解包得 `res/values/values.xml`（974,138 B）与 10 份 `res/color/m3_*toolbar*_selector.xml` |
| jsdelivr 源码镜像 `cdn.jsdelivr.net/gh/androidx/androidx@androidx-main/...` | ✅ `FloatingToolbarTokens.kt` **1,776 B 逐字节一致**于官方 GitHub 副本；同通道核对 `FloatingToolbar.kt` / `FloatingToolbarFabTokens.kt` / samples |
| USTC AOSP 镜像 `platform/frameworks/support.git` | ⚠️ `info/refs` 与 `git ls-remote` 200，但 HEAD = `ce9f51fd` 停在 **2019-08-13** 的「Removing files from master branch」清理提交；`git archive --remote` 不支持；**取不到现代 androidx 源码** |
| USTC `platform/manifest.git` | ✅ refs 可达（756,301 B），与本组件取值无关 |
| BFSU / 清华 AOSP 镜像 | ❌ `info/refs` 403（沙盒出网限制，路径存在但拒绝） |
| `dl.google.com` / `maven.google.com` / 阿里云 Google Maven | ❌ 403；腾讯镜像是唯一可用的 AAR 通道 |
| `raw.gitmirror.com` / `ghproxy.net` | ❌ DNS 不可达 / 403 |

**拉不过来的就直说**：USTC 的 androidx 源码镜像停更，BFSU/清华与 Google 系 Maven 全被拒；
本轮**没有**从这些通道拿到 MDC 的 `classes.jar` 源码级 Java 文件（靠官方源码仓副本 +
AAR 资源真值补齐）。也**自始至终没有使用官方 Web 版**：没引 `@material/web`、
没用 m3.material.io 的 Web Components、没用 md3.io 的网页实现、没挂任何 CDN 运行时。

### 第 56 轮重探镜像（用户要求「再试一遍」）

上表结论有**实质更新**：换路径后两条通道打通，之前缺的 Java 源码级真值补齐了。

| 通道 | 第 55 轮 | 第 56 轮重探 |
|---|---|---|
| 腾讯镜像 `material-1.14.0-sources.jar` | 未试 | ✅ **1,361,931 B / `fde0310c…4067`**，520 条目；解出 `FloatingToolbarLayout.java`(7854)、`DockedToolbarLayout.java`(8083)、`OverflowLinearLayout.java`(15760)、`MaterialToolbar.java`(13584) |
| jsdelivr `gh/material-components/material-components-android@master/...` | 未试 | ✅ 拿到 `floatingtoolbar/res/values/styles.xml`、`attrs.xml`、`res-public/values/public.xml`、`theme/.../themes_base.xml`、`overflow/res/values/attrs.xml`、catalog 的 `cat_floating_toolbar_content.xml` |
| 腾讯镜像 `material-1.14.0.pom` | 未试 | ✅ 5,843 B |
| BFSU / 清华 AOSP 镜像（support + manifest 双路径） | 403 | ❌ 仍 403 |
| 阿里云 google/public/jcenter、华为云、`dl.google.com`、`maven.google.com` | 403 | ❌ 仍 403 |
| `statically.io` / `ghproxy.net` / `gh-proxy.com` / `kkgithub` / `gitee` / `git.code.tencent.com` | — | ❌ 403 或 DNS 不可达 |
| `android.googlesource.com` / `cs.android.com` | — | ❌ 403 |
| USTC `platform/frameworks/support.git` | 停在 2019 | ⚠️ 仍 `ce9f51fd`（2019 清理提交），新版页面可读但仓库内容不含现代 androidx 源码 |

**新补的源码级真值（此前只有 AAR 资源层，现在有 Java 实现层）**：
- `FloatingToolbarLayout extends FrameLayout`：背景由 `MaterialShapeDrawable(shapeAppearanceModel)`
  生成；inset 边距取 `systemBars | displayCutout | ime`，默认**左/右/底 true、顶 false**，
  源码注释「Top-aligned floating toolbars are not recommended, so a top inset margin is turned off
  by default」；`updateMargins()` 把 inset 叠加到 `originalMargins`。
- `DockedToolbarLayout extends FrameLayout`：同样用 `MaterialShapeDrawable`，但处理的是
  **padding** 型 `paddingTop/BottomSystemWindowInsets`（`ViewUtils.RelativePadding`），
  与 floating 的 **margin** 型 inset 不同，两者不可混称。
- `OverflowLinearLayout extends LinearLayout`：`onMeasure` 按可用宽/高算溢出，
  `getOverflowedViews()` 返回 `LinkedHashSet<View>`，溢出按钮文案与图标由
  `m3_overflow_linear_layout_*` 资源提供。
- `styles.xml` 的 11 个 style 块与 AAR `values.xml` 抽取件**逐项一致**，
  两套独立镜像通道互证，排除了「AAR 宏展开抄错」的风险。

写进 `docs/reference/m3e-official/verify-mirrors.mjs` 做**零联网交叉核验**（42 项全绿）：
AAR(腾讯云 Maven) × jsdelivr(MDC 源码仓) × sources.jar(Java) 三通道一致。
组件侧补 `M3_TOOLBAR_SYSTEM_INSETS` 常量与 `data-insets="true"` 可选 CSS 变量
（`env(safe-area-inset-*)`，仅宿主显式启用，不改默认几何）；工具栏浏览器验收扩到 **63 断言**。

**新增组件** `drop-in/components/M3ExpressiveToolbars.tsx`（`drop-in/index.ts` 聚合导出第 40 条），
导出 `M3FloatingToolbar` / `M3DockedToolbar` / `M3ToolbarFab` / `M3ToolbarAction` /
`M3ExpressiveToolbarsGallery` / `M3_TOOLBAR_TOKENS` / `toolbarColorVars` / `M3_TOOLBAR_CSS`：

- 逐值取 AAR 的 64dp 容器、8dp padding、Corner.Full、Level3 高程、64dp/16dp docked、
  standard/vibrant 角色映射、pressed 0.1 状态层；取 Compose 的 4dp 间距、16/24dp 外边距、
  40dp 滚动阈值、56dp/16dp/24dp FAB、8dp FAB gap、`FastSpatial` 弹簧口径。
- 颜色全部走 `buildM3Theme` 派生的 `M3ThemeTokens`，**不写死截图里的黄与橙**；
  圆角/阴影复用 `m3GalleryShared` 的 `SHAPE` / `SHADOW` / `STATE_LAYER`（单一实现线）。
- 折叠用 `stepSpring(800, 0.6)` 逐帧驱动，可从当前值改道；溢出菜单对应
  `OverflowLinearLayout`；滚动折叠对应 `exitAlwaysScrollBehavior`；
  48dp 触控目标、`aria-pressed`、`visibility:hidden` 收尾、reduced-motion 保留 opacity。

**两处如实标注的取舍**：① `expanded=false` 在 Compose 是「收起 leading/trailing 操作」，
本组件按 `CenteredHorizontalFloatingToolbarWithFabSample` 的 exitAlways 语义实现**整体隐藏**，
二者不同，不冒充逐值一致；② `elevationSource` 同时保留 MDC 的 Level3 与
Compose 的 Level0/带 FAB Level1 两套口径，默认 MDC，可切换，避免把第 54 轮发现的
`TODO read from token` 差异抹平。CSS `box-shadow` 代 Android elevation 属既有 Web 适配标注。

**验证**：`node drop-in/verify.mjs` → 44 文件 / 154 import / 40 导出 / 0 悬空 / 0 别名 / 0 孤岛；
全 drop-in `tsc --noEmit --strict` 0 错误；`node docs/fixtures/verify-toolbar.mjs` →
Vite 构建 harness + 本地 http + 真 Chrome 两视口 **57 断言全绿**（真值表 / 几何 / 角色色 /
溢出菜单 / 选中态 / 横竖 / 高程口径 / interrupt 连点反向 / 弹簧收敛 / 滚动折叠、
零 pageerror、零外链）。

## 七、第 57 轮 · 下载成果核验与固化（防镜像抽风）

用户口径：后续可能还有求索文件，**拉不到就直接说没有**；先把已下载成果核验并推入考证仓。
据此把上两轮"只留抽取件与 sha 凭据"的口径升级为**原始本体入库**。

**核验结果**：本地下载物与已入库副本逐位比对 21/21 一致（9 份官方源码仓副本、
4 份 sources.jar 解出的 Java、6 份 jsdelivr 原文件、2 份原始包 sha 比对）；
发现 3 项此前**未入库**的下载物：`material-1.14.0.aar`、`material-1.14.0-sources.jar`、
`androidx__material3_api_current.txt` 全文（此前只有精简签名清单）。

**补入 `docs/reference/m3e-official/_archive/`**：两个 jar 本体 · API 全文 · pom ·
两份完整条目索引。镜像再抽风也能离线解出 774 条 AAR 资源与 520 条 Java 源码。
新增 `verify-archive.mjs`（102 项零联网：递归 SHA256SUMS 32 条、
两包逐条目 CRC32 与解压长度、4 份 Java 逐字节一致、全文↔精简清单派生关系）与
`求索失联清单.md`（把「没有」写死）。

**明确没有的**：`docs/components/DockedToolbar.md`（jsdelivr 403）、USTC 镜像里的现代
androidx 源码（HEAD 停在 2019）、`android.googlesource.com` / `cs.android.com` 在线检索、
各 GitHub 代理与 BFSU/清华/阿里云/华为云/Google Maven 通道。清单见
`docs/reference/m3e-official/求索失联清单.md`，**不因本轮固化而改口**。
官方 Web 版仍属禁用项，不是「没拉到」。

## 八、如实留口

- 本轮只读官方仓库与官方文档页面，**未复现宣传片视频本身**；截图与示范的对应是靠
  组件形态（胶囊 + 圆角方 FAB）、配色角色与官方 sample 三方比对得出，不是逐帧取片。
- `androidx/androidx` 为开发主干（`androidx-main`），值与某个已发布版本可能有差；
  上面两处 TODO 不一致就是主干状态，发布版请以对应 tag 复核。
- 官方文档页面与 `md3.io` 的规范表是二手汇总，真值一律以本文件列出的源码文件为准。

## 九、第 58 轮 · 外部离线恢复包复核与状态更新（2027-01-02）

来源：`md3e-google-recovery-2027-01-01`（12.26 MB / 451 文件，固定 SHA 见其 README 与
`recovery-SOURCES_MANIFEST.tsv`）。独立解包复核，不采信包内自述：
`sha256sum -c` 450 条全 OK、`verify-bundle.mjs` **5780 项 0 失败**（7 个 jar/aar 逐条目
CRC32 与解压长度）；官方 `1.14.0` 组件文档 **45/45**、theming **5/5**、master 快照 **9/9**、
Compose M3 tokens **132/132** 与官方目录逐字节一致；`material-1.14.0.aar` / `sources.jar`
与本仓 `_archive/` 腾讯云副本 sha256 逐位一致；sources.jar 453 份 `.java` 覆盖官方
430 个唯一类名，**缺 0**。恢复包 README 所写「全量 46 份组件文档」为口误，实为 45 份。

### 9.1 两条旧结论需按版本分层改写

**① floating navigation bar 不是「不存在」，是「主干已立项、稳定版未转正」。**
`03-androidx-m3e-gaps/toolbars-and-nav/FloatingNavigationBar.kt` 已出现在
`androidx-main`（`d7a195c70c7d`，2026-12-31），Copyright 2026，211 行 / 9,966 B，
定义 `FloatingNavigationBarItem` 与 `FloatingNavigationBarItemDefaults`；
`api/current.txt` 有 5 条命中。但在 Compose Material 3 **`1.5.0` 稳定版**、
`1.5.0-beta01` / `1.4.0-beta03` API 文本中命中数为 **0**，且**未进入 `1.6.0-alpha03` Maven 包**。
因此本报告前述「官方明确 M3E 没有 floating navigation bar 组件（只在概念图出现过）」
对 **2025 规范与 1.5.0 稳定版**成立，须补一层时间线注记；`main` 当前以稳定规范为准，
**不把 `FloatingNavigationBar` 冒充为 GA 组件**，仅登记为 `androidx-main` 观察项，
待稳定版发布后再评估是否单开试验件。

**② AOSP 真源基线不是只有 `r1`。** 恢复包取回 `android-17.0.0_r2` 与 r1→r2 unified diff。
逐行剔除 `@hide → @Hide` 注解重构后的真实变化：
`RippleDrawable.java` +59/−37（新增 `Flags.rippleDrawableHwAccelMask()` 开关路径，
以 `Picture` 录制替代软件 `mMaskBuffer`，并精简 `RippleBackground` 构造签名）；
`EdgeEffect.java` +34/−14（`noMoreResync()` 时钟路径，移除未用的 `MAX_GLOW_SCALE = 2.f`）；
`RippleAnimationSession.java` +5/−6（`AnimationUtils.currentAnimationTimeMillis()` →
`SystemClock.uptimeMillis()`）；`DisplayMetrics.java` 仅注解变化、零行为变化；
**`RippleShader.java` 与 `StretchEffect.cpp` 在 r1↔r2 间逐字节一致**。
→ Web 端涟漪/过滚算法无需改动，但 `md3e-aosp-sources` 锁 r1 的铁律应加版本注记，
避免把 r2 变更误当作移植缺口。

### 9.2 取证口径升级

- **四通道互证成立**：官方 `dl.google.com` 的 AAR / sources.jar / pom 与腾讯云镜像
  **3/3 exact_match**；`FloatingToolbar.kt` / `FloatingToolbarTokens.kt` /
  `FloatingToolbarFabTokens.kt` / `api/current.txt` 与本仓副本 **4/4 exact_match**。
  此前「仅腾讯云通道」的表述升级为「Google Maven 官方通道已交叉复证」。
- **版本边界补充**：`Wavy` 三件与 `FabMenuBaselineTokens.kt` 已在 `1.5.0` 稳定版转正；
  `FloatingToolbarFabTokens.kt` 在 `1.5.0` 中**不存在**，直到 `1.6.0-alpha03` 与
  `androidx-main` 才加入（VERSION 41.1.19）。
- **`api/current.txt` 签名统计须写口径**：按子串计 `ToggleButton` 244、
  `FloatingToolbarColors` 31、`FloatingNavigationBar` 5、`FlexibleBottomAppBar` 5；
  按类块行数或声明条目数会不同。本仓 `androidx__material3_api_signatures.txt` 是
  **精简清单**（按 15 个关键组件名抽前 6 条），不是全文；全文在
  `_archive/androidx__material3_api_current.txt`。

### 9.3 状态回灌

`求索失联清单.md` 改列式双表：**文件状态**（`DockedToolbar.md`、androidx 全量、
AAR/sources.jar、`r2`、Google Maven 已补齐；`cs.android.com` 在线检索仍没有）与
**通道状态**（本沙盒出口仍 403/停更，不把外部取货环境能力写成沙盒能力）。
新增入库：`mdc__DockedToolbar.md`、`mdc__DockedFloatingToolbars.md`、
`GAP_RESOLUTION.md`、`MD3E_TRY_NEXT_STEPS.md`、`recovery-SOURCES_MANIFEST.tsv`、
`recovery-SHA256SUMS.txt`。大型二进制仍不混入 Pages 展示壳。

**如实留口**：恢复包内 `05-mdc-1.14.0-extra-source/` 的 Java 与 res 是
「关键实现」展开件（31 / 33 份），不是全量；全量在 AAR / sources.jar 内，需解包查阅。
`cs.android.com` 在线检索、USTC 现代 androidx 通道在本沙盒仍不可用。

## 十、第 59 轮 · 全量解包增补包整合（2027-01-02）

承接第 58 轮 `a460ab0b`。来源：`md3e-full-unpacked-sources-2027-01-01`
（11.33 MB 压缩包 / 1,848 文件；解包后 1,844 展开条目 / 26,279,608 B）。
独立解包复核，不采信包内自述：`sha256sum -c` 1,847 条全 OK、
`verify-unpacked.mjs` **1,847 项 0 失败**；`MANIFEST.tsv` 1,844 行 sha256 与实物
**逐条一致 0 不符**；0 个 HTML 错误页、0 个 `@material/web` / `md3.io` 残留；
唯一 0 字节文件是 `compose-material3-1.5.0-full-aar/public.txt`（官方空资源清单，不是缺失）。
原 `md3e-google-recovery-2027-01-01` 逐位不变，第 58 轮登记的
`recovery-SHA256SUMS.txt` 未被破坏。

### 10.1 消除了哪条留口

第 58 轮「`05-...extra-source` 的 Java/res 是关键实现展开件而非全量，全量需解
AAR/sources.jar」——现在**文件层面已补齐**：7 个官方包无损展开，按 `parent_archive`
分为 MDC `1.14.0` AAR 652 / sources.jar 454、Compose M3 `1.5.0` sources 280 /
AAR 97、`1.6.0-alpha03` sources 298、graphics-shapes `1.1.0` sources 20、
animation-core `1.13.1` sources 43，合计 1,844。其中 MDC **453 份 Java**、
**646 份 XML**（含 974 KB 合并 `values/values.xml`）现在可直接检索引用，不必再解包。

**口径不变**：1,844 份展开件本体仍留在独立离线归档盘，不混入 `docs/reference/` 与
Pages 展示壳；本目录收的是**凭据 + 当前工作直接可用的 12 份文本副本**，
按 `MD3E_TRY_NEXT_STEPS.md` 的 P0/P1 取材，不整包灌入。

### 10.2 新增真源带来的三条取证校正

**① `androidx-main` 与 `1.6.0-alpha03` 的 `FloatingToolbar.kt` 只差 KDoc。**
主干副本 `androidx__FloatingToolbar.kt`(95,512 B, `8b5c9ebe…`) 与
alpha 版 `a16__FloatingToolbar.kt`(95,504 B, `8ef09cff…`) 相差 **8 字节**，
unified diff 5 处全部是 KDoc 措辞（`[FloatingToolbarScrollBehavior]` → 裸名、
`FloatingToolbarColors` 误写成 `IconToggleButtonColors` 已修、
`Floating toolbar exits` → `FloatingToolbar exits` ×3）。**零行为变化**，
第 54/55 轮基于主干副本的逐值结论不受影响。已在 `verify-full-unpacked.mjs` 固化为断言。

**② `FloatingToolbarFabTokens.kt` 的 alpha 版与主干副本逐位一致。**
`androidx__FloatingToolbarFabTokens.kt`(2,264 B, `39fd493c…`) =
`compose-material3-1.6.0-alpha03-full-sources/.../tokens/FloatingToolbarFabTokens.kt`，
而 `1.5.0` 稳定版 sources 中无此文件——与第 58 轮 9.2 节版本边界互补印证。
故不重复入库该份副本，仅记为交叉核验项。

**③ Wavy 与 FAB Menu 在 `1.5.0` GA 版有独立字节数，勿与主干版混记。**
`1.5.0`：`WavyProgressIndicator.kt` 24,395 B、`CircularWavyProgressModifiers.kt` 57,530 B、
`LinearWavyProgressModifiers.kt` 45,827 B、`FloatingActionButtonMenu.kt` 32,091 B；
`1.6.0-alpha03` 对应为 26,700 / 48,146 / 44,976 / 35,581 B。
恢复包 `03-androidx-m3e-gaps/wavy/` 记的是 `androidx-main` 口径（26,700 B 那套）。
**引用时必须写明版本**，否则「同一文件 sha 不一致」会被误判为抄错。

### 10.3 落地与核验

入库 16 份：3 份凭据（`full-unpacked-README.md` / `full-unpacked-MANIFEST.tsv` /
`full-unpacked-SHA256SUMS.txt`）、`verify-full-unpacked.mjs`、12 份 `ga15__` / `a16__` 真源副本。
新增 `verify-full-unpacked.mjs` **1,894 项零联网**：MANIFEST 1,844 行结构与
7 类 `parent_archive` 分布、SHA256SUMS 1,847 条与清单逐位对应、
12 份入库副本 sha 与 `MANIFEST` 逐位一致、两个官方包 sha 与 `AAR-SHA256SUMS` 互证、
主干↔alpha 差异登记。**不检查展开件本体是否在本目录**（它们在离线归档盘），输出已写明，避免误红。

`求索失联清单.md` 升为第 59 轮状态版：文件状态表新增全量展开行（✅ 独立增补包已取得），
`cs.android.com` 在线检索与「本沙盒出口仍 403/停更」的通道状态**原样保留**。
副本目录 README、MANIFEST、`verify-discipline.mjs` 第 ⑬ 项、`SHA256SUMS` 同步。

**如实留口**：`verify-full-unpacked.mjs` 校验的是凭据自洽与已入库副本，不等于
1,844 份展开件在仓内；要查全量需取离线归档盘或 `full-unpacked-MANIFEST.tsv` 的 `entry_name` 索引。
包内 `compose-material3-1.5.0-full-aar/public.txt` 为空属官方正常空清单。
