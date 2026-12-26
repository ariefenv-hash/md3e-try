# UI 排版与组件语义使用纪律 · 官方口径改写版

> ⛔ 开工入口：[必读索引](必读索引.md) · 改动 UI 排版 / 控件选型前按索引分派表读本稿 §3、§9、§5。
> 对用户原稿《UI 排版与组件语义使用纪律》的考证、取舍与**大幅改写**。
> 重点按用户追加要求核了 **Google 官方 / Android APK 侧**（Android 设置设计指南、M3 设置、AndroidX Preference、AOSP Settings APK 源码、窗口大小类与规范布局），并参考其他设置类应用（Samsung One UI）经验。
> **不整合进现有仓库文件**：本稿是独立的第二层约束建议稿，与 `DISCIPLINE.md` / `verify-*.mjs` / `FUSION-PLAN.md §5-6` 互补，按现有纪律「每阶段只新增断言、不删既有断言」「契约唯一」的口径另行裁决后再落库。

---

## 0. 结论速览

| 判定 | 原稿条目 | 处理 |
| :--- | :--- | :--- |
| **值得摘抄（原样或微调）** | 三层职责分离思路；零溢出/零碰撞/比例守恒/min-width:0/safe-area；单层标题与反文案复读；机器可查 vs 人工语义边界；四条实现红线；人工 10 秒三问 | 保留，接上 A 层官方依据与现有闸门编号 |
| **值得改（大改）** | 设置层「右上角抽屉」；顶栏「⋯/溢出」优先；断点数值口径；44×44px 热区；「1 主 CTA + 2 次级」；CTA/百科口径；Segmented Button 作为离散档首选；Slider/Switch/Tab 的准入理由 | 按 Android 设置设计指南与 M3 Expressive 最新口径逐条改写，见 §2–§3 |
| **已覆盖，只交叉引用** | 禁原生 `range`、禁字符冒充图标、禁越权重写、加载形变只用于真加载、静态扫描边界、43 文件锁 | 指向 `docs/组件应用汇总注意事项.md`、`形状库与加载器滥用禁令.md`、`docs/FUSION-PLAN.md §6`，不重复立规 |
| **本仓特有豁免** | 首屏克制 / 禁百科铺屏 / 组件说明至多一项 | 实验室、试吃台、组件演示区、调试条属「组件演示区」语义，须显式豁免，见 §6 |

**一句话**：原稿的「排版层」判断大多成立，但「组件语义层」是 Web/通用设计视角；换成 APK 视角后，权威口径是「**顶层概览 + 分组子屏 + 实体/主设置 + 搜索面包屑**」，而不是「右上角设置抽屉 + 溢出菜单 + Segmented Button」。

---

## 1. 考证来源（A/B/C/D 分层，重点 APK）

### A 层 · Google / Android 官方（本稿主要依据）

