# Route A P1 施工单（§74 阶段开工）

> 依据：四项已锁定裁决、`GLASS_LAB_ROUTE_A_AND_OSS_RESEARCH_PROPOSAL.md`、
> `docs/research/液态玻璃六库与官方证据深度核验.md`。
> 本阶段产物：`src/glass/unifiedField.ts`、`scripts/verify-section74.cjs`、本施工单。
> **P1 地基 + Pages 展台整合已完成；生产折射真源未切换（全站组件视觉零回归）。**

## 一、本阶段做了什么

1. 落地 P1 最小可复用算法清单的 P1-0 / P1-1 / P1-2，集中在 `unifiedField.ts`：
   - `sdRR`：归一化超椭圆圆角场，n=2 圆弧精确式与 `sdfRoundedRect` 逐值一致；
     n=3 用 cbrt + 乘法链，**零 `Math.pow`**（§44 红线）。
   - `unifiedSdf`：**簇合并**（union-find 分组相接对，组内 `uSmin` 并入场值本身，
     组间硬 min），彻底不写 `d += near*(merged-d)` 加权补丁（C3 病根）。
   - `unifiedGradient`：中心差分法线，场与法线同一真源（C4 单真源）。
   - `noInvertLimit`：薄边/窄颈位移限幅，防高折射反折削边。
   - `uWaistBell` / `buildBridges`：C1 钟形腰剖面；`bond` / `stretch` 连续量取代
     `NECK_ONSET` 阶跃，供后续接 `TensionHysteresis` / `neckWaist(stretch)`。
2. 把报告 §六 的**削边消融四档实验**落成可运行脚本 `verify-section74.cjs`（18 项），
   已接入总编排与红线。
3. 每条借用都带 `[仓库@commit:文件:行号]` 锚点，全部系数标为 **[C] 工程量级**，
   不写成官方常数；`sdRR` 的 pow 按 §44 改查表/分支，未照搬。

## 二、消融四档实测（本阶段最重要的结论）

场景：三成员相接帧真实几何；档 0=`containerField.mergedSdf` 补丁路线，
档 1=统一场硬 min，档 2=+分组 smin，档 3=+noInvert + 腰同源。

| 档 | 法线跳变数 | 融合带一阶导 p95 | p50 (ms/千次) |
|---|---|---|---|
| 0 补丁 | 9 | 0.0041 | 0.32 |
| 1 硬 min | 8 | 0.0024 | 0.64 |
| 2 分组 | 9 | 0.0028 | 0.31 |
| 3 全档 | 9 | 0.0028 | 0.35 |

**诚实结论：只换场求值函数，不足以解决「不规整」。** 融合带法线角一阶导 p95
从 0.0041 降到 0.0028，量级极小；跳变数未下降，且各档 max 都接近 π（圆边界
正常法线翻转，非补丁造成）。性能上档 2/3 的 p95 约为档 0 的 0.5–0.7×，
无 pow 路线没有撞 §44 长任务红线 —— 说明**单一 2D 场在性能侧可行，但视觉侧
收益不来自场函数本身**。

这直接否掉了「把 P1 等价于换个场求值」的想当然，也避免了一次白做工：
按裁决 1 钉死的「不规整 = 盒体周边削边、扁平化、倒角错位与硬裁切」，真因仍在
**C1（轮廓压成圆、一维采样）、C4（mask 与场两套零等值线）、C6（filter 无外扩）**，
以及 `fusedOutlineSamples` 把矩形/胶囊盒体削圆裁短。

## 三、P1 主切换的正确顺序（下一阶段）

1. **C6 先行**：`buildFilterTree` 的 `<filter>` 与 `bakePairDisplacementMap` 的 pad
   按 `max(bezel, sminMargin, dispScale)` 对称外扩。牵连 §41 / §65 / §66 的
   「filter width 与本地盒对齐」判据，需按新口径诚实重定并附更严兜底。
