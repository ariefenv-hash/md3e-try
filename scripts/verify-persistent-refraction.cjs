/**
 * verify-persistent-refraction —— 折射常驻（非「只在点击/hover 才出现」）回归验证
 * 用法：node scripts/verify-persistent-refraction.cjs [siteDir]
 *
 * 契约（用户裁决：折射应一直存在；开关小球/滑块本体另谈）：
 *  ① 静止态 'always' 玻璃层挂 url(#位移图) 常驻折射，不依赖 hover/press；
 *  ② 常驻层不占 acquireLens 交互名额（field active=0，cap 仍 3）；
 *  ③ hover / 按下 / 松手 / 失焦后常驻层不熄灭（消灭闪现）；
 *  ④ 'interactive' 层仍按需；本体控件静止常驻共享折射（不占交互名额）；
 *  ⑤ 视口裁剪：滚出视口释放、重入恢复；filter DOM 不膨胀；JS 错误 0。
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');

const SITE = process.argv[2] && !process.argv[2].startsWith('--')
  ? path.resolve(process.argv[2])
  : '/data/workspace/_site/md3e-try/liquid-glass-lab';
const PORT = 5460;
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 220) : '')); };
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

const SNAP = () => {
  const layers = [...document.querySelectorAll('[data-md3e-glass-layer]')];
  const refr = layers.filter((e) => e.getAttribute('data-md3e-glass-layer') === 'refracting');
  const withUrl = refr.filter((e) => /url\(/.test(getComputedStyle(e).backdropFilter || ''));
  const controls = [...document.querySelectorAll('[style*="--md3e-control-glass"]')];
  const field = document.querySelector('[data-md3e-control-glass-field]');
  return {
    layers: layers.length,
    refracting: refr.length,
    refractingUrl: withUrl.length,
    ids: withUrl.slice(0, 6).map((e) => (getComputedStyle(e).backdropFilter || '').match(/#(md3e-glass-[^"')]+)/)?.[1] || ''),
    active: field?.getAttribute('data-md3e-control-glass-active') ?? '-1',
    cap: field?.getAttribute('data-md3e-control-glass-cap'),
    controlUrl: controls.filter((e) => /url\(/.test(getComputedStyle(e).backdropFilter || '')).length,
    filterDom: document.querySelectorAll('filter').length,
  };
};

(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-precise-memory-info'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const jsErrors = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);

  const rest = await page.evaluate(SNAP);
  console.log('静止', JSON.stringify(rest));
  T(rest.refracting >= 1, '① 静止态存在常驻折射层（非只在点击/hover 才出现）', rest.refracting);
  T(rest.refractingUrl === rest.refracting && rest.refractingUrl >= 1,
    '① 常驻层确实挂 url(#位移图) 真实折射', `${rest.refractingUrl}/${rest.refracting}`);
  T(Number(rest.active) === 0, '② 常驻不占交互 acquireLens 名额', rest.active);
  T(rest.cap === '3', '② cap 仍为 3', rest.cap);
  T(rest.controlUrl >= 20 && Number(rest.active) === 0,
    '④ 本体控件静止常驻共享 url 折射、交互名额仍为 0', `${rest.controlUrl}/${rest.active}`);
  T(rest.filterDom <= 120, '⑤ filter DOM 不膨胀（静止常驻按尺寸共享档 ≤120）', rest.filterDom);

  // ③ hover / 按下 / 松手 / 离开，常驻层不熄灭
  const box = await page.evaluate(() => {
    const e = document.querySelector('[data-md3e-glass-layer="refracting"]')?.closest('[data-md3e-glass]');
    const r = e?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  });
  const seq = [];
  if (box) {
    await page.mouse.move(box.x, box.y); await page.waitForTimeout(300);
    seq.push(['hover', await page.evaluate(SNAP)]);
    await page.mouse.down(); await page.waitForTimeout(200);
    seq.push(['press', await page.evaluate(SNAP)]);
    await page.mouse.up(); await page.mouse.move(5, 5); await page.waitForTimeout(1000);
    seq.push(['leave', await page.evaluate(SNAP)]);
  }
  seq.forEach(([k, v]) => console.log(k, JSON.stringify(v)));
  T(seq.length === 3, '③ hover/press/leave 采样齐全', seq.length);
  T(seq.every(([, v]) => v.refractingUrl >= rest.refracting),
    '③ 交互全程常驻折射不熄灭（消灭闪现）', seq.map(([k, v]) => `${k}:${v.refractingUrl}`).join(' '));
  T(seq.every(([, v]) => Number(v.active) <= 3), '③ 交互名额始终 ≤3',
    seq.map(([k, v]) => `${k}:${v.active}`).join(' '));

  // ⑤ 视口裁剪：滚出再滚回
  const vp = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    window.scrollTo(0, 2600); await sleep(700);
    const far = { refracting: document.querySelectorAll('[data-md3e-glass-layer="refracting"]').length };
    window.scrollTo(0, 0); await sleep(900);
    const back = { refracting: document.querySelectorAll('[data-md3e-glass-layer="refracting"]').length };
    return { far, back };
  });
  console.log('视口裁剪', JSON.stringify(vp));
  T(vp.back.refracting >= 1, '⑤ 重入视口恢复常驻折射', vp.back.refracting);

  // 帧观察值（headless 软合成，仅登记，不作硬契约）
  const fr = await page.evaluate(async () => {
    const a = []; let last = performance.now(), go = true;
    const loop = (t) => { a.push(t - last); last = t; if (go) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    await new Promise((r) => setTimeout(r, 1200)); go = false; a.sort((x, y) => x - y);
    return { n: a.length, p50: a[Math.floor(a.length / 2)], p95: a[Math.floor(a.length * 0.95)] };
  });
  console.log('静止帧观察值', JSON.stringify(fr));

  T(jsErrors.length === 0, '⑤ JS 错误 = 0', jsErrors.slice(0, 2).join('|'));
  T(bad.length === 0, '⑤ HTTP≥400 = 0', bad.slice(0, 2).join('|'));
  await page.screenshot({ path: '/data/workspace/persistent-refraction-preview.png', fullPage: false });
  await browser.close(); server.close();
  if (errs.length) {
    console.error(`  ❌ 折射常驻验证失败 ${errs.length} 项 / ${pass} 通过`);
    errs.forEach((e) => console.error('     - ' + e));
    process.exit(1);
  }
  console.log(`  ✅ 折射常驻验证 · ${pass} 项全绿 · 静止 ${rest.refracting} 层常驻 / 交互名额 0 / 不熄灭`);
})().catch((e) => { console.error('FATAL', e); server.close(); process.exit(1); });
