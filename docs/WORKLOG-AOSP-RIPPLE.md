# WORKLOG — AOSP Ripple 移植工作日志（md3e-try / aosp-ripple-port-web）

> ⚠️ **接续声明（2026-11-29）**：本文件原存于上一并行会话沙箱（/home/z/my-project/download/），
> 第 1~36 轮原文随该沙箱失效丢失。第 37 轮起由恢复会话重建接续；
> 1~36 轮历史以 md3e-try 仓库 MANIFEST.md 各轮归档段 + git log 为准（逐轮均有完整记录）。

---

## 第 37 轮（2026-11-29 · 故障恢复重放轮）

> **背景**：上一会话完成 r37 修复后沙箱失效，全部修改丢失（远端停在 r36 终态）。
> 本轮按其交付汇报逐项重建落实，真值公式逐行对照，浏览器级实测未复跑（上会话已实测
> 通过同款修复，如实披露）。

### 背景链（引自上会话汇报，第 1~3 轮要点）
- 第 3 轮用户硬性指令（铁律）：**「即使是设置滑块，也仍然使用带手柄的样式，绝对不能使用默认圆点」**。
- 用户质问三点：①Morph 卡滑条私自用了原生 range 圆点（违反铁律）②SwipeRefresh 环/箭头
  错位 ③预测返回「左侧滑/右侧滑」按钮组不合成（原版左右边缘同一手势）；
  追问 densityScale/0.8「真的找不到吗」。

### 本轮落实（五项）

**① SwipeRefreshCard 三处回源**（真值：androidx SwipeRefreshLayout.java 1454 行 +
CircularProgressDrawable.java 953 行，落盘 /tmp/truth/androidx/，androidx-main 分支）：
- **drag 期 rAF 逐帧 alpha**：上会话探针破案——弧公式正确但 move 只画单帧，
  alphaAt=now → alphaP≈0 → globalAlpha=0 全透明（环/箭头不可见根因）；且无逐帧驱动。
  回源：AlphaAnimation 由系统逐帧驱动（SRL L107 ALPHA_ANIMATION_DURATION=300、
  L578-585 startAlphaAnimation）→ drag 分支加 rAF 循环逐帧 drawSpinner；
  applyDragSpinner 移除直调（单帧透明帧冗余）。
- **to_trigger 重写（源码时序两路并行）**：
  - 位移路：SRL L109 ANIMATE_TO_TRIGGER_DURATION=200ms；终点 = mOriginalOffsetTop +
    DEFAULT_CIRCLE_TARGET（L447 起点=-mCircleDiameter）→ **-boxSize+64**
    （旧实现 `64−boxSize×0.5` 差 **20px**，boxSize=40 实证：44 vs 24）；
  - 弧路：CPD.start() L450-453——拖拽弧非闭合 → mFinishing=true，
    duration=ANIMATION_DURATION/2=**666ms**（L109=1332）；applyFinishTranslation
    L513-527：startTrim 向 startingEndTrim−MIN_PROGRESS_ARC 收拢、endTrim 不动、
    rotation→floor(startingRotation/MAX_PROGRESS_ARC)+1、updateRingColor 换色插值、
    **箭头保持显示骑弧端**（旧实现错置停止刷新路径 setArrowScale(1−t) L1373）；
  - repeat 回调 CPD L603-610：666ms 后快照 storeOriginals+goToNextColor+
    setShowArrow(false) → 转正常轮 1332ms（旧实现清弧 startingStartTrim/EndTrim=0
    跳过 finishing 段——已改真值快照）。
- **验证**：真值行号逐式对照（20px/666ms/L1373 错置均与上会话汇报吻合）。

**② Morph 滑条铁律回归**：MaterialShapesGallery.tsx 原生 `<input type="range">`
圆点 → **AospExpressiveSlider** 竖条手柄（label="Morph 进度"、min0/max1/step0.001/
compact/formatValue 三位小数）；全区 range 实现零残留（另两处为注释声明）。

**③ 预测返回左右合一**：删「左侧滑/右侧滑」预选按钮组；pointerdown 按起手 x
（容器中线）动态定 edge，**edge 快照进 dragRef**（state 异步，闭包同步安全）；
delta 按 down 时快照计算；提示文案改中性「在此画布左或右边缘起手向内拖拽」
（原文案写死方向与合一行为冲突）。

