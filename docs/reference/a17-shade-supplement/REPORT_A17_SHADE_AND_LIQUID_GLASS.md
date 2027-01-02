# Android 17 `ShadeColors` 补齐考证与 Apple Liquid Glass 边缘映色 / 动态高光专题报告

> **快照时间**：2027-01-02（UTC）  
> **对齐远端基线（`ariefenv-hash/md3e-try`）**：  
> - `main`：`5f7d9f1732e0775fd9096a03910988a6412321d9`（tag `drop-in-v1.0.0`，第 67 轮收工）  
> - `glass-lab`：`72b2aa59d32e3b4d8414dd9bfb02c518ed2361eb`（**新提交：§73 清透默认值校准 + 发布会高级效果重读分析**）  
> - `gh-pages`：`97f83e210f03bf1be38d27244b1aca2528fc01e1`（已同步 §73）  
> **证据分层**：`A` 官方原文/逐字节核验；`B` 私有框架类名/符号公开逆向确认；`C` 第三方逆向工程数值（非官方常量）；`D` 待核验/未命中路径留口。

---

## 一、远端最新提交核对与时间差说明

| 分支 / Tag | 完整提交 | 提交时间 (UTC) | 说明 |
|---|---|---|---|
| `main` / `drop-in-v1.0.0` | `5f7d9f1732e0775fd9096a03910988a6412321d9` | 2027-01-02 00:40:37 | R67 防线升级（`_env.mjs`、24×9=216 对比度矩阵、零外网 CI workflow、RELEASE-ASSETS 登记、第 ㉒ 项自检） |
| `glass-lab` | `72b2aa59d32e3b4d8414dd9bfb02c518ed2361eb` | 2027-01-02 00:44:59 | **相对此前审计 `f7065e8` 新增**：§73 默认值校准（底色 `0.16→0.08` / `0.08→0.04`、接触影 `10px→6px`、`dropCapFor` `1.85R→1.40R`）及发布会画面重读 |
| `gh-pages` | `97f83e210f03bf1be38d27244b1aca2528fc01e1` | 2027-01-02 00:45:19 | 已与 `glass-lab 72b2aa59` 同步发布（不再停在 `98490c14`） |

**重要核对备注**：
- 本次 §73 仅修改了透光度、接触影和 `dropCapFor` 限幅（`controlBridge.tsx`、`glassControlStyles.ts` 及 10 份验收脚本），**未触碰** `supercircle.ts`、`containerField.ts`、`liquidGlassKernel.ts`、`GlassFieldScope.tsx` 与 `unionPulse.ts`。
- 因此上一轮针对 `glass-lab` 融合链路查出的三大根因（`bakePairDisplacementMap` 缓存键失效 + 双 PNG 编码丢弃 `maskUrl` + `getComputedStyle` 同步重算；`fusedOutlinePath` 一维/正圆假设与 `mergedSdfWithRaw` 双真源错位；`NECK_ONSET=0.34` 阶跃与固定 340ms 分离轴）在 **`72b2aa59` 上仍然成立**，可直接沿用。
- **双包完整 SHA256 回填**（供补齐 `main` 的 `docs/reference/m3e-official/RELEASE-ASSETS.md` §4.9 不完整前缀）：
  - `md3e-google-recovery-master.zip`：`60ed135deb9bec5610bc64d16bc8db7ce19e1d28011d1f5732f0456f80c76175`
  - `md3e-full-unpacked-sources.zip`：`1aef9785521807d3c617261106760c709d7945cf54bc1355d3d4dd2e00c4590e`

---

## 二、Android 17 `ShadeColors.kt` + `BlurUtils.kt` + 资源真值考证（A 层）

所有原文均已按原字节打包在本压缩包 `sources/a17_r1/` 与 `sources/a17_r2/` 中，统一 diff 见 `diffs/`。

### 2.1 `ShadeColors.kt` 双版本逐字节交叉验证

路径：`packages/SystemUI/src/com/android/systemui/shade/ui/ShadeColors.kt`

