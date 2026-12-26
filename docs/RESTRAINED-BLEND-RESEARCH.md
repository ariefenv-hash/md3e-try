# 液态玻璃形状融合的「鼓包」：数学成因、Apple 官方语义边界与克制落地的参数口径

## 摘要：凸起来自 smin 末项的无条件归约，官方只承诺“靠得越近混合越早”，克制的办法是把 k 压到 8–12px

两个固定圆形控件彼此靠近时，颈部与周边出现的“凸起/鼓包”不是渲染 bug，而是 IQ 多项式 `smin` 的数学必然：末项 `-k·h·(1-h)` 在**整条 `|a-b|<k` 的带内**无条件把场值下压，中线上正好下压 `k/4`，最大下压量恒等于 `k/4`，且这条低估带沿 Voronoi 边延伸到无穷远（非局部）[1]。因此“只在颈部鼓”是错觉——`k=2×spacing` 时，周边同样被压出 `spacing/2` 的外扩量。Apple 官方只承诺“形状彼此靠近时路径开始混合、spacing 越大混合开始得越早”，以及“过渡期互相变形”；**未找到**官方关于“不外凸”“融合只在边缘接近才开始”“spacing 是硬阈值”的承诺性表述[2][3]。第三方实现里确有显式限幅：`kGlassMorphSpacing=16`（blend radius 32，注释直言 k/4 的膨胀）、`bulge_amplitude`、`rubberBand`、拉伸 ≤16%、位移弹簧 damping .72/stiffness 380 等[4][5][6]。可落地的克制口径是：**k≤8–12px、spacing≤16–20px、外扩预算≤2–3px、颈部宽度≈0.3–0.5×k、淡出窗 8–12px**，并把每条标注为【官方原文】/【第三方实现】/【社区推测·需真机标定】。

## 一、凸起的数学源头：末项下压是全局的，不是只作用在颈部

**`-k·h·(1-h)` 对场值做的是“只减不加”的归约，凡 `h∈(0,1)` 的地方一律外扩。** 题设形式 `smin(a,b,k)=b+(a-b)·h−k·h·(1-h)`，`h=clamp(0.5+0.5(b-a)/k,0,1)`，与 IQ 原文的 `mix(b,a,h)−k·h·(1-h)` 完全等价[1]。把它拆开看：

- `mix(b,a,h)` 这一项只是在 `a`、`b` 之间插值，物理意义是“取较近的那个表面”，它本身不会让物体变大；
- `-k·h·(1-h)` 这一项恒 ≤0，且当 `h=0.5`（即 `a=b`，也就是两形状的**中分面**）时取到最大负值 `−k/4`。

也就是说，凡是两个场值接近的点（不只是两形之间的缝隙，也包括每个形状自己背向另一侧的那半边轮廓中段），场值都被压低。SDF 中“场值变负 = 点落到实体内部”，所以零等值面整体向外推，这就是鼓包的直接来源。IQ 本人对梯度的分析说得很直白：CD 族（二次/三次/四次多项式）平滑最小值在混合区梯度长度**严格小于 1**，因此它“从不低估真实距离”的反面就是——它**系统性低估（under-estimate）到表面的距离**，低估带沿 Voronoi 图边延伸、范围是**非局部（span to infinity）**的[1]。所谓“颈部一个鼓包”只是人眼最敏感的那处；同一公式在两圆外侧、上下侧都在鼓，只是被 convex 曲率遮住了。

**量化关系：中线闭合点、最大外扩量都由 k 单独决定，与半径无关。** 令两圆半径 R、边缘间隙 gap，则两心距 `d=2R+gap`。中线上 `a=b=gap/2`，代入得 `smin=gap/2−k/4`。于是：

- 轮廓闭合（`smin=0`）当且仅当 `gap=k/2`；
- 中线处最大外扩量恰为 `k/4`；
- 两侧（垂直中轴方向）同样存在 `≈k/4` 量级的外扩，因为那里也有 `|a-b|<k` 的带。

![k 越大，中线场值整体下压 k/4，颈部在 gap=k/2 处提前闭合](fig1_neck_bulge.png)
*图：k 越大，中线场值整体下压 k/4，颈部在 gap=k/2 处提前闭合*
*图 1：中线上 smin 场值随间隙 gap 的变化。虚线为硬并集，四条实线为不同 k。数据来源：IQ polynomial smin 公式解析式 [1]*

