# M3 Expressive 35 形状库：官方到底怎么用

> 考证目的：上一轮把 5 个官方形状当「棋盘背景拼贴」用了，被指出用错。
> 本轮不凭任何一方的一面之词，回到 MDC-Android 1.14.0 / Jetpack Compose /
> Material Design 3 官方指南与源码，确认形状的合法用途与边界。
> 取证日期 2026-12-20；作为根目录《形状库与加载器滥用禁令》的回源附件入库。

---

## 0. 结论先行

**「形状用于做按钮之类的底板来增加丰富性」这个方向是对的，上一轮我的用法是错的。**

官方口径是两条并行的线，形状库属于后者：

| | 形状体系 | 用途 |
|---|---|---|
| A | **corner radius scale**（10 档圆角 + 逐角 override） | 所有常规组件容器：按钮、卡片、dialog、FAB；按钮默认 `corner-full` |
| B | **Shape library / 35 官方形状**（RoundedPolygon） | 装饰性 / 强调性形状：头像遮罩、图片裁切、hero CTA、加载指示器、形变的按钮容器 |

B 的关键不是「铺在背景」，而是**作为某个元素的容器/裁切形状本身**，并且：
- 用得省、有意图（sparingly / "ask why this shape, here"）
- 制造 **tension**：只在**一个**元素上打破周围圆角语言，混用圆与方 
- **morph 由交互状态驱动**：按钮被选中、按下、进行中的动作 
- **不要放到信息密集 / 文本多的容器背后** 
- **形状不绑定语义**（shape is versatile, not semantic）

---

## 1. MDC-Android 1.14.0（Android Views）源码

### 1.1 `MaterialShapes.java` 本身是受限工具类

`lib/java/com/google/android/material/shape/MaterialShapes.java`：

```java
/**
 * A utility class providing static methods for creating Material endorsed shapes using the
 * androidx.graphics.shapes library.
 * @hide
 */
@RestrictTo(Scope.LIBRARY_GROUP)
public final class MaterialShapes {
 /** A circle shape RoundedPolygon fitting in a unit circle. */
 public static final RoundedPolygon CIRCLE = normalize(getCircle(), /* radial= */ true);
 ... // L58-126：35 个公开常量
```

### 1.2 这一版 Views 库里，35 常量的**唯一直接消费**是加载指示器

全树 `grep -rn 'MaterialShapes\.'` 只命中一个文件：

`loadingindicator/LoadingIndicatorDrawingDelegate.java L134-152`

```java
private static final RoundedPolygon[] INDETERMINATE_SHAPES = new RoundedPolygon[] {
 MaterialShapes.normalize(MaterialShapes.SOFT_BURST, true, new RectF(-1,-1,1,1)),
 MaterialShapes.normalize(MaterialShapes.COOKIE_9, ...),
 MaterialShapes.normalize(MaterialShapes.PENTAGON, ...),
 ... PILL / SUNNY / COOKIE_4 / OVAL 共 7 个
};
private static final Morph[] INDETERMINATE_MORPHS = ... // 7 段相邻 Morph
```

这与实验田 `LOADING_INDICATOR_SHAPES` 的 7 形序列逐值对上。**注意：这是「加载指示器」用途，
正是本项目明确排除的那条线。**

### 1.3 但「按钮形状随状态形变」有独立的官方实现，而且很完整

Views 侧不靠 35 个 polygon，靠 `ShapeAppearanceModel` 体系：

- `button/MaterialButton.java L137`：`implements Checkable, Shapeable`
 - `L332-341` 读 `shapeAppearance` 交 `MaterialButtonHelper`
 - `L347`：`if (shapeAppearance instanceof StateListShapeAppearanceModel)` → 启用 spring
- `shape/StateListShapeAppearanceModel.java` KDoc：
 > "A state list of ShapeAppearanceModels, which are used to define **the shapes for different states of a component** or MaterialShapeDrawable."
 - `Builder.addStateShapeAppearanceModel(...)`、`setCornerSizeOverride(...)`、逐角 `StateListCornerSize`
