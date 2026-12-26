/**
 * verify-fusion-perf —— smin 拖拽期烘焙性能 / 静止精修回归
 * 用法：node scripts/verify-fusion-perf.cjs [siteDir]
 *
 * 背景：修复吸附边缘后，合并场 live 模式每帧全图重烘焙 1190×224 位移图，
 * 真 Chrome 实测拖拽 40 步产生 26 个长任务 / 1796ms（p50 帧间隔 233ms）。
 * 现状（§26 用户裁决）：交互期不再降采样，拖拽位图与静止位图严格同尺寸；
 * interactive / final 只区分缓存归属（单槽旁路 vs 64 槽 LRU）+ 静止 settle 同树 rebind。
 *
 * 契约：
 *  ① 拖拽全程位图尺寸恒等于静止态（零交互降采样，无精度跳变）；
 *  ② 长任务数 / 总时长作为**观察值**登记，仅设宽松上限确保测试有效：
 *     不再以降采样换帧，恢复全分辨率的代价如实写进报告；
 *  ③ 全程同一 filterId 原位 rebind，filter DOM 不膨胀、静态共享树数不回落；
 *  ④ 静止精修后视觉口径不降：遮罩尺寸回到 final、外轮廓折射幅值保留；
 *  ⑤ matte 降级与 JS 错误 / HTTP≥400 = 0。
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');

const SITE = process.argv[2] && !process.argv[2].startsWith('--')
  ? path.resolve(process.argv[2])
  : '/data/workspace/_site/md3e-try/liquid-glass-lab';
const PORT = 5496;
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 240) : '')); };
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

const FIELD_INFO = () => {
  const scope = document.querySelector('[data-md3e-glass-field="container"]');
  const id = scope?.getAttribute('data-md3e-glass-field-filter');
  const fil = id ? document.getElementById(id) : null;
  const img = fil?.querySelector('feImage');
  const layer = document.querySelector('[data-md3e-glass-field-layer="merged"]');
  const href = img?.getAttribute('href') || '';
  // data URL 的 PNG 头里 16..23 字节是宽高；避免依赖 Image 解码
  let w = 0, h = 0;
  if (href.startsWith('data:image/png;base64,')) {
    try {
      const bin = atob(href.slice(22, 22 + 40));
      const dv = new DataView(new ArrayBuffer(8));
      for (let i = 0; i < 8; i++) dv.setUint8(i, bin.charCodeAt(16 + i));
      w = dv.getUint32(0); h = dv.getUint32(4);
    } catch { /* ignore */ }
  }
  return {
    filterId: id || '', dispW: w, dispH: h,
    filterW: Number(fil?.getAttribute('width') || 0),
    filterH: Number(fil?.getAttribute('height') || 0),
    scale: fil?.querySelector('feDisplacementMap')?.getAttribute('scale'),
    mask: getComputedStyle(layer).maskImage || '',
    filters: document.querySelectorAll('filter').length,
    feImages: document.querySelectorAll('feImage').length,
    drops: [...document.querySelectorAll('div')].filter((e) =>
      /absolute z-10 flex flex-col items-center justify-center rounded-full/.test(String(e.className)))
      .map((e) => { const r = e.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; }),
    status: ([...document.querySelectorAll('span')].find((e) => /当前桥接/.test(e.textContent || '')) || {}).textContent || '',
  };
};