**k 越大，鼓包越明显、范围越宽，且是线性放大。** 由上式：`k` 翻倍 → 中线最大下压翻倍（外扩翻倍），闭合间隙翻倍（更早开始融合、颈部更粗），`|a-b|<k` 的带宽也翻倍（影响范围更广）。这是严格线性的，没有饱和点。下图用等值线直观给出 R=20、gap=24 时 k=8/24/48 三档的差异：k=48 时两圆在 gap 还有 24px 时就已连成一条粗脖子，且各自轮廓明显外扩。

![k 从 8→48：颈部由细变粗，同时两圆外侧轮廓整体外扩](fig2_contours.png)
*图：k 从 8→48：颈部由细变粗，同时两圆外侧轮廓整体外扩*
*图 2：不同 k 的零等值线（灰虚线=硬并集轮廓，蓝线=smin 轮廓，红点=圆心）。数据来源：smin 公式数值等值线，R=20px、gap=24px。*

**`k=2×spacing` 的后果：把“融合起始”精确对齐 spacing，但也把外扩预算锁死成 spacing/2。** 由 `gap=k/2` 反解，若要让“轮廓恰好在 `gap=spacing` 时闭合”，必须取 `k=2×spacing`。这正是社区实现采用的映射（Apple 示例 spacing=40 → k=80 → 中线外扩 40px）[7]。好处是语义干净：spacing 既是“开始混合的距离”又是“闭合距离”。代价是外扩量等于 spacing 的一半，用 Apple 默认 40 的 spacing 就会得到 20px 的周边鼓包——这正是用户抱怨的“明显凸起”。**`k=包围盒对角线`（union 模式）的后果更极端**：此时 `|a-b|<k` 对几乎全画面成立，所有形状被熔成一个大 blob，闭合发生在极远距离，外扩量达到对角线长度的 1/4，且每个形状的独立轮廓都消失。它只适用于“整组永远是一块玻璃”的 `glassEffectUnion` 语义，绝不适合“靠近才一点点融合”的交互场景。

![克制融合：k≤8–12px 才能把外扩压到 2–3px 量级](fig3_budget.png)
*图：克制融合：k≤8–12px 才能把外扩压到 2–3px 量级*
*图 3：外扩量 k/4 与闭合间隙 k/2 随 k 的线性增长，绿色虚线为本文建议的外扩上限。数据来源：smin 解析式；绿色上限为本文建议口径（非官方）。*

## 二、Apple 官方语义边界：只承诺“越近越早混合”，未承诺“不外凸”

**官方对 spacing 的定义是“越早混合”，不是“到某阈值才合并”。** 中文文档原文：“通过自定义容器默认间距值来配置形状之间的交互方式。**当形状彼此靠近时，它们的路径开始相互混合。间距越高，形状彼此靠近时混合开始得越早。**”[3] 英文版对应：“The larger the spacing value on the container, the sooner the Liquid Glass effects behind views blend together and merge the shapes during a transition.”[2] 这里的措辞是 **sooner（更早）** 而非 **at（在…处）**，语义上是一条连续的“早晚”曲线，不是“gap≤spacing 才融合”的硬开关。AppKit 侧 `NSGlassEffectContainerView.spacing` 的注释更保守：“默认值零足以批量处理符合条件的玻璃效果视图，同时避免对邻近的其他视图造成失真和合并效果”[8]——把“失真（distortion）”和“合并”并列为 spacing 要防范的对象，等于承认**大 spacing 会带来周边失真**，这与鼓包现象一致。

**“何时开始混合”官方只给了定性方向，没有给阈值公式。** 逐条核对必答问题：

