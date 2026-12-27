/**
 * §47 验收：回读参考实现后的「折射视觉均匀」架构
 * 一维距离 LUT 沿整圈复用的 Specular map + 对称接触影 + 无硬裁切
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5604, TMP = '/data/workspace/r47/_verify.png';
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
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float).mean(2)
h,w=a.shape;cx,cy,R=200,140,40.6
out={}
for lo,hi in [(.70,.88),(.88,.95),(.95,1.02),(1.02,1.10)]:
    v=[]
    for k in range(24):
        ang=2*math.pi*k/24;acc=[]
        for rr in np.linspace(lo,hi,9):
            for da in np.linspace(-.05,.05,7):
                x=int(cx+R*rr*math.cos(ang+da));y=int(cy+R*rr*math.sin(ang+da))
                if 0<=y<h and 0<=x<w:acc.append(a[y,x])
        v.append(float(np.mean(acc)) if acc else 0)
    out[f'{lo}-{hi}']=float(np.std(v)/np.mean(v))
print(json.dumps(out))`;
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 240) : '')); };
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
  const sp = await page.evaluate(() => { const r = document.querySelector('[role="switch"]').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const clip = { x: sp.x - 100, y: sp.y - 70, width: 200, height: 140 };
  await page.mouse.move(sp.x, sp.y); await page.mouse.down(); await page.waitForTimeout(450);
  const st = await page.evaluate(() => {
    const t = document.querySelector('[data-md3e-transient-drop-id]');
    const f = document.getElementById(t.dataset.md3eTransientDropId);
    const sw = t.parentElement;
    const nodes = [...f.children];
    return {
      tree: nodes.map((n) => n.tagName),
      specMap: nodes.findIndex((n) => n.getAttribute('data-md3e-specular') === 'map'),
      specOver: nodes.findIndex((n) => n.getAttribute('data-md3e-specular') === 'over'),
      disp: nodes.findIndex((n) => n.tagName === 'feDisplacementMap'),
      overIn2: f.querySelector('[data-md3e-specular="over"]')?.getAttribute('in2'),
      scale: +f.querySelector('feDisplacementMap').getAttribute('scale'),
      thumbShadow: getComputedStyle(t).boxShadow,
      swShadow: getComputedStyle(sw).boxShadow,
      rimLayer: document.querySelectorAll('[data-md3e-glass-drop-rim]').length,
      swOverflow: getComputedStyle(sw).overflow,
      swClip: getComputedStyle(sw).clipPath,
      children: [...sw.children].length,
    };
  });
  T(st.specMap > st.disp && st.specOver > st.specMap && st.overIn2 === 'md3e-refracted',
    '① Specular map 位于折射之后、作为滤镜链最后一跳叠加', JSON.stringify(st));
  T(st.rimLayer === 0 && st.children === 2,
    '② 已移除 backdrop 入射光环层（不再与半透明底/轨道叠加）', JSON.stringify(st));
  T(!/4px/.test(st.thumbShadow) && !/4px/.test(st.swShadow),
    '③ 按下态改无偏移对称接触影（消除方向性投影的方位不均）', JSON.stringify(st));
  T(st.swOverflow === 'visible' && st.swClip === 'none',
    '④ 未用 overflow/clip 硬裁切（参考做法：同一轮廓 + mask 羽化）');
  await page.screenshot({ path: TMP, clip });
  const cv = JSON.parse(cp.execFileSync('python3', ['-c', PY, TMP], { encoding: 'utf8' }));
  T(cv['1.02-1.1'] < 0.045, '⑤ 轮廓外环带 24 方位 CV < 0.045（§46 为 0.060）', JSON.stringify(cv));
  T(cv['0.95-1.02'] < 0.045 && cv['0.88-0.95'] < 0.075 && cv['0.7-0.88'] < 0.055,
    '⑥ 轮廓内各环带方位 CV 同步下降', JSON.stringify(cv));
  await page.mouse.up(); await page.waitForTimeout(800);
  const rest = await page.evaluate(() => ({
    spec: document.querySelectorAll('[data-md3e-specular]').length,
    drop: document.querySelectorAll('[data-md3e-transient-drop-id]').length,
  }));
  T(rest.drop === 0, '⑦ 松手释放 drop 滤镜，静止态无残留', JSON.stringify(rest));
  const k = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/glass/liquidGlassKernel.ts'), 'utf8');
  const cb = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/glass/controlBridge.tsx'), 'utf8');
  const gc = fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src/glass/glassControlStyles.ts'), 'utf8');
  T(/bakeSpecularMap/.test(k) && /attachSpecularMap/.test(k) && /specularCache/.test(k),
    '⑧ 一维距离 LUT + Specular map 在 kernel 落地');
  T(/attachSpecularMap\(/.test(cb) && /md3eTrackRestShadow/.test(cb),
    '⑨ 轮廓光挂载与轨道投影还原在 controlBridge 落地');
  T(/0 0 10px 2px/.test(gc), '⑩ 按下态对称接触影在样式源头落地');
  T(jsErrors.length === 0, '⑪ 零 JS 错误', jsErrors.join(';'));
  console.log(`§47 折射视觉均匀性 / Specular map 架构验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