2. **C1 + C4 同批**：`fusedOutlineSamples` 退出生产路径，轮廓改由统一场经
   marching-squares（报告 P1-4，仅调试/描边，不做渲染真源）产出；
   mask alpha/cov 与梯度法线共用同一 `unifiedSdf`。
3. **裁决 2 的连续驱动**：`TensionHysteresis` + `neckWaist(stretch)` 接入场层，
   删除 `NECK_ONSET` / `ext` 阶跃与 C3 事后挖腰；阈值全标 [C] 可调参，
   补 `cool` 冷却态（防断后立刻重粘）。
4. **裁决 3 展台事件驱动**：接近预鼓包 → ~0.34s 瞬态液桥 → 合体单胶囊 /
   拉断冷却弹回；用 `Fluid.next` 可中断弹簧编排，结束无条件回落，稳定态 30 帧零漂移。
5. **重审基线**：§34 / §48 / §63 / §70 / §73 闸门按新场层重核，不靠放宽刷绿。

**硬约束**：每动一个文件先跑其对应 § 回归；全程零 `Math.pow`；不做全局 smin；
Chromium 单边 `backdrop-filter:url()` 依赖写入留口；方向高光与非色散映色
**等 WebGL2 单 Pass 试点通过后再接**（裁决 4）。

## 四、留口

- `unifiedField.ts` 当前无生产 import，bundle 逐字节未变；线上视觉与本阶段前一致。
- 消融耗时是 Node 侧 10 万次场求值的相对量级，不等于真机 GPU 帧耗时；
  报告要求的 WebGL2 采样基准（lzq 13-tap 金字塔+B-spline vs Surdeddd 5-tap LOD）
   尚未执行，Surdeddd 全仓亦未逐行核读。
- 四档实验的「法线跳变数」度量对圆边界法线翻转不区分，故主判据采用
  「不劣于 + 融合带一阶导 p95 量化登记」，不包装成「已根治」。
- `bun.lock` 未随 P0 package.json 清理重生成（构建走 esbuild，不读它），非阻断。

## 五、Pages 整合（**已撤销，仅留作决策记录**）

> **撤销原因（用户裁决）**：与实际实验展台重复；且深色 Canvas 效果图片与
> 页面主题基调格格不入。`UnifiedFieldBench.tsx` / `#field-lab` section /
> 「统一 SDF 场」导航项已全部移除，那批展台效果图与证据包不再交付。
> 消融四档仍由 `verify-section74.cjs` 以纯计算 + 真 Chrome 加载核验；
> Route A 成果由**实际实验展台**承载（`verify-routea-live.cjs`）。
> 下方为撤销前的实施记录，口径已失效，仅供追溯。

按「整合到 pages」的要求，把消融四档从纯脚本变成 **gh-pages 线上可见展台**：

- 新增 `src/components/UnifiedFieldBench.tsx`，挂到 `App.tsx` 的 `#field-lab` section，
  导航加「统一 SDF 场」一项。展台用 Canvas 2D 逐像素画：轮廓折射带按位移法线着色、
  淡黄短线画稀疏法线、虚线框是成员真实几何（用来核「盒体是否被削边」）；
  四档按钮可实时切换，并显示融合带一阶导 p95。
- 文字/按钮配色走 `theme.onSurface` / `onSurfaceVariant` / `outline`，
  浅色与深色主题都可读；**零 CSS 渐变**（Canvas 绘制不算）。
- 真 Chrome 实测：9 section · `#field-lab` 在线 · canvas 1 · 4 档按钮 ·
  切档零 JS 错误 · 零 HTTP≥400 · p95 显示 0.0028 rad。
- 判据按新真源诚实更正并**加严**：§33 文件数 81→82、section 8→9 且 9 个 id
  逐个精确断言、§37 加严要求展台 canvas 与 4 档按钮在线；红线改为「仅由 Pages
  展台消费 unifiedField，生产折射真源未切换」。

