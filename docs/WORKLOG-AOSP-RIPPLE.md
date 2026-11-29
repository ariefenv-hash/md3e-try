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
