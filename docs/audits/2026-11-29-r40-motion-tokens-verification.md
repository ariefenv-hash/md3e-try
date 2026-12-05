# 第 40 轮 · 动画取值与显示问题回源核查

真源仓库：`ariefenv-hash/md3e-aosp-sources`（A17 = `android-17.0.0_r1` / BFSU 镜像，
MDC = `material-components-android 1.14.0`，androidx = `androidx-main`）。
本轮新增本地副本：`docs/reference/online-fonts/` 之外的
`CircularProgressDrawable.java`（androidx swiperefreshlayout，本轮按需拉取）。

## 一、逐值核对结果

| 量 | 项目值 | 真源 | 结论 |
|---|---|---|---|
| LoadingIndicator 每形时长 | 650ms | `LoadingIndicatorAnimatorDelegate.java L36` | ✅ |
| 弹簧 stiffness / damping | 200 / 0.6 | 同上 `L41-42` | ✅ |
| minimumVisibleChange | 0.01 | 同上 `L101` | ✅ |
| 恒定旋转 / 附加旋转 | 50° / 90° | 同上 `L39-40`，旋转合成 `L123-141` | ✅ |
| 形状序列 | 7 形 | `LoadingIndicatorDrawingDelegate.java L134-143` | ✅ |
| 形状索引 | `floor(morphFraction)` | 同上 `L120-123` | ✅（但见 §二） |
| 颜色索引 | `(target-1)%len` + clamp | `AnimatorDelegate L147-153` | ✅ |
| SwipeRefresh 扫描时长 | 1332ms | `CircularProgressDrawable.java` 常量 | ✅ |
| 组旋转 | 216° | 同上（`1080/5`） | ✅ |
| 箭头尺寸 default/large | 10×5 / 12×6 | 同上 `L82-91` | ✅ |
| ring 半径 default/large | 7.5 / 11 | 同上 `L80, L88` | ✅ |
| stroke default/large | 2.5 / 3 | 同上 `L81, L89` | ✅ |
| QS icon bounce | 1.1 | `BounceableTileViewModel.kt L83` | ✅ |
| QS text bounce | 1.06 | 同上 `L84` | ✅ 本轮补齐消费 |
| QS bounce 时长 | 334ms = 167×2 | 同上 `L86`, `L71` | ✅ |
| QS 两段 easing | (.05,0,0,1) / (1,0,.95,1) | 同上 `L80-81` | ✅ 本轮落进 CSS |
| QS 激活图标圆角 | 16dp | `romSystemModules.ts` 取自 shade_dimens | ✅ 原写成 14 已修 |
| 主题色盘象限 | 4 × 90° | `A17 ColorOptionIconView.kt L30, L124-142` | ✅ 原只画 3 块已修 |

## 二、本轮修掉的三个显示问题（含真因）

### 1. 带箭头的加载圈：箭头浮在弧线外侧

真源 `CircularProgressDrawable.draw() L694`：
`arcRadius = mRingCenterRadius + mStrokeWidth / 2f`，`L700-703` 用 arcRadius
构造 arcBounds，`L719 drawArc(arcBounds, ...)`；
`drawTriangle() L732-743` 的 offset 也用 `min(bounds)/2 == arcRadius`。

项目原实现把 `ctx.arc()` 的半径写成 `mRingCenterRadius`（7.5 / 11），
而箭头 translate 已经按 `centerRadius + strokeWidth/2 = arcRadius` 算，
两者差 `strokeWidth/2`，箭头不贴弧末端。本轮统一为 `arcRadius`。

### 2. 几何加载圈：圆角突变尖角且频繁来回变

逐帧探针（amp 0→7 逐 0.1 采样、七形 Morph 与花形 Morph 均测）：
`asCubics()` 输出**连续、无尖角、首尾闭合缝隙 0**，排除数学层问题。

