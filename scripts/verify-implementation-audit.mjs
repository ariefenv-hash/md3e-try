/**
 * verify-implementation-audit —— 全组件实现方式静态审核（收官）
 * 用法：node scripts/verify-implementation-audit.mjs
 *
 * 逐个组件/玻璃层文件审核「实现方式」：契约来源、默认控件、伪高光、渐变口径、
 * 形变职责、按压态语义、色值来源、渲染出口；并把每文件判定写入报告。
 * 与浏览器实测（verify-all-components.cjs）互补：这边查「怎么写的」，那边查「跑起来怎样」。
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const clean = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
const errs = []; let pass = 0;
const ok = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 240) : '')); };

const C = 'scripts/unified-lab/src/components/';
const G = 'scripts/unified-lab/src/glass/';
const comps = readdirSync(join(ROOT, C)).filter((f) => f.endsWith('.tsx')).sort();
const glasses = readdirSync(join(ROOT, G)).filter((f) => /\.(ts|tsx)$/.test(f)).sort();
const files = [
  ...comps.map((f) => [C + f, 'component']),
  [C + 'm3/M3Primitives.tsx', 'component'],
  ...glasses.map((f) => [G + f, 'glass']),
  ['scripts/unified-lab/src/index.css', 'css'],
  ['scripts/unified-lab/assets/index-merged.css', 'css'],
];

const rows = [];
for (const [p, kind] of files) {
  const raw = read(p);
  const c = clean(raw);
  const r = { file: p, kind, bytes: raw.length, flags: [], exports: /export\s+(\*|\{|const|function|class|default|interface|type|\{)/.test(c) };
  // ① 原生默认控件（M3 TextField 的 <input> 不算：带组件样式且非 range/select/checkbox）
  const native = (c.match(/<select\b|<input[^>]*type=["'](range|checkbox|radio)["']|type=["']range["']/g) || []);
  if (native.length) r.flags.push('native-default:' + native.length);
  // ② 伪高光：指尖白光标记、跟随坐标、specular / 白色亮边 / inset 发光
  const glow = ['data-md3e-press-glow', '--md3e-lg-x', '--md3e-lg-y', 'md3e-glass-specular',
    'warp-edge', 'glass-inset'].filter((k) => c.includes(k));
  if (glow.length) r.flags.push('pseudo-highlight:' + glow.join('+'));
  // ③ 玻璃层零渐变（装饰/标定背景渐变属顶替基线，单独登记不算缺陷）
  const grads = (c.match(/linear-gradient\(|radial-gradient\(|conic-gradient\(/g) || []).length;
  if (grads) r.flags.push(`gradient:${grads}`);
  if (kind === 'glass' && grads) r.flags.push('GLASS-GRADIENT');
  if (kind === 'css' && /press-glow|radial-gradient\(circle at var\(--md3e-lg/.test(c)) r.flags.push('GLOW-RULE');
  // ④ 硬编码普通毛玻璃回退
  if (/(backdropFilter|backdrop-filter)[^\n]*blur\(1[0-9]px\)/.test(c)) r.flags.push('hardcoded-blur');
  // ⑤ 玻璃质感来源
  const bridge = /CONTROL_GLASS_ATTR|CONTROL_GLASS_REST_VAR|CONTROL_GLASS_TRANSIENT_VAR|useGlassControlStyle|useControlGlassBridge/.test(c);
  const surface = /GlassSurface|GlassFieldScope|glassSurfaceStyle|bakeDisplacementMap|ensureGlassFilter/.test(c);
  const field = /GlassFieldScope|containerField|mergedSdfWithRaw/.test(c);
  const canvas = /<canvas|getContext\(/.test(c);
  r.source = [bridge && 'bridge', surface && 'surface', field && 'field', canvas && 'canvas',
    !bridge && !surface && !field && !canvas && 'presentation'].filter(Boolean).join('/');
  // ⑥ 形变职责：组件不应自己写 pull/warp（由桥统一 MD3 对称形变）
  if (/--md3e-pull-[xy]|computeTaffyPress/.test(c)) r.flags.push('own-warp');
  if (kind === 'component' && /--md3e-pull-[xy]/.test(c) && !p.includes('StretchOverscroll')) r.flags.push('COMPONENT-WARP');
  // ⑦ 色值来源
  const hex = (c.match(/#[0-9a-fA-F]{6}\b/g) || []).filter((h) => !/^#(000000|ffffff|FFFFFF|B3261E)$/i.test(h));
  if (hex.length) r.flags.push(`hex:${hex.length}`);
  rows.push(r);
}

const comp = rows.filter((r) => r.kind === 'component');
const glass = rows.filter((r) => r.kind === 'glass');
const css = rows.filter((r) => r.kind === 'css');
ok(comp.length >= 31, '组件文件覆盖 ≥31', comp.length);
ok(glass.length >= 11, '玻璃层文件覆盖 ≥11', glass.length);
ok(rows.every((r) => r.exports || r.kind === 'css'), '每个源码文件有渲染/聚合出口');
ok(rows.every((r) => !r.flags.includes('native-default:1') && !r.flags.some((f) => f.startsWith('native-default:'))),
  '全部文件零原生 range / select / 默认复选框', rows.filter((r) => r.flags.some((f) => f.startsWith('native-default'))).map((r) => r.file).join(','));
ok(rows.every((r) => !r.flags.some((f) => f.startsWith('pseudo-highlight'))),
  '§28 全部文件零伪高光（press-glow / lg-x/y / specular / warp-edge / glass-inset）',
  rows.filter((r) => r.flags.some((f) => f.startsWith('pseudo-highlight'))).map((r) => r.file).join(','));
ok(glass.every((r) => !r.flags.includes('GLASS-GRADIENT')), '玻璃层源码零 CSS 渐变');
ok(css.every((r) => !r.flags.includes('GLOW-RULE')), '§28 两份 CSS 零 ::after 径向白光规则');
ok(rows.every((r) => !r.flags.includes('hardcoded-blur')), '零写死 blur 的普通毛玻璃回退');
ok(comp.every((r) => !r.flags.includes('COMPONENT-WARP')), '组件不自写 pull/warp 形变（MD3 对称形变由桥统一）');
ok(comp.some((r) => r.source.includes('bridge')) && comp.some((r) => r.source.includes('surface')) &&
  glass.some((r) => r.source.includes('field')), '实现方式三源齐备：bridge / GlassSurface / 容器场');
const gradRows = comp.filter((r) => r.flags.some((f) => f.startsWith('gradient:')));
const hexRows = comp.filter((r) => r.flags.some((f) => f.startsWith('hex:')));
ok(gradRows.every((r) => /OpticalRefractionStage|InteractiveLab|AmbientBackdrop|VariableFontPlayground|MaterialShapesGallery/.test(r.file)),
  '装饰/标定渐变仅存于顶替基线内的演示组件', gradRows.map((r) => r.file).join(','));

writeFileSync('/tmp/implementation-audit.json', JSON.stringify({ pass, files: rows,
  baseline: { gradFiles: gradRows.map((r) => r.file), hexFiles: hexRows.map((r) => r.file) } }, null, 1));
console.log(`审核文件 ${rows.length}（组件 ${comp.length} / 玻璃层 ${glass.length} / CSS ${css.length}）`);
console.log(`渐变基线 ${gradRows.length} 文件 · 色值基线 ${hexRows.length} 文件 · json → /tmp/implementation-audit.json`);
if (errs.length) {
  console.error(`  ❌ 实现方式审核失败 ${errs.length} 项 / ${pass} 通过`);
  errs.forEach((e) => console.error('     - ' + e));
  process.exit(1);
}
console.log(`  ✅ 实现方式静态审核 · ${pass} 项全绿 · 零默认控件 / 零伪高光 / 玻璃层零渐变 / 三源齐备`);