- `android-17.0.0_r1` **逐字节等于** `LineageOS/android_frameworks_base` `lineage-24.0`（3,845 B，`b75ddf9a37ea5734bbd816015765cf79d0e65f40e68725da38f8ce5a2e82ec0e`）。
- `android-17.0.0_r2` **逐字节等于** `LineageOS/android_frameworks_base` `lineage-24.2`（2,568 B，`7a077ace55f1d1eff24d7222bbe68226446bc5c4209f49ecb30f60cf14cb5f7a`）。
- `r2` 将 `shadePanelStandard`/`shadePanelFallback` 重构至 `com.android.systemui.common.shared.colors.BlurPanelColors.panelColor(context, Boolean)`，并将 `classicShadeNotificationScrimBg` 移除；`shadePanel()` 的 `withScrim` 分支与 `shadePanelScrimBehind()` 结构保持不变。

### 2.2 `shade_panel_*` 色彩资源 r1 → r2 实质变更

| 资源文件 | `android-17.0.0_r1` | `android-17.0.0_r2` |
|---|---|---|
| `core/res/res/color/shade_panel_fg_color.xml`（浅） | `system_accent1_100`, `alpha=0.32` | `system_accent1_100`, **`alpha=0.56`** |
| `core/res/res/color-night/shade_panel_fg_color.xml`（深） | `system_accent1_800`, `alpha=0.32` | `system_accent1_800`, `alpha=0.32` |
| `core/res/res/color/shade_panel_bg_color.xml`（浅） | `system_neutral1_500`, `lStar=98`, `alpha=0.32` | `system_neutral1_500`, `lStar=98`, **`alpha=0.56`** |
| `core/res/res/color-night/shade_panel_bg_color.xml`（深） | `system_neutral1_500`, `lStar=4`, `alpha=0.32` | `system_neutral1_500`, `lStar=4`, `alpha=0.32` |
| `core/res/res/color/shade_panel_scrim_color.xml` | `#404040`, **`alpha=0.40`** | **`@android:color/black`, `alpha=0.32`** |
| `packages/SystemUI/res/values/colors.xml` `shade_panel_fallback` | `system_accent2_200` | 同左 |
| `packages/SystemUI/res/values-night/colors.xml` `shade_panel_fallback` | `system_accent2_800` | 同左 |

### 2.3 `BlurUtils.kt` 与 `dimens.xml` 模糊半径 r1 → r2 重大统一

- `BlurUtils.kt`（r1: 11,969 B, `2dad6fd5...`；r2: 12,886 B, `fbe0955b...`）**0 处包含 `saturat*`**；r2 新增 `applyBlurThrottling(viewRootImpl, throttled)`（30fps 节流），并为 `blurRadiusOfRatio` 等方法标注 `@Deprecated("Will be removed once DepthControllerCleanup flag is launched.")`。
- **`packages/SystemUI/res/values/dimens.xml` 的 r1 → r2 变更（关键发现）**：

| dimen 名称 | `android-17.0.0_r1` | `android-17.0.0_r2` |
|---|---|---|
| `min_window_blur_radius` | `1px` | `1px` |
| `max_window_blur_radius` | `23px` | `23px` |
| `max_shade_content_blur_radius` | `@dimen/max_window_blur_radius` (`23px`) | `@dimen/max_window_blur_radius` (`23px`) |
| `max_shade_window_blur_radius` | `34dp` | `34dp` |
| `global_actions_blur_radius` | `34dp` | `34dp` |
| `bottomsheet_blur_radius` | `30dp` | **`34dp`** |
| `volume_dialog_background_surface_blur_radius` | `23dp` | **`34dp`** |
| `keyguard_shortcuts_blur_radius` | `15dp` | **`34dp`** |
| `fingerprint_icon_blur_radius` | `15dp` | **`34dp`** |
| `notification_background_blur_radius` | `25dp` | **`34dp`** |

> `r2` 将几乎所有 SystemUI 组件级模糊半径统一抬齐至 **`34dp`**。

### 2.4 对 `ppBlurUnderlay.on` 的最终裁决