| 待核实表述 | 官方原文 | 结论 |
|---|---|---|
| 融合只在边缘接近时开始 | “当形状彼此靠近时，它们的路径开始相互混合”[3] | 【官方原文】支持“靠近时开始”，但**未说“只在边缘接近时”**，也未给距离公式 |
| spacing 是“反应开始范围”还是“合并阈值” | “间距越高，混合开始得越早”[2][3] | 【官方原文】语义偏“范围/早晚”，**不是**硬阈值；社区 `k=2×spacing` 是反推，非官方 |
| 融合是否永久几何合并 | `glassEffectUnion(id:namespace:)`：“even when your content is at rest… combines all effects with a similar shape, Liquid Glass effect, and ID into a single shape”[2] | 【官方原文】`glassEffectUnion` 是**静止态永久合并**；容器 spacing 触发的融合则是临时的 |
| 过渡期形态变形 | “Morphing effects occur during transitions or animations between views”`[2]`；WWDC25：“气泡会直接展开”“随着控件的不断变形”[9] | 【官方原文】变形发生在**过渡/动画期**，由 `glassEffectID`+`GlassEffectTransition` 协调 |
| 松手/取消后回到原位 | `matchedGeometry` 为默认过渡（间距内）[2]；UIScrollView `bounces` 默认 true[10] | **未找到**官方对“取消融合回原位”的公开表述；只能确认通用回弹开关存在 |
| 不产生外凸的承诺 | 全文检索无 convexity/bulge/外凸 相关承诺 | **未找到证据**。官方反而把 distortion 列为 spacing 需防范项[8] |

**官方没有“引力/吸附状态机”，也没有公开的融合几何参数。** 官方 API 面只有 `GlassEffectContainer(spacing:)`、`glassEffect(_:in:)`、`glassEffectID(_:in:)`、`glassEffectUnion(id:namespace:)`、`glassEffectTransition(_:)` 与 `GlassEffectTransition`（`matchedGeometry`/`materialize`/`identity`）[2][11]。没有任何公开的“k”“颈部宽度”“鼓包上限”旋钮，也没有“吸附状态机”。任何声称“iOS 内部用某某状态机”的说法都属于推测，本报告不采信。

## 三、第三方实现里真正做了限幅的代码与参数

**只有少数实现把“融合幅度/颈部/鼓包”显式当成受控量，其余大多把 k 当固定常数。** 以下逐条给出出处与它们限的是什么。

**1. `kGlassMorphSpacing = 16`（g1455 / GlassMorph）——最直接的“反鼓包”论证。** pub.dev 文档注释原文：“Sixteen, the spacing `presence` was measured at, which is a blend radius of 32: a neck of a few dozen pixels between a 44-pt button and the panel it opens, thick enough to read as liquid **and short of the swell a wider fold puts on every edge (`k / 4` where two edges coincide)**.”[4] 这条注释同时给了三件事：blend radius=32（即 k=2×spacing）、颈部“几十 px”、以及**明确把 `k/4` 识别为“每条边上都会出现的 swell（鼓包）”**并以此作为压低 spacing 的理由。这是本次考证中找到的、把“鼓包=k/4”写进 API 文档注释的最硬证据。

**2. `GlassMorph.bulge_amplitude` / `bulge_direction`（cranpose-liquid）——把鼓包做成独立受控通道。** 字段注释：“Viscous leading-edge bulge: while the shape travels or inflates, its side facing bulge_direction swells like a pulled droplet. Amplitude in dp, **usually driven by morph velocity**.”[5] 同结构还有 `glue`（smooth-union 融合半径，dp）、`wobble_amplitude`。意义在于：它把“运动导致的形变鼓包”与“静态融合颈部”拆成两个参数，前者由速度驱动、可单独归零——这正是“克制融合”需要的解耦。

**3. liquid_glass_widgets——弹簧用欠阻尼、但颈部靠 blend 上限。** `liquid_morph_physics.dart` 的弹簧：`mass 1.0 / stiffness 120.0 / damping 16.0`（ω₀≈11 rad/s，ζ≈0.73，欠阻尼）；`shaders/sdf.glsl` 的 `smoothUnion(d1,d2,k)`，blend 值域 **0–28**，“两滴完全重叠时 blend=0，颈部拉到最开时 blend 最大”[12]。`SheetMorphGeometry.rubberBand(offset, limit, tension)` 提供 iOS 风格越界阻尼，`dismissScaleGain`/`minDismissScale` 给收缩下限[13]。注意：blend 上限 28 隐含 k≤28 左右的颈部预算，但**未找到**名为 `TensionHysteresis` 的符号（搜索无结果），该命名不予采信。