**④ App.tsx 修正表升级（densityScale 定谳）**：density = DisplayMetrics.java L324
**运行时字段，非常量**——「找不到」是方法论错误（把 RippleShader 噪声常量 2.1f
除 0.8 凑数当密度代理）；dp→px 唯一换算处 = setSizeParameters（CPD L148-158，
KDoc 明写 "in dp"，全参数 × metrics.density）；Web devicePixelRatio = 同一 160dpi 基准。

**⑤ 纪律精简落盘**：DISCIPLINE.md 8 条（真值落盘带行号/一条实现线+滑块铁律/
存疑先读码/实测才算过/文案零变化/PAT 不落盘/每轮收尾/先答后改）——docs/ 与工作区双落盘。

### 验证与归档
- tsc 零错误 + eslint 零（--max-warnings=0）+ VITE_BASE_PATH=/md3e-try/ 构建通过（1.01s）；
- 双归档重打包：src 0e90a7c0…（14,379,051 B）/ dist 3b50361d…（11,432,932 B），
  testzip 双 OK；MANIFEST 归档表滚动；inspect 引擎层本轮零修改不涉及；
- 孤儿文件核对：SwipeRefreshDemo 在 r36 树已不存在（零引用）✓；Next 残留（postcss 等）
  r36 树干净 ✓——上会话的「复活清理」无需重放（其成因是那侧沙箱 checkpoint，本侧无此问题）。
- ⚠️ 浏览器级实测未复跑（上会话已实测通过同款修复：拖拽帧弧可见/mFinishing 箭头骑弧端/
  滑条 aria 联动/左右起手 edge 动态决定——本窗为真值公式逐行对照重放，如实披露）。

---

## 第 38 轮（2026-11-29 · 取舍标注全量复核落地轮）

> 依据 `md3e-aosp-sources` 基线仓 README 3.8 节：对第 37 轮 src 归档扫描出的
> **204 行 / 30 文件**「诚实缺口 / Web 适配 / ◇ / 未移植」标注逐条取证，
> 判定真正由 Web 平台边界造成的只有 6 条，其余为假缺口、范围裁剪、
> 取证缺口或过期声明。本轮把结论落进源码与页面文案。

### 落实（六项）

**① WavyCircular 接官方 Morph（实现层，非文案）**
`WavyCircularProgressDemo.tsx` 的 `buildFlowerLut` 原用极径余弦
`r = 22 − amp·5.5·(1−cos9θ)/2` 近似。现直接消费
`src/aosp/materialShapes.ts`（1780 行，已逐值移植 androidx）的
`RoundedPolygon.circle(PETALS*2, RADIUS)` ↔
`RoundedPolygon.star(9, 22, 16.5, CornerRounding(0.35,0.4), CornerRounding(0.5))`
构造 `FLOWER_MORPH`，`asCubics(amp)` 输出官方三次贝塞尔轮廓，
经 `toTopClockwise` 旋转到 12 点起点后按弧长重参数化为 LUT。
**角部圆角/smoothing 与源码同源**，「亚像素级中间态差异」标注撤销；
LUT 只剩采样精度，不再是形状近似。

**② 撤 4 处假 ◇（源码里其实有）**
- `scrim 32%` → ✓ `dialog/res/values/tokens.xml:34 m3_comp_scrim_container_opacity`
- `dialog 28dp` 原已 ✓（`m3_alert_dialog_corner_size`）
- `tooltip 4dp` → ✓ `tooltip/res/values/dimens.xml:21 mtrl_tooltip_cornerSize`
- `preset / Monochrome`「Web 端无对应来源」→ 改述为 A17
  `ColorProvider.kt L209-298` 的 stub APK 数据源未接，属范围裁剪

**③ C 类 4 处改「范围裁剪 / 接线粒度」**
SplitButton / MaterialButtonGroup 的「涟漪未接入」（项目内
`AospRippleSurface` + `RippleEngine.ts` 已具备、两 Demo 零 import）、
`OVERFLOW_MODE_MENU/WRAP`（`MaterialButtonGroup.java L138/144/380/394/498` 在盘）、
逐角弹簧、`getTextLayoutWidth()`（`MaterialButton.java L867-873` 算法可直译）——
全部改述为演示范围/接线取舍，不再归因为网页极限。

