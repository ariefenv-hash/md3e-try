/**
 * 镜像真源交叉核验 · 第 56 轮
 *
 * 从仓库根跑：node docs/reference/m3e-official/verify-mirrors.mjs
 * 零依赖，只读本地副本：把「腾讯云 Maven 镜像的 AAR 抽取件」与
 * 「jsdelivr 源码镜像的 MDC 仓库原文件」逐项比对，确认两条独立通道
 * 给出的 toolbar 真值一致；再核对 sources.jar 解出的 Java 源码副本。
 * 失败退出码 1。
 * 口径：42 项（零联网三通道交叉核验）
 */
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (n) => readFileSync(join(HERE, n), 'utf8');
const errors = [];
let checks = 0;
const ok = (c, msg) => { checks++; if (!c) errors.push(msg); };

const aar = read('mdc__values_toolbar.xml');   // 腾讯云 Maven 镜像 AAR 抽取件
const src = read('mdc__floatingtoolbar_styles.xml'); // jsdelivr 源码镜像 MDC 仓库
const attrs = read('mdc__floatingtoolbar_attrs.xml');
const ftJava = read('mdc__sources_FloatingToolbarLayout.java');
const dtJava = read('mdc__sources_DockedToolbarLayout.java');
const ovJava = read('mdc__sources_OverflowLinearLayout.java');

// ① styles.xml 的 11 个 style 块，必须在 AAR 抽取件里逐名出现
const names = [...src.matchAll(/<style name="([^"]+)"/g)].map((m) => m[1]);
ok(names.length === 11, `styles.xml style 块应为 11，实得 ${names.length}`);
for (const n of names) ok(aar.includes(`<style name="${n}"`), `AAR 抽取件缺 style：${n}`);

// ② 关键 item 两条通道逐字相同
for (const item of [
  '<item name="android:minHeight">@dimen/m3_comp_toolbar_floating_horizontal_container_height</item>',
  '<item name="backgroundTint">@macro/m3_comp_toolbar_standard_container_color</item>',
  '<item name="shapeAppearance">@style/ShapeAppearance.M3.Comp.Toolbar.Floating.Container.Shape</item>',
  '<item name="marginTopSystemWindowInsets">false</item>',
  '<item name="marginBottomSystemWindowInsets">true</item>',
  '<item name="elevation">@dimen/m3_comp_toolbar_floating_container_elevation</item>',
  '<item name="android:paddingStart">@dimen/m3_comp_toolbar_floating_container_leading_space</item>',
]) ok(src.includes(item) && aar.includes(item), `两通道 item 不一致/缺失：${item.slice(0, 60)}`);

// ③ AAR 抽取件的 dimen 真值（与组件 M3_TOOLBAR_TOKENS 同值）
for (const [name, val] of [
  ['m3_comp_toolbar_floating_horizontal_container_height', '64dp'],
  ['m3_comp_toolbar_floating_vertical_container_width', '64dp'],
  ['m3_comp_toolbar_floating_container_leading_space', '8dp'],
  ['m3_comp_toolbar_floating_container_trailing_space', '8dp'],
  ['m3_comp_toolbar_docked_container_height', '64dp'],
  ['m3_comp_toolbar_docked_container_leading_space', '16dp'],
]) ok(new RegExp(`<dimen name="${name}">${val}</dimen>`).test(aar), `AAR dimen 错：${name}=${val}`);

// ④ attrs.xml 的 5 个 styleable 项 ↔ Java 源码的 R.styleable 引用
for (const k of ['Left', 'Right', 'Top', 'Bottom']) {
  ok(attrs.includes(`margin${k}SystemWindowInsets`), `attrs.xml 缺 margin${k}SystemWindowInsets`);
  ok(ftJava.includes(`R.styleable.FloatingToolbar_margin${k}SystemWindowInsets`),
     `FloatingToolbarLayout.java 缺对应 R.styleable 引用 (${k})`);
}
ok(ftJava.includes('Top-aligned floating toolbars are not recommended'),
   'Java 源码缺「顶部对齐不推荐」注释（inset 顶关闭的依据）');
ok(ftJava.includes('WindowInsetsCompat.Type.systemBars()') &&
   ftJava.includes('displayCutout()') && ftJava.includes('ime()'),
   'Java 源码缺 insetTypes(systemBars|displayCutout|ime)');

// ⑤ 两份 Layout 的结构真值
ok(ftJava.includes('extends FrameLayout') && dtJava.includes('extends FrameLayout'),
   '两份 Layout 应均继承 FrameLayout');
ok(ftJava.includes('R.style.Widget_Material3_FloatingToolbar') &&
   dtJava.includes('R.style.Widget_Material3_DockedToolbar'), 'DEF_STYLE_RES 不符');
ok(ftJava.includes('new MaterialShapeDrawable(shapeAppearanceModel)') &&
   dtJava.includes('new MaterialShapeDrawable(shapeAppearanceModel)'),
   '背景应均由 MaterialShapeDrawable + ShapeAppearanceModel 生成');
ok(ovJava.includes('public Set<View> getOverflowedViews()') &&
   ovJava.includes('protected void onMeasure'), 'OverflowLinearLayout 缺溢出/测量语义');

// ⑥ selector 真值（pressed 0.1）
ok(read('mdc__color_selectors.xml').includes('android:alpha="0.1"'),
   'selector 抽取件缺 pressed 0.1');
ok(existsSync(join(HERE, 'AAR-SHA256SUMS')), 'AAR 凭据文件缺失');
const cred = read('AAR-SHA256SUMS');
ok(cred.includes('19e8fab43df6870') && cred.includes('fde0310c43bdc6'),
   'AAR / sources.jar 双 sha256 凭据不齐');

if (errors.length) {
  console.error(`  ❌ 镜像交叉核验失败 ${errors.length} 项`);
  errors.forEach((e) => console.error('     - ' + e));
  process.exit(1);
}
console.log(`  ✅ 镜像交叉核验 · ${checks} 项全绿 · ` +
            `AAR(腾讯云Maven) × jsdelivr(MDC源码仓) × sources.jar(Java) 三通道一致 · 零联网`);
