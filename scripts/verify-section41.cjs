/**
 * §41 验收：吸附场降采样彻底移除 + 开关小球按下放大后位移图尺寸匹配
 * 真 Chrome 153 + Playwright，对线上等价子路径实跑。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const SITE = process.argv[2] && !process.argv[2].startsWith('--')
  ? path.resolve(process.argv[2]) : '/data/workspace/_site/md3e-try';
const BASE = '/liquid-glass-lab/';
const PORT = 5548;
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

const FIELD_INFO = () => {
  const f = document.querySelector('[data-md3e-glass-field="container"]');
  const layer = document.querySelector('[data-md3e-glass-field-layer="merged"]');
  const m = /url\("?([^")]+)"?\)/.exec(layer?.style.maskImage || '');
  const id = f?.getAttribute('data-md3e-glass-field-filter');
  const filt = id ? document.getElementById(id) : null;
  const r = f?.getBoundingClientRect();
  return {
    cssW: Math.round(r?.width ?? 0), cssH: Math.round(r?.height ?? 0),
    maskUrl: m ? m[1] : '',
    feImageW: filt?.querySelector('feImage')?.getAttribute('width'),
    filterW: filt?.getAttribute('width'),
    filterH: filt?.getAttribute('height'),
    filterDefs: document.querySelectorAll('filter').length,
  };
};

const THUMB_INFO = () => {
  const sw = document.querySelector('[role="switch"]');
  const t = [...sw.querySelectorAll('*')].find((e) => e.dataset.md3eTransientDropId);
  if (!t) return null;
  const r = t.getBoundingClientRect();
  const f = document.getElementById(t.dataset.md3eTransientDropId);
  return { w: +r.width.toFixed(1), h: +r.height.toFixed(1),
    transform: getComputedStyle(t).transform,
    feImageW: f?.querySelector('feImage')?.getAttribute('width'),
    filterW: f?.getAttribute('width'),
    varV: getComputedStyle(t).getPropertyValue('--md3e-transient-drop-scale').trim(),
    lensW: t.style.getPropertyValue('--md3e-lens-w') };
};

(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const jsErrors = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'load' });
  await page.waitForTimeout(2600);

  /* ① 吸附场遮罩与位移图均为 CSS px 1:1，无 0.5 重建性放大 */
  const fi = await page.evaluate(FIELD_INFO);
  T(fi.maskUrl.startsWith('data:image/png'), '① 静止态位图遮罩可读', fi.maskUrl.slice(0, 40));
  const dims = await page.evaluate(async (u) => {
    const img = new Image(); img.src = u; await img.decode();
    return { w: img.width, h: img.height };
  }, fi.maskUrl);
  T(Math.abs(dims.w - fi.cssW) <= 1 && Math.abs(dims.h - fi.cssH) <= 1,
    '① 遮罩位图 = 容器 CSS 尺寸（旧 0.5 降采样已移除）', JSON.stringify({ dims, css: [fi.cssW, fi.cssH] }));
  T(Number(fi.feImageW) === fi.cssW && Number(fi.filterW) === fi.cssW,
    '① feImage / filter 宽度 = CSS 宽度，无拉伸放大',
    JSON.stringify([fi.feImageW, fi.filterW, fi.cssW]));

  /* ② 开关小球按下放大后位移图同步重绑 */
  await page.evaluate(() => document.querySelector('[role="switch"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  const sp = await page.evaluate(() => {
    const r = document.querySelector('[role="switch"]').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.move(sp.x, sp.y); await page.mouse.down(); await page.waitForTimeout(450);
  /* §66 时序修正：固定 450ms 会偶发采到「胶囊滤镜已挂、放大未落」的
     中间帧（24×24 圆 + 37×24 滤镜）。按条件等待稳定帧，判据不变。 */
  await page.waitForFunction(() => {
    const t = document.querySelector('[role="switch"] span');
    const r = t?.getBoundingClientRect(); return !!r && r.width > 50;
  }, { timeout: 4000 }).catch(() => {});
  const th = await page.evaluate(THUMB_INFO);
  /* §71 口径（用户更正）：不是超椭圆/胶囊，只是按下放大后的折射参数调整，
     故放大态仍为 40.6×40.6 正圆，1.449×transform 不变。 */
  T(th && Math.abs(th.w - 40.6) < 1.2 && Math.abs(th.h - 40.6) < 1.2
    && Math.abs(th.w / th.h - 1) < 0.01 && th.varV === '1.38',
    '② 按下放大后仍是 AOSP 正圆 40.6×40.6（1.449×），未改形状轴', JSON.stringify(th));
  /* §62：旧断言「位移图按放大后尺寸重绑」固化的正是折射偏心真因。
     `<filter filterUnits=userSpaceOnUse>` 用未变换本地盒，transform 负责
     整体放大；位图必须与本地盒同尺寸，圆心才与滤镜坐标系对齐。 */
  T(th && Number(th.feImageW) === 28 && Number(th.filterW) === 28,
    '② 位移图按 28×28 正圆本地盒重绑、feImage/filter userSpace 对齐',
    JSON.stringify({ feImageW: th?.feImageW, filterW: th?.filterW,
      lensVar: th?.lensW }));
  T(th && /matrix\(1\.4/.test(th.transform), '② transform 含 1.38× 放大', th?.transform);
  await page.mouse.up(); await page.waitForTimeout(600);

  /* ③ 反复按压不累积 filter def */
  const before = await page.evaluate(() => document.querySelectorAll('filter').length);
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(sp.x, sp.y); await page.mouse.down(); await page.waitForTimeout(160);
    await page.mouse.up(); await page.waitForTimeout(320);
  }
  const after = await page.evaluate(() => document.querySelectorAll('filter').length);
  T(after <= before + 1, '③ 多次按压释放旧滤镜引用，defs 不累积', `${before} → ${after}`);

  /* 静态红线 */
  const k = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/glass/liquidGlassKernel.ts'), 'utf8');
  const cb = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/glass/controlBridge.tsx'), 'utf8');
  T(!/w \* h > 160_000/.test(k) && !/\? 0\.5 : 1/.test(k),
    '④ 旧面积阈值降采样从真源彻底消失');
  T(/const dispScale = w \* h <= 50_000 \? safeDpr : 1/.test(k),
    '④ CSS 1:1 基准 + 小面积超采样预算落地');
  T(/requestAnimationFrame\(\(\) => \{[\s\S]{0,400}?rebindTargetDrop\(t\)/.test(cb)
    && /spring\.rebind\(prevId, drop\.id, dropCapFor\(t, drop\)\)/.test(cb)
    && /if \(old && old !== id\) releaseGlassFilter\(old\)/.test(cb),
    '④ 放大后 rAF 重绑 + spring.rebind + 旧滤镜释放落地');
  T(jsErrors.length === 0, '④ 零 JS 错误', jsErrors.join(';'));

  console.log(`§41 降采样移除 / 小球放大位移图匹配验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close();
  await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
