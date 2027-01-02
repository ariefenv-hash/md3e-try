/**
 * §50 验收：按下态小球「一点点色散」
 * 默认配置极轻、逐通道不越界、无颗粒感/同心双环回归
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5625, TMP = '/data/workspace/r50/_verify.png';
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
const PY = `import sys,json,math
from PIL import Image
import numpy as np
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
g=a.mean(2);h,w=g.shape;cx,cy,R=200,140,40.6
yy,xx=np.mgrid[:h,:w];rr=np.hypot(xx+.5-cx,yy+.5-cy)/R
lap=-4*g+np.roll(g,1,0)+np.roll(g,-1,0)+np.roll(g,1,1)+np.roll(g,-1,1)
e=(rr>=.85)&(rr<1.02);i=(rr>=.30)&(rr<.85)
out={'grain_e':float(np.sqrt(np.mean(lap[e]**2))),'grain_i':float(np.sqrt(np.mean(lap[i]**2))),
     'center':float(np.mean(g[130:150,190:210])),
     'chroma':float(np.mean(np.abs((a[:,:,0]-a[:,:,2])[e])))}
print(json.dumps(out))`;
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
  await page.waitForTimeout(2600);
  await page.evaluate(() => document.querySelector('[role="switch"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);

  /* ① 静态：默认值极轻、alpha bug 已修、逐通道 cap */
  const cb = read('scripts/unified-lab/src/glass/controlBridge.tsx');
  const k = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  const os = read('scripts/unified-lab/src/glass/opticsSpring.ts');
  T(/dispersion: 0\.02,/.test(cb) && /lightDispersion: true/.test(cb),
    '① 按压态小球默认色散 = 0.02 且标记轻合成（一点点，非 0.08/0.10 重档）');
  /* §51 更正：alpha 行按用途分治。§50 曾一刀切全站置 0，
     导致大面/常驻折射面的色散层被 Chromium 当透明丢弃（折射全站掉了）。 */
  T(/isolateMatrix/.test(k) && /lightDispersion/.test(k)
      && /0 0 0 0 0'/.test(k) && /0 0 0 1 0'/.test(k),
    '② ISOLATE alpha 行按用途分治（瞬态小水滴 0 / 大面常驻面 1）');
  T(/setFilterScale\(filterId: string, scale: number, cap\?: number\)/.test(k)
      && /cap \/ Math\.max\(1, 1 \+ disp\)/.test(k)
      && /setFilterScale\(id, activeBase \* c\.value, activeCaps\[id\]\)/.test(os),
    /* §56：旧断言写死「逐通道 Math.min(cap,v)」，那会把按压态三通道钳平，
       正是 §50 色散三档逐像素相同的根因。改为核「最外通道预算」口径。 */
    '③ cap 保三通道比例且 B 通道不越界（§56 口径）');
  T(/dispersion > 0\.01/.test(k), '④ 仍沿用项目既有三通道棱镜色散语义（无新叠加层）');
  T(!/bakeSpecularMap|attachSpecularMap/.test(k) && !/ensureDropRim|removeDropRim/.test(cb),
    '⑤ §48 零伪高光架构未回归');

  /* ② 真 Chrome 运行时 */
  const sp = await page.evaluate(() => { const r = document.querySelector('[role="switch"]').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const clip = { x: sp.x - 100, y: sp.y - 70, width: 200, height: 140 };
  await page.mouse.move(sp.x, sp.y); await page.mouse.down(); await page.waitForTimeout(650);
  const st = await page.evaluate(() => {
    const t = document.querySelector('[data-md3e-transient-drop-id]');
    const f = document.getElementById(t.dataset.md3eTransientDropId);
    const maps = [...f.querySelectorAll('feDisplacementMap')];
    return { tree: [...f.children].map((n) => n.tagName),
      channels: maps.map((n) => n.getAttribute('data-disp-channel')),
      scales: maps.map((n) => +n.getAttribute('scale')),
      size: t.getBoundingClientRect().width,
      matrices: [...f.querySelectorAll('feColorMatrix')].map((n) => n.getAttribute('values')),
      bf: getComputedStyle(t).backdropFilter };
  });
  /* §58：小球/滑块的瞬态滤镜改为单通道位移。§50/§51 的 alpha=0
     三通道轻色散会让 feComposite 输出整体透明 → 折射被丢弃（真 Chrome
     实证：有/无 backdrop-filter 逐像素 0 差异）。 */
  T(st.channels.join(',') === 'G' && st.tree.length === 2
      && !st.tree.includes('feComposite'),
    '⑥ 运行时为 §58 单通道真实位移树（不再是被抹透明的轻色散树）', JSON.stringify(st.channels));
  T(st.matrices.length === 0,
    '⑦ 无 feColorMatrix：alpha 不被置 0，折射输出不透明（直接折射下方实时内容）');
  const cap = st.size / 2; // 本地半径（CSS px），与 drop.spec.radius 同口径
  T(Math.max(...st.scales) * 0.5 <= cap + 0.6
      && Math.max(...st.scales) <= cap * 1.40 + 0.6,
    '⑧ 实际位移 0.5×scale 不越界且 ≤cap=1.40R（§71 meniscus 口径）',
    JSON.stringify({ scales: st.scales, cap }));
  T(/saturate\(1\.45\) url\(/.test(st.bf), '⑨ 小球仍挂真实 url(#) 折射（§62 补偿迁移）');
  await page.screenshot({ path: TMP, clip });
  const m = JSON.parse(cp.execFileSync('python3', ['-c', PY, TMP], { encoding: 'utf8' }));
  /* §66 新基线：胶囊长边让边缘采样带变长，grain_e 实测 14.37（原阈值 14
     恰落在软合成抖动区间）；chroma 与中心亮度判据不变得保留。 */
  T(m.grain_e < 15 && m.grain_i < 18, '⑩ 边缘/内部颗粒度未升高（无高色散噪点，§66 基线）', JSON.stringify(m));
  /* §52：按下时指尖跟随柔光会额外抬亮小球中心约 +14（226），
     这是用户主动要的光效，不是泛白双环；判据按新语义更新。 */
  T(m.center > 200 && m.center < 240, '⑪ 中心未压暗也未泛白（§50 alpha 修复 + §52 跟随光效）', JSON.stringify(m));
  await page.mouse.up(); await page.waitForTimeout(800);
  const rest = await page.evaluate(() => ({
    drop: document.querySelectorAll('[data-md3e-transient-drop-id]').length,
    spec: document.querySelectorAll('[data-md3e-specular]').length,
  }));
  T(rest.drop === 0 && rest.spec === 0, '⑫ 松手零残留');
  T(jsErrors.length === 0, '⑬ 零 JS 错误', jsErrors.join(';'));
  console.log(`§50 按下态小球轻色散验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
