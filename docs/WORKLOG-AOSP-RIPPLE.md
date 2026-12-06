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

---

## 第 40 轮（2026-11-29 · 全量核查 + 显示问题修复 + drop-in 自包含包）

> 用户指令：md3e-try 不再耗时间，全量核查尤其修复显示问题；一次全部解决。
> 按新纪律「提改动时对被改动板块直接全量核查」执行：被改动板块的取值、
> 真源行号、依赖、导出、构建、归档、Pages 一次跑完。

### 显示问题（逐项定位到真因，非目测调参）

1. **带箭头加载圈的箭头不对齐** —— 真源 `CircularProgressDrawable.draw()
   L694/L700-703` 的 `arcRadius = mRingCenterRadius + mStrokeWidth/2`；
   原实现 `ctx.arc` 误用 `mRingCenterRadius`，而 `drawTriangle` 的 translate
   已按 arcRadius 算，箭头浮在弧外侧 `strokeWidth/2`。统一为 `arcRadius`。
2. **几何加载圈圆角突变尖角且频繁变** —— 逐帧探针证明 `asCubics()` 连续、
   无尖角、首尾缝隙 0，排除数学层；真因是 Web `stepSpring`（半隐式欧拉，
   ζ=0.6）overshoot 让 `floor(value)` 形状索引在整数边界 ±1 反复跳。
   形状基准改为单调 `morphFactorTarget-1` + `clamp` 段内进度，
   **旋转仍用原始 spring.value 保留果冻感**，差异如实标注。
3. **主题色圆盘丢一色** —— A17 `ColorOptionIconView.kt L30/L124-142` 是
   四象限；原实现只画 3 块，`colors[1]` 从未消费。改为四色全展示；
   外圈是 `L145-160` 独立 strokeColor，非第五色。
4. **QS 图标放大不完整** —— `ICON_BOUNCE_SCALE=1.1` 已消费，但
   `transition-transform` 未指定时长（Tailwind 150ms ≠ 源码 334ms），
   且 `TEXT_BOUNCE_SCALE=1.06` 定义了没被读取。按 A17 两段 keyframes
   （167ms 放大 / 167ms 回弹，BounceStart/EndEasing）补齐；
   激活图标圆角 14 → 源码 16dp。

### 深挖与考证

- 动画取值逐值回源 A17 / MDC 1.14.0 / androidx：650ms、k=200 ζ=0.6、
  0.01、50°/90°、7 形序列、1332ms、216°、箭头 10×5 / 12×6、
  ring 7.5/11、stroke 2.5/3、QS 1.1 / 1.06 / 334ms / 两段 easing / 16dp。
  完整表见 `docs/audits/2026-11-29-r40-motion-tokens-verification.md`。
- 新增真源副本 `CircularProgressDrawable.java`（androidx，本轮按需拉取）。
- **资源圆体释义**：`Resource Han Rounded CN VF` = CyanoHao 基于思源黑体
  做的圆体衍生，v1.910 / OFL / CFF2，双轴 wght+ROND、33 命名实例；
  "资源圆体"是上游仓库名直译，中文习惯称「思源圆体」。已补进组件注释。
- **字体游乐场重排**：轴滑块按「中英联动 / 英文专属 / 中文专属 / 预览」
  四组独立栅格全部展开（md 2 列、xl 3 列），不再挤在单一 2 列里被压窄；
  一律保持 `AospExpressiveSlider` 带手柄样式，未换原生 range。

### drop-in（新应用成本压到最低）

新增仓库根 `drop-in/`：11 引擎 + 26 组件 + 2 图标 + 1 路径助手 + index.ts
+ README + example.tsx，**只重写 import 路径、无任何第二份实现**。
新项目只需创建一个子目录、整体复制过去即可 `import from './drop-in'`；
不依赖 npm 图标包、不依赖 Vite alias、不依赖主仓其他文件。
边界（Tailwind / `import.meta.env.BASE_URL` / 排除 App+PwaRegister）如实写在 README。

### 新纪律

