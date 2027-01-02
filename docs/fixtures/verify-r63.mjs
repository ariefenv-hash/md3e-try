/**
 * 第 63 轮对齐轮自检 · 从仓库根跑：node docs/fixtures/verify-r63.mjs
 * ① 静态凭据：ga15__MotionScheme.kt / a16__{Standard,Vibrant}ToolbarTokens.kt 与
 *    buildM3Theme 角色名的一致性（字符串级交叉，不改实现）
 * ② 浏览器实跑（第 67 轮升级为矩阵）：buildM3Theme 的
 *    light+dark × expressive/vibrant/tonal_spot × 4 组极端种子 = 24 组 × 9 对 = 216 个对比度值，
 *    分三类：正文 4.5:1 / UI 边界 3:1 / 装饰线仅记录不判合规
 *    （`outlineVariant` 是 M3 低对比装饰描边，本就不承担 3:1 边界职责；复用环境 Vite / Chrome / Playwright）
 * 零新增 npm 依赖、零外链请求。失败退出码 1。
 * 口径：23 断言（MotionScheme/a16 角色一致性 + 24 组 × 9 对 = 216 值对比度矩阵）
 */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, rmSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { locate, chromeExecutable } from './_env.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const OFF = join(ROOT, 'docs/reference/m3e-official');
const HARNESS = resolve(HERE, 'r63-harness');
const DIST = resolve(HARNESS, 'dist');
const vite = locate('vite'), pw = locate('playwright');
if (!vite || !pw) { console.error('  ❌ 未找到 vite / playwright'); process.exit(1); }

const errors = []; let assertions = 0;
const ok = (c, m) => { assertions++; if (!c) errors.push(m); };
const read = (p) => readFileSync(p, 'utf8');

// ① 静态凭据核对
const motion = read(join(OFF, 'ga15__MotionScheme.kt'));
const std = read(join(OFF, 'a16__StandardToolbarTokens.kt'));
const vib = read(join(OFF, 'a16__VibrantToolbarTokens.kt'));
const dc = read(join(ROOT, 'drop-in/aosp/dynamicColor.ts'));
ok(motion.includes('fastSpatialSpec') && motion.includes('fastEffectsSpec') &&
   motion.includes('slowEffectsSpec'), 'ga15__MotionScheme.kt 缺三类 spec');
ok(motion.includes('SpringFastSpatialStiffness') && motion.includes('SpringFastEffectsStiffness'),
   'MotionScheme 缺 SpringFast* 刚度 token');
ok(std.includes('ColorSchemeKeyTokens') && vib.includes('ColorSchemeKeyTokens'),
   'a16 toolbar tokens 未使用 ColorSchemeKeyTokens 角色名');
const roleRe = /ColorSchemeKeyTokens\.([A-Za-z]+)/g;
const roleNames = new Set([...std.matchAll(roleRe), ...vib.matchAll(roleRe)].map((m) => m[1]));
ok(roleNames.size >= 4, `a16 toolbar tokens 角色数不足：${roleNames.size}`);
// buildM3Theme 的角色接口字段名与 token 角色名同源（驼峰 → 首字母大写）
const start = dc.indexOf('export interface M3ThemeTokens');
const iface = dc.slice(start, dc.indexOf('\n}', start));
const themeFields = new Set([...iface.matchAll(/^\s*([a-zA-Z][a-zA-Z0-9]*):/gm)].map((m) => m[1]));
const unmatched = [...roleNames].filter((r) => !themeFields.has(r.charAt(0).toLowerCase() + r.slice(1)) && !themeFields.has(r));
ok(unmatched.length === 0, `a16 角色名未落到 M3ThemeTokens：${unmatched.join(',')}`);
ok(themeFields.has('primary') && themeFields.has('surfaceContainer') && themeFields.has('onPrimaryContainer'),
   'buildM3Theme 缺关键角色字段');
ok(dc.includes('contrastRatioHex'), 'dynamicColor.ts 缺对比度引擎');