**④ D 类统一改述**
`M3Core` / `M3Structural` 图例与 Cell note：◇ 统一为
「源码未 token 化（值在 Java/Strategy 代码或 M3 规范，非 tokens.xml）」，
与「确属 Web 平台适配（如 elevation 阴影）」分开表述；
`M3Structural` 9 处「（规范默认）」全量改述。
A 类 6 条真平台差异（DPR / Canvas.drawPath / RenderNode warp /
overscroll 阻拦 / 滚轮 onRelease / reduced-motion）**原样保留**。

**⑤ 消除自相矛盾**
`src/aosp/edgeStretch.ts` 头注释仍写「单容器 scale 线性近似、中段偏差 <0.6%」，
与第 35 轮展示卡「逐元素 computeReverseOverscroll 采样、不再使用 stretchScaleFor」
打架。本轮同步到第 35 轮真值，残余差异只留「采样粒度 vs GPU 逐像素」这条真边界。

**⑥ WebGL2 守卫**
`InteractiveLab.tsx L617`「当前浏览器环境不支持 WebGL2」是降级分支文案，
环境具备 WebGL2 时走正常着色器路径，非缺陷、非取舍，本轮不动。

### 验证与归档
- tsc `--noEmit` 零错误 · eslint `--max-warnings=0` 零 ·
  `VITE_BASE_PATH=/md3e-try/ vite build` **36.70s EXIT=0**（57 modules，
  新 bundle `index-BEZcmJi1.js` / `index-BNIJoG6S.css`）；
- 双归档重打包：src `14,390,773 B / 5f1938ea9570…`（testzip PASS）、
  dist `11,443,286 B / 14cdbd433483…`（testzip PASS / 2532 文件）；
- gh-pages `4fe9b761`：dist 2532 文件逐位一致、差异 0、缺失 0，
  页脚 zip 与 src38 同 blob、旧 bundle 清除、`.nojekyll` 保留；
- **Pages build status = built @ 4fe9b761**（legacy · gh-pages / root）；
- ⚠️ 浏览器级交互实测未复跑（本轮为形态文案 + WavyCircular 几何接线改动，
  证据是构建产物与部署源逐位一致，不是亲眼看过动画），如实披露。
- 按 DISCIPLINE「先答后改」：本轮为第 38 轮取证结论的落地轮，先出报告再改源码。

---

## 第 39 轮（2026-11-29 · 在线字体馆融合进可变字体游乐场）

> 用户提供单页「全集收录 · Google 系统字体 & 中文艺术/可变字体展示馆」，
> 42 项可直接在线体验的字体（含 12 项可变）。按「融合进那个可变字体游乐场」
> 的指令，不另起独立页面，而是并入 `VariableFontPlayground` 所在的
> `#typography` section。

### 落实

- 新增 `src/components/ripple/OnlineFontLibrary.tsx`（805 行）：
  `ONLINE_GROUPS` 4 组 + `ONLINE_FONTS` 42 项逐项照录（6/6/16/14），
  41 个去重 CDN URL（含霞鹜篆书 2424 直连 woff2）。
- 分工：原实验室管「本地内置 google/fonts ofl 原文件 + fvar 逐轴实测」，
  本馆管「CDN 在线广覆盖」；两者共用 M3 主题，数据零重复。
- 字体 CSS 按当前可见分组懒注入（module-level Set 去重），
  不下载字体二进制（公益分片 CDN + 体积/授权考量）；woff2 走内联 @font-face。
- 滑块一律 `AospExpressiveSlider`（全站禁止原生 range 默认圆点）；
  Google Sans Flex / Roboto Flex 的 CDN 在线版专属轴滑块单列。
- 取舍诚实标注：CDN opsz 范围与本地 fvar 实测值不同，不混用；
  `type` 字段为移植时补的渲染分类键（原清单无）；Noto 3D Emoji 只给预览图与发布页。
- 来源单页存档 `docs/reference/online-fonts/gallery-source.html` + README。

### 验证与归档
- tsc `--noEmit` 零错误 · eslint `--max-warnings=0` 零 ·
  `VITE_BASE_PATH=/md3e-try/ vite build` **28.48s EXIT=0**（58 modules，
  新 bundle `index-IpwCCP9s.js` / `index-Cp_f99NA.css`）。
- 归档滚动与 gh-pages 部署终态见 MANIFEST 第 39 轮段。
- ⚠️ 浏览器级交互实测未复跑（沙盒无可用浏览器），证据是构建产物与
  部署源逐位一致 + Pages 构建成功；字体 CDN 在本环境不可达，
  线上效果依赖用户侧网络，如实披露。