1. **《Android 设置设计指南》**（developer.android.com/design/ui/android/guides/settings，最后更新 2026-10-11）：面向「Android 平台设置、GMS 核心设置、为 Android 应用设计设置的开发者」。核心条款见 §2 摘录。
2. **M3《设置》**（m3.material.io 设置章节）：默认值、展示位置、概览、Containment、列表子屏幕、单个开关、设置与过滤器。
3. **AndroidX Preference**（Jetpack，`androidx.preference:preference`）：`PreferenceFragmentCompat`、`PreferenceScreen`、`PreferenceCategory`、`SwitchPreferenceCompat`(→`TwoStatePreference`)、`CheckBoxPreference`、`SeekBarPreference`、`MultiSelectListPreference`、`ListPreference` / `DropDownPreference`、`SummaryProvider`、`isPreferenceVisible`、`app:fragment` 拆屏；官方文档《整理设置》《偏好设置组件和属性》《自定义您的设置》。
4. **AOSP Settings APK 源码**（`aosp-mirror/platform_packages_apps_Settings`，本轮实际拉取 7 个文件核过）：`SettingsHomepageActivity.java`、`TopLevelSettings.java`、`res/xml/top_level_settings.xml`、`DashboardFragment.java`、`DashboardFragmentRegistry.java`、`BasePreferenceController.java`、`ActivityEmbeddingUtils.java`；配套《信息架构》文档列出 `CategoryKey` / `DashboardFragmentRegistry` / `DashboardFragment` / `BasePreferenceController`。
5. **M3 窗口大小类与规范布局**：compact 0–599dp / medium 600–839dp / expanded 840+ / large 1200–1599 / extra-large 1600+；辅助窗格 `layout` → `layout-w600dp`（均分）→ `layout-w840dp`（主 70% / 辅 30%）；list-detail compact 1 窗格、medium 1（推荐）或 2、expanded 2；activity embedding 用断点下限（示例 600dp）。
6. **M3 Navigation bar**：3–5 个目的地；compact(<600dp) 竖向 items、medium(600–839dp) 横向 items、expanded 改用 navigation rail；不得 >5、不得去标签、不得滚动或改位置；>5 用 tabs 或 modal expanded rail。
7. **M3 布局与导航模式 / FAB**：FAB 一次仅一项最重要操作；不需立即/频繁执行的动作进溢出菜单；避免不同尺寸复用同一底部导航栏。
8. **M3 Top app bar**：navigation icon(可选) + title + action items(可选) + overflow menu(可选)；Android 标题左对齐；官方示例为 2 个 action icons + overflow。
9. **触摸目标尺寸 / Compose API 默认值**：`48×48dp` 下限，四周 ≥8dp 分隔；`Checkbox`/`Switch`/`Slider` 等 Material 组件在可交互时自动补齐内边距；MDC Web 亦为 48×48px。
10. **M3 Segmented buttons（M3 Expressive 更新）**：**已不再推荐**，改用 connected button group；旧规范为 2–5 项、单选/多选两变体；>5 或复杂选择用 chips。

### B/C 层 · 其他设置类应用与行业旁证

- **Samsung One UI 7**：设置搜索支持自然语言/语义理解与主题快捷方式；官方说明「大量圆角与圆形元素、创新模糊效果清晰展现信息层级」——与本项目玻璃层方向一致，属厂商经验（C 层）。
- **vivo HIG 滑动条 / Windows Sliders**：滑块用于连续或分档、快速调整优先于精确输入、音量/亮度/字号/进度；二值用开关、固定档位考虑间续滑块、≥4 值才用滑块；不得作进度指示器（C 层，与 M3 同构）。
- **LineageOS/android_packages_apps_Settings**、AOSP `SettingsIntelligence`（搜索索引）——APK 侧的现成对照实现，未作为规范依据。

> 用户附带的 49 个链接在本侧解析服务均报「请求失败」，按既有口径属解析/出口问题，不作为站点状态；本稿结论来自上述官方页面与源码镜像，不依赖那些 URL 可达。

---

## 2. 官方条款摘录（改稿的直接依据）

**《Android 设置设计指南》**
- 设计原则：**提供良好的概览**——用户应能浏览设置屏幕并理解各项设置及其对应的值；设置及当前值显示在顶层屏幕。
- **使用清晰的标题和状态**：标题简洁且意义明确，避免「常规设置」这类模糊标题；标题下显示状态/具体详细信息而不只是描述标题；最重要内容放最前、用中性词、不含人称（例外用第二人称）；**应避免**宽泛术语（设置/更改/编辑/修改/管理/使用/选中/选择）、**重复子版块或子屏幕标题中的字词**、技术术语。
- 页面类型：设置列表 / 列表视图 / 实体屏幕 / **主设置**（可开关整个功能时用屏幕顶部开关，停用时停用所有相关设置；需长说明或从多屏链接时用独立屏幕，避免同一项在多处出现多个开关）/ **单选按钮选择屏幕**（对话框或独立屏幕；**单选按钮不应与滑块、菜单或开关一起使用**；不得在设置列表中使用单选按钮）。
- 组件·标题：Android 8.0 起工具栏显示搜索、帮助及相关操作；**不建议使用溢出菜单**，因为用户可能无法发现隐藏操作；无屏幕特定操作显示搜索+帮助；一项操作显示在搜索前；多项操作把主要操作放搜索前、高级操作放溢出；全为高级/小众操作时才考虑全入溢出。实体标头最多 2 项操作。菜单链接**标题强制性设置**，还应显示突出状态的辅助文本。
- **分组和分隔线**：同类设置可分组；用分隔线把多项设置归类为一个群组（不是分隔每一项）；**用了群组标题就必须加分隔线**。
- **切换**：可「图标+标题+辅助文本」「标题+辅助文本」「仅标题」；标题左侧可带图标。**列表项加开关**时左侧作链接、右侧作标准开关。滑块图标可选。
- **渐进式披露（高级）**：应隐藏不经常使用的设置；**仅当至少隐藏 3 个项目时才可使用「高级」设置**；辅助文本显示隐藏设置标题、只一行、其余截断省略号。
- **下拉菜单**：可用，但理想应改为对话框或单选按钮选择屏幕。**复选框**：尽可能用开关而不用复选框，仅用于负面操作或避免屏幕中过多开关。**链接**：建议不要在设置中使用。
- **搜索结果**：显示设置标题、辅助文本、面包屑导航位置。**用户培训**：动画与页脚文本。**表单**：一个字段用普通对话框，多字段用全屏对话框。

