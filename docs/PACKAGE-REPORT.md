# §58 新真源自动化验收报告

- 分支：`glass-lab @ 38a933e`（真源：`md3e-liquid-glass-lab-package` / 基线 `5fd8399`）
- 编排：`node scripts/verify-package-suite.cjs` · 370.6s
- 结果：**30/30 步 · 红线 34/34**
- 历史资产：原 23 步 `verify-fusion-suite.cjs` 针对 §32 架构，保留但不再执行

## 步骤

- ✅ read-first     0.7s    ✓ 43 个原有 drop-in 文件逐字节 0 差异 | 40 通过 / 0 失败
- ✅ branch-gate    1.1s  ✅ glass-lab 闸门 · 122 项全绿 · 26 组件覆盖 · 43 文件基线逐位一致 · 零渐变 / 零降采样 / 槽位池 / 甜品玻璃契约
- ✅ dropin         8.2s  ✅ drop-in 自检 · 57 文件 · 220 个相对 import · 40 条聚合导出 · 0 悬空 / 0 别名 / 0 孤岛 · 宿主无关
- ✅ package        24.7s  组合 6 · 最低对比度 seg=6.47 nav=6.47 · 静止 url=6/6 · 帧 p50=133.3ms |   ✅ 新真源综合验收 · 65 项全绿 · 静态红线 / 43 锁 / 子路径 / 三态×明暗 / 瞬态 / 融合场景
- ✅ restrained-math 0.3s  旧路线场压低 9.00px (k/4=9.0) · 零等值线外扩 max=0.30px → 克制路线 max=0.000px · 颈半宽 1.33px · 静止零颈部 |   ✅ §34 克制融合几何回归 · 17 项全绿 · 周边凸起结构性消除 / 接近才一点点 / 有硬上限
- ✅ restrained-scene 11.5s  静止中线=0 周边=0,0,0 → 靠近中线=255 颈半宽=3px 周边=0,0,0 → 松手中线=0 |   ✅ §34 场景回归 · 18 项全绿 · 初始独立 / 靠近一点点 / 周边零凸起 / 松手回原位
- ✅ section35      16.2s  §35 综合验收：85 通过 / 0 失败 |   ✅ 静态红线 + 真源码计算单测 + 真 Chrome 4 档分支模拟全绿
- ✅ interaction    20.1s  §37 交互逻辑验收：63 通过 / 0 失败 |   ✅ 静态红线 + 参考仓逐值对照 + 真 Chrome 全组件三态实测全绿
- ✅ section40      10.0s  §40 吸附整体同帧 / 临界点 / 小拇指折射验收：20 通过 / 0 失败
- ✅ section41      8.4s  §41 降采样移除 / 小球放大位移图匹配验收：11 通过 / 0 失败
- ✅ section43      6.7s  §43 拖拽/松手全链路整体同帧验收：6 通过 / 0 失败
- ✅ section44      11.1s    §44 长任务重跑采样 [17,2] | §44 成员级折射组合 / 去粘连 / 性能验收：10 通过 / 0 失败
- ✅ section45      20.8s  §45 全场景吸附质量 / 动画收敛 / 小球浅桥验收：17 通过 / 0 失败
- ✅ section46      6.1s  §46 小球折射增强（scale / 轨道扁平）验收：8 通过 / 0 失败
- ✅ section48      7.6s  §48 撤叠加高光 / 一层 Clear glass 验收：14 通过 / 0 失败
- ✅ section49      7.3s  §49 外部包净增量整合 / 不整体顶替验收：18 通过 / 0 失败
- ✅ section50      7.5s  §50 按下态小球轻色散验收：13 通过 / 0 失败
- ✅ section51      8.7s  §51 折射回归修复（分治 alpha）验收：14 通过 / 0 失败
- ✅ section52      10.6s  §52 指尖光效 → 涟漪星扩散验收：18 通过 / 0 失败
- ✅ section53      7.5s    shader 帧 [{"t":4374,"w":132,"shader":"aosp-noise-phase","n":15,"peak":12,"mean":0.007633149678604224},{"t":4549,"w":132,"shader":"aosp-noise-phase","n":3985,"peak":56,"mean":7.685893021120294},{"t":4682,"w":132,"shader":"aosp-noise-phase","n":5645,"peak":48,
- ✅ section54      19.0s  §54 拖动全面修复（内容分离 + 直角模糊）验收：23 通过 / 0 失败
- ✅ section55      13.1s    header {"rect":{"w":1440,"h":66,"rad":"0px"},"down":"follow","burst":null} | §55 涟漪场景重新框定（范围 + 容器遮罩）验收：31 通过 / 0 失败
- ✅ section56      14.1s  §56 长按拖拽 + 色散质量验收：23 通过 / 0 失败
- ✅ section57      17.6s    dessert_dark {"rest":{"ei":24.19,"eo":10.21,"tt":48.75},"press":{"ei":10.22,"eo":1.98,"tt":15.63},"border":["rgba(255, 255, 255, 0.14)","rgba(255, 255, 255, 0.14)"]} | §57 按压态可读性与体验性视觉审计：29 通过 / 0 失败
- ✅ section58      17.9s    playback {"bf":"saturate(1.45) url(\"#md3e-glass-21\")","drop":"md3e-glass-21","tree":["feImage","feDisplacementMap"],"rect":{"x":399.4046936035156,"y":435.66766357421875,"w":19.190643310546875,"h":27.6646728515625},"now":"107"} | §58 折射逻辑核查 + 波浪式播放条验收：26 通过
- ✅ section60      7.4s  §60 吸附态真源档位纠正 + 展示精简验收：32 通过 / 0 失败
- ✅ section61      20.3s  §61 七项实机修复验收：22 通过 / 0 失败
- ✅ section62      17.8s  §62 折射层级 / 材质脉冲综合验收：24 通过 / 0 失败
- ✅ section63      20.8s  §63 胶囊整字拉伸修复 / 全组件折射层级与参数验收：39 通过 / 0 失败
- ✅ section64      22.4s  §64 展开容器静止态常驻边缘折射验收：53 通过 / 0 失败
- ✅ redline  43 文件锁逐字节 0 差异
- ✅ redline  玻璃层零 CSS 渐变
- ✅ redline  源码零 @/ 别名导入
- ✅ redline  部署 JS / CSS 与真源一致
- ✅ redline  index.html 子路径相对化
- ✅ redline  activeLensCap=3 契约
- ✅ redline  §34 克制通道：restrained 与界内直通阻尼在真源
- ✅ redline  §35 全局 smin 生产分支已清除（仅 legacy 对照）
- ✅ redline  §35 158 兼容：只降档不升档 + 失败静默回落
- ✅ redline  §37 兼容基线 153 + 解析弹簧取代数值积分
- ✅ redline  §38 松手不撤销 hover 折射（旧 bug 回归红线）
- ✅ redline  §39 光学舞台静止常驻真实 url(#) 折射（透镜 / 底板）
- ✅ redline  §51 折射不分治就会全站掉：常驻面 alpha=1 / 水滴 alpha=0
- ✅ redline  §60 吸附触发距离按真源单一尺度（无 1.65× / 40 默认 / 12px 私下抬档）
- ✅ redline  §64 展开容器 portal 边界重置 + EDGE 契约 + 大面 scale/bezel 联动在真源
- ✅ redline  §63 统一边缘折射契约 + 胶囊四参数派生 + 全组件收敛在真源
- ✅ redline  §62 折射层级裁决 + 吸附材质脉冲在真源
- ✅ redline  §61 曲线颈 + 固定成员触控拖拽 + 竖柄真值在真源
- ✅ redline  §58 折射直接作用于下方实时内容 + 波浪式播放条
- ✅ redline  §57 按压态描边不淡化 + 玻璃底色不被覆盖
- ✅ redline  §56 长按拖拽存活 + 色散 cap 保比例
- ✅ redline  §55 涟漪重新框定：滑块无扩散 / 裁剪到组件容器
- ✅ redline  §54 拖动零叠压 + 成员位图透明化（直角模糊根除）
- ✅ redline  §53 burst 直用 AOSP 原版噪声相位（RippleSession + 共享渲染器）
- ✅ redline  §52 按下跟随光效零偏移 / 松手涟漪星扩散 / 静止零残留
- ✅ redline  §50 一点点色散：0.02 默认 + ISOLATE alpha 修复 + cap 保比例（§56）
- ✅ redline  §49 外部包净增量：多滤镜 stop / ownDropIds / 契约文案
- ✅ redline  §48 撤叠加高光 → 一层 Clear glass + 一次真实折射
- ✅ redline  §46 接近半径折射 scale（§48 保留）
- ✅ redline  §45 全场景快路径 / 稳定帧收敛 / 颈部折射 / 光学弹簧多滤镜
- ✅ redline  §44 成员级位移图组合 + 松手轻量提交 + 双击缩放抑制
- ✅ redline  §43 预测几何 + 帧末统一提交（图标与底板同帧）
- ✅ redline  §41 面积阈值降采样移除 / 放大后位移图重绑
- ✅ redline  §40 吸附整体同帧开关 / 临界点 / 小拇指尺寸归一化

## 留口

- headless 软合成帧数值不等于真机 GPU；iOS Safari / Firefox 真内核、Android 触控、折叠屏待人工核。
- 本环境缺 `@types/react` 等类型声明，未独立复现包方 `tsc --noEmit` 0 错；以 esbuild 逐字节可复现 + 真 Chrome 零运行时错误佐证。
- 新真源重新引入 `1px` 光学亮边与按压指尖微光、棱镜色散，与此前「零伪高光 / 零色散」红线语义不同，按用户「使用这个版本」裁决整体采用并登记。
- 舞台内悬浮 Optical Lens 圆盘与卡片标题有视觉重叠，属包方 Layer1 浮层设计，未擅自改动。