1. **`blurSupported=true` 分支不含 blur 半径、强度或 saturation**：仅做 `ColorUtils.compositeColors(fg, bg)` 与可选 `shade_panel_scrim` 合成。
2. **`blur(20px)`**：无 A17 直接 `20px` 常量，最接近的真值为 `max_window_blur_radius = 23px`（内容层）或 `max_shade_window_blur_radius = 34dp`（窗口层），确认为 Web 性能妥协值。
3. **`saturate(1.8)`**：在 `ShadeColors.kt` 与 `BlurUtils.kt`（r1/r2）中**均无依据**，确属自造强化层。

### 2.5 本包仍未命中的 D 层留口（不强凑）
- `BlurPanelColors.kt`（`android-17.0.0_r2` 新抽取文件）：在两个候选路径下未直接命中。
- `DwellRippleShader.kt`：在 `android-17.0.0_r1` 四个候选路径及 `LineageOS` `lineage-23.2`/`24.0` 的 `systemui/surfaceeffects` 下均返回 404。

---

## 三、规则纠偏：「禁止不必要的高光」≠「禁止一切高光」

此前审计总结中写到“不要再往 DOM 上加常驻高光层”，表述容易被误解为“一刀切禁止所有高光”。按实际设计目标纠正为：

| 类别 | 定义 | 裁决 |
|---|---|---|
| **不必要的高光（应禁止）** | 与曲面法线、光源方向、交互状态均无物理耦合的静态白框、重复叠层假高光（例如已导致月牙/双环伪影的多层白描边） | **禁止** |
| **物理/交互有依据的高光（值得吸收）** | 1. **随设备陀螺仪 / 重力矢量移动的高光**（Apple WWDC25 Session 219 *Meet Liquid Glass* 明确展示：tilt/motion 实时改变 specular highlight 角度）；<br>2. **随背景色调制的边缘高光**（vibrant rim，非死白贴片）；<br>3. **仅在按压/融合瞬态出现的限时脉冲高光**（与 `pressOnly` 及 #27 稳定态证据同向） | **允许且建议按低开销方式吸收** |

### Web 端「陀螺仪驱动高光」规范建议

1. **数据源分层（单一 `lightDir: {x, y}` 归一化矢量输入）**：
   - 移动端陀螺仪优先：`DeviceOrientationEvent`（`gamma / 90`, `beta / 180`，低通滤波 EMA 平滑防抖；iOS 13+ 必须在用户手势内调用 `requestPermission()`，未授权时静默回退）。
   - 桌面端兜底：指针轻度倾斜视差（相对于容器中心的归一化偏移 × 小系数，或保持默认左上 `-45°` 柔和光向）。
   - 无障碍红线：`prefers-reduced-motion: reduce` 时锁定静态柔角或关闭高光位移。
2. **渲染与性能约束**：
   - **绝不每帧重烘焙 SVG 位移图**。`lightDir` 只驱动极轻量的单一高光方向（例如 WebGL2 uniform `uLightDir`，或在 SVG/CSS 路线里只更新单一 `mask`/角向渐变旋转 `angle`），做到零 CPU 像素重绘、零布局重排。
   - **避免“白框叠白框”**：若启用方向高光层，必须与静态 `border` 合并职责或仅保留极细的 `dot(normal, lightDir)` 衰减弧，防止 §48/§61 的同心双环与月牙伪影复发。

---

## 四、深度考证：苹果「非色散地将周边颜色映到边缘」的四大机制

常规 **色散（Chromatic Dispersion）** 是“同一束白光在 R/G/B 波长上折射率不同 → 拆出红蓝彩虹边”。用户观察到的“把折射区域周边的颜色映射/包裹到边缘，但不是普通色散”，在光学与 Apple Liquid Glass 渲染管线里对应**四类完全不同但常同时出现的机制**：

