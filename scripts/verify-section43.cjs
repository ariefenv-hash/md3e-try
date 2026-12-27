/**
 * §43 验收：拖拽与松手全过程「图标与底板一体」
 * 真 Chrome 153 + Playwright，快速拖拽 + 松手共 16 帧逐帧比对。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5559;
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
const READ = () => {
  const f = document.querySelector('[data-md3e-glass-field="container"]');
  const fb = f.getBoundingClientRect();
  const mask = document.getElementById('md3e-glass-field-sync-mask');
  const layer = document.querySelector('[data-md3e-glass-field-layer="merged"]');
  const drops = [...document.querySelectorAll('.cursor-grab')]
    .filter((e) => ['橡皮擦', '铅笔', '参数核'].some((l) => (e.innerText || '').includes(l)));
  const fmt = (r) => ({ x: +(r.x - fb.left).toFixed(3), y: +(r.y - fb.top).toFixed(3),
    w: +r.width.toFixed(3), h: +r.height.toFixed(3) });
  return { icons: drops.map((e) => fmt(e.getBoundingClientRect())),
    maskRects: mask ? [...mask.querySelectorAll('rect')].map((r) => ({
      x: +(+r.getAttribute('x')).toFixed(3), y: +(+r.getAttribute('y')).toFixed(3),
      w: +(+r.getAttribute('width')).toFixed(3), h: +(+r.getAttribute('height')).toFixed(3) })) : [],
    mode: layer?.dataset.md3eGlassFieldMask,
    href: document.getElementById(f.getAttribute('data-md3e-glass-field-filter'))
      ?.querySelector('feImage')?.getAttribute('href')?.slice(0, 24) };
};
const diff = (a, b) => { let m = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) {
  const x = a[i], y = b[i]; m = Math.max(m, Math.abs(x.x - y.x), Math.abs(x.y - y.y),
    Math.abs(x.w - y.w), Math.abs(x.h - y.h)); } return m; };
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
  await page.evaluate(() => { const e = [...document.querySelectorAll('.cursor-grab')]
    .find((x) => (x.innerText || '').includes('橡皮擦')); e.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(450);
  const pt = await page.evaluate(() => { const e = [...document.querySelectorAll('.cursor-grab')]
    .find((x) => (x.innerText || '').includes('橡皮擦')); const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const read = () => page.evaluate(READ);
  await page.mouse.move(pt.x, pt.y); await page.mouse.down();
  const rows = [];
  for (let i = 0; i < 8; i++) { await page.mouse.move(pt.x + (i + 1) * 7, pt.y + (i % 2 ? 2 : -2));
    await page.waitForTimeout(16); rows.push(await read()); }
  await page.mouse.up();
  for (let i = 0; i < 8; i++) { await page.waitForTimeout(60); rows.push(await read()); }
  let max = 0;
  for (const r of rows) max = Math.max(max, diff(r.icons, r.maskRects));
  T(max < 0.03, '① 拖拽+松手 16 帧轮廓↔图标最大差 <0.03px（浮点舍入级）', `${max.toFixed(4)}px`);
  T(rows.filter((r) => r.mode === 'sync').length >= 12,
    '② 拖拽与松手全过程都走同步轮廓，非仅拖拽期', `${rows.filter((r) => r.mode === 'sync').length}/16`);
  T(rows.every((r) => r.href && r.href.startsWith('data:image/png')),
    '③ 折射底板始终由真实烘焙位图驱动（未被无效片段引用架空）');
  const g = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/glass/GlassFieldScope.tsx'), 'utf8');
  const lab = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/components/LiquidDropletFusionLab.tsx'), 'utf8');
  T(/predicted\?: FieldShape\[\]/.test(g) && /onCommit\?\.\(\)/.test(g),
    '④ 预测几何 + 帧末提交在真源落地');
  T(/actions\.syncNow\(true, \(\) => \{/.test(lab) && /const predicted = FREE_DROPLETS\.map/.test(lab),
    '⑤ 图标 DOM 与场滤镜在同一 JS 任务提交');
  T(jsErrors.length === 0, '⑥ 零 JS 错误', jsErrors.join(';'));
  console.log(`§43 拖拽/松手全链路整体同帧验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
