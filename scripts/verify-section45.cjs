/**
 * §45 验收：全场景快路径 / 动画不被截断 / 连通按钮组真吸附 / 颈部折射 / 小球浅桥
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5574;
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
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 250) : '')); };
const LAYER = () => {
  const host = document.querySelector('[data-md3e-glass-field="container"]');
  const hb = host.getBoundingClientRect();
  const icons = [...host.querySelectorAll('button')].filter((e) => e.getAttribute('aria-label'))
    .map((e) => { const r = e.getBoundingClientRect(); return [r.x - hb.left + r.width / 2, r.y - hb.top + r.height / 2]; });
  const imgs = [...document.querySelectorAll('feImage[data-md3e-field-member]')].map((n) =>
    [+n.getAttribute('x') + (+n.getAttribute('width')) / 2, +n.getAttribute('y') + (+n.getAttribute('height')) / 2]);
  const mask = document.getElementById('md3e-glass-field-sync-mask');
  const rects = mask ? [...mask.querySelectorAll('rect')].map((n) =>
    [+n.getAttribute('x') + (+n.getAttribute('width')) / 2, +n.getAttribute('y') + (+n.getAttribute('height')) / 2]) : [];
  return { icons, imgs, rects,
    necks: document.querySelectorAll('feImage[data-md3e-field-neck]').length,
    maskLines: document.querySelectorAll('#md3e-glass-field-sync-mask line').length,
    mode: document.querySelector('[data-md3e-glass-field-layer="merged"]')?.dataset.md3eGlassFieldMask };
};
const dif = (a, b) => { let m = 0; for (let i = 0; i < Math.min(a.length, b.length); i++)
  m = Math.max(m, Math.abs(a[i][0] - b[i][0]), Math.abs(a[i][1] - b[i][1])); return m; };
(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const jsErrors = []; page.on('pageerror', (e) => jsErrors.push(e.message));
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/liquid-glass-lab/`, { waitUntil: 'load' });
  await page.waitForTimeout(2600);

  /* ① ToolbarItemGroup 连点：动画不再被截断、图标与底板恒同帧 */
  await page.locator('[role="radio"]').filter({ hasText: 'ToolbarItemGroup' }).first().click();
  await page.waitForTimeout(1000);
  const pill = page.locator('span').filter({ hasText: /^(收窄|拉开) ToolbarSpacer/ }).first();
  await pill.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  let worst = 0, syncFrames = 0;
  for (let n = 0; n < 3; n++) {
    await pill.click({ delay: 10 });
    for (let k = 0; k < 5; k++) {
      await page.waitForTimeout(60);
      const d = await page.evaluate(LAYER);
      if (d.mode === 'sync') syncFrames++;
      worst = Math.max(worst, dif(d.icons, d.imgs), dif(d.icons, d.rects));
    }
  }
  T(worst < 0.05, '① 连点 3 次 × 15 采样：图标与玻璃底板最大差 <0.05px（动画不截断）', `${worst.toFixed(4)}px`);
  T(syncFrames >= 12, '① 全场景走 §44 成员级快路径（非每帧整场重烘焙）', `${syncFrames}/15`);

  /* ② 连通按钮组：真吸附动画（WAAPI + 颈部） */
  await page.locator('[role="radio"]').filter({ hasText: '连通按钮组' }).first().click();
  await page.waitForTimeout(900);
  const third = page.locator('span').filter({ hasText: /第 3 项/ }).first();
  await third.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  await third.click({ delay: 10 });
  let sawNeck = 0, sawAnim = 0;
  for (let k = 0; k < 8; k++) {
    await page.waitForTimeout(55);
    const d = await page.evaluate(() => ({
      necks: document.querySelectorAll('feImage[data-md3e-field-neck]').length,
      anims: document.getAnimations().length,
      mode: document.querySelector('[data-md3e-glass-field-layer="merged"]')?.dataset.md3eGlassFieldMask,
    }));
    sawNeck = Math.max(sawNeck, d.necks); sawAnim = Math.max(sawAnim, d.anims);
  }
  T(sawAnim > 0, '② 第 3 项以 WAAPI 几何动画并入（非瞬间出现）', sawAnim);
  T(sawNeck > 0, '② 并入期间颈部拿到同场折射 feImage', sawNeck);
  await page.waitForTimeout(1800);
  T((await page.evaluate(LAYER)).mode === 'bitmap', '② 动画结束后可靠回到静止位图口径');

  /* ③ 默认吸附：交互期颈部被照亮为连续 rim */
  await page.locator('[role="radio"]').filter({ hasText: '自由吸附' }).first().click();
  await page.waitForTimeout(900);
  await page.evaluate(() => { const e = [...document.querySelectorAll('.cursor-grab')]
    .find((x) => (x.innerText || '').includes('橡皮擦')); e.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(400);
  const pt = await page.evaluate(() => { const e = [...document.querySelectorAll('.cursor-grab')]
    .find((x) => (x.innerText || '').includes('橡皮擦')); const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.move(pt.x, pt.y); await page.mouse.down();
  let neckMax = 0, pairMax = 0;
  for (let i = 0; i < 6; i++) {
    await page.mouse.move(pt.x + (i + 1) * 4, pt.y); await page.waitForTimeout(35);
    const g = await page.evaluate(() => ({
      necks: document.querySelectorAll('feImage[data-md3e-field-neck]').length,
      /* §59 局部合并场位图：宽度必大于任一单成员直径（≈84px） */
      pairs: [...document.querySelectorAll('feImage[data-md3e-field-member]')]
        .filter((n) => +n.getAttribute('width') > 110).length,
    }));
    neckMax = Math.max(neckMax, g.necks);
    pairMax = Math.max(pairMax, g.pairs);
  }
  await page.mouse.up(); await page.waitForTimeout(2600);
  /* §59：自由吸附的颈部梯度改由局部合并场位图承载（不再另叠独立 rim 图，
     否则相接处又多一道边缘折射，破坏「融为一体」）；其余场景仍走独立 rim 图。 */
  T(neckMax > 0 || pairMax > 0,
    '③ 吸附拖拽期颈部由独立 rim 图或局部合并场位图照亮（连续 rim）',
    JSON.stringify({ neckMax, pairMax }));
  T((await page.evaluate(() => document.querySelectorAll('feImage[data-md3e-field-neck]').length)) === 0,
    '③ 静止收尾清理颈部节点');

  /* ④ 小球浅桥：轨道扁平单层 + 小球唯一折射 */
  await page.evaluate(() => document.querySelector('[role="switch"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  const sp = await page.evaluate(() => { const r = document.querySelector('[role="switch"]').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.move(sp.x, sp.y); await page.mouse.down();
  const scales = [];
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(40);
    scales.push(await page.evaluate(() => {
      const sw = document.querySelector('[role="switch"]');
      const t = sw.querySelector('[data-md3e-transient-drop-id]');
      const f = t ? document.getElementById(t.dataset.md3eTransientDropId) : null;
      return { track: getComputedStyle(sw).backdropFilter,
        thumb: t ? getComputedStyle(t).backdropFilter : '',
        scale: f?.querySelector('feDisplacementMap')?.getAttribute('scale') };
    }));
  }
  await page.mouse.up(); await page.waitForTimeout(400);
  T(scales.every((s) => !/blur\(/.test(s.track) && !/url\(/.test(s.track)),
    '④ 按压期轨道无 blur / 无 url（消除两层 backdrop root 浅桥）', JSON.stringify(scales[0]));
  T(scales.every((s) => /url\(/.test(s.thumb)) && new Set(scales.map((s) => s.scale)).size > 1,
    '④ 小球唯一折射层且 scale 随光学弹簧变化（按压逐渐玻璃化）',
    JSON.stringify(scales.map((s) => s.scale)));

  /* 静态红线 */
  const g = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/glass/GlassFieldScope.tsx'), 'utf8');
  const k = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/glass/liquidGlassKernel.ts'), 'utf8');
  const lab = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/components/LiquidDropletFusionLab.tsx'), 'utf8');
  const cb = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/glass/controlBridge.tsx'), 'utf8');
  const os = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/glass/opticsSpring.ts'), 'utf8');
  T(/pattern !== 'drag-fusion' \|\| dragSubMode === 'free-tension'/.test(lab),
    '⑤ 快路径覆盖全部真实交互场景（仅 §34 对照保留位图）');
  T(/stable < 3 && frames < 12/.test(g) && /setTimeout\(finishFinal, 180\)/.test(g),
    '⑤ settle 稳定帧收敛 + 短延时兜底（动画不被截断）');
  T(/rebindFieldNecks/.test(k) && /bakeNeckDisplacementMap/.test(k),
    '⑤ 颈部折射在 kernel 落地');
  T(/el\.animate\(/.test(lab) && /actions\.syncNow\(true\)/.test(lab),
    '⑤ 连通按钮组 WAAPI 并入 + 每帧同步场');
  T(/string \| string\[\]/.test(os) && /ownDropIds\.length \? \[slotId, \.\.\.ownDropIds\]/.test(cb)
      && /for \(const id of ids\)/.test(os),
    '⑤ 光学弹簧只驱动本次按压的弹簧槽 + 自身 drop 滤镜（§49 修复全局误绑）');
  T(jsErrors.length === 0, '⑤ 零 JS 错误', jsErrors.join(';'));
  console.log(`§45 全场景吸附质量 / 动画收敛 / 小球浅桥验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
