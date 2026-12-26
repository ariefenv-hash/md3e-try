/**
 * verify-field-fusion —— smin 吸附融合「边缘消失 / 视觉一致」回归
 * 用法：node scripts/verify-field-fusion.cjs [siteDir]
 *
 * 用户裁决：吸附效果就是让边缘消失、融为一体，模糊等视觉一致；仍保留边缘不雅观。
 * 契约：
 *  ① 成员节点只是「形状注册 + 命中区」：玻璃态零底色 / 零边框 / 零投影 / 零 press-glow；
 *  ② 唯一光学层是容器合并层：blur + saturate + url(#field) + smin 抗锯齿轮廓遮罩；
 *  ③ 拖到「已吸附融合」后：遮罩中线 A/B 连成一段（无间隙）、成员仍零边缘；
 *  ④ 融合过渡带的位移强度淡出（内边缘消失），外轮廓折射仍保留；
 *  ⑤ matte 降级：合并层不渲染、成员恢复不透明底色/边框/投影；
 *  ⑥ 全程 JS 错误 0 / HTTP≥400 = 0 / filter DOM 不膨胀 / 同一 filter 树原位重绑。
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');

const SITE = process.argv[2] && !process.argv[2].startsWith('--')
  ? path.resolve(process.argv[2])
  : '/data/workspace/_site/md3e-try/liquid-glass-lab';
const PORT = 5488;
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 260) : '')); };
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

/** 在页面内把 data:image/png 位图读成像素矩阵（同源 canvas，不受污染） */
const READ_PNG = async (page, url) => page.evaluate(async (href) => {
  if (!href || !href.startsWith('data:image/png;base64,')) return null;
  const img = new Image();
  img.src = href;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  return { w: c.width, h: c.height, data: Array.from(d) };
}, url);

