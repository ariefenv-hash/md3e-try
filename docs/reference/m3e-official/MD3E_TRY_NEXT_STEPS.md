# `md3e-try` 主分支（Web 端真源移植标准）下一步行动指南

> 生成日期：2027-01-01 · 面向 `ariefenv-hash/md3e-try` 的 **`main` 分支**（专注以 A 层源码真源把 Material 3 Expressive 与 Android 17 设计语言精准移植到 Web 端）。
> 铁律重申：**始终禁用 `@material/web`、`m3.material.io` Web Components、`md3.io` 网页运行时与任何 CDN 运行时**；一切取值、形状、动效、状态层均由源码真源与宿主 `buildM3Theme` 派生。

---

## 一、先校正两个容易混用的时间线基线

在制定下一步前，先明确你当前两轮材料之间的实况（已对远端树与本包逐字节复核）：

1. **`M3ExpressiveToolbars.tsx` 已在 `main` 落地**：第 54 轮笔记里写的「实验田缺口：没有 FloatingToolbar / DockedToolbar」，已在第 55–57 轮（`e7640f86`）由 `drop-in/components/M3ExpressiveToolbars.tsx` 补上。本指南不再把它列为空白缺口，而是重点指导**如何基于本包新解封的官方真源继续加固与扩展**。
2. **「M3E 没有 floating navigation bar」这条口径需要拆成两层版本来记**：
   - 在 **M3E 2025 规范与 Compose Material 3 `1.5.0` 稳定版**（以及 `1.5.0-beta01.txt` / `1.4.0-beta03.txt`）中，命中数为 **0** —— 原结论成立。
   - 但在 **2026-12-31 的 `androidx-main`（`d7a195c70c7d`）** 中，官方已新增 `FloatingNavigationBar.kt`（Copyright 2026，211 行，定义 `FloatingNavigationBarItem` 与 `FloatingNavigationBarItemDefaults`），并在 `api/current.txt` 中已有 **5 条命中**（尚未进入 `1.6.0-alpha03` Maven 包）。
   - **Web 移植口径建议**：`main` 当前以稳定规范为准，**不要**把 `FloatingNavigationBar` 冒充为已转正的 GA 组件；可在 `M3E官方示范考证.md` 中新增一行注记「主干已立项、待稳定版发布后评估是否单开试验件」。

---

## 二、第 54 轮考证数据的本包复核结果（可直接引用）

1. **`FloatingToolbar.kt` 的两处官方 TODO 完全属实**：
   - 高程：`FloatingToolbarTokens.kt`（VERSION 41.1.19）写 `ElevationTokens.Level3`，而 `FloatingToolbar.kt` L643 / L649 / L658–659 / L668–669 实为 `Level0` / 带 FAB 时 `Level1`，并带 `// TODO read from token`。
   - 标准 FAB 色：`FloatingToolbarFabTokens.kt`（Copyright 2026，VERSION 41.1.19）写 `SecondaryContainer` / `OnSecondaryContainer`，而 `FloatingToolbar.kt` L1115–1124 `defaultFloatingToolbarStandardColors` 仍用 `PrimaryContainer`，并带 `// TODO load colors from the toolbar tokens`。
   - **关键版本边界**：本包解开 Google Maven `sources.jar` 后确认——`Wavy` 三件与 `FabMenuBaselineTokens.kt` **已在 `1.5.0` 稳定版中**；而 `FloatingToolbarFabTokens.kt` 在 `1.5.0` 中**不存在**，直到 `1.6.0-alpha03` 与 `androidx-main` 才加入。