- `button/MaterialButtonHelper.java`：
 - `L57 @Nullable private SpringForce cornerSpringForce`
 - `L440-450 setCornerSpringForce()`：只在 `StateListShapeAppearanceModel` 时生效
 - `L220/235/246/403/410/419`：把 SpringForce 传给背景 / 描边 / 涟漪遮罩三处 `MaterialShapeDrawable`
- `button/MaterialButtonGroup.java L222-234, L1053-1057`、`res/xml/m3_button_group_child_size_change.xml`：
 按钮组 / 组内子项尺寸与形状联动

**即：Views 官方实现里，「形状作底板并随交互弹簧形变」是按钮的一等能力，只是实现路径不是 35 polygon。**

---

## 2. Jetpack Compose：35 形状可以直接做按钮底板

- `androidx.compose.material3.MaterialShapes`（1.4+ / M3 Expressive）：35 个 `RoundedPolygon` 预设，与 MDC-Android 的 35 常量同源 
- `RoundedPolygon.toShape()`（material3 1.5.0，`@ExperimentalMaterial3ExpressiveApi`）：
 > "Returns a `Shape` that is remembered across compositions for this RoundedPolygon." 
 任何 composable 都能 `Modifier.clip(MaterialShapes.Cookie9Sided.toShape())`，
 官方示例就是 `Box(...).clip(...).background(primaryContainer)` 的**头像/容器底板** 
- `ToggleButtonShapes(shape, pressedShape, checkedShape)`：
 > "Toggle button will **morph between these three shapes depending on the interaction** of the toggle button" 
- `ToggleButton` 的 `shapes: ToggleButtonShapes = ToggleButtonDefaults.shapesFor(buttonSize)` ；
 M3E 按钮更新：「按钮现在有更多形状和大小，并具有切换功能，**在选中时可以改变形状**」 

Web 侧对应口径：CSS `mask-image`（`-webkit-mask-image`）把元素裁成 35 形状之一，
`clip` 的是**元素自身**；非矩形阴影必须放父级 `filter: drop-shadow(...)`，
直接给被裁元素 `box-shadow` 会被裁掉或退化成矩形框 。

---

## 3. 官方设计指南的四条硬规矩

来自 m3.material.io/styles/shape（M3 Expressive 2025-05 更新）：

1. **Morph shapes to connect function and feeling**
 「Shape morphing should respond to user interaction」——交互状态（如按钮被选中）、
 进行中的动作、环境变化。并明确列出可响应的交互：tapping / swiping / scrolling /
 releasing / long pressing。
2. **Use abstract shapes sparingly**
 「Shapes without clear meaning behind why they're different can add more visual clutter than delight」；
 「Ask why this shape, here」
3. **Be bold and dare to embrace tension** ——但 tension 的成立条件是
 「**Break from the surrounding shape language for exactly one element**」，
 不是铺满一组。
4. **Shape is versatile, not semantic**
 「Avoid making shapes literal or **assigning a specific function or meaning to a single shape**」；
 官方还举例：波形能出现在「button containers」这类完全无关的地方。
5. 另有「Using the shape library」一节：形状库用于 **more interesting containers**，
 「mostly visual elements」，**「Avoid applying unconventional shapes to text-heavy containers」**、
 「Shapes should be used sparingly to provide a stronger emphasis and moments of delight」

以及 归纳的 Web 落地纪律：
> 「Keep MD3E CSS mask presets on **avatars, media crops, hero CTAs, and the LoadingIndicator**,
> **never behind dense body copy**」

---

## 4. 上一轮具体错在哪（对照自检）

| 我做的 | 违反 |
|---|---|
| 3 个形状（COOKIE_9 / SOFT_BURST / CLAM_SHELL）作为**棋盘背后的静态拼贴水印** | 「mostly visual elements / sparingly」「avoid unconventional shapes on text-heavy, information-dense containers」「never behind dense body copy」——棋盘是全页信息密度最高的区域 |
| 把 CLAM_SHELL 固定给终点、COOKIE_9 固定给通关、COOKIE_4 固定给连胜 | 「shape is versatile, not semantic」，给形状绑定固定含义 |
| 通关一次性换形状，但**没有任何交互驱动**、也没有 spring | 「morph should respond to user interaction」；Views 的 `StateListShapeAppearanceModel + SpringForce`、Compose 的 `ToggleButtonShapes` 都是交互态形变 |
| 5 个形状分布到 6 处，整页铺开 | tension 要求「exactly one element」破格，其余保持一致 |