`DISCIPLINE.md`：提改动时对被改动板块请直接全量核查（取值→真源行号→
依赖→导出→构建→归档→gh-pages→Pages 一次跑完）。

### 全量核查扫出的 4 个「定义了没消费」（同一轮一次解决）

按新纪律扫 `aosp/` 常量表与渲染层，命中 4 处，逐一处理而非留半截：

- `PREDICTIVE_BACK_AOSP17.BACK_ANIM_STIFFNESS(1500)` /
  `BACK_ANIM_DAMPING(1.0)` 定义了但 `spring.ts` 的
  `BACK_ANIMATION_SPRING` 另硬编码 `dampingRatio=0.75`——那是
  **post-commit fling** 的 `DAMPING_RATIO_LOW_BOUNCY`，被误用到了
  **pre-commit** 阶段（A17 预提交为 `NO_BOUNCY=1.0`）。改为从
  `PREDICTIVE_BACK_AOSP17` 单一真源派生，两常量同时被消费，取值冲突消除。
- `QS_TILE_AOSP17.INACTIVE_ICON_CORNER_RADIUS_DP(50)` 未被读取，两处
  QS 图标都硬编码 `999` / `14`：标准 tile 与 Caffeine tile 全部改为常量
  （激活 16 / 未激活 50）。
- `QS_TILE_AOSP17.BOUNCE_SIZE_DP(8)` 未被读取，`scaleX` 硬编码
  `1.04 / 0.96`：改为 `8/200`（InfiniteGrid 典型 tile 宽 200dp）派生，
  两个渲染分支共用同一换算。
- `TEXT_BOUNCE_SCALE(1.06)` 已在上一节补齐；Caffeine tile 的文本
  bounce 与图标 easing 同步补齐。

复扫结果：主仓 import 不可解析 0 · drop-in 残留别名 0 ·
drop-in 与主仓去 import 后差异 0 · aosp 常量零消费 0 ·
5 项本轮反例消费检查全 ✅。

## 第 41 轮（2026-12-06 · drop-in 全量核查收口）
仅修 import 路径与 README 口径，零取值改动、零第二份实现。
按 DISCIPLINE 八段链跑完：取值（不涉及）→ 依赖闭合 0 → 双份 37/37 →
常量消费 4/4 → tsc/eslint/build 三绿 → 归档双包 → gh-pages → Pages built 终态回填。
裸宿主「复制即用」经修复前/后对照编译实证（TS2307 ×3 → 0 错）。
归档口径补记：src.zip 内 `drop-in/` 是平级顶层目录（非 `aosp-ripple-port-web-src/` 子目录），
与主仓根双份必须一起换，只改仓库根会留半截状态。

## 第 42 轮（2026-12-06 · 两仓 drop-in 全量核查收口）
按用户「两个仓库的 drop-in 工作都做好」指令，对 `drop-in/` 43 文件全量核查：
149 个相对 import 全解析 / `@/` 0 / 外部图标包 0 / 39 条聚合导出目标全在 / 孤岛 0。
唯一未达标项是 `lib/publicPath.ts` 裸读 `import.meta.env.BASE_URL` 导致
裸宿主 `TS2339`——原 README 把它写成「非 Vite 宿主手工替换」的边界，
但那不是网页端极限，本轮改为运行时探测清零（Vite 下取值逐值等价）。
新增零依赖自检 `drop-in/verify.mjs`；README 边界段同步改写。
双份纪律：publicPath 三份 / verify.mjs 两份 / README 两份逐字一致；
`src.zip` 2813→2814 条目，仅 3 处内容变化 + 1 处新增，其余 2810 条目
解压内容逐字节一致。修复前 `TS2339` ×1 → 修复后裸宿主 `tsc` 0 / `vite build` 0。
浏览器：Chrome 153 + Playwright 两仓 27 断言全绿。
未改 dist（重建尝试卡在 Tailwind v4 扫描，按不强等口径保留原 bundle，如实留口）。
详见 `docs/audits/2026-12-06-r42-dropin-final.md`。