**M3《设置》**
- 默认设置应代表多数用户、中立低风险、省电省流量、仅在重要时中断。
- **确定展示位置**：排除最好由设备设置确定或由服务处理的偏好（例如除非大幅自定义体验，**避免替换系统主题**）；考虑访问频率是否高到需要在功能就近处之外展示。
- **提供概览**：快速查看最重要的常用设置及其值；账号/应用信息/帮助/反馈等目的地尽量不放概览；设置很多时优先显示最重要的，**剩余全部分组放到单独屏幕**。
- **Containment**：分组为更小的相关组，用组间视觉/内在划归与标题，而不是逐项分隔。
- **列表子屏幕**：**设置超过 15 个就拆子屏**；复杂或层次较深加搜索；打开组的标签必须与子屏标题一致。
- **单个开关**：子屏同时显示控件与详细说明；辅助文本反映当前选择、简短且显示状态而非描述设置；需要更详细说明放第二个屏幕。

**AOSP Settings APK 实证**
- `res/xml/top_level_settings.xml`：约 20 个 `HomepagePreference`，每个 `android:fragment` 指向一个 `DashboardFragment`（网络/已连接设备/应用/通知/电池/存储/声音/显示/无障碍/安全/隐私/位置/账号/系统/关于本机…）；个别用 `settings:isPreferenceVisible="@bool/..."` 条件显隐。
- `SettingsHomepageActivity.java`：`ActivityEmbeddingUtils.isEmbeddingActivityEnabled` / `isTwoPaneResolution`、`initSearchToolbar` 两套（单栏 / 双栏各一）、`onConfigurationChanged` 切 `homepage_app_bar_regular_phone_view` ↔ `homepage_app_bar_two_pane_view`、`TopLevelSettings` 主 fragment、`DEFAULT_HIGHLIGHT_MENU_KEY`、`HOMEPAGE_LOADING_TIMEOUT_MS=300`。
- `ActivityEmbeddingUtils.java`：`MIN_REGULAR_HOMEPAGE_LAYOUT_WIDTH_DP = 380f`、`getMinCurrentScreenSplitWidthDp`（`config_activity_embed_split_min_cur_dp`）、`getMinSmallestScreenSplitWidthDp`（`config_activity_embed_split_min_sw_dp`）。
- `TopLevelSettings.java`：`getPreferenceScreenResId()` 经 `Flags.homepageRevamp()` 选 `top_level_settings[_v2].xml`；`getHelpResource()=0` 与禁用 actionbar 搜索图标，注释写明「本页使用全屏 search view」（与设置指南「显示搜索和帮助」存在版本/形态差异，如实登记）；`TopLevelHighlightMixin` 管双栏高亮。
- `DashboardFragmentRegistry.java`：`PARENT_TO_CATEGORY_KEY_MAP` / `CATEGORY_KEY_TO_PARENT_MAP`（`CategoryKey.CATEGORY_HOMEPAGE/NETWORK/CONNECT/DEVICE/APPS/BATTERY/DISPLAY/EMERGENCY…`）。
- `BasePreferenceController.java`：`@AvailabilityStatus` 六态 `AVAILABLE / AVAILABLE_UNSEARCHABLE / UNSUPPORTED_ON_DEVICE / DISABLED_FOR_USER / DISABLED_DEPENDENT_SETTING / CONDITIONALLY_UNAVAILABLE`，`getAvailabilityStatus()` 决定 `isAvailable()` / `isSupported()` / 搜索索引。