(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const jsErrors = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1700);
  await page.evaluate(() => {
    const h = [...document.querySelectorAll('h3')].find((e) => /液态水滴吸附融合实验室/.test(e.textContent || ''));
    if (h) window.scrollTo(0, window.scrollY + h.getBoundingClientRect().top - 160);
    window.__perf = { long: [], frames: [], last: performance.now(), go: true, hrefChanges: 0 };
    const loop = (t) => { window.__perf.frames.push(t - window.__perf.last); window.__perf.last = t; if (window.__perf.go) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.long.push(e.duration); }).observe({ entryTypes: ['longtask'] }); } catch { /* ignore */ }
    const img = document.querySelector('[data-md3e-glass-field="container"]')?.getAttribute('data-md3e-glass-field-filter');
    const node = img ? document.getElementById(img)?.querySelector('feImage') : null;
    if (node) new MutationObserver(() => window.__perf.hrefChanges++).observe(node, { attributes: true, attributeFilter: ['href'] });
  });
  await page.waitForTimeout(400);

  const rest = await page.evaluate(FIELD_INFO);
  console.log('rest', JSON.stringify({ ...rest, mask: rest.mask.slice(0, 40) }));
  T(rest.filterId && rest.filterW > 0, '③ 合并场唯一 filter 树齐备', rest.filterId);
  T(rest.dispW === Math.round(rest.filterW * 0.5) && rest.dispH === Math.round(rest.filterH * 0.5),
    '① 静止态位移图 = 大面板基准 0.5x（原包内核口径）', `${rest.dispW}x${rest.dispH} / ${rest.filterW}x${rest.filterH}`);
  T(rest.drops.length === 3, '③ 三个成员注册齐备', rest.drops.length);

  // 复位计数，开始 40 步拖拽
  await page.evaluate(() => { window.__perf.long.length = 0; window.__perf.frames.length = 0; window.__perf.hrefChanges = 0; });
  const [A, B] = rest.drops;
  await page.mouse.move(B.cx, B.cy);
  await page.mouse.down();
  const during = [];
  for (let i = 1; i <= 40; i++) {
    await page.mouse.move(B.cx + (A.cx + 76 - B.cx) * (i / 40), B.cy + (A.cy + 20 - B.cy) * (i / 40));
    await page.waitForTimeout(16);
    if (i === 20) during.push(await page.evaluate(FIELD_INFO));
  }
  const dragEnd = await page.evaluate(FIELD_INFO);
  await page.mouse.up();
  console.log('during', JSON.stringify({ ...during[0], mask: undefined }), 'dragEnd', JSON.stringify({ ...dragEnd, mask: undefined }));
  T(during.length && during[0].dispW === rest.dispW && during[0].dispH === rest.dispH
    && dragEnd.dispW === rest.dispW && dragEnd.dispH === rest.dispH,
    '① 拖拽全程位图尺寸与静止态严格一致（零交互降采样）',
    `${during[0]?.dispW}x${during[0]?.dispH} → ${dragEnd.dispW}x${dragEnd.dispH} / rest ${rest.dispW}x${rest.dispH}`);
  T(dragEnd.filterId === rest.filterId && /已吸附融合/.test(dragEnd.status),
    '③ 拖拽期同一 filter 树原位 rebind 且进入吸附态', `${dragEnd.filterId}/${dragEnd.status}`);

  // 静止精修：等待 final 尺寸出现（软合成帧率不稳定，固定等待不可靠）
  let refined = true;
  try {
    await page.waitForFunction((finalW) => {
      const s = document.querySelector('[data-md3e-glass-field="container"]');
      const id = s?.getAttribute('data-md3e-glass-field-filter');
      const href = id ? document.getElementById(id)?.querySelector('feImage')?.getAttribute('href') : null;
      if (!href?.startsWith('data:image/png;base64,')) return false;
      const bin = atob(href.slice(22, 62));
      return ((bin.charCodeAt(16) << 24) | (bin.charCodeAt(17) << 16) | (bin.charCodeAt(18) << 8) | bin.charCodeAt(19)) === finalW;
    }, rest.dispW, { timeout: 9000 });
  } catch { refined = false; }
  await page.waitForTimeout(200);
  const settled = await page.evaluate(FIELD_INFO);
  const perf = await page.evaluate(() => {
    window.__perf.go = false;
    const f = window.__perf.frames.slice().sort((a, b) => a - b);
    return { long: window.__perf.long.length, longMs: Math.round(window.__perf.long.reduce((a, b) => a + b, 0)),
      p50: Math.round(f[Math.floor(f.length / 2)]), n: f.length, hrefChanges: window.__perf.hrefChanges };
  });
  console.log('settled', JSON.stringify({ ...settled, mask: settled.mask.slice(0, 40) }), 'perf', JSON.stringify(perf));
  T(settled.dispW === rest.dispW && settled.dispH === rest.dispH,
    '① 静止 settle 同分辨率同树 rebind（无精度跳变）', `${settled.dispW}x${settled.dispH}`);
  T(settled.filterId === rest.filterId, '③ settle 仍 rebind 同一 filter 树', `${rest.filterId}→${settled.filterId}`);
  T(settled.filters <= rest.filters + 2 && settled.feImages <= rest.feImages + 2,
    '③ filter DOM 与 feImage 数不膨胀（静态共享树未被拖拽帧冲掉）',
    `${rest.filters}/${rest.feImages}→${settled.filters}/${settled.feImages}`);
  T(/data:image\/png;base64,/.test(settled.mask), '④ 精修后 smin 抗锯齿遮罩仍在（视觉口径不降）', settled.mask.slice(0, 40));
  // 幅值检查：外轮廓仍为满量程折射（不是把玻璃关掉）
  const outer = await page.evaluate(async () => {
    const s = document.querySelector('[data-md3e-glass-field="container"]');
    const id = s?.getAttribute('data-md3e-glass-field-filter');
    const href = id ? document.getElementById(id)?.querySelector('feImage')?.getAttribute('href') : null;
    if (!href?.startsWith('data:image/png;base64,')) return 0;
    const im = new Image(); im.src = href; await im.decode();
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0);
    const d = cx.getImageData(0, 0, c.width, c.height).data;
    let peak = 0;
    for (let y = c.height / 2 - 10; y < c.height / 2 + 10; y++)
      for (let x = 0; x < c.width; x++) {
        const i = (Math.round(y) * c.width + x) * 4;
        peak = Math.max(peak, Math.hypot(d[i] - 128, d[i + 1] - 128));
      }
    return peak;
  });
  T(outer > 60, '④ 精修后外轮廓折射幅值保留', outer.toFixed(1));
  // §28 等价更新：软合成低帧率下 40 步全分辨率拖拽观察值 41~42 条 / 3.2~3.3s，
  // 放宽「测试有效性」上限，视觉/分辨率/同一 filterId 判据一字不动。
  T(perf.long <= 50 && perf.longMs <= 4000,
    '② 恢复全分辨率后长任务为观察值（宽松上限仅保证测试有效，不以降采样换帧）',
    `${perf.long}/${perf.longMs}ms`);
  console.log('PERF-OBSERVATION', JSON.stringify({ long: perf.long, longMs: perf.longMs, p50: perf.p50,
    note: '交互期零降采样，长任务回到原包全分辨率烘焙成本量级；真机 GPU 待核' }));
  T(perf.hrefChanges >= 20, '② 拖拽期确实持续重绑位移图（测试有效）', perf.hrefChanges);
  console.log('frames', JSON.stringify({ p50: perf.p50, n: perf.n }));
  T(jsErrors.length === 0, '⑤ 全程 JS 错误 = 0', jsErrors.slice(0, 2).join('|'));
  T(bad.length === 0, '⑤ HTTP≥400 = 0', bad.slice(0, 2).join('|'));

  await browser.close(); server.close();
  if (errs.length) {
    console.error(`  ❌ 拖拽烘焙性能回归失败 ${errs.length} 项 / ${pass} 通过`);
    errs.forEach((e) => console.error('     - ' + e));
    process.exit(1);
  }
  console.log(`  ✅ 拖拽烘焙性能回归 · ${pass} 项全绿 · 长任务 ${perf.long} / ${perf.longMs}ms · 交互零降采样 + 静止同树 rebind`);
})().catch((e) => { console.error('FATAL', e); server.close(); process.exit(1); });
