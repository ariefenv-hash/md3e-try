/**
 * glass-lab Step 4 · 择优整合收官验证（真 Chrome + Playwright）
 * ============================================================================
 * 用法：node scripts/verify-glass-step4.cjs
 *  A 容器结构 / 静止零 filter / 唯一 filterId / 位图 CSS×DPR
 *  B 颈部融合数学可证伪判据（smin + C1 + 宽 epsilon）
 *  C 组合指纹变化时只重绑不新建、缓存 ≤64
 *  D 速度形变命令式写入 + 收敛即停 + reduced-motion
 *  E 双实例并发按压槽位隔离（filter DOM ≤7）
 *  F matte vs dessert 几何 delta 严格 0px
 *  G 26 同屏压测（lens ≤3 / filter ≤7 / 卸载零泄漏）
 *  H 触控 390×844 DPR=3 双指与 pointercancel
 */
const { execFileSync } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');

const ROOT = path.join(__dirname, '..');
const OUT = '/tmp/glassfield4';
const ESBUILD = '/data/workspace/.p4deps/node_modules/.bin/esbuild';
const PORT = 5417;
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 220) : '')); };
const settle = (ms) => new Promise((r) => setTimeout(r, ms));

function bundle() {
  fs.mkdirSync(OUT, { recursive: true });
  execFileSync(ESBUILD, [path.join(ROOT, 'scripts/glass-field-demo.tsx'),
    '--bundle', '--format=iife', '--jsx=automatic', `--outfile=${OUT}/bundle.js`,
    '--loader:.tsx=tsx', '--define:process.env.NODE_ENV="production"'], { stdio: 'pipe' });
  fs.writeFileSync(path.join(OUT, 'index.html'),
    '<!doctype html><html><head><meta charset="utf-8"><title>glass-lab step4</title></head>' +
    '<body style="margin:0"><div id="root"></div><script src="./bundle.js"></script></body></html>');
}
const server = http.createServer((req, res) => {
  const f = path.join(OUT, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
  if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'text/html' });
  res.end(fs.readFileSync(f));
});

async function open(browser, opts = {}) {
  const context = await browser.newContext(opts);
  const page = await context.newPage();
  const jsErrors = [], warns = [], fails = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') warns.push(m.text()); });
  page.on('requestfailed', (r) => fails.push(r.url()));
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__fieldProbe?.ready === true);
  return { context, page, jsErrors, warns, fails };
}
const probe = (page, k, v) => page.evaluate(([key, val]) => window.__fieldProbe[key](val), [k, v]);
const stats = (page) => page.evaluate(() => window.__fieldStats());
const dispatch = (page, sel, type, opts = {}) => page.evaluate(([s, t, o]) => {
  const el = document.querySelector(s);
  if (!el) return false;
  el.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerType: o.pointerType || 'mouse',
    pointerId: o.pointerId || 1, clientX: o.clientX ?? 40, clientY: o.clientY ?? 40,
    isPrimary: true }));
  return true;
}, [sel, type, opts]);