**4. liquidglass.shayxo.dev ——按尺寸分级抑制形变。** `GlassInteraction.Fluid/Calm/Pullable/ReducedMotion` 四档；文档原文：“controls up to 80 dp answer in full, 80 to 160 dp blend smoothly toward the anchored surface response, and **surfaces of 160 dp and more press 2 dp a side, do not leave their place and stretch at most 2 dp**, as `Calm` does”；“A scroll that takes the gesture returns the press and the pull **critically damped, with no ring**”；`ReducedMotion` “no scale, no bounce, no gel”[14][15]。研究记录页给出临界阻尼解析式：剩余量 `D(1+ωt)e^(−ωt)`，90% 行程时间 `3.89/ω ≈ 177ms @ ω=22`[16]。这是“按控件尺寸收缩形变预算”的现成范式。

**5. liquid-glass-dock ——拉伸与弹簧的硬钳位。** 参数表：“按压形变 1→1.08 缩放，叠加按速度而成的横向拉伸（**≤16%**）”；“位移弹簧 damping .72 / stiffness 380；松手弹簧 damping .86 / stiffness 420，带初速”；`rubberbandClamp` 做橡皮筋限位[6]。这是把“按压鼓包”钳到 8% 缩放 + 16% 拉伸的实测口径。

**6. samasante/liquid-glass 与 Aave 路线——不做形状融合，改为把折射关进边缘带。** 该库把折射做成位移图：`scale: -112`（−60 subtle … −180 dramatic）、`mapBlur: 12`（“curvature of the bulge: small = hard rim, large = dome”）、`border: 0.07` 作为“neutral interior inset, fraction of the smaller side”；实现要点是“A blurred, inset, 50%-gray rounded rect neutralizes the interior, confining refraction to an edge band”[17]。Aave 原文的复现记录同样强调 `t = min(-s/bezel, 1)`、`k=(1-smoothstep(t))**1.6` 让“full strength at the edge, nearly nothing in the center”，并把“bezel 吃掉整个透镜”列为踩过的坑[18]。**这条路线对“周边鼓包”的抑制最彻底：它根本不做几何 smooth union，只做光学边缘折射**，因此不存在 k/4 的场值下压。代价是“融合”只能靠 clip-path/形状动画模拟，不是真 SDF 融合。

**7. liquidGlassDemo ——CPU 半径补偿抵消面积膨胀。** README：“`smooth_min` inflates the boundary by up to `k/6`. The CPU pre-shrinks each ball's radius by the exact inflation amount derived from the current inter-ball gap”[19]。这是“鼓包补偿”的另一条思路：不动 k，反向收缩半径。（注意它给的是 k/6，与解析的 k/4 不同——量级同阶，差异来自补偿口径与测量点不同，属社区口径分歧。）

## 四、iOS 越界橡皮筋与回弹常数：可信度分层

**这些常数分属三层可信度，不可混为一谈。** 下表按“官方原文 > 第三方逆向/实测 > 社区推测”分层。

| 常数 | 数值 | 层级 | 出处与说明 |
|---|---|---|---|
| 越界可回弹 | `bounces` 默认 true | 【官方原文】 | UIScrollView `bounces`：“滚动视图在遇到内容边界时会弹起…默认值为 true”[10] |
| 弹簧参数化 | `Spring(response:dampingRatio:)`、`duration/bounce/mass/stiffness/damping` | 【官方原文】 | SwiftUI `Spring` 提供 `init(response:dampingRatio:)` 与互换换算（示例 duration 0.5/bounce 0.3 → stiffness 157.9、damping 17.6）[20] |
| 橡皮筋公式 | `b(x,d,c)=x·c·d/(d+c·x)`，c=0.55 | 【第三方逆向】 | UIScrollView 越界阻尼的通行逆向式；“c 固定 0.55，渐近上限 dim”[21]。**非 Apple 公开 API** |
| 回弹 380ms | 380ms + 过冲 cubic-bezier(0.34,1.56,0.64,1) | 【第三方实测】 | 同上，区块级位移回弹时长[21] |
| 位移弹簧 | damping .72 / stiffness 380；松手 .86 / 420 | 【第三方实现】 | liquid-glass-dock 参数表[6] |
| ζ≈0.73 欠阻尼 | mass 1 / stiffness 120 / damping 16（ω₀≈11） | 【第三方实现】 | liquid_glass_widgets 的 MorphPhysics[12] |
| ω≈14.14 rad/s | 由 response 0.38 反推 `2π/0.444≈14.14` | 【社区推测】 | 本次按 `ω=2π/response` 换算；注意 SwiftUI `response` 定义是“近似时长秒”而非周期，故 ω≈14.14 只是量级估算 |
| c=0.55 是弹簧阻尼系数 | —— | **误读风险** | 官方 `dampingRatio` 是“相对临界阻尼的比例”[22]，与逆向橡皮筋公式里的常量 c=0.55 **不是同一个量**，不要把两者混算 |