| # | 机制名称 | 光学 / 着色器原理 | Apple 体系对应信号 | 可信度 | 是否拆 R/G/B 彩虹边 |
|---|---|---|---|---|---|
| **1** | **内缘色渗 / 环境色溢（Color Bleed）** | 沿 SDF 边界法线方向对背景做**带模糊的二次偏移采样**，再经色彩矩阵（饱和度/YCC）控制混合权重，把旁边真实物体的色相“渗”进玻璃内缘 | `CABackdropLayer` `bleedAmount` / `marginWidth`；第三方逆向 `inputBleedAmount` / `BleedBlurRadius` / `BleedColorMatrix` | WWDC25 定性 `[A]` + 私有思路 `[B]` + 数值 `[C]` | **否**（整色温/色相平移渗入） |
| **2** | **背景调制高光（Vibrant Rim / Color-Mapped Specular）** | 不是在玻璃上画一条纯白高光，而是**先采样高光位置处的背景像素，经 4×5 色彩矩阵（YCC vibrancy）调制，再与方向性 key/fill 高光 `source-over` 合成**，高光本身自动带上周边色 | Core Animation 私有滤镜 **`vibrantColorMatrix`** + **`CASDFGlassHighlightEffect`**（配 `CASDFLayer` / `CASDFElementLayer` / `SDFPortalLayer`） | 私有符号公开解构 `[B]` + 矩阵配方 `[C]` | **否**（高光直接继承背景色相） |
| **3** | **全内反射与厚倒角折射回卷（Total Internal Reflection, TIR & Edge Wrapping）** | 光线从高折射率玻璃（$n_1 \approx 1.5$）射向空气（$n_2 \approx 1.0$），在曲率陡峭的倒角处若入射角大于临界角 $\theta_c = \arcsin(1/1.5) \approx 41.8^\circ$，Snell 方程 `refract()` 根号项为负，光线不再透出而是**全内反射**——连同陡角折射拉回，把**邻近边界甚至对侧边缘**的像素整片“包裹”到当前边环上 | WWDC25 *Meet Liquid Glass* “lensing / light bending / edge wrapping”；物理光学标准方程 `[A]` | 物理定律 `[A]` + 官方术语 `[A]` | **否**（纯几何光路折返，无需色散） |
| **4** | **内反射细线、焦散聚光与 Beer-Lambert 边厚吸收** | 曲壁内侧产生极细内反射线（`lens.inner`）；亮色背景经边环折射汇聚形成局部高亮带（caustics）；光线在边沿厚玻璃中路径更长，按 `exp(-absorption * pathLength)` 轻微加深色相 | 逆向 `lens.inner` / 物理光学 Beer's Law & Caustics | 物理光学 `[A]` + 逆向 `[C]` | **否**（亮度与吸收密度变化） |

### 对照结论：为什么视觉上“非常像映色，但不是色散”？
- **普通色散**：边缘会出现**固定的红/橙—青/蓝光谱条纹**，即使旁边是纯白文字也可能出现彩边。
- **Color Bleed + Vibrant Rim + TIR 回卷**：边缘颜色**严格等于相邻/背景内容的真实主色相**（例如蓝轨道旁出现浅蓝内缘、绿开关旁出现细绿反光带），**不会无中生有地裂出彩虹边**——这与 `glass-lab §73` 附带的 65 张截图定量分析（蓝轨道 `206°` → 白竖柄内缘 `209~211°`）高度吻合。

### 在 Web 端的实现边界与推荐层级
1. **SVG 单通道 `backdrop-filter: url(#...)`（当前 `glass-lab` 兼容活 DOM 的路线）**：
   - 无法原生完成独立二次模糊 `bleed` 采样与真正 3D TIR 多跳反射；
   - **最稳妥的近似**：保留单次折射位移 + 单层 `vibrant` 低幅边缘调制（或 `feColorMatrix` 轻饱和度/亮度响应），并叠加**陀螺仪/倾角驱动的单一方向性 `specular` 弧**，在过渡/按压窗口可略增强、稳定态保持克制。
2. **WebGL2 / WebGPU 单 Pass SDF Shader（独立背景/Canvas/游戏/静态快照场景）**：
   - 可一次写齐全部四类效果且 **60–120fps**：
     - 同一 SDF (`sdRoundBox`/`sdCapsule` + 紧支集 cubic `smin`) 同时驱动轮廓 AA 与解析梯度法线；
     - `TIR` 判断（`1.0 - eta*eta*(1.0 - cosTheta*cosTheta) < 0.0`）时将采样点沿切向/对称边缘回卷；
     - `Bleed` 沿法线偏移采样低 mip / 模糊背景并经 YCC 矩阵染色；
     - `Vibrant Rim` 用 `uLightDir`（陀螺仪 / 倾角）计算双光源 key/fill，再用背景像素调制高光颜色（`preserveHue` 防过曝发灰）。
   - **诚实边界**：WebGL 不能直接读取任意实时 DOM 背景（W3C SVG Filter Effects #1142 仍在讨论中），且 Safari 存在 WebKit Bug 245510（`backdrop-filter: url(#svg-filter)` 受限），需保留标准 `blur() saturate()` 优雅降级。

