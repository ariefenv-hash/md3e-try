/**
 * §65 探针：竖柄按下放大 / 折射可见度 + 开关小球「折射位置是否正确」
 * ---------------------------------------------------------------------------
 * 用户诉求：① 竖柄按下放大程度再稍大一点；② 浏览器自动化截图验证后能更
 * 明确看到折射效果（当前仍仅仅到边缘、不明显）；③ 最后检查开关小球折射：
 * 从「均不均匀」拓展到「折射的地方是否正确」。
 *
 * 采集口径：
 *  - 位移图幅值场 dev=hypot(R-128,G-128)，按归一化半径 0.06~0.98 分环 × 24
 *    方位求 radial profile：峰值半径、中心幅值、环带起止、四半区偏心比；
 *  - 屏幕层「有折射 vs 无折射」差分（注入 4px 黑白条纹到控件下方），
 *    输出 ROI 均值 / changed / 差分重心相对控件中心的偏移 / 内环外环差分比；
 *  - feImage 尺寸 vs 本地盒 offsetWidth/Height（烘焙对齐即位置正确前提）。
 * 输出 /data/workspace/r65/audit.json，微调前后可复跑对照。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const SITE = '/data/workspace/_site/md3e-try', OUT = '/data/workspace/r65', PORT = 5767;
fs.mkdirSync(OUT, { recursive: true });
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

/* 位移图 radial profile（位置正确性核心） */
const PYMAP = `import sys,json,math
from PIL import Image
import numpy as np
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
dev=np.hypot(a[...,0]-128,a[...,1]-128)
h,w=dev.shape;cx,cy=(w-1)/2,(h-1)/2;R=min(w,h)/2
edges=np.arange(0.06,1.00,0.04)
prof=[]
for lo,hi in zip(edges[:-1],edges[1:]):
    v=[]
    for k in range(24):
        ang=2*math.pi*k/24;acc=[]
        for rr in np.linspace(lo,hi,5):
            for da in np.linspace(-.05,.05,5):
                x=int(round(cx+R*rr*math.cos(ang+da)));y=int(round(cy+R*rr*math.sin(ang+da)))
                if 0<=y<h and 0<=x<w:acc.append(dev[y,x])
        v.append(float(np.mean(acc)) if acc else 0)
    prof.append(float(np.mean(v)))
peak=int(np.argmax(prof)); pm=max(prof)
# 环带：幅值 >= 35% 峰值的连续半径段
band=[i for i,v in enumerate(prof) if v>=pm*.35]
# 四半区方位幅值（用峰值环带）
az=[]
for k in range(24):
    ang=2*math.pi*k/24;acc=[]
    for rr in np.linspace(.72,.96,7):
        for da in np.linspace(-.05,.05,5):
            x=int(round(cx+R*rr*math.cos(ang+da)));y=int(round(cy+R*rr*math.sin(ang+da)))
            if 0<=y<h and 0<=x<w:acc.append(dev[y,x])
    az.append(float(np.mean(acc)) if acc else 0)
def half(cond): return float(np.mean([v for k,v in enumerate(az) if cond(k)]))
right=half(lambda k: math.cos(2*math.pi*k/24)>0.3); left=half(lambda k: math.cos(2*math.pi*k/24)<-0.3)
bottom=half(lambda k: math.sin(2*math.pi*k/24)>0.3); top=half(lambda k: math.sin(2*math.pi*k/24)<-0.3)
print(json.dumps({'size':[w,h],'profile':[round(v,2) for v in prof],
 'peakBin':peak,'peakR':round((edges[peak]+edges[peak+1])/2,3),'peak':round(pm,2),
 'center':round(float(np.mean(prof[:3])),2),'centerRatio':round(float(np.mean(prof[:3]))/max(1,pm),4),
 'band':[round(edges[band[0]],2),round(edges[min(band[-1]+1,len(edges)-1)],2)] if band else [],
 'bezelMean':round(float(np.mean(prof[-6:])),2),
 'azCV':round(float(np.std(az)/max(1,np.mean(az))),4),
 'lrRatio':round(left/max(1,right),3),'tbRatio':round(top/max(1,bottom),3),
 'activeFrac':round(float((dev>2).mean()),4)}))`;
const mapInfo = (f) => JSON.parse(cp.execFileSync('python3', ['-c', PYMAP, f], { encoding: 'utf8' }));