const SNAP = () => {
  const scope = document.querySelector('[data-md3e-glass-field="container"]');
  const layer = document.querySelector('[data-md3e-glass-field-layer="merged"]');
  const id = scope?.getAttribute('data-md3e-glass-field-filter');
  const fil = id ? document.getElementById(id) : null;
  const img = fil?.querySelector('feImage');
  const cs = (e) => e ? getComputedStyle(e) : null;
  const drops = [...document.querySelectorAll('div')].filter((e) =>
    /absolute z-10 flex flex-col items-center justify-center rounded-full/.test(String(e.className)));
  return {
    filterId: id || '',
    filterW: fil?.getAttribute('width'), filterH: fil?.getAttribute('height'),
    dispHref: img?.getAttribute('href') || '',
    layerBf: cs(layer)?.backdropFilter || '',
    layerBg: cs(layer)?.backgroundColor || '',
    layerMask: cs(layer)?.maskImage || cs(layer)?.webkitMaskImage || '',
    layerZ: cs(layer)?.zIndex || '',
    scopeBox: (() => { const r = scope?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; })(),
    drops: drops.map((e) => {
      const c = cs(e); const r = e.getBoundingClientRect();
      return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, w: r.width, h: r.height,
        label: e.querySelector('span')?.textContent || '',
        bg: c.backgroundColor, borderWidth: c.borderTopWidth, borderColor: c.borderTopColor,
        shadow: c.boxShadow, bf: c.backdropFilter, glow: e.getAttribute('data-md3e-press-glow'),
        pressed: e.getAttribute('data-md3e-pressed') };
    }),
    status: (() => { const s = [...document.querySelectorAll('span')]
      .find((e) => /当前桥接/.test(e.textContent || '')); return s?.textContent || ''; })(),
    filters: document.querySelectorAll('filter').length,
    filterIds: [...document.querySelectorAll('filter')].map((f) => f.id),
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
  });
  await page.waitForTimeout(500);

  const rest = await page.evaluate(SNAP);
  console.log('rest', JSON.stringify({ ...rest, dispHref: rest.dispHref.slice(0, 32), filterIds: undefined }));
  T(rest.drops.length === 3, '① 三个可拖拽成员注册齐备', rest.drops.length);
  const flat = (s) => s.drops.every((d) => /rgba\(0, 0, 0, 0\)|transparent/.test(d.bg) &&
    parseFloat(d.borderWidth) === 0 && d.shadow === 'none' && d.bf === 'none' && d.glow === null);
  T(flat(rest), '① 玻璃态成员零底色 / 零边框 / 零投影 / 零 press-glow（只是形状与命中区）',
    JSON.stringify(rest.drops.map((d) => [d.bg, d.borderWidth, d.shadow, d.glow])));
  T(/blur\(/.test(rest.layerBf) && /saturate\(/.test(rest.layerBf) && /url\(["']?#md3e-glass-field-/.test(rest.layerBf),
    '② 唯一光学层：模糊 + 饱和 + 合并场 url(#)', rest.layerBf);
  T(/data:image\/png;base64,/.test(rest.layerMask) && rest.layerZ === '0',
    '② 合并层用 smin 抗锯齿轮廓遮罩、位于成员之下', `${rest.layerMask.slice(0, 40)}/${rest.layerZ}`);
  T(rest.filterId && rest.dispHref.startsWith('data:image/png;base64,'),
    '② 同一棵 filter 树 + feImage 位移图', `${rest.filterId}/${rest.dispHref.slice(0, 24)}`);

  // ---------- 拖到吸附融合态 ----------
  const [A, B] = rest.drops;
  await page.mouse.move(B.cx, B.cy);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(B.cx + (A.cx + 76 - B.cx) * i / 12, B.cy + (A.cy + 20 - B.cy) * i / 12, { steps: 2 });
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(500);
  const during = await page.evaluate(SNAP);
  console.log('during', JSON.stringify({ ...during, dispHref: during.dispHref.slice(0, 32), filterIds: undefined }));
  T(flat(during), '③ 拖拽接触期成员仍零边缘、不叠指尖白光',
    JSON.stringify(during.drops.map((d) => [d.glow, d.pressed])));
  await page.mouse.up();
  // 等待拖拽交互期的降质位图被 settle 精修回 final 尺寸，再取视觉口径
  try {
    await page.waitForFunction(() => {
      const s = document.querySelector('[data-md3e-glass-field="container"]');
      const id = s?.getAttribute('data-md3e-glass-field-filter');
      const fil = id ? document.getElementById(id) : null;
      const href = fil?.querySelector('feImage')?.getAttribute('href');
      if (!href?.startsWith('data:image/png;base64,')) return false;
      const bin = atob(href.slice(22, 62));
      const w = (bin.charCodeAt(16) << 24) | (bin.charCodeAt(17) << 16) | (bin.charCodeAt(18) << 8) | bin.charCodeAt(19);
      return w === Math.round(Number(fil.getAttribute('width')) * 0.5);
    }, null, { timeout: 20000 });
  } catch { /* 由后续尺寸断言兜底 */ }
  await page.waitForTimeout(250);
  const attached = await page.evaluate(SNAP);
  console.log('attached', JSON.stringify({ ...attached, dispHref: attached.dispHref.slice(0, 32), filterIds: undefined }));
  T(/已吸附融合/.test(attached.status), '③ 成功进入「已吸附融合」态', attached.status);
  T(flat(attached), '③ 吸附态成员零边缘（边缘应直接消失）',
    JSON.stringify(attached.drops.map((d) => [d.bg, d.borderWidth, d.shadow])));
  T(attached.filterId === rest.filterId && attached.layerBf === rest.layerBf,
    '⑥ 拖拽期原位重绑同一 filter 树（视觉口径不换挡）', `${rest.filterId}→${attached.filterId}`);
  T(attached.filters <= rest.filters + 4, '⑥ filter DOM 不膨胀', `${rest.filters}→${attached.filters}`);

  // ---------- 位图审核：遮罩连续 + 融合带位移淡出 ----------
  const maskHref = (attached.layerMask.match(/url\(["']?(data:image\/png;base64,[^"')]+)/) || [])[1];
  const mask = await READ_PNG(page, maskHref);
  const disp = await READ_PNG(page, attached.dispHref);
  T(mask && disp && mask.w === disp.w && mask.h === disp.h,
    '④ 遮罩与位移图同 pass 同尺寸', `${mask?.w}x${mask?.h}/${disp?.w}x${disp?.h}`);
  if (mask && disp) {
    const scale = mask.w / (attached.scopeBox?.w || mask.w);
    const px = (v) => Math.round((v - attached.scopeBox.x) * scale);
    const py = (v) => Math.round((v - attached.scopeBox.y) * scale);
    const [a, b] = attached.drops;
    const midY = Math.max(0, Math.min(mask.h - 1, py((a.cy + b.cy) / 2)));
    // 遮罩中线：A/B 之间不应再有 alpha 间隙
    const runs = []; let start = -1;
    for (let x = 0; x < mask.w; x++) {
      const al = mask.data[(midY * mask.w + x) * 4 + 3];
      if (al > 128 && start < 0) start = x;
      if (start >= 0 && (al <= 128 || x === mask.w - 1)) { runs.push([start, x]); start = -1; }
    }
    const ax = px(a.cx), bx = px(b.cx);
    const mergedRun = runs.find(([s, e]) => s < ax && e > bx);
    console.log('maskRuns', midY, JSON.stringify(runs), 'ax/bx', ax, bx);
    T(Boolean(mergedRun), '④ 吸附后遮罩中线 A/B 连成一段（颈部无间隙、边缘消失）', JSON.stringify(runs));
    // 位移图：融合过渡带中线 mag 应淡出；外轮廓仍保留折射
    const mag = (x, y) => {
      const i = (Math.max(0, Math.min(disp.h - 1, y)) * disp.w + Math.max(0, Math.min(disp.w - 1, x))) * 4;
      return Math.hypot(disp.data[i] - 128, disp.data[i + 1] - 128);
    };
    let innerPeak = 0, outerPeak = 0;
    for (let x = ax + 2; x < bx - 2; x++) for (let y = midY - 6; y <= midY + 6; y++) innerPeak = Math.max(innerPeak, mag(x, y));
    const leftEdge = ax - Math.round((a.w / 2) * scale) + 2;
    for (let x = leftEdge - 3; x <= leftEdge + 3; x++) for (let y = midY - 6; y <= midY + 6; y++) outerPeak = Math.max(outerPeak, mag(x, y));
    console.log('mag', JSON.stringify({ innerPeak, outerPeak, midY, ax, bx, leftEdge }));
    T(innerPeak < 4, '④ 融合过渡带位移淡出（内边缘消失，不再有残留边）', innerPeak.toFixed(2));
    T(outerPeak > 20, '④ 合并轮廓外边界折射仍保留（不是把玻璃整个关掉）', outerPeak.toFixed(2));
  }

  await page.screenshot({ path: '/data/workspace/fusion-attached-verified.png',
    clip: { x: Math.min(...attached.drops.map((d) => d.cx - d.w / 2)) - 80,
      y: Math.min(...attached.drops.map((d) => d.cy - d.h / 2)) - 80,
      width: Math.max(...attached.drops.map((d) => d.cx + d.w / 2)) - Math.min(...attached.drops.map((d) => d.cx - d.w / 2)) + 160,
      height: Math.max(...attached.drops.map((d) => d.cy + d.h / 2)) - Math.min(...attached.drops.map((d) => d.cy - d.h / 2)) + 160 } });

  // ---------- matte 降级 ----------
  const matte = await page.evaluate(async () => {
    const g = document.querySelector('[aria-label="材质模式切换"]');
    const radio = [...(g?.querySelectorAll('[role="radio"]') || [])]
      .find((r) => /Matte/i.test(r.textContent || r.getAttribute('aria-label') || ''));
    if (radio) radio.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 700));
    return { clicked: Boolean(radio), layer: !!document.querySelector('[data-md3e-glass-field-layer="merged"]') };
  });
  await page.waitForTimeout(300);
  const ms = await page.evaluate(SNAP);
  console.log('matte', JSON.stringify({ ...matte, drops: ms.drops.map((d) => [d.bg, d.borderWidth, d.shadow]) }));
  T(matte.clicked && !matte.layer, '⑤ matte 下合并光学层不渲染', JSON.stringify(matte));
  T(ms.drops.length === 3 && ms.drops.every((d) => !/rgba\(0, 0, 0, 0\)/.test(d.bg) && parseFloat(d.borderWidth) > 0),
    '⑤ matte 下成员恢复不透明底色与边框（AOSP 原貌）', JSON.stringify(ms.drops.map((d) => [d.bg, d.borderWidth])));

  T(jsErrors.length === 0, '⑥ 全程 JS 错误 = 0', jsErrors.slice(0, 2).join('|'));
  T(bad.length === 0, '⑥ HTTP≥400 = 0', bad.slice(0, 2).join('|'));
  await browser.close(); server.close();
  if (errs.length) {
    console.error(`  ❌ 吸附融合边缘回归失败 ${errs.length} 项 / ${pass} 通过`);
    errs.forEach((e) => console.error('     - ' + e));
    process.exit(1);
  }
  console.log(`  ✅ 吸附融合边缘回归 · ${pass} 项全绿 · 边缘消失 / 遮罩连续 / 模糊一致 / 外折射保留`);
})().catch((e) => { console.error('FATAL', e); server.close(); process.exit(1); });