---

## 3. 改稿正文（按官方口径大幅改写）

### §1 信息架构：从「三层分装」改为「顶层概览 + 分组子屏 + 实体/主设置」

1. **顶层概览**（对齐 AOSP `TopLevelSettings` + M3「提供概览」）：只显示最重要、最常用的设置及**当前值**（用辅助文本/状态，而非只描述标题）；账号、应用信息、帮助与反馈等目的地尽量不进概览；设置很多时按 M3 把剩余分组到单独屏幕。对应 AOSP 的 `DashboardFragmentRegistry` 分类与 `HomepagePreference → android:fragment` 跳转。
2. **分组子屏**：`PreferenceCategory` / XML 分组；**用了组标题必须配分隔线**；**>15 项拆子屏**；打开组的标签与子屏标题必须一致；复杂层级配搜索，结果带面包屑。
3. **实体屏幕 / 主设置**：单项实体（应用、账号、设备、Wi‑Fi）的所有设置必须与实体相关；能整体启停的功能用**屏幕顶部主开关**，关闭即停用所有相关设置，禁止同一项在多处出现多个开关。
4. 低频偏好**收口到独立设置页或子屏**，不是「右上角设置抽屉」；大屏走 list-detail / activity embedding 双栏（M3 辅助窗格：medium 并排均分、expanded 70/30；AOSP 用 `isTwoPaneResolution` 与两套 app bar 切换）。
5. **渐进式披露有阈值**：仅在**至少隐藏 3 项**时才使用「高级」；隐藏项标题写进辅助文本、单行截断。设置项不因条件不满足而隐形无痕，应有 `isPreferenceVisible` / `AvailabilityStatus` 式的显隐理由（对应 `BasePreferenceController` 六态）。

> 与原稿 1.1「三层职责严格分离」的关系：思路保留，但**归属位置**按 APK 口径改：全局导航仍是 3–5 项顶层目的地（M3 nav bar/rail），局部操作归当前画布/卡片，工具与设置层从「抽屉」改为「独立设置页 + 分组子屏 + 搜索」。

### §2 断点、导航与顶栏（数值口径全部换成 M3/官方）

| 项 | 官方口径 | 处理 |
| :--- | :--- | :--- |
| 窗口类 | compact 0–599 / medium 600–839 / expanded 840+（dp） | 原稿 `<600 / 600–839 / ≥840` 命中，标注为 M3 WindowSizeClass |
| 主导航 | nav bar **3–5 目的地**；compact 竖向、medium 横向；expanded 用 rail；不得滚动、不得去标签、不得 >5 | 保留原稿「≤5 项」，补「固定不滚动」「不去标签」；>5 用 tabs 或 modal rail |
| 顶栏 | M3 top app bar：nav icon + title + action items + overflow(可选)；Android 标题左对齐；官方示例 2 action + overflow | 原稿「右 ≤2 + ⋯/设置」改为条件式，见下 |
| 溢出菜单 | **Android 设置指南不建议使用**（不易发现）；无特定操作显示搜索+帮助；1 项操作放搜索前；多项时主要放搜索前、仅高级放溢出 | 原稿把 `⋯` 当默认收纳箱，**改**：溢出是最后手段；AOSP 主页甚至用全屏 search view 替代 actionbar 搜索图标 |
| FAB | 一屏仅一项最重要操作；不立即/不频繁的动作进溢出（M3 通用布局） | 与「不建议使用溢出」冲突时按**场景分**：平台设置页从严，普通应用画布从 M3 |

手机顶栏 ≤3 个可见可交互控件可作**本仓 Compact 落地预算**（D 层），但不得据此把「搜索/帮助」这类官方推荐入口挤进溢出。

### §3 标题、文案与状态（大补官方口径）