2. **四通道 SHA256 互证全绿**：官方 `dl.google.com` 的 `material-1.14.0.aar` / `sources.jar` / `pom` 与 `md3e-try/_archive/` 的腾讯云副本 **64/64 位完全一致**（可把考证报告里的「仅腾讯云通道」升级为「Google Maven 官方通道已交叉复证」）。
3. **本包完整度体检（450 个文件）**：0 个 HTML 错误页、0 个 `@material/web` 残留；唯一 2 个 0 字节文件是 `api/res-current.txt` 与 `api/res-1.5.0-beta01.txt`，属 Compose Material 3 本身无 XML public resource 的正常空清单。
4. **`api/current.txt` 签名命中口径提示**：如用正则全词/子串统计会与「按类块行数统计」有差异（例如本包子串计数：`ToggleButton` 244、`FloatingToolbarColors` 31、`FloatingToolbarScrollBehavior` 11、`LoadingIndicator` 17、`SegmentedListItem` 8、`FlexibleBottomAppBar` 5、`FloatingActionButtonMenu` 10、`MotionScheme` 17、`FloatingNavigationBar` 5）。建议在考证文档与自检脚本里写明统计口径（按行数 / 按声明条目 / 按子串），避免后续复跑对不上数。

---

## 三、P0 · 立即可做的零风险真源校正（只改接线与注释，不动视觉框架）

对照 `md3e-aosp-sources` 3.8 节（204 行全量复核结论）与本包新增源码，建议优先收口：

1. **清理 `WavyCircularProgressDemo.tsx` 的假缺口**：
   - 现在本包已有完整 `03-androidx-m3e-gaps/wavy/WavyProgressIndicator.kt`、`LinearWavyProgressModifiers.kt`、`CircularWavyProgressModifiers.kt`（且在 `1.5.0` 稳定版中转正），加上仓库里现成的 `materialShapes.ts`（RoundedPolygon / star / Morph）。
   - 动作：把 `WavyCircularProgressDemo.tsx` 的极径余弦近似替换为真 `star` + `Morph` / 官方波形调制算法，同时补齐与 `WavyLinearProgressDemo.tsx` 的参数对照注释。
2. **补接 `SplitButtonDemo.tsx` 与 `MaterialButtonGroupDemo.tsx` 的涟漪表面**：
   - 仓库已有 `AospRippleSurface` 与 `RippleEngine.ts`，此前两个 Demo 零 import；接上后把对应声明从「未接入」改为「已走统一涟漪实现线」。
3. **同步过期/假缺口声明**：
   - 同步 `src/aosp/edgeStretch.ts` 头注释到第 35 轮 `computeReverseOverscroll` 逐元素采样真值（消除与 `StretchOverscrollDemo.tsx` 的自相矛盾）。
   - 撤除 `Dialogs` scrim 32%、`Dialogs` 28dp 圆角、`Tooltip` 4dp 圆角等已在 `mdc-android/1.14.0` token/dimens 中确证的 `◇` 标记，升级为 `✓` 并标注精确文件行号。
4. **同步 `求索失联清单.md` 的状态列**（如要把本包成果回灌考证仓）：
   - `docs/components/DockedToolbar.md`：从 ❌ 改为 ✅（本包 `01-mdc-missing-docs/1.14.0/components/DockedToolbar.md`，16,565 B，与 master 逐字节一致）。
   - `Wavy` 三件、`FabMenuBaselineTokens.kt`：标注已补齐来源与 SHA256。
   - `dl.google.com` / `android.googlesource.com`：注明「在外部取货环境已打通并完成 4 通道互证；当前沙箱仍走离线包」。

---

## 四、P1 · 新一轮最值得移植/补齐的 M3E 表达性组件与规范

按「官方 1.5.0 已转正 + 本包源码齐备 + 实验田当前最缺」排序：

