# androidx CircularProgressDrawable.java

- 来源：`androidx/androidx` `androidx-main` 分支
  `swiperefreshlayout/swiperefreshlayout/src/main/java/androidx/swiperefreshlayout/widget/CircularProgressDrawable.java`
- 第 40 轮按需拉取（本轮箭头对齐修复的几何真源）。
- 关键行：`L80-91` 尺寸常量、`L692-722 draw()` 的 `arcRadius`、
  `L724-753 drawTriangle()` 的 offset 与旋转。
- sha256 见根 `MANIFEST.md` 真源台账；未纳入 `md3e-aosp-sources` 基线仓
  （该仓按 AOSP frameworks / SystemUI / MDC / androidx.graphics-shapes 组织，
   swiperefreshlayout 是独立 androidx 库，单独存档避免污染基线清单）。