- 一页一主标题（H1）、卡片标题只补上级没有的新信息、装饰性副标/引语全屏最多 1 处 —— **保留原稿**。
- 追加官方：标题简洁明确、避免「常规设置」等模糊标题与宽泛术语（设置/更改/编辑/修改/管理/使用/选中/选择）、**避免重复子版块/子屏标题字词**、中性词、不含人称、最重要内容放最前、不用技术术语。
- **状态写进辅助文本**，显示具体值而非复述标题；组标题必配分隔线；打开组的标签与子屏标题一致；搜索结果带面包屑。
- 组件说明至多设置页一项、拒绝罗列 tokens 名与出处 —— 沿用 `docs/组件应用汇总注意事项.md`，**实验室/试吃台豁免**（§6）。

### §4 首屏密度（把「CTA」口径换成「概览 + 渐进式披露」）

- 原稿「1 主 CTA + ≤2 次级入口」是营销页口径；**设置/工具类主屏按 M3 是列表概览**，没有单一 CTA。改为：概览优先展示最重要常用设置及当前值；次要目的地另开屏幕；长教程、公式速查、参数试算台、历史日志一律按需 Modal / Right Drawer / Bottom Sheet / 二级页；**「高级」至少隐藏 3 项才启用**。
- 内容层安静低对比、导航与弹窗层轻盈浮起；**全屏主菜单遮罩时背后 HUD 与工具栏 `inert`** —— 保留原稿（本地经验，D 层）。
- 默认值取「多数用户会选、中立低风险、省电省流量、仅在重要时中断」；**避免替换系统主题**（M3「确定展示位置」）——这条与本仓的 HCT 取色/主题切换要分清：实验室调参属演示，不冒充系统主题替换。

### §5 间距、热区与比例（保留骨架，改热区数值）

- 4px/8px 网格、Compact ≥16px / Expanded ≥24px 页面内边距、卡片内边距 ≥16px、零碰撞（`boundingBox` 交叉面积 0）、比例守恒（40–48px 高、`flex-shrink:0`）、安全区 `env(safe-area-inset-bottom)`、弹性子项 `min-width:0` + ellipsis —— **全部保留**（D 层 Web 落地口径）。
- **44×44px → 48×48dp/px**：Android 无障碍与 Compose 明确 48dp 下限、四周 ≥8dp 分隔；MDC Web touch target 亦 48×48px。原稿 44 是 iOS/WCAG 口径，按「重点 APK」改为 48，并注明 Web 侧按 CSS px 对齐。

### §6 组件语义准入（按 APK 口径重排红绿灯）

| 控件 | 官方口径（绿灯 / 红灯） | 对原稿的改动 |
| :--- | :--- | :--- |
| Slider (`AospExpressiveSlider` / `SeekBarPreference`) | 连续量、即时反馈：音量/亮度/进度/字号/强度；图标可选；二值用开关、固定档位考虑间续滑块、≥4 值才用滑块；不得作进度指示器 | 保留「高频连续即时」，**去掉「离散档改用 Segmented Button」**；离散/低频按官方走对话框或单选按钮选择屏幕，或移入子屏 |
| Switch (`SwitchPreferenceCompat` / `TwoStatePreference`) | 标题强制性设置；可带图标/辅助文本显示状态；**主设置**用顶部开关控制整个功能；尽可能用开关不用复选框 | 保留「必须带可见标签」，补「辅助文本显示状态」「主设置」；`×/✓` 表达主题仍禁（已有红线） |
| Segmented / Chip / 单选 | **M3 Expressive 已不再推荐 segmented button**（改 connected button group）；旧规范 2–5 项；Android 设置侧推荐**单选按钮选择屏幕 / 对话框**，且「单选按钮不应与滑块、菜单或开关一起使用」；下拉菜单理想改为对话框或单选屏幕；>5 用 chips/Bottom Sheet | **大改**：原稿把 Segmented Button 当首选替代，按最新 M3E + 平台设置指南降级；2–4 项经验值标 C 层 |
| IconButton | 工具栏显示搜索、帮助及相关操作；纯图标必须有 `aria-label`；无公认图标要带短文字 | 保留，补「搜索/帮助」为官方推荐组合 |
| FAB | 一屏仅一项最重要操作，避免多个争抢；避开底部系统栏 | 保留，热区改 48 |
| Card | 同构数据集合、每卡最多 1 主动作、拒绝套娃边框 | 保留（D 层本地口径） |
| Tab / Pill Bar | M3：tabs 是**辅助导航层**，对同层级内容分组；nav items 不得滚动；>5 目的地改用 tabs 或 modal rail | 原稿「2–4 个并列子视图」保留，补「不与全局导航混用」 |
| LoadingIndicator | 真实异步/初始化/层间过渡/组件演示区 | 交叉引用 `形状库与加载器滥用禁令.md`，不重复 |
| Checkbox / 链接 | 尽可能用开关；链接建议不在设置中使用 | 新增（官方） |