**关键提醒：题设中的“ω≈14.14 rad/s、c=0.55、380ms”三者来源不同、语义不同。** 380ms 与 c=0.55 出自同一份第三方逆向文档[21]；ω≈14.14 是本次由 response≈0.38s 换算的量级估计；而 Apple 官方的 `dampingRatio` 是相对量（1.0=临界阻尼）[22]。**未找到** Apple 官方公布“iOS 26 液态玻璃回弹弹簧常数”的文档，因此任何“iOS 就是这套常数”的表述都应标为第三方实测或推测。

## 五、凸起源头 → 抑制手段 → 可验证判据

**把“鼓包”当成可测的工程量，就能用判据而非手感验收。**

| 凸起源头 | 抑制手段 | 可验证判据 |
|---|---|---|
| 末项 `-k·h·(1-h)` 在中线恒压 `k/4`【数学必然】 | 把 k 压到 8–12px（而非 2×spacing）；spacing 取 16–20px | 中线与上下侧采样 `max(0, k/4 − 实测外扩)`；断言外扩 ≤3px |
| `|a-b|<k` 带非局部延伸，周边轮廓也外扩[1] | k 随间隙/梯度夹角自适应：夹角大时缩 k | 沿轮廓法向均匀采样 36 点，外扩峰值≤2px、均值≤1px |
| `k=2×spacing` 把外扩锁成 spacing/2 | 解耦：spacing 管“何时开始”，k 管“颈部粗细”，**不让 k=2×spacing** | 断言 `k ≤ 0.5×spacing`（克制档）而非 `=2×spacing` |
| `k=包围盒对角线` 使全画面熔成 blob | 仅 `glassEffectUnion` 场景用大 k；交互融合禁用 | 断言 k ≤ 0.25×min(控件尺寸) |
| 静态融合被误当“永久合并” | 临时融合用容器 spacing；静止合并才用 `glassEffectUnion`[2] | 静止态截图比对：无 union id 时轮廓不相连 |
| 按压/拖拽叠加形变放大鼓包 | 位移预算硬钳：缩放≤1.08、拉伸≤16%、大表面≤2dp[6][14] | 手势全过程采样形变峰值，超阈即失败 |
| 松手过冲制造二次鼓包 | 临界阻尼返回（ReducedMotion/Calm 无回环）[14] | 位移-时间曲线无过冲（或过冲<2%）， settled≤380ms |
| 折射位移把边缘“拉”进颈部 | 位移图关进边缘带（border≈0.07、mapBlur≈12），不做几何 union[17][18] | 中心区位移≈0，位移能量集中在边缘 7% 带内 |

## 六、可落地参数口径：“靠近才一点点融合，松手回原位，无周边凸起”

**核心判断：克制融合的关键不是调弹簧，而是把 k 从“spacing 的派生量”降级为“独立的小预算”。** 社区把 `k=2×spacing` 当作对齐 Apple 语义的标准解，但那要么接受 spacing/2 的外扩、要么把 spacing 压到很小。既然目标是“只一点点”，正确做法是**解耦两者**：spacing 继续管“多早开始有反应”，k 单独管“颈部多粗、周边鼓多少”，并给 k 设绝对上限。

**参数表（每条标注属性）：**