// ② 构建 + 本地服务
rmSync(DIST, { recursive: true, force: true });
await vite.build({ root: HARNESS, configFile: resolve(HARNESS, 'vite.config.ts'), logLevel: 'error' });
ok(existsSync(join(DIST, 'index.html')), 'Vite 未产出 index.html');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((rq, rs) => {
  const p = decodeURIComponent((rq.url || '/').split('?')[0]);
  const f = join(DIST, p === '/' ? 'index.html' : p.replace(/^\/+/, ''));
  if (!f.startsWith(DIST) || !existsSync(f)) { rs.writeHead(404); rs.end(); return; }
  rs.writeHead(200, { 'Content-Type': mime[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' });
  rs.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

let browser;
try {
  browser = await pw.chromium.launch({
    executablePath: chromeExecutable(), headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking'],
  });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const pageErrors = [], external = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  page.on('request', (r) => {
    if (!r.url().startsWith('http://127.0.0.1:' + port) && !r.url().startsWith('data:')) external.push(r.url());
  });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
  const out = await page.evaluate(() => {
    const t = window.__R63_THEME__, cr = window.__R63_CONTRAST__;
    const pairs = [
      ['primary', 'onPrimary'], ['primaryContainer', 'onPrimaryContainer'],
      ['secondaryContainer', 'onSecondaryContainer'], ['tertiaryContainer', 'onTertiaryContainer'],
      ['surface', 'onSurface'], ['surfaceContainer', 'onSurfaceVariant'],
      ['inverseSurface', 'inverseOnSurface'],
    ];
    return {
      theme: t,
      ratios: pairs.map(([a, b]) => ({ a, b, v: cr(t[a], t[b]) })),
      alpha: window.__R63_HEX_ALPHA__(t.primary, 0.5),
    };
  });
  ok(!!out.theme && !!out.theme.primary && out.theme.seedHex === '#6750A4', 'buildM3Theme 派生主题异常');
  ok(out.ratios.length === 7, '单点抽查对数不足');
  ok(out.ratios.every((r) => Number.isFinite(r.v) && r.v > 1), '对比度计算异常');
  ok(/^rgba\([\d.,\s]+\)$/.test(out.alpha) && out.alpha.includes('0.5'),
     `hexWithAlpha 输出异常：${out.alpha}`);

  // 第 67 轮：对比度矩阵（24 组 × 9 对 = 216 值，双阈值）
  const matrix = await page.evaluate(() => {
    const build = window.__R63_BUILD__, cr = window.__R63_CONTRAST__;
    const seeds = ['#6750A4', '#FFD54F', '#1A237E', '#9E9E9E']; // 默认紫 / 高明度黄 / 深靛蓝 / 低饱和灰
    const variants = ['expressive', 'vibrant', 'tonal_spot'];
    const darks = [false, true];
    const pairs = [
      ['primary', 'onPrimary', 'body'],
      ['primaryContainer', 'onPrimaryContainer', 'body'],
      ['secondaryContainer', 'onSecondaryContainer', 'body'],
      ['tertiaryContainer', 'onTertiaryContainer', 'body'],
      ['surface', 'onSurface', 'body'],
      ['surfaceContainer', 'onSurfaceVariant', 'body'],
      ['inverseSurface', 'inverseOnSurface', 'body'],
      ['outline', 'surface', 'ui'],
      ['outlineVariant', 'surface', 'decorative'],
    ];
    const rows = [];
    for (const seed of seeds) for (const variant of variants) for (const dark of darks) {
      const th = build(seed, variant, dark);
      for (const [a, b, kind] of pairs) {
        rows.push({ seed, variant, dark, a, b, kind, v: cr(th[a], th[b]) });
      }
    }
    return { rows, seeds, variants, darks, pairs };
  });
  ok(matrix.seeds.length === 4 && matrix.variants.length === 3 && matrix.darks.length === 2 &&
     matrix.pairs.length === 9, '矩阵维度不符 4×3×2×9');
  ok(matrix.rows.length === 216, `矩阵值数量不符：${matrix.rows.length}`);
  ok(new Set(matrix.rows.map((r) => `${r.seed}/${r.variant}/${r.dark}`)).size === 24,
     '矩阵未覆盖 24 组主题');
  ok(matrix.rows.every((r) => Number.isFinite(r.v) && r.v > 1), '矩阵存在非法对比度值');
  const bodyRows = matrix.rows.filter((r) => r.kind === 'body');
  const uiRows = matrix.rows.filter((r) => r.kind === 'ui');
  const decoRows = matrix.rows.filter((r) => r.kind === 'decorative');
  ok(bodyRows.length === 168 && uiRows.length === 24 && decoRows.length === 24,
     '正文/UI 边界/装饰线分类计数不符');
  // 双阈值 + 装饰线只记录：正文 4.5:1、UI 边界 3:1、outlineVariant 不判合规
  const bodyLow = bodyRows.filter((r) => r.v < 4.5);
  const uiLow = uiRows.filter((r) => r.v < 3);
  ok(bodyLow.length === 0,
     `正文 4.5:1 未达标 ${bodyLow.length} 项：` + bodyLow.slice(0, 4)
       .map((r) => `${r.seed}/${r.variant}/${r.dark?'dark':'light'} ${r.a}/${r.b}=${r.v.toFixed(2)}`).join(', '));
  ok(uiLow.length === 0,
     `UI 边界 3:1 未达标 ${uiLow.length} 项：` + uiLow.slice(0, 4)
       .map((r) => `${r.seed}/${r.variant}/${r.dark?'dark':'light'} ${r.a}/${r.b}=${r.v.toFixed(2)}`).join(', '));
  ok(decoRows.every((r) => r.v > 1 && r.v < 3),
     '装饰线对比度异常（应 >1 且低于 3:1 边界职责）');
  const key = (r) => `${r.seed}/${r.variant}/${r.dark}`;
  const uiMap = new Map(uiRows.map((r) => [key(r), r.v]));
  ok(decoRows.every((r) => r.v < uiMap.get(key(r))),
     'outlineVariant 未低于同主题 outline 的对比度（M3 装饰线语义不符）');
  ok(pageErrors.length === 0, `pageerror: ${pageErrors.join(' | ')}`);
  ok(external.length === 0, `外链请求: ${external.join(' | ')}`);
  await ctx.close();
} catch (e) {
  errors.push('运行异常: ' + String(e));
} finally {
  if (browser) await browser.close();
  await new Promise((r) => server.close(r));
}
if (errors.length) {
  console.error(`  ❌ R63 对齐轮自检 · ${assertions} 断言 / ${errors.length} 失败`);
  for (const e of errors) console.error('   - ' + e);
  process.exit(1);
}
console.log(`  ✅ R63 对齐轮自检 · ${assertions} 断言全绿 · MotionScheme/a16 角色一致、24 组 × 9 对对比度矩阵（正文 4.5:1 / UI 3:1 双阈值 / 装饰线仅记录）、零 pageerror · 零外链`);