### §7 实现红线（4 条 → 6 条）

1. 禁止原生默认退化：全站禁 `input[type="range"]` 默认圆点，一律既定移植控件 —— **已有**。
2. 禁止字符冒充图标：`[✓✔✗✘×✕✖]` 不得当 Switch 小球/勾选框/关闭或主题图标，用统一矢量 SVG —— **已有**（`docs/组件应用汇总注意事项.md` 几何真值表：官方 Material Symbols 960 域矢量、16dp 图标盒）。
3. 禁止盲盒控件：Switch 必带可见标签（官方 `app:title` 强制性）、纯图标按钮必有语义图标与 `aria-label` —— 保留并接官方依据。
4. 禁止越权重写：业务 CSS 不得覆写核心控件 thumb/track/gap/spring/尺寸真值；缺口回源组件层 —— **已有**（`FUSION-PLAN.md §5`、43 文件哈希锁、几何 delta 0px）。
5. **新增**：禁止在设置列表里混用单选按钮与滑块/菜单/开关；禁止用「下拉菜单」承载本该用对话框或单选屏幕的选择（官方理想口径）。
6. **新增**：禁止把溢出菜单当默认收纳箱；仅在多项操作且确属高级/小众时才用。

### §8 场景映射（原稿 2.3 按官方重写）

- 工具/经营类：顶层概览（列表 + 状态辅助文本）+ nav bar/rail；>15 项拆子屏、配搜索与面包屑；低频进独立设置页/「高级」（≥3 项）。
- 关卡制/街机：沉浸式标题幕（背后 HUD `inert`）；局内仅关卡名 + 核心状态 + 暂停/菜单；鼠触切换、重开、音量、说明、成就进「暂停/菜单」——**保留原稿**。
- 系统深度策略/肉鸽：精简 Hub（4–5 项）+ 主/次出航 CTA + 极简战绩；教程/公式/试算台/图鉴进二级——**保留原稿**，并接 M3「设置不是 dumping ground」。

### §9 机器可查 vs 人工语义（与现有闸门映射）

| 原稿硬指标 | 现有落点 | 建议 |
| :--- | :--- | :--- |
| `scrollWidth <= clientWidth+1` | `verify-fusion-scenarios.cjs` 已有 `overflowX <= 2`，S4 视口矩阵 768×1024 / 320×568 / 673×841 | 收紧为 `+1`，保持 14 次审计 |
| 导航零截断 `itemRect.right <= navRect.right+1` | 无 | **新增**到场景审计（对 `nav [aria-label=主导航]` 逐项） |
| 同层零碰撞 / 异常按钮比例 `height > width*1.8` | 无 | **新增**到场景审计（顶栏/工具组 boundingBox 交叉面积 0） |
| 底栏/FAB 零遮挡、48×48 热区、min-width:0 | 无 | **新增**热区与 `min-width:0` 静态检查；安全区走人工 |
| 顶栏预算 `<600px ≤3`、单层标题（顶部 35% 去重） | 无 | **新增**到 S2 移动场景，标题去重按归一化文本 |
| 裸 `range` / 字符红线 | `verify-p4-sites.cjs`（`!/type="range"|<select/`）、`verify-glass.mjs`（零 `@/`、零渐变）、`docs/组件应用汇总注意事项.md` | 已有，不重复；把 `48dp` 热区并入 p4 |
| 几何 delta 0px / PNG 头 = CSS×DPR / cap=3 / LRU 64 | `verify-glass.mjs`、`verify-glass-step3.cjs`、`verify-fusion.mjs` | 已有，不动 |

