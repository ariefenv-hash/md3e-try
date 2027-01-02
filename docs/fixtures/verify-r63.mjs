/**
 * 第 63 轮对齐轮自检 · 从仓库根跑：node docs/fixtures/verify-r63.mjs
 * ① 静态凭据：ga15__MotionScheme.kt / a16__{Standard,Vibrant}ToolbarTokens.kt 与
 *    buildM3Theme 角色名的一致性（字符串级交叉，不改实现）
 * ② 浏览器实跑：buildM3Theme 派生角色的 WCAG 对比度抽查（复用环境 Vite / Chrome / Playwright）
 * 零新增 npm 依赖、零外链请求。失败退出码 1。
 * 口径：15 断言（MotionScheme/a16 角色一致性 + 7 组对比度抽查）
 */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, rmSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const OFF = join(ROOT, 'docs/reference/m3e-official');
const HARNESS = resolve(HERE, 'r63-harness');
const DIST = resolve(HARNESS, 'dist');
const req = createRequire(import.meta.url);
function locate(name) {
  for (const p of [name, '/opt/yb/runtimes/node/24/lib/node_modules/' + name]) {
    try { return req(p); } catch { /* 继续找 */ }
  }
  return null;
}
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
    executablePath: '/usr/bin/google-chrome', headless: true,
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
  ok(out.ratios.length === 7, '对比度抽查对数不足');
  ok(out.ratios.every((r) => Number.isFinite(r.v) && r.v > 1), '对比度计算异常');
  // M3 前景/背景角色对应 WCAG 大字 3:1 底线（抽查，不作全角色合规结论）
  const low = out.ratios.filter((r) => r.v < 3);
  ok(low.length === 0, `存在低于 3:1 的关键角色对：${low.map((r) => `${r.a}/${r.b}=${r.v.toFixed(2)}`).join(', ')}`);
  ok(/^rgba\([\d.,\s]+\)$/.test(out.alpha) && out.alpha.includes('0.5'),
     `hexWithAlpha 输出异常：${out.alpha}`);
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
console.log(`  ✅ R63 对齐轮自检 · ${assertions} 断言全绿 · MotionScheme/a16 角色与 buildM3Theme 交叉一致、7 组关键角色对比度抽查、零 pageerror · 零外链`);
