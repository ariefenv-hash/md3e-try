/** §63 辅助：扫描页面所有活跃折射滤镜的尺寸/通道/剖面/层级 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const SITE = '/data/workspace/_site/md3e-try', PORT = 5761;
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]);
  let f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const b = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const p = await c.newPage();
  await p.route(/fontsapi|fonts\.googleapis|fonts\.gstatic/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await p.goto(`http://127.0.0.1:${PORT}/liquid-glass-lab/`, { waitUntil: 'load' });
  await p.waitForTimeout(2600);
  const out = await p.evaluate(() => {
    const rows = [];
    for (const f of document.querySelectorAll('filter')) {
      const maps = [...f.querySelectorAll('feDisplacementMap')];
      const img = f.querySelector('feImage');
      const users = [...document.querySelectorAll('*')].filter((e) => {
        const s = getComputedStyle(e); return (s.backdropFilter || '').includes('#' + f.id);
      });
      const u = users[0];
      const comp = u ? (u.closest('[data-md3e-glass]')?.getAttribute('data-md3e-glass') || u.tagName) : 'none';
      const label = u?.closest('[aria-label]')?.getAttribute('aria-label') || u?.parentElement?.textContent?.trim().slice(0, 30) || '';
      rows.push({ id: f.id, w: img?.getAttribute('width'), h: img?.getAttribute('height'),
        channels: maps.length, scales: maps.map((m) => +(+m.getAttribute('scale')).toFixed(2)),
        nodes: f.children.length, composite: f.querySelectorAll('feComposite').length,
        matrices: f.querySelectorAll('feColorMatrix').length,
        users: users.length, comp, label, rect: u ? [u.offsetWidth, u.offsetHeight] : [] });
    }
    return rows;
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close(); await new Promise((r) => server.close(r));
})().catch((e) => { console.error(e); process.exit(1); });
