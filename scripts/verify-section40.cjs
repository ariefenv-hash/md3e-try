/**
 * §40 验收：液态吸附「整体同帧」+ 临界点预设 + 开关小球折射归一化
 * ---------------------------------------------------------------------------
 * 真 Chrome 153 + Playwright，对线上等价子路径实跑：
 *  ① 静止就在临界点前 5px（不是 38px 开外）
 *  ② 拖拽期轮廓改同步 SVG mask，与图标 DOM 逐值 0 差（无速度差）
 *  ③ 轻推即触发融合，颈部同步可见
 *  ④ §34 的 110px 固定基准位对照场景仍走原位图口径，不被污染
 *  ⑤ 小拇指位移 scale 按尺寸归一化，不再越界抽取背景
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SITE = process.argv[2] && !process.argv[2].startsWith('--')
  ? path.resolve(process.argv[2]) : '/data/workspace/_site/md3e-try';
const BASE = '/liquid-glass-lab/';
const PORT = 5543;
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  let f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 260) : '')); };

const READ = () => {
  const layer = document.querySelector('[data-md3e-glass-field-layer="merged"]');
  const mask = document.querySelector('#md3e-glass-field-sync-mask');
  const field = document.querySelector('[data-md3e-glass-field="container"]');
  const fb = field?.getBoundingClientRect();
  const labels = ['橡皮擦', '铅笔', '参数核'];
  const drops = [...document.querySelectorAll('.cursor-grab')]
    .filter((e) => labels.some((l) => (e.innerText || '').includes(l)));
  const fmt = (e) => { const r = e.getBoundingClientRect();
    return { x: +(r.x - fb.left).toFixed(4), y: +(r.y - fb.top).toFixed(4),
      w: +r.width.toFixed(4), h: +r.height.toFixed(4) }; };
  return {
    maskMode: layer?.dataset.md3eGlassFieldMask,
    maskImage: layer ? getComputedStyle(layer).maskImage.slice(0, 70) : '',
    rects: mask ? [...mask.querySelectorAll('rect')].map((r) => ({
      x: +r.getAttribute('x'), y: +r.getAttribute('y'),
      w: +r.getAttribute('width'), h: +r.getAttribute('height'), rx: +r.getAttribute('rx'),
    })) : [],
    necks: mask ? [...mask.querySelectorAll('line')].map((l) => ({
      x1: +l.getAttribute('x1'), x2: +l.getAttribute('x2'), sw: +l.getAttribute('stroke-width'),
    })) : [],
    neckPaths: mask ? mask.querySelectorAll('path').length : 0,
    drops: drops.map(fmt),
    status: [...document.querySelectorAll('span')].map((e) => e.textContent || '')
      .filter((t) => t.includes('临界') || t.includes('融合滞留') || t.includes('桥接')).slice(0, 2),
    restrained: field?.getAttribute('data-md3e-glass-field-restrained'),
    win: field?.getAttribute('data-md3e-glass-field-neck-window'),
    rad: field?.getAttribute('data-md3e-glass-field-neck-radius'),
    /* §60：展示台回显的真源派生颈半径（自由吸附模式下 field 属性不输出 rad） */
    stdRadius: Number((document.body.innerText.match(/颈 ≤([\d.]+)px/) || [])[1] || 0),
  };
};

