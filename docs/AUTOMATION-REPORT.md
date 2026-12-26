# 融合实验田 · 完整自动化测试报告

> 生成：2026-12-26T13:30:00.736Z · 基线 `glass-lab @ 1b086a9` · 站点 `liquid-glass-lab/`
> 由 `scripts/verify-fusion-suite.cjs` 一键生成；headless 软合成帧数据不等于真机 GPU。
> 开工入口：`docs/必读索引.md`（v1）；第一步即跑 `scripts/verify-read-first.mjs` 查漏挂/断链/漏登记。

## 1. 执行命令与结果

| 步骤 | 命令 | 结果 | 耗时 |
| --- | --- | --- | --- |
| 读前索引入口闸门（漏挂/断链/漏登记） | `node scripts/verify-read-first.mjs` | ✅ 通过 | 0.6s |
| 融合总闸门（P0+P2 契约） | `node scripts/verify-fusion.mjs` | ✅ 通过 | 0.8s |
| glass-lab 分支闸门 | `node scripts/verify-glass.mjs` | ✅ 通过 | 4.4s |
| drop-in 自包含自检 | `node drop-in/verify.mjs` | ✅ 通过 | 7.3s |
| TypeScript --strict 增量检查 | `ln -sfn /data/workspace/.p4deps/node_modules node_modules` | ✅ 通过 | 6.0s |
| P1+P2 运行时（真 Chrome） | `node scripts/verify-fusion-runtime.cjs` | ✅ 通过 | 16.1s |
| Step 2 运行时 / 48 块压测 | `node scripts/verify-glass-runtime.cjs` | ✅ 通过 | 94.6s |
| Step 3 运行时 / 26 同屏 + 触控 | `node scripts/verify-glass-step3.cjs` | ✅ 通过 | 40.3s |
| Step 4 运行时 / 容器场 | `node scripts/verify-glass-step4.cjs` | ✅ 通过 | 15.1s |
| P3 全场景压测与样式检查 | `node scripts/verify-fusion-scenarios.cjs --json=/tmp/fusion-scenarios.js` | ✅ 通过 | 65.9s |
| P4 站点统一与零伪高光验收 | `node scripts/verify-p4-sites.cjs` | ✅ 通过 | 0.5s |
| P5 折射稳定性（相邻 hover / 松手 / cap 驱逐） | `node scripts/verify-refraction-stability.cjs` | ✅ 通过 | 8.9s |
| P5+ 折射常驻（静止/交互不熄灭 / 视口裁剪） | `node scripts/verify-persistent-refraction.cjs` | ✅ 通过 | 10.3s |
| P5+ 瞬态拇指（静止扁平 / 按压才折射 / 松手熄灭） | `node scripts/verify-transient-thumb.cjs` | ✅ 通过 | 8.0s |
| P5+ 一级菜单按需挂载 / MD3 对称形变 / 多组件性能 | `node scripts/verify-view-menu.cjs` | ✅ 通过 | 51.1s |
| P5+ smin 吸附融合边缘消失 / 模糊一致回归 | `node scripts/verify-field-fusion.cjs` | ✅ 通过 | 18.0s |
| P5+ 拖拽期烘焙性能 / 交互降质 + 静止精修回归 | `node scripts/verify-fusion-perf.cjs` | ✅ 通过 | 17.1s |
| P5+ 默认参数可读性 / 开关放大居中 / 吸附融合组件场景回归 | `node scripts/verify-ux-scenes.cjs` | ✅ 通过 | 10.0s |

**合计 18/18 步通过 · 总耗时 376.2s**

## 2. 静态红线扫描

- ✅ 玻璃材质源码零 CSS 渐变
- ✅ 零硬编码糖果色 HEX（仅允许静态 error / 黑白）
- ✅ 活跃成员上限恒为 3
- ✅ LRU 缓存上限 64
- ✅ 两侧 D 层诚实标注
- ✅ cmf 仅 palette 注记
- ✅ 零 @/ 别名
- ✅ 无障碍降级分支存在
- ✅ 静止零全屏滤镜层
- ✅ package.json 与原包逐位一致（零新增依赖）
- ✅ 已部署产物无本体糖霜渐变
- ✅ 两侧玻璃源码零 specular / 高光 PNG / 高光层
- ✅ 两侧玻璃源码零 rimShadow / bleed / inset 伪高光 / warp-edge 装饰通道
- ✅ 部署 CSS / JS 零高光层规则与烘焙高光位图
- ✅ 站点 UI 文案零高光效果宣称（允许「零伪高光」声明）
- ✅ 零伪高光判据已纳入运行时与全场景压测
- ✅ 试吃台零原生滑块/下拉，填充样式只读 HCT 外观
- ✅ 附页运行时已断言三滑块组件化、零默认控件

**18/18 条通过**

## 3. 全场景压测与样式检查