真因在弹簧：Web `stepSpring` 是半隐式欧拉、ζ=0.6 欠阻尼，`spring.value`
会在 `target` 附近 overshoot 并回落；`getLoadingIndicatorMorphCubics` 取
`Math.floor(value)` 定形状索引，于是索引在整数边界 ±1 反复跳，表现就是
"圆角突然变尖角、还频繁变"。本轮把形状基准改为单调的
`morphFactorTarget - 1`、段内进度 `clamp(value - base, 0, 1)`；
**旋转公式仍用原始 `spring.value`**，果冻感与回弹完整保留。
与真源 `floor(morphFraction)` 的差异已在代码注释里如实标注为 Web 数值稳定性适配。

### 3. 主题色圆盘丢了一色

A17 `ColorOptionIconView.kt` 的 KDoc 明写 "quadrant circle that can show at
most 4 different colors"，`onDraw L124-142` 是四个 `drawRect` 象限。
`ColorProvider.kt` 默认 `color0 == color1`，视觉上合并为上半圆，
但组件层必须保留四色独立——否则派生方案里 `color1` 不同时直接丢色。
原实现把 `colors[0]` 铺满上半圆，`colors[1]` 从未消费。本轮改为四象限。
**外圈**是 `L145-160` 的独立 `strokeColor` 描边，不是第五色；已如实说明。

## 三、QS 图标放大效果核查结论

"有无放大效果"：**有，但此前不完整**。
`ICON_BOUNCE_SCALE = 1.1` 已消费，但 `transition-transform` 未指定时长
（Tailwind 默认 150ms，与源码 334ms 不符），且 `TEXT_BOUNCE_SCALE = 1.06`
定义了却从未被渲染层读取。本轮按 A17 两段 keyframes 补齐
（0→167ms 放大 / 167→334ms 回弹，`BounceStartEasing` / `BounceEndEasing`）。

## 四、资源圆体是什么（用户提问）

`Resource Han Rounded CN VF`：CyanoHao 基于**思源黑体 / Source Han Sans**
（"Resource Han" 系列）做的圆体衍生，v1.910，OFL，CFF2 可变字体。
中文习惯叫「思源圆体」更顺，"资源圆体"是上游仓库名的直译。
本项目用的是 `fontTools` 把它 65MB 原件子集化后的 2.4MB woff2
（GB2312 一级 3755 字 + ASCII + 常用标点 = 3913 字形），
双轴 `wght 200–900(def 200)` + `ROND 0–100(def 100)`、33 命名实例，
是本页第一枚多轴中文可变字体。释义已补进 `VariableFontPlayground` 组件注释。

## 五、全量核查：常量「定义了没消费」清零

| 常量 | 问题 | 处理 |
|---|---|---|
| `BACK_ANIM_STIFFNESS=1500` / `BACK_ANIM_DAMPING=1.0` | `spring.ts` 另硬编码 ζ=0.75（post-commit fling 的 LOW_BOUNCY 误用到 pre-commit） | 改为单一真源派生；A17 预提交 = STIFFNESS_MEDIUM + DAMPING_RATIO_NO_BOUNCY |
| `INACTIVE_ICON_CORNER_RADIUS_DP=50` | 两处 QS 图标硬编码 999 / 14 | 标准 tile + Caffeine tile 全部常量化（16/50） |
| `BOUNCE_SIZE_DP=8` | `scaleX` 硬编码 1.04/0.96 | 由 8/200 派生，两分支共用 |
| `TEXT_BOUNCE_SCALE=1.06` | 定义了未消费 | 标准 tile + Caffeine tile 文本 bounce 补齐 |

复扫：主仓 import 不可解析 0 · drop-in 残留别名 0 · 去 import 后
与主仓差异 0 · aosp 常量零消费 0。

> 真源副本：`docs/reference/androidx-swiperefreshlayout/CircularProgressDrawable.java`
> （androidx `androidx-main` 分支，本轮按需拉取）；A17 `CrossActivityBackAnimation.kt`
> 与 `DefaultCrossActivityBackAnimation.kt` 经 GitHub aosp-mirror `android-16.0.0_r3`
> API 拉取核对 POST_COMMIT_DURATION=450L，与项目取值一致。

