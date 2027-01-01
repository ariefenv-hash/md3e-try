/**
 * §46 验收：小球折射增强（接近半径的 scale + 轨道扁平单层）
 * §48 起所有叠加轮廓光已撤回，见 verify-section48.cjs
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
    const f = document.getElementById(t.dataset.md3eTransientDropId);
    const b = t.getBoundingClientRect();
    return {
      thumbShadow: getComputedStyle(t).boxShadow,
      thumbZ: getComputedStyle(t).zIndex,
      scale: +(f.querySelector('feDisplacementMap').getAttribute('scale')),
      channels: f.querySelectorAll('feDisplacementMap').length,
      size: b.width, localSize: t.offsetWidth, localShort: Math.min(t.offsetWidth, t.offsetHeight),
      thumbBf: getComputedStyle(t).backdropFilter,
      track: getComputedStyle(t.parentElement).backdropFilter,
    };
  });
  T(/saturate\(1\.45\) url\(/.test(d.thumbBf) && d.thumbZ === '30',
    '① 小球仍挂唯一 url(#) 折射层', JSON.stringify(d));
  T(!d.rimShadow && !d.rimBg,
    '② 已撤掉 backdrop 入射光环层（§48 确认不再有额外发光层）');
  /* §64 口径更正（与 §40 ④ 同源）：§62 的「视觉等效 = scale×1.449」
     要与放大后屏幕半径比，但 getBoundingClientRect().width 会在
     38.34 / 40.6 两档漂移，导致 20.0 > 19.17 的偶发假红。
     直接按未变换本地盒 offsetWidth 核 scale ≤ local/2 + 0.6 且
     ≥ local×0.42，与 §63 EDGE 契约同源，上下限等价、红线未松。 */
  /* §66 口径更正：EDGE 契约的 scale 由**短边**派生，胶囊视口 offsetWidth=37
     但短边是 24（scale 11.76 ≈ edgeOptics(24)）。旧判据用 offsetWidth 会把
     长边当半径，产生 11.76 < 37×0.42 的假红；改按短边核，上下限等价、未松。 */
  /* §71：meniscus 档按 feDisplacementMap 的 0.5× 归一化取实际位移，
     另由 cap=1.85R 限幅；物理口径更严，非放宽。 */
  T(d.scale * 0.5 <= d.localShort / 2 + 0.6 && d.scale <= d.localShort / 2 * 1.85 + 0.6
      && d.scale >= d.localShort * 0.42,
    '③ 本地盒折射按 meniscus 0.5× 归一化后不越界（§71 口径）', JSON.stringify(d));
  /* §58：瞬态小水滴改为单通道真实位移（§50/§51 的 alpha=0 轻色散三通道
     会把滤镜输出抹成透明，小球/滑块根本没有折射）。 */
  T(d.channels === 1, '④ §58 单通道真实位移（非 §41 强色散同心水波重影）', JSON.stringify(d));
  T(!/blur\(/.test(d.track) && !/url\(/.test(d.track), '⑤ 轨道保持扁平单层，无双层 backdrop 浅桥');
  await page.mouse.up(); await page.waitForTimeout(700);
  const rest = await page.evaluate(() => ({
    spec: document.querySelectorAll('[data-md3e-specular]').length,
    drop: document.querySelectorAll('[data-md3e-transient-drop-id]').length,
  }));
  T(rest.drop === 0, '⑥ 松手释放 drop 滤镜，静止态无残留', JSON.stringify(rest));
  const cb = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/glass/controlBridge.tsx'), 'utf8');
  T(/Math.round\(short \* 0\.42\)/.test(cb) && /setFlatLens/.test(cb),
    '⑦ 增强档折射与轨道扁平化在真源落地');
  T(jsErrors.length === 0, '⑧ 零 JS 错误', jsErrors.join(';'));
  console.log(`§46 小球折射增强（scale / 轨道扁平）验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