**定位重申**：这是对照展台，不是生产真源。全站开关/滑块/吸附态的
`feDisplacementMap` 仍走 `liquidGlassKernel` 既有路径；C6 → C1+C4 → 滞回连续驱动
→ 展台事件驱动 → 重审基线，仍是下一阶段的主切换顺序。

## 六、主切换：把统一场接进实际实验展示（用户「实验展示内容仍是旧版」）

独立展台不够，用户要求把成果应用到 `GlassEffectContainer(spacing:) · 相邻玻璃融合实验室`
等实际实验展示里。本阶段动的**是生产折射真源**，但仍限定在自由吸附 merge 通道：

| 文件 | 改动 |
|---|---|
| `containerField.ts` | 新增 `routeAConfigFor(field)`（由 restrained 的 window/radius/waist/separation 派生，零新尺度）；`fieldGradient` 加可选 `routeA` 分支走 `unifiedSdf`，`raw/second` 恒按成员硬并集求以保持 §69 cover 判据；新增 `bridgeFadeAt` 桥接间隙带淡出 |
| `liquidGlassKernel.ts` | `GlassGeometry` 加 `routeAField`；烘焙每次只算一次 routeA 配置；`scaledField.restrained` 补传 `merge`（此前漏掉会让首帧静默回退旧场）；`bakePairDisplacementMap` 透传 + C6 `pad=1.6×bezel` 对称外扩 |
| `GlassFieldScope.tsx` | 整场与 pair 位图同置 `routeAField: neckMerge`；`useMergedField` 通道传参。其余三种展示场景与 §34 rubber-band 对照场景逐值不变 |

**为什么需要 `bridgeFade`**：§69 的 `cover=-second` 只在「被 ≥2 成员覆盖」时非零；
统一场的融合恰恰发生在**两成员之间的间隙**（`second>0`），那里 smin 长出的内侧弧
会被当成外轮廓 rim 保留。按同一 0.94 深度对桥接间隙带再淡一次，外轮廓
（远离桥段或 bond=0）恒不受影响。

**真 Chrome A/B 实渲染**（`verify-routea-live.cjs`，同几何同拖拽，解码真实 feImage 位图）：

| | 旧补丁路线 | Route A 主切换 |
|---|---|---|
| pair 位图宽 | 484 | **530**（C6 外扩 +46） |
| 外轮廓 rim | 43 / 43 | **43 / 43**（零损伤） |
| 内轮廓 AB / BC | 2.33 / 14.33 | **0 / 1.33** |
| 内侧/外侧比 AB / BC | 0.054 / 0.333 | **0 / 0.031** |

即融合区折射边缘比旧版**更接近官方「几乎消失」**，且外轮廓完整。位图数据 URL
长度与尺寸均不同，证明不再是「只加一个独立展台」。

**判据诚实更正**：§69 ② 按 fieldGradient 新返回结构重断言（routeA 与默认分支并存、
raw/second 恒按硬并集）；§69 ⑫ 取样窗口按 C6 外扩半差平移（阈值 ≤0.30/≤0.45 一字未改）
并加「外扩量 0~30px」兜底；§69 ⑬ 静止期 feImage 还原属**历史时序波动**（旧版同样
900ms 未还原、2500ms 还原），由编排重试取优覆盖，不改判据。
§74 红线与 ⑥ 改为「主切换：实验展台自由吸附通道由统一二维 SDF 场求值」。

**仍未做**：C1 `fusedOutlineSamples` 把成员压成圆、C4 mask 与场两套零等值线（mask
同源 marching squares）、滞回 `TensionHysteresis`/`neckWaist(stretch)` 连续驱动场层、
展台事件驱动、§34/§48/§63/§70/§73 基线重审。全站开关/滑块/竖柄等非吸附通道
折射未动。

## 七、收敛：撤销重复展台并完成上线

按用户「统一消融对照板块可以取消了，因为重了；放出来的效果图片与周围主题
基调格格不入」：

- 删除 `src/components/UnifiedFieldBench.tsx`、`App.tsx` 的 `#field-lab` section
  与「统一 SDF 场」导航项、对应 import；源码零残留。