- 场景组：5（S1 桌面组合矩阵 / S2 移动 DPR3 触控 / S3 降级 / S4 视口矩阵 / S5 主题连切）
- 样式审计：14 次 · 压测：14 次 · 断言 338 项
- 本体覆盖：0~57（matte 原貌态为 0 标记）
- `<filter>` DOM：35~48（按档位共享 + 槽位池，不随本体膨胀）
- HCT on-surface/surface 对比度下限：14.34
- 活跃 lens 峰值：3 ≤ cap 3
- 交互期帧 p50（软合成观察值）：min/med/max = 16.70/50.00/216.70 ms
- 交互期帧 p95（软合成观察值）：min/med/max = 16.80/166.60/316.60 ms
- 释放折射后静止帧 p50：min/med/max = 16.70/50.00/116.50 ms（桌面主口径 16.7ms；软合成观察上限 50ms）
- 静止交互名额全归还（常驻层不占 acquireLens）：14/14 · 静止 p50 ≤34ms：7/14
- 静止收敛二次采样：max attempts = 2（软合成瞬时抖动如实记录，判据不放宽）

## 4. 各步骤末行摘录

### 读前索引入口闸门（漏挂/断链/漏登记）

```
  ✓ 基线原有文件 43 个 |   ✓ 43 个原有 drop-in 文件逐字节 0 差异 | 40 通过 / 0 失败
```
### 融合总闸门（P0+P2 契约）

```
✅ 融合总闸门 · 253 项全绿 · 契约唯一 / 43 文件锁 / 玻璃层零渐变 / 按尺寸共享小位图 / cap=3 / P2 官方特色 9 项有落点
```
### glass-lab 分支闸门

```
✅ glass-lab 闸门 · 122 项全绿 · 26 组件覆盖 · 43 文件基线逐位一致 · 零渐变 / 零降采样 / 槽位池 / 甜品玻璃契约
```
### drop-in 自包含自检

```
✅ drop-in 自检 · 55 文件 · 213 个相对 import · 40 条聚合导出 · 0 悬空 / 0 别名 / 0 孤岛 · 宿主无关
```
### TypeScript --strict 增量检查

```

```
### P1+P2 运行时（真 Chrome）

```
P4 零伪高光 {"rest":{"specularNodes":0,"glassInset":0,"whiteRim":0,"warpEdge":0},"pressed":{"specularNodes":0,"glassInset":0,"whiteRim":0,"warpEdge":0}} | 运行时汇总 {"shared":"","controls":57,"filterDom":42,"cap":"3","lensPeak":"3","gradHits":12,"geom":{"switch":0,"slider":0},"frames":{"p50":83.30000000000018,"p95":133.30000000000018,"over50":3,"n":3},"idle":{"n":37,"p50":16.699999999999818}} |   ✅ P1+P2 
```
### Step 2 运行时 / 48 块压测

```
玻璃化运行时/压测 · 234 通过 / 0 失败 |   （资源 404 噪声 18 条，来自原组件既有在线字体/预设图外链；不计入玻璃层缺陷） |   数字：26 组件 × 3 态 = 78 组；hover 52/52；PNG 51/51；48 块 filter 5；maxLens 1；p50 16.7ms / p95 16.7ms；缓存上限 64 / 终态 64
```
### Step 3 运行时 / 26 同屏 + 触控

```
  （资源 404 噪声 76 条，来自原组件既有在线字体/预设图外链） |   Step 3 收官验证 · 48 通过 / 0 失败 |   数字：26 同屏 mount 1307ms / 长任务 5 条(>50ms 5) / filter 4 / maxLens 2 / 并发槽位 2→3 / 烘焙 p95 33.9ms / DPR3 PNG 6 张 / 跨引擎 webkit:未装 firefox:未装
```
### Step 4 运行时 / 容器场

```
Step 4 择优整合验证 · 43 通过 / 0 失败 |   数字：容器 filterDom 1 / 缓存 1·3·5 / 并发槽位 2 / 几何 delta 0px / 颈部宽窄 30.00→-13.00 |   （控制台噪声 8 条，来自原组件既有在线字体外链）
```
### P3 全场景压测与样式检查

```
  静止交互名额全归还 14/14 · 静止 p50≤34ms 7/14 · 二次收敛 max=2 |   报告 → /tmp/fusion-scenarios.json |   ✅ 场景压测与样式检查 · 338 项全绿
```
### P4 站点统一与零伪高光验收

```
✅ P4 站点统一验收 · 30 项全绿 · 真源逐字节同源 / 三站零伪高光 / 截图矩阵 19 张
```
### P5 折射稳定性（相邻 hover / 松手 / cap 驱逐）

```
✅ C 无 none 残留 | ✅ C 最后控件拿到折射 | JS 错误 0 []
```
### P5+ 折射常驻（静止/交互不熄灭 / 视口裁剪）