| 参数 | 建议值 | 属性 | 依据 |
|---|---|---|---|
| `spacing`（容器） | 16–20px（≤ 内部 HStack spacing） | 【官方原文】语义 +【第三方实现】取值 | 官方：越大混合越早[2][3]；kGlassMorphSpacing=16[4]；社区提醒 spacing 大于内部间距会静止态就粘连[7] |
| `k`（smooth union 半径） | **8–12px**；硬上限 0.25×min(边长) | 【社区推测·需真机标定】 | 由外扩=k/4 反推：k=12 → 3px 外扩；k=8 → 2px。非官方 |
| `k` 与 `spacing` 关系 | `k ≈ 0.5×spacing`（克制档），**不要** `k=2×spacing` | 【社区推测】 | 本文建议；与[7]的 k=2×spacing 相反，因目标不同（他要“像水滴”，此处要“不鼓”） |
| 颈部宽度 | ≈0.3–0.5×k（约 3–6px） | 【社区推测】 | k=8–12 时的自然颈部量级 |
| 位移/外扩幅度上限 | 静态外扩≤2–3px；按压缩放≤1.08、拉伸≤16% | 【第三方实现】+【社区推测】 | liquid-glass-dock ≤16%[6]；2dp 大表面上限[14] |
| 淡出窗（k 随 gap 衰减到 0） | 8–12px 内线性归零 | 【社区推测·需真机标定】 | 让“靠近才出现”有明确起止，避免远距离预鼓 |
| 返回弹簧 | 临界阻尼（dampingRatio≈1），settled≤380ms；或 ζ≈0.73 仅小控件 | 【官方原文】参数化 +【第三方实现】 | 官方 `dampingRatio` 1.0=临界[22]；shayxo 临界阻尼无回环[14]；liquid_glass_widgets ζ≈0.73[12] |
| 减弱动效 | 关闭缩放/回弹，仅保留光效 | 【官方原文】 | “减少动态效果…禁用弹性属性”[23]；ReducedMotion 实现[14] |

**三条实现路线按“鼓包容忍度”排序，供取舍：**

1. **不做几何 union、只做光学边缘折射**（Aave / samasante 路线）：外扩风险最低，因为根本没有 smin 场值下压；缺点是“融合”要靠 clip-path 或形状动画模拟，不是真 SDF 颈部[17][18]。
2. **做 union 但把 k 压到 8–12px 并随间隙淡出**：保留真液颈，外扩预算≤3px；需要在轮廓法向上做采样校验。
3. **用 `glassEffectUnion` + 大 spacing 的“整组一块玻璃”**：仅适用于静止态就应合并的分段控件组，不适用于“靠近才融合”的交互[2]。

**验证方法（可直接写进测试）：** 对两圆在不同 gap 下采样零等值线，取 (a) 中线外扩量、(b) 上下侧最大外扩、(c) 颈部宽度、(d) 完全分离时的 gap 阈值四项；断言 (a)(b) ≤3px、(d) 落在 spacing±2px。这样“克制”就从形容词变成可回归的阈值。

**诚实声明的证据缺口：** Apple 官方**未公开**任何 smin/k/颈部宽度参数，也**未承诺**“不产生外凸”；因此第六节所有 k、颈部宽度、淡出窗数值均属【社区推测·需真机标定】，不是官方推荐值。iOS 26 系统自身的融合实现参数**未找到证据**，本报告不对“iOS 内部如何做”作断言。`TensionHysteresis` 符号**未找到证据**。Aave 原文页本次抓取被拦截，相关参数经第三方复现记录交叉印证[18][24]。

## 引用来源

[1] https://www.iquilezles.org/articles/smin
> "the smooth-minimums in the DD family will never produce a correct SDF in the blended region... regions of under-estimation for ALL smooth-minimum belonging on the DD and CD families span to infinity, ie, non-local."

[2] https://developer.apple.com/documentation/swiftui/applying-liquid-glass-to-custom-views
> "The larger the spacing value on the container, the sooner the Liquid Glass effects behind views blend together and merge the shapes during a transition."

[3] https://developer.apple.com/cn/documentation/swiftui/glasseffectcontainer?changes=_2_4
> "当形状彼此靠近时,它们的路径开始相互混合｡间距越高,形状彼此靠近时混合开始得越早｡"

[4] https://pub.dev/documentation/g1455/latest/g1455/kGlassMorphSpacing-constant.html
> "a neck of a few dozen pixels between a 44-pt button and the panel it opens, thick enough to read as liquid and short of the swell a wider fold puts on every edge (k / 4 where two edges coincide)."

[5] https://docs.rs/cranpose-liquid/latest/cranpose_liquid/glass_morph/struct.GlassMorph.html
> "Viscous leading-edge bulge: while the shape travels or inflates, its side facing `bulge_direction` swells like a pulled droplet. Amplitude in dp, usually driven by morph velocity."

[6] https://github.com/liquid-glass-dock（README 参数表，经检索快照）
> "按压形变:1 → 1.08 缩放,叠加按速度而成的横向拉伸(≤16%)...位移弹簧 damping .72 / stiffness 380｡松手弹簧 damping .86 / stiffness 420"