- 那批深色 Canvas 展台截图与证据包不再交付，页面回到 8 个 section 的原有基调。
- 判据按真源诚实更正且**加严**：文件数 82→81、section 9→8 且 8 个 id 逐个精确
  断言、显式断言 `!field-lab` / 零对照 canvas；§74 ⑥ 改为「重复展台已撤销 +
  主切换成果仍在」，§69 / §74 红线不动数值口径。
- 消融四档不因撤销展台而丢失：纯计算 + 真 Chrome 加载核验仍在
  `verify-section74.cjs`；实际实验展台的新旧 A/B 在 `verify-routea-live.cjs`。
- 本轮同时补完上一轮未跑完的推送与 Pages 发布。

## 八、档 2 smin 试验（用户裁决「先试试档二」）

用户认为削边消融四档里的**档 2（场 + 分组 smin）**观感更合适，并指出
无头渲染的拖拽相接 / 松手滞留仍「被裁切、变形的很严重」。本阶段：

- `ROUTE_A_TIER2_SMIN = true` → `routeAConfigFor` 的 `waist` 恒 0，只保留
  `blend=max(2,radius*2.2)*(1-separation)` 的分组平滑并集；档 3 口径保留
  在注释里，可一键回退比对。
- **mask 同源**：`ensureFieldMaskSync` 新增 CSS 坐标的二维 SDF 求值器参数，
  `fusedOutlineSamples`/`fusedOutlinePath` 新增场零等值线扫描分支
  （逐列沿法向求符号变化 + 二分，再走已有 Catmull-Rom C1 闭合路径）。
  这从根上消掉一维 `H(s)` 把不同尺寸成员压到单一 `centerN` 中心线造成的
  削平顶 / V 尖角 / 竖直裁断，也让 mask 与位移图严格同形。
- 实测（真 Chrome 拖拽相接帧）：轮廓相对真圆并集最大内缩 **18.9 → 0.15px**、
  平均绝对偏差 **4.0 → 0.21px**，相接处保留 2.60px 平滑颈部外扩。
- 顺带完成上轮「普通滑块数柄拓展」：玻璃拇指 `14→18`、专属倍率
  `SLIDER_THUMB_GLASS_SCALE=1.55`、`setDropLens` 改三档注入；按下实测
  `27.9×49.6 / feImage 18 / 位移 8.82`，静态条纹 A/B 里两侧填充块条纹被弯折。

判据按真源诚实更正且加严（§68 ⑥ / §70 ⑥ / §65 ② / package ⑤，后者还修了
`!undefined` 恒真的失效判据），新增 `verify-tier2-smin.cjs` 12 项接入编排。
全量 **40/40 步 · 红线 41/41** 全绿。详见 `档2smin试验说明.md` 与证据包。

## 九、映色色散（用户「与普通色散不同、能映照周围色彩」）

- 容器联合场滤镜改**单次几何位移**：撤掉 R/G/B 三份错位 + feComposite，
  从根上消掉用户指出的「融合处边缘仍有重叠痕迹」；
- 位移后接保色相 YCC vibrancy 近似的单个 `feColorMatrix`
  （`R'=Y+g(R−Y)`，亮度/色相守恒、只放大色度），被弯折进边缘带的
  邻近内容色被放大 → 边缘映上周围色而不拆 RGB、不出彩虹边；
- 增益由 pulse rAF 的 CSS 变量 + 交互帧标记在 `syncField` 内统一驱动，
  过渡窗口推起、稳定态归恒等（发布会 #27 时段性证据）；
- 真 Chrome 抓出并修掉 `feFlood` 中性灰打底让 backdrop-filter 位移输入
  整体失效的 §50 同类 Chromium 限制，配套更正 §54 ⑱ 判据并加严；
- 双 id 克隆 A/B 实测：色度 +0.0529、色相偏移 1.43°、40137 显著像素，
  稳定态零映色。详见 `映色色散说明.md` 与 `verify-chromatic-bleed.cjs`。
