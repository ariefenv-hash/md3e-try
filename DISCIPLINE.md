# 项目纪律（md3e-try · AOSP Ripple Port）

> 本文件是提改动时的硬约束，与 MANIFEST / WORKLOG 同级。

## ⛔ 先读：形状库与加载器滥用禁令

**提改动前先读仓库根目录 [`形状库与加载器滥用禁令.md`](形状库与加载器滥用禁令.md)**。
M3E 35 官方形状只作元素自身底板，不是背景墙纸；形变必须由交互触发；
秒开场景禁用多重形变加载指示器。本文件所有「全量核查」条款与该禁令配套执行。

**动任何动画前先读 [`docs/设计纪律增补.md`](docs/设计纪律增补.md) 的分层裁决**：
A 真源移植层（AOSP/MDC 逐值）/ B Web 自加层 / C 纪律文档层。
外部设计规则（<300ms、禁 `ease-in`、禁 `scale(0)`、HEX 换 HSL）只适用 B 层，
不得拿来改 A 层真源取值；机械检查项跑 `node docs/verify-discipline.mjs`。

## 第 40 轮新增

**提改动时，对被改动板块请直接全量核查。**

含义：改动一个组件，就把该组件涉及的**取值 → 真源行号 → 依赖 → 导出 →
构建 → 归档双包 → gh-pages → Pages 状态**整条链一次跑完，不允许出现
"代码改了但 dist 没换 bundle"、"归档轮完成但部署没推"、"常量定义了但没被
消费"这类半截状态。第 37 轮漏部署、第 39 轮前 PACKAGE-INFO 未同步，都是
同一类问题的不同表现。

核查清单（每轮至少一次）：
1. 取值回源：被改动的每个数字/缓动/尺寸，在本地真源仓库
   （`ariefenv-hash/md3e-aosp-sources`，A17 优先）找到行号并写进注释；
   找不到的按「未取证」标注，不猜。
2. 依赖闭合：被改动组件的 import 全部可解析，`@/` 别名只在主仓内有效，
   `drop-in/` 副本必须同步（第 40 轮起双份）。
   **同步主仓组件到 drop-in 时必须逐条把 `@/` 重写为相对路径，并跑一次
   裸宿主 `tsc --noEmit`（第 41 轮 `35b4c892` 的别名回潮即此步漏掉）。**
3. 常量消费：新定义/引用的常量必须在渲染层被真正读取（第 40 轮修掉的
   `TEXT_BOUNCE_SCALE` 与 `colors[1]` 就是反例）。
4. 验证三件套：`tsc --noEmit` / `eslint --max-warnings=0` /
   `VITE_BASE_PATH=/md3e-try/ vite build`。
5. 归档与部署：双包重打包 + MANIFEST 回填 + gh-pages 全量替换 +
   逐位核验 + Pages built，部署终态行随卷落到当轮 HEAD。

## 既有纪律（沿用）

- 生成件禁手改，随树 `--write` 再生（docs/index.md、duplicate-inventory 等）。
- 滑块一律 `AospExpressiveSlider`，全站禁止原生 `range` 默认圆点。
- 冲突裁决只认原始源码，包版/二手资料只作对照。
- 归档轮完成 ≠ 部署完成（第 37 轮补记）。
- 诚实缺口逐条标注；近似不伪装成精确。
## 全局基准铁律（与仓库根 README.md 对齐）

**AOSP `android-17.0.0_r1` 是唯一真源基准。** 所有 A17 相关取值、
行号、行为描述以该 tag 为准；`md3e-aosp-sources` 本地仓与
`docs/reference/` 真源副本均按此基准取证。MDC-Android 1.14.0 与
androidx 库作为各自独立上游单独标注，不混称「AOSP」。
第 40 轮考证表 `docs/audits/2026-11-29-r40-motion-tokens-verification.md`
按此口径执行。