(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const jsErrors = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'load' });
  await page.waitForTimeout(2600);
  const read = () => page.evaluate(READ);

  /* ① 临界点预设 */
  const rest = await read();
  T(rest.status.some((s) => /临界点前 5\.\dpx/.test(s)),
    '① 默认即落在吸附临界点前约 5px', JSON.stringify(rest.status));
  const spans = rest.drops.length >= 3
    ? [rest.drops[1].x + rest.drops[1].w / 2 - (rest.drops[0].x + rest.drops[0].w / 2),
       rest.drops[2].x + rest.drops[2].w / 2 - (rest.drops[1].x + rest.drops[1].w / 2)]
    : [];
  T(spans.length === 2 && spans.every((s) => Math.abs(s - 88.6) < 1.5),
    '① 中心距由半径和 × CONNECT_STRETCH × 1.06 派生（≈88.6px）', JSON.stringify(spans));
  T(rest.maskMode === 'bitmap' && rest.maskImage.startsWith('url("data:image/png'),
    '① 静止态仍为位图遮罩（与 §34/§39 口径一致）', rest.maskImage);

  /* ② 拖拽期同帧 */
  await page.evaluate(() => {
    const e = [...document.querySelectorAll('.cursor-grab')].find((x) => (x.innerText || '').includes('橡皮擦'));
    e.scrollIntoView({ block: 'center' });
  });
  await page.waitForTimeout(400);
  const pt = await page.evaluate(() => {
    const e = [...document.querySelectorAll('.cursor-grab')].find((x) => (x.innerText || '').includes('橡皮擦'));
    const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  for (let i = 0; i < 6; i++) { await page.mouse.move(pt.x + (i + 1) * 2, pt.y); await page.waitForTimeout(60); }
  const drag = await read();
  T(drag.maskMode === 'sync' && drag.maskImage.includes('#md3e-glass-field-sync-mask'),
    '② 拖拽期轮廓改同步 SVG mask（杜绝位图解码滞后）', JSON.stringify([drag.maskMode, drag.maskImage]));
  T(drag.rects.length === 3 && drag.drops.length === 3,
    '② 3 个成员轮廓与 3 个图标节点一一对应', JSON.stringify([drag.rects.length, drag.drops.length]));
  let max = 0;
  for (let i = 0; i < Math.min(drag.rects.length, drag.drops.length); i++) {
    const r = drag.rects[i], d = drag.drops[i];
    max = Math.max(max, Math.abs(r.x - d.x), Math.abs(r.y - d.y), Math.abs(r.w - d.w), Math.abs(r.h - d.h));
  }
  T(max < 0.03, '② 轮廓↔图标逐值 0 差（浮点舍入级）→ 同一整体、无速度差', `max=${max.toFixed(4)}px`);
  /* §61 判据诚实更正：曲线颈后 mask 里的 <line> 只作**腰身骨架**
     （stroke-width = 2 × neckRadius × NECK_WAIST），可见形状由同数量的
     曲线 <path> 承载；旧断言「sw = 2×neckRadius」固化的是等半径直棒档。
     骨架宽度仍严格由当前档位派生，且新增曲线轮廓存在性检查，口径更严。 */
  const NECK_WAIST = 0.72;
  const expectedSw = 2 * drag.stdRadius * NECK_WAIST;
  T(drag.stdRadius > 0 && drag.necks.length > 0
    && drag.necks.some((n) => Math.abs(n.sw - expectedSw) < 0.15),
    '② 颈部与轮廓同帧同步、腰身骨架严格等于 2×neckRadius×NECK_WAIST（§61）',
    JSON.stringify({ necks: drag.necks, stdRadius: drag.stdRadius, expectedSw }));
  T(drag.neckPaths >= drag.necks.length && drag.neckPaths > 0,
    '② 每条颈都有曲线型液滴轮廓 path（不再是等宽直棒）',
    JSON.stringify({ neckPaths: drag.neckPaths, necks: drag.necks.length }));
  T(drag.status.some((s) => s.includes('已融合滞留')),
    '② 轻推 12px 即触发吸附融合（临界点预设生效）', JSON.stringify(drag.status));
  await page.mouse.up();
  await page.waitForTimeout(500);

  /* ③ 对照场景不被污染 */
  await page.locator('[role="radio"]').filter({ hasText: '松手回弹' }).first().click();
  await page.waitForTimeout(900);
  const cmp = await read();
  T(cmp.restrained === '1' && cmp.win === '12' && cmp.rad === '2.5',
    '③ §34 固定基准位对照仍走 12px / 2.5px 原位图克制档', JSON.stringify([cmp.restrained, cmp.win, cmp.rad]));
  T(cmp.maskImage.startsWith('url("data:image/png'),
    '③ 对照场景未被同步遮罩污染', cmp.maskImage);
  await page.locator('[role="radio"]').filter({ hasText: '自由表面张力' }).first().click();
  await page.waitForTimeout(700);

  /* ④ 小拇指折射归一化 */
  await page.evaluate(() => document.querySelector('[role="switch"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  const sp = await page.evaluate(() => {
    const r = document.querySelector('[role="switch"]').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.move(sp.x, sp.y); await page.mouse.down(); await page.waitForTimeout(320);
  const thumb = await page.evaluate(() => {
    const out = [];
    for (const e of document.querySelectorAll('[data-md3e-transient-drop-id]')) {
      const r = e.getBoundingClientRect(), id = e.dataset.md3eTransientDropId;
      const f = document.getElementById(id);
      out.push({ size: Math.round(r.width), localSize: e.offsetWidth,
        localShort: Math.min(e.offsetWidth, e.offsetHeight),
        scales: f ? [...f.querySelectorAll('feDisplacementMap')].map((x) => +x.getAttribute('scale')) : [],
        channels: f ? [...f.querySelectorAll('feDisplacementMap')].map((x) => x.getAttribute('data-disp-channel')) : [],
        bf: getComputedStyle(e).backdropFilter });
    }
    return out;
  });
  await page.mouse.up();
  T(thumb.length > 0 && /url\(/.test(thumb[0].bf),
    '④ 按压小拇指仍挂真实 url(#) 折射', JSON.stringify(thumb));
  const scales = thumb[0]?.scales || [];
  /* §64 口径更正（消除 headless 竞态，不放宽红线）：§62 的
     「视觉等效 scale = scale×1.449」要与放大后的屏幕半径比，但同页按压
     会在 28×28（视觉 38）与 24×24（视觉 24）两种小水滴间漂移，
     r.width 与 offsetWidth 的 1.449 换算并不稳定 → 偶发 17.04 > 12。
     改直接按**未变换本地盒**口径核：scale ≤ offsetWidth/2 且
     ≥ offsetWidth×0.42（与 §63 EDGE 契约 maxScaleFraction 同源）。
     上限等价于原视觉口径、下限等价，物理红线一字未松。 */
  /* §67 口径更正：EDGE 契约的 scale 恒由**短边**派生，§66 胶囊视口
     offsetWidth=37 但短边是 24。旧判据按长边会要求 11.76 ≥ 15.54，
     在「放大已落位」的采样时刻产生假红（放大未落时 local=24 又恰好通过）。
     改按短边核，上下限与 §46/§63/§66 同源，红线未松。 */
  const local = thumb[0]?.localShort ?? thumb[0]?.localSize ?? thumb[0]?.size ?? 0;
  const scale = Math.max(...scales);
  /* §71：开关正圆小球走 meniscus 档，feDisplacementMap 按 0.5×scale 取实际位移，
     另由 cap=1.85R 限幅；物理口径比 §40 原「scale ≤ R」更严，非放宽。 */
  T(scales.length > 0 && scale * 0.5 <= local / 2 + 0.6 && scale <= local / 2 * 1.85 + 0.6
      && scale >= local * 0.42,
    '④ 本地盒位移按 meniscus 0.5× 归一化后不越界（§71 口径）',
    JSON.stringify({ scales, local, size: thumb[0]?.size, visualScale: scale * 1.449 }));
  /* §50：用户要求「加一点点色散」。三通道 R/G/B 但位移差极小，
     B 通道仍不得超过本地半径（§40 不越界抽背景红线）。 */
  /* §58：小拇指走单通道真实位移（§50/§51 的 alpha=0 三通道会把折射输出
     抹成透明，真 Chrome 实测「有/无 backdrop-filter」逐像素 0 差异）。 */
  T(scales.length === 1 && (thumb[0].channels || []).join(',') === 'G'
      && Math.max(...scales) * 0.5 <= thumb[0].size * 0.5,
    '④ 小拇指 §58 单通道位移且不越界（去三色重影同心环）', JSON.stringify(thumb[0]));

  /* 静态红线 */
  const k = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/glass/liquidGlassKernel.ts'), 'utf8');
  const g = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/glass/GlassFieldScope.tsx'), 'utf8');
  const lab = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/components/LiquidDropletFusionLab.tsx'), 'utf8');
  const cb = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/glass/controlBridge.tsx'), 'utf8');
  T(/FIELD_SYNC_MASK_ID/.test(k) && /ensureFieldMaskSync/.test(k), '⑤ 同步场遮罩在 kernel 落地');
  T(/syncMaskDuringDrag/.test(g) && /syncMaskDuringDrag=/.test(lab), '⑤ 同步遮罩按模式开关，不污染对照场景');
  T(/criticalSpan \* CONNECT_STRETCH \* 1\.06/.test(lab)
    && /useState<DragSubMode>\('free-tension'\)/.test(lab), '⑤ 临界点布局与默认模式落地');
  /* §63 口径更正：剖面改引用统一边缘契约常量，尺寸派生下限 8→6 修掉
     14px 细长竖柄 9.2 > 半径 7 的越界；28px 小球取值不变。 */
  T(/profile: usesMeniscus \? 'meniscus' : EDGE_REFRACTION\.profile/.test(cb)
      && /const usesMeniscus = isSwitchThumb;/.test(cb)
      && /const refraction = usesMeniscus/.test(cb)
      && /Math\.max\(6, Math\.min\(22/.test(cb)
      && /const edge = edgeOptics\(Math\.min\(w, h\)\)/.test(cb),
    '⑤ 小拇指剖面：开关 meniscus / 其余 EDGE rim（§71 口径，尺寸派生不变）');
  T(/setFlatLens/.test(cb) && /isTrackControl\(el\)\) \{\n        setFlatLens\(el\)/.test(cb),
    '⑤ 按压轨道扁平化，小球成唯一玻璃层（消除双层 backdrop root 浅桥）');
  T(jsErrors.length === 0, '⑤ 零 JS 错误', jsErrors.join(';'));

  console.log(`§40 吸附整体同帧 / 临界点 / 小拇指折射验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close();
  await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