| 优先级 | 目标组件 / 能力 | 本包权威真源路径 | Web 移植关键点 |
|---|---|---|---|
| **1** | **FAB Menu（FloatingActionButtonMenu）** | `03-androidx-m3e-gaps/fabmenu/FloatingActionButtonMenu.kt`、`FabMenuBaselineTokens.kt`、`FabMenu*ContainerTokens.kt`、`samples/FloatingActionButtonMenuSamples.kt` | 展开/收起走 `FastSpatial` / `DefaultEffects` 弹簧（可打断）；菜单项圆角、间距、icon 与标签排布严格取 tokens；键盘 `Escape` 与 `aria-expanded` 完整 |
| **2** | **DockedToolbar 深度对齐 & 行为补全** | `01-mdc-missing-docs/1.14.0/components/DockedToolbar.md`、`03-androidx-m3e-gaps/tokens-all/DockedToolbarTokens.kt` | 逐项核对 `ContainerMinSpacing` / `ContainerMaxSpacing` / `LeadingSpace` / `TrailingSpace`；坚持 `M3ExpressiveToolbars.tsx` 中 `DockedToolbar`（padding 型 inset）与 `FloatingToolbar`（margin 型 inset）的语义分离；并补充「toolbar 与 navigation bar 不得同时显示」的布局守卫说明 |
| **3** | **Nested Menu & Segmented List Item** | `03-androidx-m3e-gaps/expressive-components/Menu.kt`、`MenuDefaults.kt`、`ListItem.kt`、`tokens-all/SegmentedMenuTokens.kt`、`StandardMenuTokens.kt`、`VibrantMenuTokens.kt` | 解决原有 `menu` D 类取证缺口；把圆角、分组间距、选中态容器色（Standard / Vibrant）直接接 `buildM3Theme` 派生角色 |
| **4** | **ToggleButton / Connected Button Group 形变联动** | `03-androidx-m3e-gaps/expressive-components/ToggleButton.kt`、`ButtonGroup.kt`、`tokens-all/ConnectedButtonGroupSmallTokens.kt`、`StandardButtonGroupSmallTokens.kt` | 把相邻按钮的圆角弹簧形变与按压态扩展宽度（`MATERIAL_BUTTON_GROUP`）做成可中断弹簧驱动，统一接入 `AospRippleSurface` |
| **5** | **LoadingIndicator（35 形状 morph）核对升级** | `03-androidx-m3e-gaps/expressive-components/LoadingIndicator.kt`、`MaterialShapes.kt`、`05-mdc-1.14.0-extra-source/java/loadingindicator/LoadingIndicatorDrawingDelegate.java` | 对照 Compose 与 MDC 两套实现核查形状序列、旋转角速度与容器尺寸；确保 `M3LoadingIndicator.tsx` 不含近似手写路径 |
| **6** | **Carousel Strategy 与 Keyline 精确移植** | `03-androidx-m3e-gaps/carousel/Keylines.kt`、`Strategy.kt`、`05-mdc-1.14.0-extra-source/java/carousel/MultiBrowseCarouselStrategy.java` | 解决 D 类取证缺口（`0.58` 焦点比与大/中/小槽位插值），改用真实 keyline 算法而非写死百分比 |

---

## 五、P2 · 解决剩余 D 类取证缺口与主题/讲解层升级

1. **D 类「未 token 化」条目逐个回查 Java/Kotlin 行为值**：
   - `Tabs`：`Tab.kt` / `TabRow.kt` / `TabLayout.java`（容器高 48/64dp、指示条 3/2dp）
   - `TextField`：`TextField.kt` / `TextFieldDefaults.kt` / `TextInputLayout.java`
   - `TimePicker`：`TimePicker.kt` / `ClockFaceView.java` / `ClockHandView.java`（表盘半径与刻度）
   - `Divider`：`Divider.kt` / `MaterialDivider.java`（inset 规则）
   - `Dialog` / `Tooltip`：`AlertDialog.kt` / `Tooltip.kt` / `PlainTooltipTokens.kt` / `RichTooltipTokens.kt`
2. **`color-notes` 取色章节落地**：
   - 用本包 `VibrantToolbarTokens.kt` 与 `StandardToolbarTokens.kt` + `FloatingToolbar.kt` L1111–1138 的真实色角色映射，做一页可交互对照：同一套种子色经 `buildM3Theme` 派生后，标准工具栏（`surfaceContainer` / `primaryContainer` FAB）与鲜艳工具栏（`primaryContainer` / `tertiaryContainer` FAB）的视觉与对比度差异——**严禁写死黄/橙截图色**。
3. **动态色主干对齐**：
   - `06-compose-snippets-and-mcu/mcu-ts-dynamiccolor/` 与 `mcu-java-dynamiccolor/` 锁定了 2026-12-30 的最新 MCU `main`，可用于抽查 `ColorSpec2025/2026` 在你们 Web 端 `buildM3Theme` 中的对比度与角色一致性。