/* 屏幕差分空间分布：重心 / 内外环 / 边缘带 */
const PYD = `import sys,json
import numpy as np
from PIL import Image
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
b=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(float)
d=np.abs(a-b).mean(2)
cx,cy,r=[float(v) for v in sys.argv[3:6]]
yy,xx=np.ogrid[:d.shape[0],:d.shape[1]]
# 传入的是 2x 像素坐标与 2x 半径（clip 截图 dpr=2）
rr=np.sqrt((xx-cx)**2+(yy-cy)**2)
inner=(rr<r*.55); ring=(rr>=r*.55)&(rr<r*1.02); outer=(rr>=r*1.02)&(rr<r*1.6)
ch=d>3
wch=np.where(ch,d,0)
tot=wch.sum()
gx=float((wch*xx).sum()/tot) if tot else cx; gy=float((wch*yy).sum()/tot) if tot else cy
print(json.dumps({'roi':round(float(d[inner|ring].mean()),2),'roiMax':round(float(d[inner|ring].max()),2),
 'changed':int(ch[inner|ring].sum()),
 'innerMean':round(float(d[inner].mean()),2),'ringMean':round(float(d[ring].mean()),2),
 'outerMean':round(float(d[outer].mean()),2),
 'ringOuterRatio':round(float(d[ring].mean())/max(.01,float(d[outer].mean())),2),
 'centroidDx':round((gx-cx)/2,2),'centroidDy':round((gy-cy)/2,2),
 'centroidNorm':round(float(np.sqrt((gx-cx)**2+(gy-cy)**2))/r,3)}))`;
const diff = (x, y, cx, cy, r) =>
  JSON.parse(cp.execFileSync('python3', ['-c', PYD, x, y, String(cx), String(cy), String(r)], { encoding: 'utf8' }));