```
视口裁剪 {"far":{"refracting":0},"back":{"refracting":5}} | 静止帧观察值 {"n":15,"p50":66.69999999999982,"p95":116.70000000000073} |   ✅ 折射常驻验证 · 12 项全绿 · 静止 5 层常驻 / 交互名额 0 / 不熄灭
```
### P5+ 瞬态拇指（静止扁平 / 按压才折射 / 松手熄灭）

```
release {"count":10,"url":0,"none":10,"opaque":10,"translucent":0,"dropClear":0,"scaled":0,"dropFit":[],"insetGlow":0,"styles":[{"bf":"none","bg":"rgb(90, 88, 146)"},{"bf":"none","bg":"rgb(90, 88, 146)"},{"bf":"none","bg":"rgb(90, 88, 146)"},{"bf":"none","bg":"rgb(90, 88, 146)"}],"active":"1","spring":"0","filterDom":45} | matte 降级 {"clicked":true,"url":0,"rest":0} |   ✅ 瞬态拇指验证 · 19 项全绿 · 静止 10 个扁
```
### P5+ 一级菜单按需挂载 / MD3 对称形变 / 多组件性能

```
drop expressive [{"bf":"saturate(1.22) url(\"#md3e-glass-627\")","scale":"1.55","cls":"pointer-events-none absolute top-1/2 -translate-x-","dropId":"md3e-glass-627","rest":"none"}] | frames {"n":13,"p50":83.30000000000291,"p95":116.70000000000437} |   ✅ 一级菜单 / 形变 / 性能验证 · 96 项全绿 · 8 视图按需挂载 / 轨道零液滴拉伸 / 按钮中心对称 / 无残留
```
### P5+ smin 吸附融合边缘消失 / 模糊一致回归

```
mag {"innerPeak":0,"outerPeak":127.09445306542689,"midY":61,"ax":240,"bx":276,"leftEdge":221} | matte {"clicked":true,"layer":false,"drops":[["rgb(226, 223, 255)","1px","rgba(0, 0, 0, 0.12) 0px 4px 12px 0px"],["rgb(226, 223, 255)","1px","rgba(0, 0, 0, 0.12) 0px 4px 12px 0px"],["rgb(226, 223, 255)","1px","rgba(0, 0, 0, 0.12) 0px 4px 12px 0px"]]} |   ✅ 吸附融合边缘回归 · 18 项全绿 · 边缘消失 / 遮罩连续 / 模糊一致 / 外折射保留
```
### P5+ 拖拽期烘焙性能 / 交互降质 + 静止精修回归

```
settled {"filterId":"md3e-glass-field-5","dispW":595,"dispH":112,"filterW":1190,"filterH":224,"scale":"28.80","mask":"url(\"data:image/png;base64,iVBORw0KGgoAA","filters":43,"feImages":43,"drops":[{"cx":603.75,"cy":484.171875},{"cx":678.046875,"cy":503.71875},{"cx":838,"cy":483.75}],"status":"当前桥接：1 对 · 已吸附融合 (滞回维持 ≤ 1.3×)"} perf {"long":0,"longMs":0,"p50":250,"n":45,"hrefChanges":42} | frames {"p
```
### P5+ 默认参数可读性 / 开关放大居中 / 吸附融合组件场景回归

```
scene1 {"members":"3","filter":"md3e-glass-field-6","buttons":3,"filters":43} | fab {"f0":["1",1],"f1":["4",4]} |   ✅ 可读性 / 开关居中 / 组件场景回归 · 21 项全绿 · 4 类真实控件共用 smin 合并场
```

## 5. 诚实留口

1. `webkit` / `firefox` 内核未安装，跨引擎结论仅 Chromium 强制分支模拟 + 契约扫描；真机 GPU 帧率、iOS Safari / Android Chrome 触控弹簧手感、折叠屏仍需人工把关。
2. `tsc` 用 `--noImplicitAny false` 绕过 43 哈希锁内 `drop-in/aosp/materialShapes.ts:511` 的既有 TS7022 债；其余 `--strict` 项不变。
3. 原包 11 处装饰渐变（星野 / 条纹 / 卡片 / Tailwind 工具类）按顶替基线保留；玻璃材质层零渐变。
4. 原组件在线字体外链 404 为既有噪声，运行时脚本已路由桩化并排除计数。
5. P5+ 一级菜单按需挂载后，默认视图 46 个本体常驻折射 / 39 棵 filter 树（原全挂载 93 / 86）；headless 软合成静止 p50 约 50ms、场景压测 p50 中位 100~133ms（真机 GPU 待核）；硬契约是交互名额 0 / cap≤3 / filter DOM 按尺寸共享不膨胀 / 几何 0px。
6. 统一实验室内核沿用原包位移图策略（大面板 `dispScale=0.5`、DPR≤2），与 drop-in 侧「零降采样 / PNG 头 = CSS×DPR」口径不同，不混写为同一结论。
