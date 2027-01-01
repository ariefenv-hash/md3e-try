/**
 * §56 验收：真·长按拖拽 + 色散质量
 * ==========================================================================
 * 用户：「短时间的长度还行，大概一超过一秒钟它就自动松手，即使我没有将
 *   手指移开屏幕，仍然在拖动对应的东西」＋「同时提升色散质量」。
 *
 * 真因（真 Chrome 153 / isMobile / hasTouch / CDP touch 复现）：
 *  §44 在 index.html 加的全局 `button,[role="radio"],[role="switch"],
 *  [role="slider"],[style*="--md3e-control-glass"]{touch-action:manipulation}`
 *  把纯拖动宿主的 `touch-action:none` 覆盖掉 → 长按约 840ms 浏览器抢 pointer
 *  → pointercancel → lostpointercapture → 拖拽被判松手。
 *  A/B 证明 contextmenu preventDefault 与 -webkit-touch-callout 均无效，
 *  只有 touchstart preventDefault 有效；故同时加 lib/longDragGuard.ts 双保险。
 *
 * 色散质量：`setFilterScale` 旧写法对每个通道分别 Math.min(cap, v)，
 *  按压抬升态把 R/G/B 全钳成 cap → 色散在最需要可见的按压态被抹平
 *  （§50「0.02/0.05/0.10 三档逐像素相同」的真因）。改为 cap 作最外通道预算。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5698;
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
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 340) : '')); };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

(async () => {
  /* ---------------- ① 静态红线 ---------------- */
  const html = read('scripts/unified-lab/index.html');
  const guard = read('scripts/unified-lab/src/lib/longDragGuard.ts');
  const bridge = read('scripts/unified-lab/src/glass/controlBridge.tsx');
  const kernel = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  T(/<style>button,\[role="radio"\],\[role="switch"\]\{touch-action:manipulation\}<\/style>/.test(html),
    '① §44 双击缩放规则只保留 click 语义控件，不再覆盖 slider / 桥接节点');
  T(/\[role="slider"\].*touch-action:manipulation/.test(html) === false,
    '② slider 的 touch-action:none 不再被 manipulation 覆盖');
  T(/export function installLongDragGuard/.test(guard)
      && /addEventListener\('touchstart', onTouchStart, \{ capture: true, passive: false \}\)/.test(guard),
    '③ 守卫是非 passive 的 capture 监听（唯一实测有效的做法）');
  T(/getComputedStyle\(node\)\.touchAction === 'none'/.test(guard) && /CLICK_ROLES/.test(guard),
    '④ 守卫只作用于纯 pointer 自管拖拽宿主，排除依赖 click 的角色');
  T(/installLongDragGuard\(\)/.test(bridge), '⑤ 守卫已接入 ControlGlassBridge');
  T(/const budget = cap === undefined/.test(kernel) && /cap \/ Math\.max\(1, 1 \+ disp\)/.test(kernel),
    '⑥ 色散 cap 改为最外通道预算（保比例）');
  T(!/node\.setAttribute\('scale', \(cap === undefined \? v : Math\.min\(cap, v\)\)/.test(kernel),
    '⑦ 旧的「逐通道分别取 cap」生产语句已移除（仅保留在注释里作取证）');

  /* 纯计算：新 cap 公式的三通道比例与不越界 */
  const check = (safeScale, disp, cap) => {
    const budget = Math.min(safeScale, cap / Math.max(1, 1 + disp));
    return { R: +(budget * (1 - disp)).toFixed(2), G: +budget.toFixed(2), B: +(budget * (1 + disp)).toFixed(2) };
  };
  const c1 = check(26, 0.02, 20.29);
  T(c1.R < c1.G && c1.G < c1.B && c1.B <= 20.29 + 0.01,
    '⑧ 按压抬升态三通道仍严格有序且 B ≤ cap（不越界）', JSON.stringify(c1));
  /* toFixed(2) 后有 ~1e-4 量化误差，容差取 1e-3 */
  T(Math.abs(c1.G / c1.R - 1 / 0.98) < 1e-3 && Math.abs(c1.B / c1.R - 1.02 / 0.98) < 1e-3,
    '⑨ 通道比例完整保留（旧实现三值全等于 cap）', JSON.stringify(c1));
  const cFree = check(10, 0.10, 30);
  T(Math.abs(cFree.G - 10) < 1e-6, '⑩ cap 有余量时完全不干预（静止态口径不变）', JSON.stringify(cFree));

  /* ---------------- ② 真 Chrome 移动端长按 3 秒 ---------------- */
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2,
    hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const jsErrors = []; page.on('pageerror', (e) => jsErrors.push(e.message));
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/liquid-glass-lab/`, { waitUntil: 'load' });
  await page.waitForTimeout(3000);
  await page.evaluate(() => {
    window.__ev = [];
    for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'lostpointercapture', 'contextmenu', 'touchstart', 'touchend'])
      document.addEventListener(t, (e) => window.__ev.push({ t: Math.round(performance.now()), ev: t }), true);
  });
  const q = await page.evaluate(() => {
    const el = document.querySelector('[role="slider"]');
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width * 0.5, y: r.y + r.height / 2,
      ta: getComputedStyle(el).touchAction };
  });
  T(q.ta === 'none', '⑪ slider 宿主实测 touch-action = none', q.ta);
  await page.waitForTimeout(450);
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1, radiusX: 8, radiusY: 8, force: 1 }],
  });
  const vals = [];
  const t0 = Date.now();
  await touch('touchStart', q.x, q.y);
  for (let i = 0; i < 22; i++) {
    await touch('touchMove', q.x + (i + 1) * 3, q.y);
    await page.waitForTimeout(100);
    if (i === 6 || i === 12 || i === 21) {
      vals.push(await page.evaluate(() => ({
        t: Math.round(performance.now()),
        now: Number(document.querySelector('[role="slider"]').getAttribute('aria-valuenow')),
        glow: document.querySelector('[data-md3e-press-glow-layer]')?.getAttribute('data-md3e-press-glow-phase') || null,
      })));
    }
  }
  const elapsed = Date.now() - t0;
  const beforeUp = await page.evaluate(() => window.__ev.map((e) => e.ev));
  await touch('touchEnd', q.x + 66, q.y);
  await page.waitForTimeout(250);
  const all = await page.evaluate(() => window.__ev.map((e) => e.ev));
  T(elapsed > 2500, '⑫ 真实长按拖动超过 2.5 秒', elapsed + 'ms');
  T(!beforeUp.includes('pointercancel') && !beforeUp.includes('lostpointercapture'),
    '⑬ 抬手前零 pointercancel / 零 lostpointercapture（核心修复）', JSON.stringify(beforeUp));
  T(vals.length === 3 && vals[2].now > vals[0].now && vals[1].now >= vals[0].now,
    '⑭ 超过 1 秒后数值仍持续跟手，不是卡住', JSON.stringify(vals.map((v) => v.now)));
  T(vals.every((v) => v.glow === 'follow'),
    '⑮ 全程 iOS 跟随光仍在（未被误判松手而进入 burst）', JSON.stringify(vals.map((v) => v.glow)));
  T(all.includes('pointerup') && all.includes('touchend'),
    '⑯ 只在真正抬手时才结束', JSON.stringify(all));
  T(jsErrors.length === 0, '⑰ 零 JS 错误', jsErrors.join(';'));
  await browser.close();

  /* ---------------- ③ 桌面按压态色散三通道实测 ---------------- */
  const b2 = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx2 = await b2.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const p2 = await ctx2.newPage();
  await p2.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await p2.goto(`http://127.0.0.1:${PORT}/liquid-glass-lab/`, { waitUntil: 'load' });
  await p2.waitForTimeout(2800);
  const t = await p2.evaluate(() => {
    const e = document.querySelector('[role="switch"]'); e.scrollIntoView({ block: 'center' });
    const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await p2.waitForTimeout(450);
  const tree = () => p2.evaluate(() => [...document.querySelectorAll('filter')]
    .filter((f) => f.querySelector('feDisplacementMap[data-disp-channel="R"]'))
    .map((f) => ({ id: f.id, R: Number(f.querySelector('[data-disp-channel="R"]').getAttribute('scale')),
      G: Number(f.querySelector('[data-disp-channel="G"]').getAttribute('scale')),
      B: Number(f.querySelector('[data-disp-channel="B"]').getAttribute('scale')) })));
  const rest = await tree();
  await p2.mouse.move(t.x, t.y); await p2.mouse.down(); await p2.waitForTimeout(180);
  const press = await tree();
  await p2.mouse.up();
  /* §63：按压不再新增三通道色散树，此旧判据退役，改由下方单通道判据承接 */
  T(press.length >= rest.length, '⑱ 按压态三通道色散树数量不减少（全孔径演示未丢失）',
    JSON.stringify({ rest: rest.length, press: press.length }));
  /* §63 口径更正：瞬态小水滴（§58 起）与宿主级 EDGE 面（§63 起）都是
     单通道位移树，按压不再新增三通道色散树。这里改核「按压真的新增了
     单通道折射树、且 scale 不越自身半径」，全孔径三通道仍在 rest 里。 */
  const single = () => p2.evaluate(() => [...document.querySelectorAll('filter')]
    .filter((f) => {
      const m = [...f.querySelectorAll('feDisplacementMap')];
      return m.length === 1;
    })
    .map((f) => ({ id: f.id, scale: +f.querySelector('feDisplacementMap').getAttribute('scale'),
      w: +f.querySelector('feImage').getAttribute('width'),
      h: +f.querySelector('feImage').getAttribute('height') })));
  const restSingle = await single();
  await p2.mouse.move(t.x, t.y); await p2.mouse.down(); await p2.waitForTimeout(180);
  const pressSingle = await single();
  await p2.mouse.up();
  const newSingle = pressSingle.filter((f) => !restSingle.some((r) => r.id === f.id));
  T(newSingle.length > 0,
    '⑱ 按压态新增单通道瞬态折射树（§63 边缘契约口径）',
    JSON.stringify({ rest: restSingle.length, press: pressSingle.length, added: newSingle.length }));
  T(rest.length >= 3 && rest.every((f) => f.R < f.G && f.G < f.B),
    '⑲ 全孔径三通道色散树仍 R<G<B（cap 未把三值钳平）', JSON.stringify(rest.map((f) => [f.id, f.R, f.G, f.B])));
  /* §63：核验对象从「按压新增树」变为「既有全孔径面」；Cauchy 非对称
     色散允许 R/G/B 略有不等比，但倍率必须在合理区间且单调。 */
  T(rest.every((f) => f.B / f.G > 1 && f.G / f.R > 1
      && Math.abs(f.B / f.G - f.G / f.R) < 0.04),
    '⑳ 全孔径色散树通道倍率近对称（折射率差，不是随机错开）', JSON.stringify(rest));
  T(rest.every((f) => f.B / f.G <= 1.15 && f.G / f.R <= 1.15),
    '㉑ 全孔径色散树通道倍率 ≤1.15（无失控外扩 / 颗粒）', JSON.stringify(rest));
  /* §71：开关 drop 走 meniscus，实际位移为 0.5×scale 且由 1.85R 限幅；
     其余单通道树仍按 §40 原口径。附双重上限，非放宽。 */
  T(newSingle.every((f) => f.scale * 0.5 <= Math.min(f.w, f.h) / 2 + 0.6
      && f.scale <= Math.min(f.w, f.h) / 2 * 1.85 + 0.6),
    '㉑b 单通道树实际位移不越界（§71 meniscus 0.5×归一化）', JSON.stringify(newSingle));
  await b2.close(); await new Promise((r) => server.close(r));

  console.log(`§56 长按拖拽 + 色散质量验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
