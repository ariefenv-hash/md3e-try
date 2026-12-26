/**
 * verify-p4-sites —— P4「站点与呈现层统一」验收（零 npm 运行时依赖）
 * ============================================================================
 * 用法：node scripts/verify-p4-sites.cjs
 *
 * 检查项：
 *  ① 材质真源唯一：统一实验室 JS / 本地站点镜像 / 构建输出逐字节一致；
 *     CSS 三份（分支产物 / 主站 / 附页副本）逐字节一致；
 *  ② 附页产物由当前 drop-in/glass 真源重建：零 specular / rimShadow / warp-edge /
 *     高光层节点；唯一允许的 `inset 0 0 0 1px` 是日历 today 语义描边（如实标注）；
 *  ③ Vite build 产物（.tasting-dist）零伪高光；
 *  ④ 截图矩阵 19 张（三态 A/B + 折射特写）齐备；
 *  ⑤ 站点 UI 源码零高光效果宣称。
 *
 * 【诚实口径】日历 `isToday` 的 1dp primary 内描边属 M3 语义 outline，
 * 不是玻璃装饰高光；不纳入「零伪高光」判据但在此明确登记。
 * gh-pages 逐 blob 比对与 Pages API `built` 由同步流程另行核验，不写死令牌。
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.join(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const SHOTS = '/data/workspace/glass-step3-shots';
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 200) : '')); };
const read = (p) => fs.readFileSync(p, 'utf8');
const abs = (p) => path.isAbsolute(p) ? p : path.join(ROOT, p);
const sha1 = (p) => crypto.createHash('sha1').update(fs.readFileSync(p)).digest('hex');
const exists = (p) => fs.existsSync(p);

/* ① 逐字节同源 */
const jsPaths = [
  'scripts/unified-lab/assets/index-merged.js',
  path.join(SITE, 'liquid-glass-lab/assets/index-merged.js'),
  '/tmp/fusion-out/assets/index-merged.js',
].filter(exists);
T(jsPaths.length >= 2, 'P4 · 主站 JS 至少两处可比', jsPaths.length);
T(new Set(jsPaths.map(sha1)).size === 1, 'P4 · 主站 JS 逐字节同源', jsPaths.map((p) => [p, sha1(p).slice(0, 8)]).join(' '));
const cssPaths = [
  'scripts/unified-lab/assets/index-merged.css',
  path.join(SITE, 'liquid-glass-lab/assets/index-merged.css'),
  path.join(SITE, 'glass-lab/assets/index-DQSsSasI.css'),
].map(abs);
T(cssPaths.every(exists), 'P4 · 三份 CSS 齐备');
T(cssPaths.every(exists) && new Set(cssPaths.filter(exists).map(sha1)).size === 1,
  'P4 · 主站 CSS 与附页副本逐字节同源', cssPaths.filter(exists).map((p) => sha1(p).slice(0, 8)).join(' '));
T(read(abs('scripts/glass-pages/index.html')) === read(path.join(SITE, 'glass-lab/index.html')),
  'P4 · 附页 index.html 与源码一致');

