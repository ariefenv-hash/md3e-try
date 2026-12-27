/**
 * §52 验收：按下 iOS 指尖跟随光效 → 松手化为涟漪星扩散
 * 关键：光效中心与指针零偏移、覆盖轨道类控件、静止零残留
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5645, OUT = '/data/workspace/r52';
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
const GLOW = () => {
  const d = document.querySelector('[data-md3e-press-glow-layer]');
  if (!d) return null;
  const r = d.getBoundingClientRect();
  return { phase: d.getAttribute('data-md3e-press-glow-phase'), left: d.style.left, top: d.style.top,
    cx: r.x + r.width / 2, cy: r.y + r.height / 2, w: r.width,
    bg: d.style.background, mask: d.style.maskImage, opacity: +getComputedStyle(d).opacity,
    anims: d.getAnimations().length, shader: d.getAttribute('data-md3e-press-glow-shader'),
    canvas: !!d.querySelector('canvas') };
};
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 240) : '')); };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const jsErrors = []; page.on('pageerror', (e) => jsErrors.push(e.message));
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/liquid-glass-lab/`, { waitUntil: 'load' });
  await page.waitForTimeout(2800);

  /* ① 静态：AOSP 取值回源 + 与 React 渲染周期解耦 */
  const g = read('scripts/unified-lab/src/lib/pressGlow.ts');
  const cb = read('scripts/unified-lab/src/glass/controlBridge.tsx');
  T(/AOSP_EXIT_ANIM_DURATION|AOSP_SPARKLE_COLOR|AOSP_RADIUS_MULTIPLIER/.test(g),
    '① 扩散取值回源 AOSP RippleEngine 常量');
  T(/position:fixed/.test(g) && /clientX/.test(g) && !/getBoundingClientRect\(\)\.left/.test(g),
    '② 光效层用固定视口坐标（结构上不可能随形变偏移）');
  T(/updatePressGlow\(el, e\.clientX, e\.clientY\)/.test(cb)
      && /releasePressGlow\(el\)/.test(cb) && !/updatePointerGlow/.test(cb.replace(/旧 updatePointerGlow/, '')),
    '③ 全局桥已切到新层，旧百分比伪元素路径移除');
  T(/clearAllPressGlow/.test(cb) && /仅在真正卸载时清层/.test(cb),
    '④ 清理只在卸载，状态更新不掐断扩散');
  T(jsErrors.length === 0, '⑤ 初始零 JS 错误');
  T(await page.evaluate(GLOW) === null, '⑥ 静止态零跟随层');

  /* ② 大按钮：跟随零偏移 */
  await page.evaluate(() => {
    const c = [...document.querySelectorAll('[role="button"],button')].filter((e) => {
      const r = e.getBoundingClientRect(); return r.width > 80 && r.height > 36; });
    c[0].scrollIntoView({ block: 'center' });
  });
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    const c = [...document.querySelectorAll('[role="button"],button')].filter((e) => {
      const q = e.getBoundingClientRect(); return q.width > 80 && q.height > 36; });
    const q = c[0].getBoundingClientRect();
    return { x: q.x, y: q.y, w: q.width, h: q.height };
  });
  const p1 = { x: r.x + r.w * 0.25, y: r.y + r.h * 0.5 };
  const p2 = { x: r.x + r.w * 0.75, y: r.y + r.h * 0.5 };
  await page.mouse.move(p1.x, p1.y); await page.mouse.down(); await page.waitForTimeout(350);
  const a = await page.evaluate(GLOW);
  T(a && a.phase === 'follow', '⑦ 按下出现跟随柔光', JSON.stringify(a));
  T(a && Math.abs(a.cx - p1.x) < 0.6 && Math.abs(a.cy - p1.y) < 0.6,
    '⑧ 光效中心与指针零偏移（旧版偏 -2.0px）', JSON.stringify({ dx: a && a.cx - p1.x, dy: a && a.cy - p1.y }));
  T(a && /radial-gradient/.test(a.bg) && a.mask === 'none', '⑨ 跟随阶段是柔光斑，无轮廓/星芒');
  await page.screenshot({ path: path.join(OUT, 's52_follow.png'),
    clip: { x: r.x - 60, y: r.y - 60, width: r.w + 120, height: r.h + 120 } });

  await page.mouse.move(p2.x, p2.y, { steps: 10 }); await page.waitForTimeout(220);
  const b = await page.evaluate(GLOW);
  T(b && b.phase === 'follow' && Math.abs(b.cx - p2.x) < 0.6 && Math.abs(b.cy - p2.y) < 0.6,
    '⑩ 拖动光效持续跟手且零偏移', JSON.stringify({ dx: b && b.cx - p2.x, dy: b && b.cy - p2.y }));

  /* ③ 松手：化为涟漪星扩散（同一节点、同圆心） */
  await page.mouse.up(); await page.waitForTimeout(90);
  const c = await page.evaluate(GLOW);
  T(c && c.phase === 'burst', '⑪ 松手切换为扩散阶段', JSON.stringify(c));
  T(c && Math.abs(c.cx - p2.x) < 0.6 && Math.abs(c.cy - p2.y) < 0.6,
    '⑫ 扩散圆心 = 最后触点（同一节点连续，无位置跳变）');
  /* §53：优先 AOSP 原版噪声相位 shader；无 WebGL2 才落 CSS 降级。 */
  const shader = await page.evaluate(() => {
    const d = document.querySelector('[data-md3e-press-glow-layer]');
    return d ? d.getAttribute('data-md3e-press-glow-shader') : null;
  });
  T(shader === 'aosp-noise-phase'
      || (c && /repeating-conic-gradient/.test(c.bg) && /radial-gradient/.test(c.mask)),
    '⑬ 扩散由 AOSP shader 承担（或 WebGL2 不可用时 CSS 降级）', JSON.stringify({ shader, bg: c && c.bg.slice(0, 60) }));
  T(shader === 'aosp-noise-phase' || (c && c.anims >= 1),
    '⑭ 扩散由 shader session 或 WAAPI 驱动');
  await page.screenshot({ path: path.join(OUT, 's52_burst.png'),
    clip: { x: r.x - 160, y: r.y - 160, width: r.w + 320, height: r.h + 320 } });
  await page.waitForTimeout(900);
  T(await page.evaluate(GLOW) === null, '⑮ 扩散结束零残留');

  /* ④ 轨道类控件也覆盖 */
  await page.evaluate(() => document.querySelector('[role="switch"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  const sw = await page.evaluate(() => { const q = document.querySelector('[role="switch"]').getBoundingClientRect();
    return { x: q.x + q.width / 2, y: q.y + q.height / 2 }; });
  await page.mouse.move(sw.x, sw.y); await page.mouse.down(); await page.waitForTimeout(300);
  const d = await page.evaluate(GLOW);
  T(d && d.phase === 'follow' && Math.abs(d.cx - sw.x) < 0.6,
    '⑯ Switch/Slider 轨道类也有指尖跟随光效（旧版被 shouldSkipTaffy 排除）');
  await page.mouse.up();
  /* headless 软合成下 document timeline 约 0.65x wall clock，
     420ms 的 WAAPI 扩散实测需 ~700ms 才 finish；轮询到消失，最多 2s。 */
  try { await page.waitForFunction(() => !document.querySelector('[data-md3e-press-glow-layer]'),
    null, { timeout: 2000 }); } catch { /* 超时由下方断言如实报出 */ }
  T(await page.evaluate(GLOW) === null, '⑰ 轨道类松手零残留');
  T(jsErrors.length === 0, '⑱ 全程零 JS 错误', jsErrors.join(';'));
  console.log(`§52 指尖光效 → 涟漪星扩散验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