一个反直觉但成立的保留项：上一轮用 `filter: drop-shadow` 而非 `box-shadow` 给形状底板加投影，
**恰好符合** Web 形状库的阴影纪律 ；`SQUARE` 作值 token 底板（唯一实心圆角方块、
与图标 D 同源）也接近「hero / emphasis」的合法用法。

---

## 5. 按官方口径，本项目该怎么用（建议，未落地）

1. **删掉棋盘背后 3 形状拼贴**（`.shape-backdrop` 及 `.bd-*` 三色样式）。
2. **形状只落在交互组件的容器自身**：底部三个按钮里**只挑一个**主操作做形状底板
 （tension 的「exactly one element」），其余保持 `corner-full` 圆角；
 形状用 `mask-image`/`clip-path` 裁按钮本体，阴影放父级 `drop-shadow`。
3. **交互态 morph**（对应 `ToggleButtonShapes` / `StateListShapeAppearanceModel`）：
 按下与选中时容器形状随空间弹簧变化，而不是「通关时换一个形状」这种无交互触发的装饰。
 ——这属于「适度」，且**不引入加载指示器**。
4. **保留一处 hero moment**：通关时一个形状淡入，符合「moments of delight」；
 但不铺背景、不绑定「通关专用形状」的语义。
5. **形状语义解绑**：不要把某个形状命名/注释成「终点」「连胜」「通关」的专属符号。
6. 仍不收编 1780 行 Morph 引擎；`shapes.js` 继续做构建期导出的静态 path 数据。

---

## 6. 证据分级与留口

- **A 级（本轮本地真源逐行读）**：MDC-Android 1.14.0 的 `MaterialShapes.java`、
 `LoadingIndicatorDrawingDelegate.java`、`MaterialButton.java`、`MaterialButtonGroup.java`；
 1.14.0 tag 的 `StateListShapeAppearanceModel.java` / `MaterialButtonHelper.java`（raw 通道取回）。
- **B 级（官方文档）**：m3.material.io 的 Shape / Buttons / Shape Theming 页、
 developer.android.com 的 `RoundedPolygon.toShape` / `ToggleButtonShapes` / `Shapes` API 文档。
- **C 级（社区归纳，权威性较高）**： 是某项目的 Web 落地 spec 摘要、
 是第三方形状库站点；它们的规则与 B 级一致时采信，单独结论不冒充官方原文。
- **留口**：本地 MDC 1.14.0 副本是 100 文件抽样，非全树；「35 常量唯一直接消费是
 LoadingIndicator」只对这份抽样与全树 grep 成立。`MaterialShapes` 在 MDC-Android 后续版本
 是否新增按钮侧消费，本轮未拉更新 tag；Compose 侧的 `toShape()` 与 `ToggleButtonShapes`
 已足以证明「形状可作按钮底板并随交互形变」这一官方能力。

---

## 7. 可直接贴给另一条上下文的结论段

> M3E 的 35 个官方形状（`MaterialShapes` / `RoundedPolygon`）不是背景素材。
> MDC-Android 1.14.0 里它们唯一直接消费是 `LoadingIndicatorDrawingDelegate` 的 7 形 Morph 序列；
> 而「按钮形状随交互状态弹簧形变」在 Views 侧由 `StateListShapeAppearanceModel` +
> `MaterialShapeDrawable.setCornerSpringForce()` 实现，在 Compose 侧由
> `RoundedPolygon.toShape()` + `ToggleButtonShapes(shape, pressedShape, checkedShape)` 实现。
> 官方设计指南要求：形状作为容器/裁切本身、用得省、只在**一个**元素上制造 tension、
> morph 必须由交互状态触发、不要铺在信息密集内容背后、不要给形状绑定固定语义。
> Web 落地用 CSS mask/clip 裁元素自身，非矩形阴影放父级 `filter: drop-shadow`。