[7] https://preetsuthar.me/writing/how-shapes-melt-into-each-other
> "Halfway across a gap of width g, both distances are g/2, so the blended value there is g/2 − k. The shapes connect once the gap is narrower than 2*k."

[8] https://developer.apple.com/cn/documentation/appkit/nsglasseffectcontainerview/spacing?changes=_3_1
> "默认值零足以批量处理符合条件的玻璃效果视图,同时避免对邻近的其他视图造成失真和合并效果｡"

[9] https://developers.apple.com/cn/videos/play/wwdc2025/219
> "在展示菜单时 气泡会直接展开 显示其中包含的内容...随着控件的不断变形 显得流畅丝滑"

[10] https://developer.apple.com/cn/documentation/uikit/uiscrollview/bounces?changes=l___4
> "如果此属性的值为 `true`,滚动视图在遇到内容边界时会弹起...默认值为 `true`｡"

[11] https://developer.apple.com/documentation/swiftui/applying-liquid-glass-to-custom-views
> "Use the `glassEffectUnion(id:namespace:)` modifier to specify that a view contributes to a unified effect with a particular ID."

[12] https://blog.gitcode.com/999124d09110ac30fce61b8aaa60ee25.html
> "质量 mass: 1.0 刚度 stiffness: 120.0 → ω₀ ≈ 11 rad/s 阻尼 damping: 16.0 → 阻尼比 ζ ≈ 0.73"

[13] https://pub.dev/documentation/liquid_glass_widgets/1.10.0/widgets_overlays_glass_modal_sheet/SheetMorphGeometry-class.html
> "rubberBand(double offset, {required double limit, double tension = 1.0}) → double — iOS's rubber-band curve: direct at first, asymptotically stiffer."

[14] https://liquidglass.shayxo.dev/interaction
> "surfaces of 160 dp and more press 2 dp a side, do not leave their place and stretch at most 2 dp, as `Calm` does."

[15] https://liquidglass.shayxo.dev/generic-interaction/
> "A scroll that takes the gesture returns the press and the pull critically damped, with no ring."

[16] http://liquidglass.shayxo.dev/research/the-record
> "remaining(t) = D (1 + ω t) e^(−ω t)... The 90 % centre-travel time is 3.89/ω ≈ 177 ms at ω = 22."

[17] https://github.com/samasante/liquid-glass（README Options）
> "scale: -112 // displacement strength; negative = magnifying bulge −60 subtle … −180 dramatic... mapBlur: 12 // curvature of the bulge: small = hard rim, large = dome"

[18] https://de.aritro.xyz/glass
> "The bezel ate the lens. The falloff band was so wide that every pixel inside the lens was displacing... Narrowing the band and sharpening the falloff fixed the center."

[19] https://githubhelp.com/KX-1126/liquidGlassDemo
> "smooth_min inflates the boundary by up to `k/6`. The CPU pre-shrinks each ball's radius by the exact inflation amount derived from the current inter-ball gap."

[20] https://developer.apple.com/documentation/swiftui/spring?changes=late_8,late_8
> "let spring = Spring(duration: 0.5, bounce: 0.3) let (mass, stiffness, damping) = (spring.mass, spring.stiffness, spring.damping) // (1.0, 157.9, 17.6)"

[21] https://www.npmjs.com/package/@v-mk/rubber（rubber-band.md）
> "阻尼系数c 0.55 iOS 原生实测逆向值... 松手后越界部分在 380ms 内平滑弹回边界｡"

[22] https://developer.apple.com/cn/documentation/uikit/uiview/animate(withduration:delay:usingspringwithdamping:initialspringvelocity:options:animations:completion:)?changes=_2_4
> "dampingRatio 弹簧动画接近静止状态时的消振比｡"

[23] https://developer.apple.com/cn/documentation/technologyoverviews/adopting-liquid-glass
> "用户可以在设备设置中为 Liquid Glass 选取喜好外观,或开启辅助功能设置以减少界面的透明度或运动｡这些设置可以移除或修改某些效果｡"

[24] https://unlimited.studio/en/blog/craft/liquid-glass-svg-filter
> "Aave Labs recently wrote about building glass for the web... They didn't release any code, so we rebuilt it in Vue to understand it."
