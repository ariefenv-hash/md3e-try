/**
 * verify-restrained-scene —— §34 两个固定圆形组件「靠近才一点点融合」端到端回归
 * 用法：node scripts/verify-restrained-scene.cjs [siteDir]
 *
 * 真 Chrome 里对合并层遮罩 PNG 做像素级采样（不是只看 DOM 属性）：
 *  ① 初始态两圆各自独立：中点无遮罩、圆内满遮罩、周边外扩位零遮罩；
 *  ② 拖拽靠近后中点出现细颈，且颈部半宽 ≤ 预算；周边轮廓采样点仍零遮罩（无凸起）；
 *  ③ 松手回原位、颈部消失；pointercancel 同样归零；
 *  ④ 全程零 JS 错误、可观测契约属性齐备。
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const SITE = process.argv[2] && !process.argv[2].startsWith('--')
  ? path.resolve(process.argv[2]) : '/data/workspace/_site/md3e-try';
const ROOT = SITE.includes('liquid-glass-lab') ? path.dirname(SITE) : path.join(SITE, 'md3e-try');
const BASE = '/liquid-glass-lab/';
const PORT = 5498;
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 240) : '')); };
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  let f = path.join(fs.existsSync(path.join(SITE, 'liquid-glass-lab')) ? SITE : ROOT,
    u === '/' ? 'index.html' : u);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

/** 页面内：解码 mask PNG 并采样若干视口坐标的 alpha，同时给出两圆几何 */
const SAMPLE = `async (pts) => {
  const layer = document.querySelector('[data-md3e-glass-field-layer="merged"]');
  const f = document.querySelector('[data-md3e-glass-field="container"]');
  const m = /url\\("?([^")]+)"?\\)/.exec(layer?.style.maskImage || '');
  if (!m || !f) return null;
  const img = new Image(); img.src = m[1]; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
  const r = f.getBoundingClientRect();
  const alpha = (x, y) => {
    const px = Math.round((x - r.left) * img.width / r.width);
    const py = Math.round((y - r.top) * img.height / r.height);
    if (px < 0 || py < 0 || px >= img.width || py >= img.height) return -1;
    return ctx.getImageData(px, py, 1, 1).data[3];
  };
  const bs = [...f.querySelectorAll('button')].filter((e) =>
    ['橡皮擦', '铅笔'].includes(e.getAttribute('aria-label')));
  const geo = bs.map((e) => { const b = e.getBoundingClientRect();
    return { label: e.getAttribute('aria-label'), cx: b.x + b.width / 2, cy: b.y + b.height / 2,
      r: b.width / 2, transform: e.style.transform }; });
  // 采样点一律由「当前」几何生成：页面滚动后 rect 变化不会让绝对坐标越界
  const mx = geo.length === 2 ? (geo[0].cx + geo[1].cx) / 2 : 0;
  const my = geo.length === 2 ? (geo[0].cy + geo[1].cy) / 2 : 0;
  const R0 = geo.length === 2 ? geo[0].r : 36;
  const built = geo.length === 2 ? [
    [mx, my],                        // 0 颈部中线
    [geo[0].cx, geo[0].cy],          // 1 左圆内部
    [geo[1].cx, geo[1].cy],          // 2 右圆内部
    [geo[0].cx - R0 - 6, geo[0].cy], // 3 左圆背向侧外扩探测
    [geo[0].cx, geo[0].cy - R0 - 6], // 4 左圆上方外扩探测
    [geo[1].cx + R0 + 6, geo[1].cy], // 5 右圆背向侧外扩探测
    [mx, my - 10],                   // 6 中垂线上方（颈部宽度外）
  ] : [];
  const out = built.map(([x, y]) => alpha(x, y));
  // 中垂线颈部半宽：从两心中点向上逐像素扫描 alpha>0 的连续段
  let neckHalf = 0;
  if (alpha(mx, my) > 0) { let y = my; while (y > my - 30 && alpha(mx, y) > 0) { neckHalf++; y--; } }
  return { out, geo, neckHalf, imgW: img.width, imgH: img.height,
    rect: { w: r.width, h: r.height },
    restrained: f.getAttribute('data-md3e-glass-field-restrained'),
    k: f.getAttribute('data-md3e-glass-field-k'),
    win: f.getAttribute('data-md3e-glass-field-neck-window'),
    rad: f.getAttribute('data-md3e-glass-field-neck-radius'),
    spacing: f.getAttribute('data-md3e-glass-field-spacing') };
}`;

