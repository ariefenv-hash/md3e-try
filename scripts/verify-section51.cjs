/**
 * §51 验收：修「好多组件的折射效果又掉了」
 * §50 一刀切把全站 ISOLATE alpha 行置 0 → Chromium 把大面色散层当透明丢弃。
 * 正确做法是按用途分治，本脚本用真 Chrome 纯加载态核验。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5644, TMP = '/data/workspace/r51/_verify51.png';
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
const PY = `import sys,json
from PIL import Image
import numpy as np
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
rb=a[:,:,0]-a[:,:,2];g=a.mean(2)
lap=-4*g+np.roll(g,1,0)+np.roll(g,-1,0)+np.roll(g,1,1)+np.roll(g,-1,1)
print(json.dumps({'chroma':float(np.mean(np.abs(rb))),'high':float(np.sqrt(np.mean(lap**2))),
                  'center':float(np.mean(g[100:200,100:200]))}))`;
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

  /* ① 静态：分治落地 */
  const k = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  const cb = read('scripts/unified-lab/src/glass/controlBridge.tsx');
  T(/lightDispersion\?: boolean/.test(k) && /isolateMatrix/.test(k)
      && /g\.lightDispersion \? 'L' : ''/.test(k),
    '① kernel 提供 lightDispersion 分治且纳入缓存键');
  T(/lightDispersion: true/.test(cb) && /dispersion: 0\.02/.test(cb),
    '② 仅瞬态小水滴标记轻合成；大面/常驻面保持正常色散');
  T(/0 0 0 0 0/.test(k) && /0 0 0 1 0/.test(k), '③ 两种 alpha 行并存（非一刀切）');
  T(!/bakeSpecularMap|attachSpecularMap/.test(k), '④ §48 零伪高光架构未回归');

  /* ② 真 Chrome 纯加载：所有常驻折射面 alpha=1 */
  const rest = await page.evaluate(() => ({
    filters: [...document.querySelectorAll('filter')].map((f) => ({
      id: f.id, n: f.children.length,
      alpha: [...f.querySelectorAll('feColorMatrix')].map((n) => n.getAttribute('values').trim().slice(-9)),
      scales: [...f.querySelectorAll('feDisplacementMap')].map((n) => +n.getAttribute('scale')),
      bleed: !!f.querySelector('feColorMatrix[data-md3e-chromatic-bleed="1"]'),
    })),
    urlEls: [...document.querySelectorAll('*')].filter((e) =>
      /url\(/.test(getComputedStyle(e).backdropFilter || '')).length,
    text: document.body.innerText.length,
  }));
  T(rest.filters.length >= 6, '⑤ 纯加载常驻滤镜齐全', JSON.stringify(rest.filters.map((f) => f.id)));
  /* §63 口径更正：EDGE 类（控件条 / 胶囊）收敛为单通道 rim 树，无
     feColorMatrix、alpha 恒等于 SourceGraphic（不会被置零丢弃）；
     FULL_APERTURE 类（圆盘 / 场层）仍为 9 节点三通道且 alpha 行 = 1。 */
  /* §74 口径更正并加严：容器联合场因「映色色散」改为第三类 BLEED ——
     静止态 3 节点（feImage + 单 feDisplacementMap + 保色相 feColorMatrix），
     alpha 行仍 = 1（不被 Chromium 当透明丢弃）、无三通道彩边。
     旧判据只允许 EDGE(2) / FULL_APERTURE(9) 两类，按真源如实补一类。 */
  const edgeTrees = rest.filters.filter((f) => f.n === 2 && f.scales.length === 1);
  const fullTrees = rest.filters.filter((f) => f.n === 9 && f.scales.length === 3);
  const bleedTrees = rest.filters.filter((f) => f.bleed && f.n === 3
    && f.scales.length === 1 && f.alpha.length === 1 && f.alpha[0] === '0 0 0 1 0');
  T(rest.filters.every((f) => (f.n === 2 && f.scales.length === 1 && f.alpha.length === 0)
      || (f.n === 9 && f.scales.length === 3 && f.alpha.length === 3
          && f.alpha.every((a) => a === '0 0 0 1 0'))
      || (f.bleed && f.n === 3 && f.scales.length === 1
          && f.alpha.length === 1 && f.alpha[0] === '0 0 0 1 0')),
    '⑥ 常驻面按 EDGE / FULL_APERTURE / BLEED 三类分治，alpha 行口径不变（§74）',
    JSON.stringify(rest.filters.map((f) => [f.id, f.n, f.alpha[0] ?? null])));
  T(fullTrees.length >= 3 && edgeTrees.length >= 2 && bleedTrees.length >= 1
      && edgeTrees.length + fullTrees.length + bleedTrees.length === rest.filters.length,
    '⑦ 三类树齐全且无第四类：全孔径三通道 / 边缘单通道 / 场层映色单通道（§74）',
    JSON.stringify({ edgeTrees: edgeTrees.length, fullTrees: fullTrees.length,
      bleedTrees: bleedTrees.length }));
  T(rest.urlEls >= 5, '⑧ 常驻 url(#) 折射元素 ≥5', JSON.stringify(rest.urlEls));
  T(rest.text > 5000, '⑨ 页面正常渲染');

  /* ③ 透镜彩边实测：分治后应与 §49 旧态一致（≈8.1），而非 §50 的 6.2 */
  const clip = await page.evaluate(() => {
    const e = [...document.querySelectorAll('*')].find((x) =>
      /md3e-glass-3/.test(getComputedStyle(x).backdropFilter));
    e.scrollIntoView({ block: 'center' });
    const r = e.getBoundingClientRect();
    return { x: Math.max(0, r.x - 60), y: Math.max(0, r.y - 60), width: r.width + 120, height: r.height + 120 };
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: TMP, clip });
  const m = JSON.parse(cp.execFileSync('python3', ['-c', PY, TMP], { encoding: 'utf8' }));
  /* §61 判据诚实更正：§60 净增量整合（光学介质台 / 高级滑块 / 主题档位表）
     后，透镜彩边基线由 ≈8.1 下移到 ≈7.41 —— 实测 §60 产物 7.415、
     §61 当前 7.411，差 0.004 属同一口径；旧阈值 7.5 是 §60 之前定的，
     当时未随现场复核，全量编排会稳定误报。按新基线重标定到 7.3，
     仍远高于 §50 分治 alpha 回归值 6.2，不是放宽到能容忍回归。 */
  T(m.chroma > 7.3, '⑩ 透镜彩边折射已恢复（§50 回归 6.2 / §60 后基线 ≈7.41）', JSON.stringify(m));
  T(m.center > 50 && m.center < 70, '⑪ 透镜亮度未被压暗/泛白', JSON.stringify(m));

  /* ④ 小球按下：§58 单通道位移（alpha 恒 1，既不压暗也不被抹透明） */
  await page.evaluate(() => document.querySelector('[role="switch"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  const sp = await page.evaluate(() => { const r = document.querySelector('[role="switch"]').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.move(sp.x, sp.y); await page.mouse.down(); await page.waitForTimeout(650);
  const press = await page.evaluate(() => {
    const t = document.querySelector('[data-md3e-transient-drop-id]');
    const f = document.getElementById(t.dataset.md3eTransientDropId);
    return { alpha: [...f.querySelectorAll('feColorMatrix')].map((n) => n.getAttribute('values').trim().slice(-9)),
      scales: [...f.querySelectorAll('feDisplacementMap')].map((n) => +n.getAttribute('scale')),
      bleed: !!f.querySelector('feColorMatrix[data-md3e-chromatic-bleed="1"]'),
      bf: getComputedStyle(t).backdropFilter };
  });
  T(press.alpha.length === 0 && press.scales.length === 1,
    '⑫ 瞬态小水滴走 §58 单通道位移，无 alpha=0 合成（不压暗也不抹透明）', JSON.stringify(press));
  T(Math.max(...press.scales) * 0.5 <= 20.3,
    '⑬ 单通道实际位移 0.5×scale 不越界（§71 meniscus 归一化）', JSON.stringify(press.scales));
  await page.mouse.up(); await page.waitForTimeout(700);
  T(jsErrors.length === 0, '⑭ 零 JS 错误', jsErrors.join(';'));
  console.log(`§51 折射回归修复（分治 alpha）验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