/* ② 附页产物零伪高光 */
const pageJs = path.join(SITE, 'glass-lab/assets/glass-pages.js');
T(exists(pageJs), 'P4 · 附页 glass-pages.js 存在');
if (exists(pageJs)) {
  const s = read(pageJs);
  for (const kw of ['md3e-glass-specular', 'specularLightUrl', 'specularDarkUrl', '"--md3e-glass-specular"',
    'rimShadow', '--md3e-warp-edge'])
    T(!s.includes(kw), 'P4 附页零伪高光：' + kw, (s.match(new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length);
  const hits = (s.match(/inset 0 0 0 1px/g) || []).length;
  const semantic = s.includes('isToday') && /boxShadow:\s*isToday\s*&&\s*!selected\s*\?\s*`inset 0 0 0 1px/.test(s);
  T(hits <= 1 && (!hits || semantic), 'P4 附页仅日历 today 语义描边（非装饰高光）', `${hits}/${semantic}`);
}

/* ③ Vite build 产物 */
const viteOut = path.join(ROOT, '.tasting-dist');
const viteHtml = path.join(viteOut, 'index.html');
const viteJs = exists(path.join(viteOut, 'assets'))
  ? fs.readdirSync(path.join(viteOut, 'assets')).find((f) => f.endsWith('.js'))
  : null;
T(exists(viteHtml), 'P4 · vite build 产物存在');
if (viteJs) {
  const s = read(path.join(viteOut, 'assets', viteJs));
  for (const kw of ['md3e-glass-specular', 'specularLightUrl', 'rimShadow', '--md3e-warp-edge'])
    T(!s.includes(kw), 'P4 vite 产物零伪高光：' + kw);
}

/* ④ 截图矩阵 */
const required = [
  'matte-light.png', 'liquid-light.png', 'dessert-light.png',
  'matte-dark.png', 'liquid-dark.png', 'dessert-dark.png',
  'refraction-rest.png', 'refraction-feature.png',
  'ab-three-state-light.png', 'ab-three-state-dark.png', 'ab-blur-refraction.png',
];
if (exists(SHOTS)) {
  const files = fs.readdirSync(SHOTS).filter((f) => f.endsWith('.png'));
  T(files.length === 19, 'P4 · 截图矩阵 19 张', files.length);
  T(required.every((f) => files.includes(f)), 'P4 · 折射特写与三态 A/B 齐备',
    required.filter((f) => !files.includes(f)).join(','));
} else {
  T(false, 'P4 · 截图矩阵目录存在（node scripts/capture-tasting.cjs 生成）', SHOTS);
}

/* ⑤ 站点入口零绝对 /assets/ 路径（Pages 子路径下会白屏） */
const siteHtml = read(path.join(SITE, 'liquid-glass-lab/index.html'));
T(!/(?:src|href)="\/assets\//.test(siteHtml) && /src="assets\//.test(siteHtml) &&
  /href="assets\//.test(siteHtml), 'P4+ · 主站入口零绝对 /assets/ 路径（Pages 子路径不白屏）');

/* ⑥ UI 控件零默认外观：滑块/下拉/按钮一律组件填充样式 */
const tasting = read(abs('scripts/dessert-tasting/entry.tsx'));
T(!/type="range"|<select\b/.test(tasting), 'P4 · 试吃台零原生滑块 / 下拉');
T(/AospExpressiveSliderGlass/.test(tasting) && /resolveDessertAppearance/.test(tasting) &&
  /appearance: 'none'/.test(tasting), 'P4 · 调试条滑块与按钮由组件 + HCT 外观填充渲染');
if (exists(pageJs)) {
  const s = read(pageJs);
  // esbuild 的 .map 只在产物里留一处属性名；3 个节点由附页运行时 verify.cjs 断言
  T(!/type:\s*"range"/.test(s) && /"data-tasting-slider":\s*k/.test(s) &&
    /AospExpressiveSliderGlass|AospExpressiveSlider/.test(s),
    'P4 · 附页产物滑块由组件渲染，零原生 range');
}

/* ⑦ UI 源码零高光宣称 */
const uiSrc = ['scripts/unified-lab/src/App.tsx',
  'scripts/unified-lab/src/components/OpticalRefractionStage.tsx',
  'scripts/glass-pages/entry.tsx', 'scripts/dessert-tasting/entry.tsx']
  .map((p) => read(abs(p))).join('\n');
for (const kw of ['Specular Catch', '法线光照高光', '糖霜高光边', '色散高光层', '烘焙高光', '糖霜 inset 高光边'])
  T(!uiSrc.includes(kw), 'P4 UI 零高光宣称：' + kw);

if (errs.length) {
  console.error(`  ❌ P4 站点统一验收失败 ${errs.length} 项 / ${pass} 通过`);
  errs.forEach((e) => console.error('     - ' + e));
  process.exit(1);
}
console.log(`  ✅ P4 站点统一验收 · ${pass} 项全绿 · 真源逐字节同源 / 三站零伪高光 / 截图矩阵 19 张`);