(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const jsErrors = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1700);
  /* §40：默认已切到「恰好临界点」的自由表面张力模式；本脚本核验的是
     §34 的 110px 固定基准位对照场景，需显式切回「橡皮擦 ↔ 铅笔（松手回弹）」。 */
  await page.locator('[role="radio"]').filter({ hasText: '松手回弹' }).first().click();
  await page.waitForTimeout(900);
  const sample = () => page.evaluate(eval('(' + SAMPLE + ')'), []);

  const g0 = await sample();
  T(g0 !== null, '① 合并层遮罩可读');
  T(g0.restrained === '1' && g0.win === '12' && g0.rad === '2.5' && g0.k === '2.5',
    '① 克制通道可观测：restrained / window / radius / k', JSON.stringify(g0));
  T(g0.geo.length === 2 && g0.geo.every((g) => g.r === 36),
    '① 两个固定圆形组件（直径 72px）', JSON.stringify(g0.geo));
  const [a, b] = g0.geo;
  const gap0 = Math.abs(b.cx - a.cx) - 2 * a.r;
  T(Math.abs(gap0 - 38) <= 1, '① 初始边缘间隙 38px（离得较近但不粘连）', gap0.toFixed(1));

  const midX = (a.cx + b.cx) / 2, midY = (a.cy + b.cy) / 2;
  const pts = [
    [midX, midY],                       // 0 颈部中线
    [a.cx, a.cy],                       // 1 左圆内部
    [b.cx, b.cy],                       // 2 右圆内部
    [a.cx - a.r - 6, a.cy],             // 3 左圆背向侧外扩探测
    [a.cx, a.cy - a.r - 6],             // 4 左圆上方外扩探测
    [b.cx + b.r + 6, b.cy],             // 5 右圆背向侧外扩探测
    [midX, midY - 10],                  // 6 中垂线上方（颈部宽度外）
  ];
  const rest = await sample();
  T(rest.out[0] === 0 && rest.out[6] === 0,
    '① 初始中线无遮罩 → 两圆各自独立、各维持各的样式', JSON.stringify(rest.out));
  T(rest.out[1] > 240 && rest.out[2] > 240, '① 两圆内部完整填充', JSON.stringify(rest.out.slice(1, 3)));
  T([3, 4, 5].every((i) => rest.out[i] === 0),
    '① 周边外扩探测点全 0 → 静止态零凸起', JSON.stringify([3, 4, 5].map((i) => rest.out[i])));

  /* ------- ② 拖拽靠近（真实指针事件，页面内 rAF 同帧） ------- */
  await page.evaluate(() => {
    const el = [...document.querySelectorAll('[data-md3e-glass-field="container"] button')]
      .find((e) => e.getAttribute('aria-label') === '铅笔');
    el.scrollIntoView({ block: 'center' });
  });
  await page.waitForTimeout(250);
  const cur = await sample();
  const pencil = cur.geo.find((g) => g.label === '铅笔');
  await page.mouse.move(pencil.cx, pencil.cy);
  await page.mouse.down();
  // 向左拖 34px：中心距 110→76，边缘间隙 38→4（进入 window=12）
  await page.mouse.move(pencil.cx - 34, pencil.cy, { steps: 10 });
  await page.waitForTimeout(450);
  const near = await sample();
  T(near.out[0] > 0, '② 靠近后中线出现细颈（吸附有一点点）', `alpha=${near.out[0]}`);
  // 这里量的是遮罩抗锯齿渐变带（alpha>0 连续段），不是几何外扩；
  // 几何外扩由 verify-restrained-blend.cjs 的 36×2 法向角采样严格验证为 0。
  T(near.neckHalf > 0 && near.neckHalf <= 10,
    '② 颈部渐变半宽 ≤10 CSS px（细颈、柔和，不粗）', `half=${near.neckHalf}`);
  T([3, 4, 5].every((i) => near.out[i] === 0),
    '② 拖拽靠近时周边轮廓仍零凸起（结构性问题已消除）',
    JSON.stringify([3, 4, 5].map((i) => near.out[i])));
  const nearGeo = near.geo.find((g) => g.label === '铅笔');
  T(/translate3d\(-\d/.test(nearGeo.transform), '② 位移只写在被拖成员的 transform 上',
    nearGeo.transform);
  T(await page.evaluate(() => /接近融合中/.test(document.body.innerText)),
    '② 状态文案随接近度更新（可观测语义）');
  await page.mouse.up();
  await page.waitForTimeout(700);

  /* ------- ③ 松手回原位 ------- */
  const after = await sample();
  T(after.out[0] === 0 && after.neckHalf === 0,
    '③ 松手后颈部消失', JSON.stringify({ mid: after.out[0], half: after.neckHalf }));
  T(after.geo.find((g) => g.label === '铅笔').transform === 'translate3d(0px, 0px, 0px)',
    '③ 被拖成员回到原位', after.geo.find((g) => g.label === '铅笔').transform);
  const gapAfter = Math.abs(after.geo[1].cx - after.geo[0].cx) - 2 * after.geo[0].r;
  T(Math.abs(gapAfter - gap0) <= 1, '③ 两圆间距恢复初始值', gapAfter.toFixed(1));
  T([3, 4, 5].every((i) => after.out[i] === 0), '③ 回原位后周边仍零凸起');

  /* ------- ④ pointercancel 与运行时 ------- */
  const cancel = await page.evaluate(async () => {
    const el = [...document.querySelectorAll('[data-md3e-glass-field="container"] button')]
      .find((e) => e.getAttribute('aria-label') === '橡皮擦');
    const r = el.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    el.dispatchEvent(new PointerEvent('pointerdown',
      { bubbles: true, clientX: x, clientY: y, pointerId: 7, pointerType: 'touch' }));
    el.dispatchEvent(new PointerEvent('pointermove',
      { bubbles: true, clientX: x + 30, clientY: y, pointerId: 7, pointerType: 'touch' }));
    await new Promise((r2) => requestAnimationFrame(r2));
    el.dispatchEvent(new PointerEvent('pointercancel',
      { bubbles: true, clientX: x + 30, clientY: y, pointerId: 7, pointerType: 'touch' }));
    await new Promise((r2) => setTimeout(r2, 700));
    return el.style.transform;
  });
  T(cancel === 'translate3d(0px, 0px, 0px)', '④ pointercancel 回原位、不提交中途位移', cancel);
  T(jsErrors.length === 0, '④ 全程 JS 错误 = 0', jsErrors.slice(0, 3).join('|'));

  fs.writeFileSync('/tmp/restrained-scene.json', JSON.stringify({ g0, rest, near, after, cancel }, null, 1));
  console.log(`静止中线=${rest.out[0]} 周边=${[3, 4, 5].map((i) => rest.out[i])} → 靠近中线=${near.out[0]} 颈半宽=${near.neckHalf}px 周边=${[3, 4, 5].map((i) => near.out[i])} → 松手中线=${after.out[0]}`);
  await browser.close(); server.close();
  if (errs.length) {
    console.error(`  ❌ §34 场景回归失败 ${errs.length} 项 / ${pass} 通过`);
    errs.forEach((e) => console.error('     - ' + e));
    process.exit(1);
  }
  console.log(`  ✅ §34 场景回归 · ${pass} 项全绿 · 初始独立 / 靠近一点点 / 周边零凸起 / 松手回原位`);
})().catch((e) => { console.error('FATAL', e); server.close(); process.exit(1); });