---

## 六、P3 · 跟踪 AOSP `android-17.0.0_r2` 的真实改动（区分「行为变化」与「注解重构」）

本包已生成 `r1 → r2` 完整 unified diff（`04-aosp17-deep-backup/frameworks-base-r1-vs-r2/*.diff`），经逐行剔除 `@hide → @Hide` 后真实变化如下：

- **`RippleDrawable.java`**：新增 `Flags.rippleDrawableHwAccelMask()` 开关路径，用 `Picture` 录制替代软件 `mMaskBuffer`，并精简 `RippleBackground` 构造函数签名。→ Web 端只需在源码注释里标注 r2 分支，**无需**改动现有 WebGL/Canvas 涟漪视觉。
- **`EdgeEffect.java`**：新增 `noMoreResync()` 时钟路径（`getAnimationTimeNanosOrNowOutsideOfAnimations()`），移除未使用的 `MAX_GLOW_SCALE = 2.f`。→ Web 端 `rAF` 本身单调时钟，**无需**改算法，但可清理任何从旧代码抄来的 dead constant 注释。
- **`RippleAnimationSession.java`**：将 `AnimationUtils.currentAnimationTimeMillis()` 换为 `SystemClock.uptimeMillis()`。
- **`DisplayMetrics.java`**：仅 `@hide → @Hide` 注解变更，零行为变化。
- **`RippleShader.java` 与 `StretchEffect.cpp`**：`r1` 与 `r2` **逐字节一致**。

另外，建议后续若要做系统级物理动效研究，可按 `04-aosp17-deep-backup/systemui-libs-a17/_tree.json` 的目录树优先关注 `mechanics`（物理弹簧）、`animationlib` 与 `surfaceeffects`。

---

## 七、推荐执行顺序与验收闸门

建议按 **3 个独立小 PR / 轮次** 推进，每轮只做一类事，保持「先答后改、零漂移」纪律：

1. **第 1 轮（清债轮）**：`WavyCircular` 接 `materialShapes.ts` + `SplitButton`/`MaterialButtonGroup` 接 `AospRippleSurface` + `edgeStretch.ts` 注释同步 + 撤 4 处假 `◇` + 更新 `求索失联清单.md`（若回灌考证仓）。
2. **第 2 轮（组件轮）**：先做 `FAB Menu`（`M3FabMenu.tsx`），再按 `DockedToolbar.md` 补齐工具栏行为测试与 `Menu/SegmentedListItem`。
3. **第 3 轮（对齐轮）**：用 `carousel/` 与 D 类 Java/Kotlin 真值补齐 `Carousel`、`Tabs`、`TimePicker`、`TextField` 的取证注释；同步 `color-notes` 的 standard/vibrant 章节；写明 `FloatingNavigationBar.kt` 为 `androidx-main` 观察项。

每轮合并前固定执行以下闸门（全部全绿才收工）：

```bash
# 1. Drop-in 模块完整性与类型严格检查
node drop-in/verify.mjs
npx tsc --noEmit --strict

# 2. 浏览器真视口夹具验收（零 pageerror、零外链、弹簧可打断）
node docs/fixtures/verify-toolbar.mjs

# 3. 纪律与归档双校验（零 @material/web、零假版本、全 sha 逐位一致）
node docs/verify-discipline.mjs
sha256sum -c SHA256SUMS && node verify-bundle.mjs
```

---

## 八、本包与 `md3e-try` 的建议衔接方式

- 不要把本包 12 MB 二进制直接混入 Pages 静态展示壳（Pages 保持轻量展示）；
- 若要入库到 `md3e-try` 仓，建议只把 **本指南 + 需要的精简文本真源 + SHA256 凭据** 放进 `docs/reference/`，大型 `.aar`/`.jar` 放在独立的离线归档盘或 GitHub Release 资产里；
- 在每个新移植的 `drop-in/components/*.tsx` 文件头注中固定写出三项：**① 对应本包路径 ② 锁定 SHA / Maven 版本 ③ 两套官方口径若有 TODO 或版本差异，默认取哪个、为何取它**。