const TARGETS = [
  { id: 'wavy', label: '波浪播放条竖柄', host: '[data-md3e-wavy-playback="1"]',
    frac: 0.17, thumb: '[data-md3e-playback-thumb]' },
  { id: 'switch', label: '开关小球', host: '[role="switch"]',
    frac: 0.5, thumb: '[data-md3e-transient-drop-id]' },
];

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

  const report = { ts: new Date().toISOString(), targets: [], jsErrors };
  for (const t of TARGETS) {
    const e = { id: t.id, label: t.label };
    try {
      const q = await page.evaluate(({ host }) => {
        const el = document.querySelector(host); if (!el) return null;
        el.scrollIntoView({ block: 'center' });
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      }, t);
      if (!q) { e.error = 'host not found'; report.targets.push(e); continue; }
      /* 注入高对比图案到控件下方，让折射在屏幕层可量化 */
      await page.evaluate(({ host }) => {
        const h = document.querySelector(host);
        if (h.querySelector('#s65-pattern')) return;
        const d = document.createElement('div');
        d.id = 's65-pattern';
        d.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:0;border-radius:inherit;'
          + 'background:repeating-linear-gradient(90deg,#000 0 4px,#fff 4px 8px);';
        h.insertBefore(d, h.firstChild);
      }, t);
      await page.waitForTimeout(450);
      const clip = { x: Math.max(0, q.x - 16), y: Math.max(0, q.y - 16),
        width: q.w + 32, height: q.h + 32 };
      await page.mouse.move(q.x + q.w * t.frac, q.y + q.h / 2);
      await page.mouse.down(); await page.waitForTimeout(420);

      const st = await page.evaluate(({ thumb }) => {
        const el = document.querySelector(thumb);
        if (!el) return null;
        const cs = getComputedStyle(el);
        const bf = cs.backdropFilter;
        const m = bf.match(/url\(["']?#([^"')]+)/);
        const f = m ? document.getElementById(m[1]) : null;
        const img = f?.querySelector('feImage');
        const maps = f ? [...f.querySelectorAll('feDisplacementMap')] : [];
        const r = el.getBoundingClientRect();
        return { rect: { x: r.x, y: r.y, w: r.width, h: r.height },
          local: [el.offsetWidth, el.offsetHeight],
          scaleVar: cs.getPropertyValue('--md3e-transient-drop-scale').trim(),
          computedScale: cs.scale, bf, filterId: f?.id,
          tree: f ? [...f.children].map((x) => x.tagName) : [],
          channels: maps.length, scales: maps.map((x) => +(+x.getAttribute('scale')).toFixed(2)),
          imgSize: img ? [+img.getAttribute('width'), +img.getAttribute('height')] : [],
          url: img?.getAttribute('href') || '',
          filterBox: f ? [f.getAttribute('x'), f.getAttribute('y'), f.getAttribute('width'), f.getAttribute('height'), f.getAttribute('filterUnits')] : [] };
      }, t);
      if (!st) { e.error = 'thumb not found'; report.targets.push(e); continue; }
      e.state = { ...st, url: st.url ? st.url.slice(0, 26) + '…' : '' };
      if (st.url) {
        const df = `${OUT}/${t.id}_disp.png`;
        fs.writeFileSync(df, Buffer.from(st.url.split(',')[1], 'base64'));
        e.disp = mapInfo(df);
      }
      const A = `${OUT}/${t.id}_on.png`, B = `${OUT}/${t.id}_off.png`, C = `${OUT}/${t.id}_live.png`;
      await page.screenshot({ path: A, clip });
      /* 移除折射（按 filterId 精确锁定） */
      const off = await page.evaluate(async (id) => {
        const pick = () => document.querySelector(`[data-md3e-transient-drop-id="${id}"]`)
          || document.querySelector('[data-md3e-transient-drop-id]');
        for (let k = 0; k < 4; k++) {
          const el = pick(); if (!el) return false;
          el.style.setProperty('backdrop-filter', 'none', 'important');
          el.style.setProperty('-webkit-backdrop-filter', 'none', 'important');
          if (getComputedStyle(el).backdropFilter === 'none') return true;
          await new Promise((r) => setTimeout(r, 120));
        }
        return false;
      }, st.filterId);
      e.offApplied = off;
      await page.waitForTimeout(240);
      await page.screenshot({ path: B, clip });
      /* 恢复折射并改变下方实时内容 */
      await page.evaluate((id) => {
        const el = document.querySelector(`[data-md3e-transient-drop-id="${id}"]`)
          || document.querySelector('[data-md3e-transient-drop-id]');
        if (el) { el.style.removeProperty('backdrop-filter'); el.style.removeProperty('-webkit-backdrop-filter'); }
        const d = document.getElementById('s65-pattern'); if (d) d.style.backgroundPosition = '4px 0';
      }, st.filterId);
      await page.waitForTimeout(240);
      await page.screenshot({ path: C, clip });
      const cx = (st.rect.x + st.rect.w / 2 - clip.x) * 2;
      const cy = (st.rect.y + st.rect.h / 2 - clip.y) * 2;
      const r = Math.max(6, st.rect.w * 0.7);
      e.diffOnOff = diff(A, B, cx, cy, r);
      e.diffOnLive = diff(A, C, cx, cy, r);
      await page.mouse.up(); await page.waitForTimeout(500);
      e.visualScale = (st.scales[0] || 0) * (parseFloat(st.scaleVar) || 1);
      console.log(`\n【${t.label}】`);
      console.log('  local', JSON.stringify(st.local), 'rect', JSON.stringify({
        w: +st.rect.w.toFixed(2), h: +st.rect.h.toFixed(2) }),
        'scaleVar', st.scaleVar, 'computedScale', st.computedScale);
      console.log('  bf', st.bf, '\n  tree', JSON.stringify(st.tree), 'scales', JSON.stringify(st.scales),
        '\n  imgSize', JSON.stringify(st.imgSize), 'filterBox', JSON.stringify(st.filterBox),
        '\n  visualScale', +e.visualScale.toFixed(2));
      if (e.disp) console.log('  MAP peakR', e.disp.peakR, 'peak', e.disp.peak, 'center', e.disp.center,
        'centerRatio', e.disp.centerRatio, 'band', JSON.stringify(e.disp.band),
        'azCV', e.disp.azCV, 'lr', e.disp.lrRatio, 'tb', e.disp.tbRatio,
        'activeFrac', e.disp.activeFrac);
      console.log('  on/off', JSON.stringify(e.diffOnOff));
      console.log('  on/live', JSON.stringify(e.diffOnLive), 'offApplied', e.offApplied);
    } catch (err) { e.error = String(err).slice(0, 300); }
    report.targets.push(e);
  }
  fs.writeFileSync(`${OUT}/audit.json`, JSON.stringify(report, null, 2));
  console.log('\njsErrors', jsErrors.length);
  await browser.close(); await new Promise((r) => server.close(r));
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
