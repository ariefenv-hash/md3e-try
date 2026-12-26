/**
 * verify-drag-merge —— §32 固定圆形组件拖拽回归（真 Chrome 页面内 rAF 驱动）
 * 用法：node scripts/verify-drag-merge.cjs [siteDir]
 *
 * 覆盖用户四点裁决与考证结论：
 *  ① 图标与外部底板同帧同速（无先后速率之差）：一次 pointermove → 一次 syncNow，
 *     transform 与合并层 maskImage 在同一合成帧更新，零 React setState 每帧提交；
 *  ② 演示用真实实验图标（Eraser / Edit3 SVG），底板圆形由合并场 SDF 给出，
 *     绝不摆圆点字符；touch-action:none 防移动端抢手势；
 *  ③ 两圆固定，长按其一拖拽只是临时位移，松手/取消直接回原位；
 *     拉伸有渐近上限 rubberBand(x, limit, 0.55)，limit = 初始间距 − spacing；
 *  ④ 页面内 rAF 连续驱动 60 帧（绕开 CDP 步进节奏），记录 p50/p95/longtask。
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');

const SITE = process.argv[2] && !process.argv[2].startsWith('--')
  ? path.resolve(process.argv[2])
  : '/data/workspace/_site/md3e-try/liquid-glass-lab';
const PORT = 5494;
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 220) : '')); };
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const jsErrors = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => [...document.querySelectorAll('[role="tab"]')]
    .find((e) => /拖拽吸附/.test(e.textContent || ''))?.click());
  await page.waitForTimeout(700);

  const setup = await page.evaluate(() => {
    const host = document.querySelector('[data-md3e-drag-merge]');
    const bs = [...(host?.querySelectorAll('button') || [])];
    const scope = host?.closest('[data-md3e-glass-field="container"]');
    return {
      host: Boolean(host),
      labels: bs.map((b) => b.getAttribute('aria-label')),
      svgs: bs.map((b) => b.querySelectorAll('svg').length),
      dots: bs.some((b) => /●/.test(b.textContent || '')),
      touch: bs.map((b) => getComputedStyle(b).touchAction),
      radius: bs.map((b) => parseFloat(getComputedStyle(b).borderTopLeftRadius)),
      left: bs.map((b) => parseFloat(getComputedStyle(b).left)),
      spacing: Number(scope?.getAttribute('data-md3e-glass-field-spacing')),
      k: Number(scope?.getAttribute('data-md3e-glass-field-k')),
      layer: Boolean(scope?.querySelector('[data-md3e-glass-field-layer="merged"]')),
    };
  });
  T(setup.host && setup.labels.length === 2, '② 拖拽场景挂载两个固定圆形组件', JSON.stringify(setup.labels));
  T(setup.labels.includes('橡皮擦') && setup.labels.includes('铅笔') &&
    setup.svgs.every((n) => n === 1) && !setup.dots,
  '② 演示用真实实验图标（Eraser/Edit3 SVG），不摆圆点字符',
  JSON.stringify({ labels: setup.labels, svgs: setup.svgs, dots: setup.dots }));
  T(setup.touch.every((v) => v === 'none'), '② 移动端 touch-action:none（不抢手势）', setup.touch.join(','));
  T(setup.radius.every((r) => r >= 22) && setup.layer,
    '② 底板圆形由容器合并场 SDF 给出（成员零底色）', JSON.stringify(setup.radius));
  T(setup.k === setup.spacing * 2, '吸附效果 = smin 平滑并集，k = 2×spacing', `${setup.k}/${setup.spacing}`);

  const gap0 = Math.abs(setup.left[1] - setup.left[0]);
  const limit = Math.max(0, gap0 - setup.spacing);

  /** 页面内 rAF 驱动：每帧派发一次 pointermove，记录 transform/mask 的同帧时间戳 */
  const run = await page.evaluate(async () => {
    const host = document.querySelector('[data-md3e-drag-merge]');
    const btn = [...host.querySelectorAll('button')][1];
    const scope = host.closest('[data-md3e-glass-field="container"]');
    const layer = scope.querySelector('[data-md3e-glass-field-layer="merged"]');
    btn.scrollIntoView({ block: 'center' });
    const r = btn.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;

    const tMoves = [], tMask = [];
    const mo = new MutationObserver(() => { tMask.push(performance.now()); });
    mo.observe(layer, { attributes: true, attributeFilter: ['style'] });
    const mo2 = new MutationObserver(() => { tMoves.push(performance.now()); });
    mo2.observe(btn, { attributes: true, attributeFilter: ['style'] });
    const lt = [];
    new PerformanceObserver((l) => { for (const e of l.getEntries()) lt.push(e.duration); })
      .observe({ entryTypes: ['longtask'] });

    btn.dispatchEvent(new PointerEvent('pointerdown',
      { bubbles: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse' }));
    const gaps = []; let last = 0; const N = 60;
    await new Promise((res) => {
      let i = 0;
      const tick = (t) => {
        if (last) gaps.push(t - last);
        last = t;
        btn.dispatchEvent(new PointerEvent('pointermove',
          { bubbles: true, clientX: x - (i + 1) * 16, clientY: y, pointerId: 1, pointerType: 'mouse' }));
        i++;
        if (i < N) requestAnimationFrame(tick); else res();
      };
      requestAnimationFrame(tick);
    });
    const sorted = gaps.slice().sort((a, b) => a - b);
    const during = {
      transform: btn.style.transform,
      syncFrames: Number(host.dataset.md3eDragFrames || 0),
      dragging: btn.getAttribute('data-md3e-dragging'),
      maskLen: (layer.style.maskImage || '').length,
      filter: scope.getAttribute('data-md3e-glass-field-filter'),
    };
    btn.dispatchEvent(new PointerEvent('pointerup',
      { bubbles: true, clientX: x - N * 16, clientY: y, pointerId: 1, pointerType: 'mouse' }));
    await new Promise((r2) => setTimeout(r2, 700));
    mo.disconnect(); mo2.disconnect();
    const after = {
      transform: btn.style.transform,
      dragging: btn.getAttribute('data-md3e-dragging'),
      maskLen: (layer.style.maskImage || '').length,
    };
    // 同帧判定：每个 transform 变更在 ±1 帧内都有一次 mask 变更
    let paired = 0;
    for (const t of tMoves) if (tMask.some((u) => Math.abs(u - t) <= 34)) paired++;
    return {
      p50: sorted[Math.floor(sorted.length / 2)] || 0,
      p95: sorted[Math.floor(sorted.length * 0.95)] || 0,
      frames: sorted.length, long: lt.length,
      longMs: Math.round(lt.reduce((a, b) => a + b, 0)),
      moveMutations: tMoves.length, maskMutations: tMask.length, paired,
      during, after,
    };
  });

  const dx = /translate3d\((-?[\d.]+)px/.exec(run.during.transform || '');
  const moved = dx ? Math.abs(Number(dx[1])) : 0;
  T(setup.spacing > 0 && limit > 0 && moved < limit,
    '③ 拉伸有渐近上限：超长拖拽 |dx| < limit = 初始间距 − spacing',
    `dx=${moved} limit=${limit} spacing=${setup.spacing}`);
  T(Math.abs(setup.left[1] - setup.left[0] + (-moved)) >= setup.spacing,
    '③ 两圆固定，拖到极限仍相隔 spacing，颈部不无限拉长');
  T(run.during.dragging === '1', '③ 长按拖拽期间标记为 dragging（transition:none 跟手零延迟）');
  T(run.after.transform === 'translate3d(0px, 0px, 0px)' && !run.after.dragging,
    '③ 松手直接回原位（不提交中途位移）', JSON.stringify(run.after));

  T(run.during.syncFrames >= run.frames - 2 && run.during.syncFrames <= run.frames + 2,
    '① 每帧恰好一次同帧同步（无双重驱动 / 无 setState 每帧提交）',
    `syncFrames=${run.during.syncFrames} frames=${run.frames}`);
  T(run.maskMutations >= run.frames - 3 && run.paired >= run.moveMutations - 3,
    '① 图标 transform 与底板 mask 在同一合成帧更新（零先后速率差）',
    `moves=${run.moveMutations} masks=${run.maskMutations} paired=${run.paired}`);
  T(run.during.maskLen > 100 && run.after.maskLen > 100,
    '① 命令式遮罩全程有效（底板折射不丢）', `${run.during.maskLen}/${run.after.maskLen}`);
  T(run.long === 0, '④ 连续 60 帧拖拽无 >50ms 长任务', `${run.long}/${run.longMs}ms`);
  T(run.p95 <= 400, '④ 帧间隔 p95 在软合成观察阈值内', run.p95);

  // pointercancel：必须回拖动前位置，绝不提交中途位移
  const cancel = await page.evaluate(async () => {
    const host = document.querySelector('[data-md3e-drag-merge]');
    const btn = [...host.querySelectorAll('button')][1];
    const r = btn.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    btn.dispatchEvent(new PointerEvent('pointerdown',
      { bubbles: true, clientX: x, clientY: y, pointerId: 2, pointerType: 'touch' }));
    btn.dispatchEvent(new PointerEvent('pointermove',
      { bubbles: true, clientX: x - 90, clientY: y, pointerId: 2, pointerType: 'touch' }));
    await new Promise((r2) => requestAnimationFrame(r2));
    btn.dispatchEvent(new PointerEvent('pointercancel',
      { bubbles: true, clientX: x - 90, clientY: y, pointerId: 2, pointerType: 'touch' }));
    await new Promise((r2) => setTimeout(r2, 600));
    return { transform: btn.style.transform, cancelFlag: host.dataset.md3eDragCancel || '' };
  });
  T(cancel.transform === 'translate3d(0px, 0px, 0px)' && cancel.cancelFlag === '1',
    '③ pointercancel 回拖动前位置、不提交中途位移', JSON.stringify(cancel));
  T(jsErrors.length === 0, '全程 JS 错误 = 0', jsErrors.slice(0, 3).join('|'));

  fs.writeFileSync('/tmp/drag-merge.json', JSON.stringify({ setup, limit, run, cancel }, null, 1));
  console.log(`拖拽性能 p50=${run.p50.toFixed(1)}ms p95=${run.p95.toFixed(1)}ms · 同帧配对 ${run.paired}/${run.moveMutations} · 上限 ${limit} · dx ${moved.toFixed(2)}`);
  await browser.close(); server.close();
  if (errs.length) {
    console.error(`  ❌ §32 拖拽回归失败 ${errs.length} 项 / ${pass} 通过`);
    errs.forEach((e) => console.error('     - ' + e));
    process.exit(1);
  }
  console.log(`  ✅ §32 拖拽回归 · ${pass} 项全绿 · 同帧同速 / 回原位 / 橡皮筋上限 / 真实图标`);
})().catch((e) => { console.error('FATAL', e); server.close(); process.exit(1); });
