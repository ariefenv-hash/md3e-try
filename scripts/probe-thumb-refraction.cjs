/** §62 探针：开关小球按下态的折射方位均匀性（位移图数学层 + 屏幕像素层） */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5752;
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
mode=sys.argv[2] if len(sys.argv)>2 else 'disp'
if mode=='disp':
    # 位移向量幅值：理想圆形玻璃应各方位一致（R/G 通道各自方位余弦，幅值恒定）
    g=np.hypot(a[...,0]-128,a[...,1]-128)
else:
    g=a.mean(2)
h,w=g.shape; cx,cy,R=w/2,h/2,min(w,h)/2
out={'shape':[w,h]}
# 24 方位 × 环带：每个方位取该环带内平均亮度与径向偏移
for tag,lo,hi in [('inner',.30,.70),('bezel',.70,.98),('outer',.98,1.10)]:
    v=[]
    for k in range(24):
        ang=2*math.pi*k/24; acc=[]
        for rr in np.linspace(lo,hi,10):
            for da in np.linspace(-.06,.06,7):
                x=int(cx+R*rr*math.cos(ang+da)); y=int(cy+R*rr*math.sin(ang+da))
                if 0<=y<h and 0<=x<w: acc.append(g[y,x])
        v.append(float(np.mean(acc)) if acc else 0)
    out[tag]={'cv':float(np.std(v)/max(1,np.mean(v))),'min':min(v),'max':max(v),'spread':max(v)-min(v),'vals':[round(x,1) for x in v]}
print(json.dumps(out))`;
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
  await page.waitForTimeout(2400);
  await page.evaluate(() => document.querySelector('[role="switch"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  const sp = await page.evaluate(() => { const r = document.querySelector('[role="switch"]').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, rect: r.toJSON() }; });
  console.log('switch rect', JSON.stringify(sp.rect));
  await page.mouse.move(sp.x, sp.y); await page.mouse.down(); await page.waitForTimeout(650);
  const info = await page.evaluate(() => {
    const sw = document.querySelector('[role="switch"]');
    const t = sw.querySelector('[data-md3e-transient-drop-id]');
    const f = t && document.getElementById(t.dataset.md3eTransientDropId);
    const img = f && f.querySelector('feImage');
    const r = t.getBoundingClientRect();
    return { thumbBf: getComputedStyle(t).backdropFilter, trackBf: getComputedStyle(sw).backdropFilter,
      trackBorder: getComputedStyle(sw).border, filterId: f?.id, tree: f ? [...f.children].map(n=>n.tagName) : [],
      scale: f?.querySelector('feDisplacementMap')?.getAttribute('scale'),
      imgRect: img ? [img.getAttribute('x'),img.getAttribute('y'),img.getAttribute('width'),img.getAttribute('height')] : [],
      href: img?.getAttribute('href')?.slice(0, 30),
      thumbRect: { x: r.x, y: r.y, w: r.width, h: r.height },
      zAncestors: (() => { const out=[]; let n=t; while(n && out.length<6){ const s=getComputedStyle(n); out.push({tag:n.tagName,cls:(n.className||'').toString().slice(0,40),isolation:s.isolation,filter:s.filter,bf:s.backdropFilter,opacity:s.opacity,transform:s.transform}); n=n.parentElement;} return out; })() };
  });
  console.log('press info', JSON.stringify(info, null, 1));
  // 位移图 data URL 落盘
  const url = await page.evaluate(() => {
    const t = document.querySelector('[data-md3e-transient-drop-id]');
    const f = document.getElementById(t.dataset.md3eTransientDropId);
    return f.querySelector('feImage').getAttribute('href');
  });
  fs.writeFileSync('/data/workspace/r62_disp.png', Buffer.from(url.split(',')[1], 'base64'));
  // 屏幕截图（小球区域放大）
  await page.screenshot({ path: '/data/workspace/r62_thumb.png',
    clip: { x: Math.max(0, info.thumbRect.x - 30), y: Math.max(0, info.thumbRect.y - 30),
      width: info.thumbRect.w + 60, height: info.thumbRect.h + 60 } });
  await page.mouse.up();
  const disp = JSON.parse(cp.execFileSync('python3', ['-c', PY, '/data/workspace/r62_disp.png','disp'], { encoding: 'utf8' }));
  console.log('DISP MAP', JSON.stringify(disp));
  const shot = JSON.parse(cp.execFileSync('python3', ['-c', PY, '/data/workspace/r62_thumb.png','screen'], { encoding: 'utf8' }));
  console.log('SCREEN', JSON.stringify(shot));
  console.log('jsErrors', jsErrors.length);
  await browser.close(); await new Promise((r) => server.close(r));
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