---

## 五、结合最新 `glass-lab 72b2aa59`（§73）的落地优先级建议

1. **P1 · 先止血性能回流（仍在 `72b2aa59` 存在）**：
   - 修 `liquidGlassKernel.ts` 中 `bakePairDisplacementMap` 的 `cacheKey`（剔除 0.1px `fieldFingerprint`，改用成员相对坐标 + 量化 `sep`）；
   - 增加 `skipMask` 跳过无用 `maskCanvas` 的第二次 PNG 编码；
   - 移除 `GlassFieldScope.tsx` 交互帧的 `getComputedStyle(host)` / `getComputedStyle(el)`，并把 `ensureFieldMaskSync` 改为节点池原地更新；
   - 将 `GlassFieldScope.tsx:451` 的全局选择器限定到 `filterRef.current`。
2. **P2 · 统一轮廓与融合曲线**：
   - 用紧支集三次多项式 `smin` + 二维同源轮廓（Marching Squares 低分格提取或单源 `maskUrl`）取代一维/正圆假设的 `fusedOutlinePath`；
   - 取消 `NECK_ONSET=0.34` 的 `0.58 * baseRadius` 与 `ext=0.42*shortMin` 瞬移阶跃；
   - 颈宽由 `TensionHysteresis` 与实时拉伸比 `stretch` 连续驱动，断后按残余颈宽与速度弹性回缩。
3. **P3 · 吸收动态高光与非色散映色（在 §73 清透基线上）**：
   - 先落地**轻量化陀螺仪/倾角方向高光**（`DeviceOrientationEvent` + 桌面轻倾斜兜底 + `prefers-reduced-motion` 静默），不增加常驻死白层、不重烘焙位移图；
   - 在独立 Canvas/WebGL2 试点场景验证 **TIR 回卷 + Color Bleed + Vibrant Rim**（无彩虹色散），验证满意后再决定是否以有限脉冲形式迁回 `glass-lab` 主演示。

---

## 六、参考资料（按可信度分层）

- `[A]` **AOSP 官方源码（本包已原字节收录）**：`android.googlesource.com/platform/frameworks/base` `android-17.0.0_r1` & `r2`（`ShadeColors.kt`、`BlurUtils.kt`、`shade_panel_*_color.xml`、`dimens.xml`、`colors.xml`），以及 `LineageOS/android_frameworks_base` `lineage-24.0` / `24.2`。
- `[A]` **Apple WWDC 2025 Session 219 — *Meet Liquid Glass***：lensing、specular highlight 随设备 motion/tilt 动态响应、环境色溢入表面（color spilling）。
- `[A]` **光学标准方程**：Snell's Law / Total Internal Reflection（$\theta_c = \arcsin(n_2/n_1)$）/ Beer-Lambert 吸收 / Inigo Quilez `smin`（`iquilezles.org/articles/smin`）。
- `[B]` **Apple 私有渲染管线公开符号解构**：`CABackdropLayer`、`CASDFLayer`、`CASDFElementLayer`、`SDFPortalLayer`、`glassBackground`、`CASDFGlassHighlightEffect`、`vibrantColorMatrix`（4×5 矩阵）。
- `[C]` **开源对照仓库（第三方逆向或社区实现，数值非官方）**：`robinWongM/liquid-glass`（WebGPU bleed/vibrancy/lens.inner）、`iyinchao/liquid-glass-studio`、`runvendo/fluidkit`、`zakisheriff/Liquid-Glass`、`shulya-tech/liquid-glass`、`Kyant0/AndroidLiquidGlass`。
- `[A/标准]` **Web 平台边界**：W3C SVG Filter Effects Issue #1142、WebKit Bug 245510。
