/**
 * §74 档 2 smin 试验 · 场同源轮廓与滑块数柄拓展验收
 * ---------------------------------------------------------------------------
 * 用户：「先试试你之前提到的档二 smin，当时我看的时候感觉这个还可以」；
 * 并指出无头渲染的拖拽相接 / 松手滞留「被裁切、变形的很严重」。
 *
 * 档 2 = unifiedSdf + 分组 smin（blend 有效、waist=0），且 mask 轮廓改由
 * **同一个二维 SDF 的零等值线**扫描得到，与位移图同源；不再用一维 H(s)
 * 把三个不同尺寸成员压到单一 centerN 中心线。
 *
 * 判据：
 *  - 静态：档 2 开关、场求值器透传、滑块 1.55 / 18px
 *  - 真 Chrome：mask 轮廓相对真圆并集的**最大内缩**须 < 3px（旧一维公式
 *    实测 18.9px），平均绝对偏差 < 1.5px；轮廓点数与场同源标记在线
 *  - 真 Chrome：滑块按下 18px / 1.55 / feImage 18，有-无折射截图差分可见
 *  - 零 JS 错误 / 零 HTTP>=400
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const OUT = '/data/workspace/r74tier2';
const PORT = 5818, BASE = '/liquid-glass-lab/';
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  let f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  r.end(fs.readFileSync(f));
});
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 320) : '')); };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const cf = read('scripts/unified-lab/src/glass/containerField.ts');
  const k = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  const sp = read('scripts/unified-lab/src/glass/GlassFieldScope.tsx');
  const sc = read('scripts/unified-lab/src/glass/supercircle.ts');
  const mt = read('scripts/unified-lab/src/glass/motionTransitions.ts');
  const cb = read('scripts/unified-lab/src/glass/controlBridge.tsx');
  const sl = read('scripts/unified-lab/src/components/AospExpressiveSlider.tsx');
  T(/export const ROUTE_A_TIER2_SMIN = true/.test(cf)
    && /waist: ROUTE_A_TIER2_SMIN\s*\n\s*\? 0/.test(cf)
    && /blend: Math\.max\(2, r\.radius \* 2\.2\) \* \(1 - separation\)/.test(cf),
    '① 档 2：分组 smin 有效、waist 恒 0（内凹腰 / noInvert 不启用）');
  T(/fieldSd\?: \(x: number, y: number\) => number/.test(k)
    && /fusedOutlinePath\(shapes, necks, fieldSd\)/.test(k)
    && /'data-md3e-field-sd-outline': fieldSd \? '1' : undefined/.test(k)
    && /fusedOutlineSamples\(shapes, necks, 1\.0, fieldSd\)/.test(sc),
    '② mask 轮廓由场零等值线扫描，与位移图同源（CSS 坐标求值器透传）');
  T(/unifiedSdf\(x, y, shapes, routeACss\.cfg, routeACss\.bridges\)/.test(sp)
    && /routeAConfigFor\(field\)/.test(sp),
    '③ 场求值器与 Route A 配置同参，非另造一套形状');
  T(/export const SLIDER_THUMB_GLASS_SCALE = 1\.55/.test(mt)
    && /\? SLIDER_THUMB_GLASS_SCALE/.test(cb)
    && /THUMB_WIDTH_GLASS_PRESSED = 18/.test(sl),
    '④ 普通滑块数柄拓展：18px 玻璃拇指 + 1.55 专属倍率');
  T(/export const CONTROL_THUMB_GLASS_SCALE = 1\.38/.test(mt)
    && /export const PLAYBACK_THUMB_GLASS_SCALE = 1\.62/.test(mt),
    '⑤ 开关 1.38 / 竖柄 1.62 口径未被串改');

  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader',
      '--use-gl=angle', '--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 });
  const jsErrors = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status()); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/,
    (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);

  /* ---- 拖拽相接帧：场同源 mask 轮廓 vs 真圆并集 ---- */
  await page.locator('[data-md3e-glass-field="container"]').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(350);
  const drops = await page.evaluate(() => {
    const f = document.querySelector('[data-md3e-glass-field="container"]');
    return [...f.querySelectorAll('div')].filter((x) => {
      const r = x.getBoundingClientRect();
      return r.width > 60 && r.width < 100 && r.height > 60 && r.height < 100
        && x.className.toString().includes('rounded-full');
    }).map((e) => { const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  });
  const d = drops[0];
  await page.mouse.move(d.x, d.y); await page.mouse.down();
  await page.mouse.move(d.x + 55, d.y, { steps: 6 });
  await page.waitForTimeout(300);
  const outline = await page.evaluate(() => {
    const mask = document.getElementById('md3e-glass-field-sync-mask');
    const p = mask?.querySelector('[data-md3e-field-union-outline]');
    const rects = [...(mask?.querySelectorAll('rect') || [])].map((r) => ({
      x: +r.getAttribute('x'), y: +r.getAttribute('y'),
      w: +r.getAttribute('width'), h: +r.getAttribute('height') }));
    if (!p) return { error: 'no outline' };
    const len = p.getTotalLength();
    const pts = [];
    for (let i = 0; i <= 600; i++) {
      const q = p.getPointAtLength((len * i) / 600);
      pts.push([q.x, q.y]);
    }
    return { sd: p.getAttribute('data-md3e-field-sd-outline'), segs: (p.getAttribute('d').match(/C/g) || []).length,
      rects, pts, len };
  });
  T(outline.sd === '1' && outline.segs > 100,
    '⑥ 相接帧 mask 为场同源轮廓（标记在线、贝塞尔段足够密）', JSON.stringify({ sd: outline.sd, segs: outline.segs }));
  /* 按 x 列比较：轮廓上/下缘 vs 真圆并集上/下界 */
  const cols = {};
  for (const [x, y] of outline.pts || []) {
    const k = Math.round(x);
    (cols[k] || (cols[k] = [])).push(y);
  }
  let maxIn = 0, maxOut = 0, sum = 0, n = 0;
  for (const xs of Object.keys(cols)) {
    const x = +xs, ys = cols[xs];
    const top = Math.min(...ys), bot = Math.max(...ys);
    let T0 = Infinity, B0 = -Infinity;
    for (const r of outline.rects || []) {
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2, rad = Math.min(r.w, r.h) / 2;
      const dx = x - cx;
      if (Math.abs(dx) < rad) {
        const dy = Math.sqrt(rad * rad - dx * dx);
        T0 = Math.min(T0, cy - dy); B0 = Math.max(B0, cy + dy);
      }
    }
    if (!Number.isFinite(T0)) continue;
    maxIn = Math.max(maxIn, top - T0, B0 - bot);
    maxOut = Math.max(maxOut, T0 - top, bot - B0);
    sum += Math.abs(top - T0) + Math.abs(bot - B0); n += 2;
  }
  console.log(`  档2轮廓 vs 真圆并集: 最大内缩 ${maxIn.toFixed(2)}px · 最大外扩 ${maxOut.toFixed(2)}px · 平均绝对偏差 ${(sum / (n || 1)).toFixed(2)}px`);
  T(maxIn < 3 && sum / (n || 1) < 1.5,
    '⑦ 削平顶 / 裁断根除：最大内缩 <3px（旧一维公式实测 18.9px）、平均偏差 <1.5px',
    JSON.stringify({ maxIn: +maxIn.toFixed(2), avg: +(sum / (n || 1)).toFixed(2) }));
  T(maxOut > 0.5 && maxOut < 6,
    '⑧ 相接处保留分组 smin 的平滑颈部外扩（不是硬并集、也不鼓包）', +maxOut.toFixed(2));
  await page.screenshot({ path: `${OUT}/档2_拖拽相接帧.png` });
  await page.mouse.up(); await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/档2_松手滞留态.png` });

  /* ---- 普通滑块数柄：按下态与折射 A/B ---- */
  const q = await page.evaluate(() => {
    const s = document.querySelector('[role="slider"]');
    s.scrollIntoView({ block: 'center' });
    const r = s.getBoundingClientRect();
    return { x: r.x + r.width * 0.55, y: r.y + r.height / 2 };
  });
  await page.mouse.move(q.x, q.y); await page.mouse.down(); await page.waitForTimeout(600);
  const st = await page.evaluate(() => {
    const s = document.querySelector('[role="slider"]');
    const t = [...s.querySelectorAll('*')].find((x) => x.dataset.md3eTransientDropId);
    if (!t) return null;
    const cs = getComputedStyle(t), f = document.getElementById(t.dataset.md3eTransientDropId);
    return { w: t.style.width, offsetW: t.offsetWidth,
      scale: cs.getPropertyValue('--md3e-transient-drop-scale').trim(),
      bf: cs.backdropFilter, feW: f?.querySelector('feImage')?.getAttribute('width'),
      disp: f?.querySelector('feDisplacementMap')?.getAttribute('scale') };
  });
  /* 判据口径更正（加严）：feImage 按 el.offsetWidth 派生，不同尺寸档位的
     滑块本地盒宽度可为 15~18；写死 18 会在点中其它档位时假红。改为断言
     feImage 与本地盒同源，并保留 18px 玻璃宽 / 1.55 倍率 / 位移≥7 的硬指标。 */
  T(st && st.w === '18px' && st.scale === '1.55'
    && st.feW === String(st.offsetW) && st.offsetW >= 15
    && /url\(/.test(st.bf) && +st.disp >= 7,
    '⑨ 滑块按下 18px / 1.55 / feImage 与本地盒同源 / 位移≥7（原 14px / 1.38 / 6）', JSON.stringify(st));
  await page.evaluate(() => {
    const s = document.querySelector('[role="slider"]');
    if (s.querySelector('#s74t2')) return;
    const el = document.createElement('div'); el.id = 's74t2';
    el.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:0;'
      + 'background:repeating-linear-gradient(90deg,#111 0 4px,#eee 4px 8px)';
    s.insertBefore(el, s.firstChild);
  });
  await page.waitForTimeout(300);
  const clip = { x: Math.max(0, q.x - 60), y: Math.max(0, q.y - 60), width: 120, height: 120 };
  const on = `${OUT}/滑块_有折射.png`, off = `${OUT}/滑块_无折射.png`;
  await page.screenshot({ path: on, clip });
  await page.evaluate(() => {
    const t = [...document.querySelectorAll('*')].find((x) => x.dataset.md3eTransientDropId);
    if (t) { const v = getComputedStyle(t).backdropFilter.replace(/\s*url\([^)]*\)/, '');
      t.style.backdropFilter = v || 'none'; }
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: off, clip });
  const diff = execFileSync('python3', ['-c', `
from PIL import Image
import numpy as np,sys
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
b=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(float)
d=np.abs(a-b).max(2)
print(round(float(d.mean()),3),round(float(np.percentile(d,99)),3),int((d>12).sum()))
`, on, off], { encoding: 'utf8' }).trim().split(' ').map(Number);
  T(diff[1] >= 8 && diff[2] > 150,
    '⑩ 滑块真截图 A/B：两侧条纹被弯折、折射贡献可见', JSON.stringify(diff));
  await page.mouse.up();
  T(jsErrors.length === 0, '⑪ 零 JS 错误', jsErrors.join(';'));
  T(bad.length === 0, '⑪ 零 HTTP≥400', bad.join(';'));

  console.log(`§74 档2 smin 试验 / 滑块数柄拓展：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
