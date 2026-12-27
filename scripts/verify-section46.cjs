/**
 * §46 验收：小球折射增强（整圈入射光环 + 接近半径的 scale）
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5593;
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  let f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 240) : '')); };
(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const jsErrors = []; page.on('pageerror', (e) => jsErrors.push(e.message));
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/liquid-glass-lab/`, { waitUntil: 'load' });
  await page.waitForTimeout(2600);
  await page.evaluate(() => document.querySelector('[role="switch"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  const sp = await page.evaluate(() => { const r = document.querySelector('[role="switch"]').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.move(sp.x, sp.y); await page.mouse.down(); await page.waitForTimeout(430);
  const d = await page.evaluate(() => {
    const t = document.querySelector('[data-md3e-transient-drop-id]');
    const rim = document.querySelector('[data-md3e-glass-drop-rim]');
    const f = document.getElementById(t.dataset.md3eTransientDropId);
    const a = rim?.getBoundingClientRect(), b = t.getBoundingClientRect();
    return {
      rim: !!rim, rimBg: rim ? getComputedStyle(rim).background.slice(0, 60) : '',
      rimShadow: rim ? getComputedStyle(rim).boxShadow.slice(0, 90) : '',
      align: a ? Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.width - b.width), Math.abs(a.height - b.height)) : 999,
      z: rim ? getComputedStyle(rim).zIndex : '', thumbZ: getComputedStyle(t).zIndex,
      scale: +(f.querySelector('feDisplacementMap').getAttribute('scale')),
      channels: f.querySelectorAll('feDisplacementMap').length,
      size: b.width,
      track: getComputedStyle(t.parentElement).backdropFilter,
    };
  });
  T(d.rim && /inset/.test(d.rimShadow) && !/gradient/.test(d.rimBg),
    '① 按压小球背后挂整圈内阴影入射光环（非 CSS 渐变）', JSON.stringify(d));
  T(d.align < 0.5 && +d.z >= 0 && +d.z < +d.thumbZ,
    '② 底纹与小球几何对齐且位于 backdrop（小球之前绘制）', JSON.stringify(d));
  T(d.scale > d.size * 0.42 && d.scale <= d.size * 0.5,
    '③ 折射 scale 接近半径而不越界（16.1 → 19.55px）', JSON.stringify(d));
  T(d.channels === 1, '④ 仍为单通道，未回三色同心水波重影');
  T(!/blur\(/.test(d.track) && !/url\(/.test(d.track), '⑤ 轨道保持扁平单层，无双层 backdrop 浅桥');
  await page.mouse.up(); await page.waitForTimeout(700);
  const rest = await page.evaluate(() => ({
    rim: document.querySelectorAll('[data-md3e-glass-drop-rim]').length,
    drop: document.querySelectorAll('[data-md3e-transient-drop-id]').length,
  }));
  T(rest.rim === 0 && rest.drop === 0, '⑥ 松手清理底纹与 drop 滤镜，静止态无残留', JSON.stringify(rest));
  const cb = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/glass/controlBridge.tsx'), 'utf8');
  T(/ensureDropRim/.test(cb) && /removeDropRim/.test(cb) && /Math.round\(short \* 0\.42\)/.test(cb),
    '⑦ 底纹生命周期与增强档折射在真源落地');
  T(jsErrors.length === 0, '⑧ 零 JS 错误', jsErrors.join(';'));
  console.log(`§46 小球整圈折射增强验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