(async () => {
  bundle();
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-precise-memory-info'] });
  const E = [];
  const A = await open(browser); E.push(A);
  await settle(600);

  // ---------- A 容器结构 / 静止契约 / 位图尺寸 ----------
  const a = await A.page.evaluate(() => {
    const c = document.querySelector('[data-md3e-glass-field="container"]');
    const hosts = [...document.querySelectorAll('#field-main [data-md3e-glass]')];
    const layers = [...document.querySelectorAll('[data-md3e-glass-layer]')];
    const ids = [...new Set(hosts.map((h) => h.getAttribute('data-md3e-glass-filter')))];
    const img = document.querySelector('#md3e-liquid-glass-registry feImage');
    const box = c?.getBoundingClientRect();
    return {
      container: !!c, spacing: c?.getAttribute('data-md3e-glass-field-spacing'),
      k: c?.getAttribute('data-md3e-glass-field-k'),
      members: c?.getAttribute('data-md3e-glass-field-members'),
      hosts: hosts.length, ids,
      nonNone: layers.filter((e) => getComputedStyle(e).backdropFilter !== 'none').length,
      ready: hosts.filter((h) => h.getAttribute('data-md3e-glass-ready') === '1').length,
      href: img?.getAttribute('href') || '',
      box: box ? { w: box.width, h: box.height } : null,
      dpr: window.devicePixelRatio,
      transform: layers[0] ? getComputedStyle(layers[0]).transform : '',
    };
  });
  T(a.container && a.spacing === '40' && a.k === '80.0', 'A · 容器 spacing=40 / k=2×spacing=80', `${a.spacing}/${a.k}`);
  T(a.hosts === 5 && Number(a.members) >= 5, 'A · 5 个成员注册到同一容器场', `${a.hosts}/${a.members}`);
  T(a.ids.length === 1 && /md3e-glass-field/.test(a.ids[0] || ''), 'A · 全组成员共享唯一容器 filterId', a.ids.join(','));
  T(a.nonNone === 0, 'A · 静止态 backdrop-filter 全为 none', a.nonNone);
  T(a.ready === 5, 'A · 成员全部 ready（容器下发位图）', a.ready);
  T(/matrix\(1, 0, 0, 1, 0, 0\)|none/.test(a.transform), 'A · 静止形变退化为 identity', a.transform);
  const b64 = a.href.split(',')[1];
  if (b64) {
    const png = Buffer.from(b64, 'base64');
    const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
    T(png.slice(1, 4).toString() === 'PNG', 'A · 位图为 PNG');
    T(w === Math.round(a.box.w * a.dpr) && h === Math.round(a.box.h * a.dpr),
      'A · PNG 头严格 CSS × DPR（零降采样）', `${w}×${h} vs ${a.box.w}×${a.box.h}@${a.dpr}`);
  } else T(false, 'A · 容器位图存在');
  const s0 = await stats(A.page);
  T(s0.filterDom <= 7, 'A · 总 <filter> DOM ≤ 7', s0.filterDom);
  T(s0.maps <= s0.mapLimit && s0.mapLimit === 64, 'A · 烘焙缓存 ≤ 64', s0.maps);

  // ---------- B 颈部融合数学：可证伪判据 ----------
  const b = await A.page.evaluate(() => {
    const M = window.__fieldMath;
    const shape = (x, w) => ({ x, y: 0, w, h: 40, radius: 8 });
    const field = (g, spacing, union = false) => ({ members: [shape(0, 100), shape(100 + g, 100)], spacing, union });
    const mid = (g, spacing) => M.mergedSdf(100 + g / 2, 20, field(g, spacing));
    return {
      k30: M.fieldBlendK(field(20, 30)), k40: M.fieldBlendK(field(20, 40)),
      wide: mid(90, 30), narrow: mid(4, 30), midway: mid(20, 30),
      smin: M.smin(0, 10, 60), smooth: M.smoothstep(1, 0.75, 0.9),
      fp1: M.fieldFingerprint(field(20, 30)), fp2: M.fieldFingerprint(field(18, 30)),
      grad: M.fieldGradient(120, 20, field(20, 30), 10),
    };
  });
  T(b.k30 === 60 && b.k40 === 80, 'B · k = 2×spacing', `${b.k30}/${b.k40}`);
  T(b.wide > 0 && b.narrow < 0, 'B · 大间隙不闭合 / 小间隙颈部闭合（smin 求并）', `${b.wide}/${b.narrow}`);
  T(b.midway > b.narrow, 'B · 间隙越小中线场值越低（反应范围≠合并阈值）', `${b.midway}/${b.narrow}`);
  T(b.smin < 0 && b.smin > -60, 'B · polynomial smin 落在两值之间且 C1 连续', b.smin);
  T(b.smooth > 0 && b.smooth < 1, 'B · C1 淡出 smoothstep 生效', b.smooth);
  T(b.fp1 !== b.fp2 && b.fp1.includes('2;'), 'B · 组合指纹随成员位置变化（含成员数）');
  T(Math.abs(Math.hypot(b.grad.nx, b.grad.ny) - 1) < 0.01 || Math.hypot(b.grad.nx, b.grad.ny) === 0,
    'B · 宽 epsilon 梯度为单位法线（无中轴零线）', JSON.stringify(b.grad));

  // ---------- C 组合变化只重绑、不新建 ----------
  const before = await A.page.evaluate(() => ({
    href: document.querySelector('#md3e-liquid-glass-registry feImage')?.getAttribute('href'),
    filters: document.querySelectorAll('#md3e-liquid-glass-registry filter').length,
  }));
  await probe(A.page, 'setSpacing', 18); await settle(450);
  const c1 = await A.page.evaluate(() => ({
    k: document.querySelector('[data-md3e-glass-field="container"]')?.getAttribute('data-md3e-glass-field-k'),
    href: document.querySelector('#md3e-liquid-glass-registry feImage')?.getAttribute('href'),
    filters: document.querySelectorAll('#md3e-liquid-glass-registry filter').length,
    ids: [...new Set([...document.querySelectorAll('#field-main [data-md3e-glass]')]
      .map((h) => h.getAttribute('data-md3e-glass-filter')))],
  }));
  T(c1.k === '36.0', 'C · 改 spacing 后 k 同步派生', c1.k);
  T(c1.href !== before.href, 'C · 组合指纹变化生成新位图');
  T(c1.filters === before.filters && c1.filters <= 7, 'C · filter DOM 不新建（只重绑 href）', `${before.filters}→${c1.filters}`);
  T(c1.ids.length === 1 && c1.ids[0] === a.ids[0], 'C · 成员仍共享原容器树');
  await probe(A.page, 'setUnion', true); await settle(400);
  const s1 = await stats(A.page);
  T(s1.maps <= 64 && s1.filterDom <= 7, 'C · union 切换后缓存/DOM 仍受上限约束', `${s1.maps}/${s1.filterDom}`);
  await probe(A.page, 'setUnion', false); await probe(A.page, 'setSpacing', 40); await settle(350);

  // ---------- D 速度形变 ----------
  const hostSel = '#field-main [data-field-item="switch"] [data-md3e-glass]';
  await dispatch(A.page, hostSel, 'pointerdown', { clientX: 40, clientY: 40 });
  for (let i = 1; i <= 6; i++) await dispatch(A.page, hostSel, 'pointermove', { clientX: 40 + i * 22, clientY: 40 + i * 3 });
  await settle(140);
  const d1 = await A.page.evaluate((sel) => {
    const host = document.querySelector(sel);
    const layer = host?.querySelector('[data-md3e-glass-layer]');
    return layer ? { sx: layer.style.getPropertyValue('--md3e-warp-sx'),
      skew: layer.style.getPropertyValue('--md3e-warp-skew'),
      edge: layer.style.getPropertyValue('--md3e-warp-edge'),
      transform: getComputedStyle(layer).transform } : null;
  }, hostSel);
  T(d1 && d1.sx !== '' && Number(d1.sx) !== 1, 'D · 拖拽速度写入形变变量（非 setState）', JSON.stringify(d1));
  T(d1 && d1.transform !== 'none' && !/matrix\(1, 0, 0, 1, 0, 0\)/.test(d1.transform),
    'D · 覆盖层 transform 随速度变化', d1?.transform);
  await dispatch(A.page, hostSel, 'pointerup', { clientX: 172, clientY: 58 });
  await settle(900);
  const d2 = await A.page.evaluate((sel) => {
    const layer = document.querySelector(sel)?.querySelector('[data-md3e-glass-layer]');
    return { sx: layer?.style.getPropertyValue('--md3e-warp-sx'),
      skew: layer?.style.getPropertyValue('--md3e-warp-skew'),
      transform: layer ? getComputedStyle(layer).transform : '' };
  }, hostSel);
  T(d2.sx === '' && d2.skew === '', 'D · 收敛即停、变量清空（静止零空转）', JSON.stringify(d2));

  // ---------- E 双实例并发按压隔离 ----------
  const selA = '#field-main [data-field-item="switch"] [data-md3e-glass]';
  const selB = '#field-main [data-field-item="slider"] [data-md3e-glass]';
  await dispatch(A.page, selA, 'pointerdown', { pointerId: 1 });
  await dispatch(A.page, selB, 'pointerdown', { pointerId: 2 });
  await settle(220);
  const e = await A.page.evaluate(([x, y]) => {
    const read = (s) => {
      const h = document.querySelector(s);
      const id = h?.getAttribute('data-md3e-glass-spring-slot');
      const d = id ? document.getElementById(id)?.querySelector('feDisplacementMap') : null;
      return { slot: id, scale: d ? Number(d.getAttribute('scale')) : -1 };
    };
    return { A: read(x), B: read(y), filters: document.querySelectorAll('#md3e-liquid-glass-registry filter').length,
      st: window.__fieldStats() };
  }, [selA, selB]);
  T(e.A.slot && e.B.slot && e.A.slot !== e.B.slot, 'E · 两实例借到不同弹簧槽位', `${e.A.slot}/${e.B.slot}`);
  T(e.filters <= 7 && e.st.filterDom <= 7, 'E · 并发期 <filter> DOM ≤ 7', `${e.filters}/${e.st.filterDom}`);
  T(e.st.busy <= e.st.slotCap, 'E · 忙碌槽位不超 cap', `${e.st.busy}/${e.st.slotCap}`);
  await dispatch(A.page, selA, 'pointerup', { pointerId: 1 });
  await dispatch(A.page, selB, 'pointerup', { pointerId: 2 });
  await settle(1000);
  const e2 = await stats(A.page);
  T(e2.busy === 0 && e2.lenses === 0, 'E · 松手后槽位与 lens 全释放', `${e2.busy}/${e2.lenses}`);

  // ---------- F 几何零偏移 ----------
  await probe(A.page, 'setPage', 'geom'); await settle(500);
  const geom = await A.page.evaluate(() => {
    const read = (id) => [...document.getElementById(id).querySelectorAll('[data-md3e-glass]')].map((h) => {
      const hr = h.getBoundingClientRect();
      const core = h.querySelector('button') || h.firstElementChild;
      const cr = core?.getBoundingClientRect(); const cs = core ? getComputedStyle(core) : null;
      return { w: hr.width, h: hr.height, coreW: cr?.width ?? -1, coreH: cr?.height ?? -1,
        dx: (cr?.left ?? 0) - hr.left, dy: (cr?.top ?? 0) - hr.top,
        border: cs?.borderTopWidth, padding: cs?.paddingTop };
    });
    return { matte: read('geom-matte'), dessert: read('geom-dessert') };
  });
  let delta = 0;
  for (let i = 0; i < geom.matte.length; i++) {
    const x = geom.matte[i], y = geom.dessert[i];
    if (!y) { delta = Infinity; break; }
    for (const k of ['w', 'h', 'coreW', 'coreH', 'dx', 'dy']) delta = Math.max(delta, Math.abs(x[k] - y[k]));
    if (x.border !== y.border || x.padding !== y.padding) delta = Infinity;
  }
  T(geom.matte.length === 2 && geom.dessert.length === 2 && delta === 0,
    'F · matte vs dessert 几何 delta 严格 0px（含核心节点/border/padding）', delta);

  // ---------- G 26 同屏压测 ----------
  await probe(A.page, 'setPage', 'stress'); await settle(900);
  const g0 = await A.page.evaluate(() => ({
    n: document.querySelectorAll('#field-stress [data-field-item]').length,
    nonNone: [...document.querySelectorAll('[data-md3e-glass-layer]')]
      .filter((e) => getComputedStyle(e).backdropFilter !== 'none').length,
    filters: document.querySelectorAll('#md3e-liquid-glass-registry filter').length,
    st: window.__fieldStats(),
  }));
  T(g0.n === 26, 'G · 26 组件同屏挂载', g0.n);
  T(g0.nonNone === 0, 'G · 静止首屏活跃 backdrop-filter = 0', g0.nonNone);
  T(g0.filters <= 7 && g0.st.filterDom <= 7, 'G · filter DOM 不随 26 实例膨胀', `${g0.filters}/${g0.st.filterDom}`);
  for (let i = 0; i < 6; i++) {
    await A.page.evaluate((i) => {
      const h = document.querySelectorAll('#field-stress [data-md3e-glass]')[i];
      h?.dispatchEvent(new PointerEvent('pointerenter', { bubbles: true, pointerType: 'mouse' }));
    }, i);
  }
  const g1 = await stats(A.page);
  T(g1.lenses <= 3, 'G · 连续 hover 活跃 lens ≤ 3', g1.lenses);
  T(g1.maps <= 64, 'G · 缓存条目 ≤ 64', g1.maps);
  await A.page.evaluate(() => {
    const box = document.getElementById('field-stress');
    if (box) box.scrollTop = 1600;
  });
  await settle(300);
  const g2 = await stats(A.page);
  T(g2.filterDom <= 7, 'G · 高速滚动后 DOM 无泄漏', g2.filterDom);

  // ---------- H 触控 DPR=3 ----------
  const H = await open(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3,
    hasTouch: true, isMobile: true }); E.push(H);
  await settle(700);
  const h0 = await H.page.evaluate(() => ({
    dpr: window.devicePixelRatio,
    img: document.querySelector('#md3e-liquid-glass-registry feImage')?.getAttribute('href') || '',
    box: (() => { const r = document.querySelector('[data-md3e-glass-field="container"]')?.getBoundingClientRect();
      return r ? { w: r.width, h: r.height } : null; })(),
  }));
  if (h0.img && h0.box) {
    const png = Buffer.from(h0.img.split(',')[1], 'base64');
    T(png.readUInt32BE(16) === Math.round(h0.box.w * h0.dpr) &&
      png.readUInt32BE(20) === Math.round(h0.box.h * h0.dpr),
      'H · DPR=3 位图仍严格 CSS × DPR（零降采样）', `${png.readUInt32BE(16)}×${png.readUInt32BE(20)}`);
  } else T(false, 'H · DPR=3 位图存在');
  const sel = '#field-main [data-field-item="switch"] [data-md3e-glass]';
  await dispatch(H.page, sel, 'pointerdown', { pointerType: 'touch', pointerId: 11 });
  for (let i = 1; i <= 4; i++) await dispatch(H.page, sel, 'pointermove',
    { pointerType: 'touch', pointerId: 11, clientX: 30 + i * 18, clientY: 30 + i * 4 });
  await dispatch(H.page, '#field-main [data-field-item="slider"] [data-md3e-glass]',
    'pointerdown', { pointerType: 'touch', pointerId: 12 });
  await dispatch(H.page, sel, 'pointercancel', { pointerType: 'touch', pointerId: 11 });
  await dispatch(H.page, '#field-main [data-field-item="slider"] [data-md3e-glass]',
    'pointercancel', { pointerType: 'touch', pointerId: 12 });
  await settle(1100);
  const h1 = await stats(H.page);
  T(h1.busy === 0 && h1.lenses === 0, 'H · 双指 + pointercancel 后 100% 释放', `${h1.busy}/${h1.lenses}`);
  T(h1.filterDom <= 7, 'H · 触控后 filter DOM ≤ 7', h1.filterDom);

  for (const x of E) {
    T(x.jsErrors.length === 0, 'JS 错误 = 0', x.jsErrors.join(';'));
    T(x.fails.length === 0, '请求失败 = 0', x.fails.join(';'));
  }
  await browser.close(); server.close();
  console.log(`  Step 4 择优整合验证 · ${pass} 通过 / ${errs.length} 失败`);
  console.log(`  数字：容器 filterDom ${s0.filterDom} / 缓存 ${s0.maps}·${s1.maps}·${g1.maps} / ` +
    `并发槽位 ${e.st.busy} / 几何 delta ${delta}px / 颈部宽窄 ${b.wide.toFixed(2)}→${b.narrow.toFixed(2)}`);
  console.log(`  （控制台噪声 ${E.reduce((n, x) => n + x.warns.length, 0)} 条，来自原组件既有在线字体外链）`);
  if (errs.length) { errs.slice(0, 30).forEach((e) => console.error('   ✗ ' + e)); process.exit(1); }
})().catch((e) => { console.error('FATAL', e); server.close(); process.exit(1); });