**人工 10 秒三问**（频次匹配 / 一秒可懂 / 眯眼焦点）与现有 `docs/组件应用汇总注意事项.md`「静态扫描只能定位引用，语义是否匹配必须逐组件人工判定」完全一致 —— 保留为闸门边界说明，不写成断言。

**新开项目直贴版指令**按 §1–§7 重写即可，原稿第 4 节四条中「Segmented Button」「⋯/设置」「44×44」三处必须替换。

---

## 4. 本仓现状对照（为什么这样改）

| 现状 | 观察 |
| :--- | :--- |
| `scripts/glass-pages/entry.tsx` 附页 | sticky 顶栏三区（wordmark / `hidden md:flex` 单行 5 条导航 / 1 个深色按钮），`min-w-0 overflow-x-auto`；与 M3「nav 固定不滚动」有张力，但它是**单行 5 项**且带隐藏滚动条，属可接受的桌面形态；Compact 下导航隐藏，未做底部 Nav Bar（附页是文档页，可豁免） |
| `scripts/dessert-tasting/entry.tsx` 调试条 | `data-tasting-bar` flexWrap wrap、三态按钮 + 明暗 + 口味/壁纸 listbox + 3 个 `AospExpressiveSliderGlass`；按原稿「首屏克制/禁百科铺屏」会被误判为滥用，但它是**刻意陈列组件的试吃/调试台**，必须豁免（§6） |
| `scripts/verify-fusion-scenarios.cjs` | 已有 `overflowX`、5 组场景 / 14 审计 / 14 压测、390×844 DPR=3 触控、糖浆护栏、静止 p50；缺导航截断/碰撞/热区/标题去重 |
| `scripts/verify-p4-sites.cjs` | 已有零原生 range/select、组件化滑块、零伪高光、19 张截图矩阵、三站同源；缺 48 热区与 `min-width:0` |
| `docs/FUSION-PLAN.md §6` | 八项制度已含「机器可查红线」「证据分层」「留口登记」，本稿的 §9 映射可直接挂到其第 4 项「闸门矩阵」作为**新增断言清单**，不删既有 |
| `docs/GLASS-LAB.md §20` | 已按「代码级跨端考证、D 层诚实标注」建立先例；本稿的 APK 源码符号清单沿用同一 A/B/C/D 分层 |

---

## 5. 本仓豁免项（重要）

实验田本身是**组件演示/光学实验**性质，以下不适用「首屏克制、禁百科铺屏、组件说明至多一项、低频滑块移入设置」：
`scripts/dessert-tasting/`（试吃台与 3 个调参滑块）、`scripts/glass-pages/` 附页、`scripts/unified-lab/` 的组件画廊与光学折射台、`drop-in/glass/` 的 26 个 XGlass 展示位。
豁免**仅限演示语义**：零溢出、零碰撞、48 热区、零原生 range、零字符冒充图标、零伪高光、零渐变、几何 delta 0px 等硬红线照旧生效。

---

## 6. 留口（诚实登记）

- M3 通用布局「不立即/不频繁的动作进溢出」与《Android 设置设计指南》「不建议使用溢出菜单」存在口径差异；本稿按**平台设置页从严、普通应用画布从 M3** 处理，未作统一裁决。
- AOSP `TopLevelSettings.getHelpResource()=0`（用全屏 search view 替代 actionbar 搜索/帮助图标）与设置指南「显示搜索和帮助」是版本/形态差异，源码实证与指南并列登记，不强行调和。
- `48×48dp` 为 Android/Compose 与 MDC Web 口径；本仓 Web 产物按 CSS px 对齐，DPR=3 下不换算为物理像素。
- M3 Segmented button「已不再推荐」来自 M3 Expressive 更新页；`md3.io` 记为 material 3.17 起弃用，具体版本依赖未逐仓核验。
- 用户附带的 49 条链接本侧解析失败；厂商经验（One UI 7、vivo HIG、Windows Sliders）标 C 层，仅作与 M3 同构的旁证，不作硬红线。
