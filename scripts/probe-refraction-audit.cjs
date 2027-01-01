/**
 * §63 探针：全组件折射层级 / 参数 / 位移图 / 屏幕形变审计
 * ---------------------------------------------------------------------------
 * 用户反馈：流体磁吸分段透镜胶囊按下时「字被一整个的拉伸」，而其它组件
 * 都是「仅边缘折射」。本探针用真 Chrome 逐组件采集：
 *   ① 滤镜树结构（通道数 / scale / 色散 / 复合节点）
 *   ② 位移图幅值场：中心幅值 vs 环带幅值（centerRatio 是「整体拉伸」判据）
 *   ③ 24 方位环带 CV（均匀性）
 *   ④ 祖先链 backdrop root（折射层级）
 *   ⑤ 屏幕层按下/松手差分（文字中心带是否被动到）
 * 输出 /data/workspace/r63/audit.json，可复跑做前后对比。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const SITE = '/data/workspace/_site/md3e-try';
const OUT = '/data/workspace/r63';
const PORT = 5760;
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

/* 位移图幅值场分析 */
const PY = `import sys,json,math
from PIL import Image
import numpy as np
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
dev=np.hypot(a[...,0]-128,a[...,1]-128)
h,w=dev.shape;cx,cy=(w-1)/2,(h-1)/2;R=min(w,h)/2
def ring(lo,hi):
    v=[]
    for k in range(24):
        ang=2*math.pi*k/24;acc=[]
        for rr in np.linspace(lo,hi,9):
            for da in np.linspace(-.05,.05,7):
                x=int(round(cx+R*rr*math.cos(ang+da)));y=int(round(cy+R*rr*math.sin(ang+da)))
                if 0<=y<h and 0<=x<w:acc.append(dev[y,x])
        v.append(float(np.mean(acc)) if acc else 0)
    return v
inner=ring(.10,.45); bezel=ring(.72,.96)
im=float(np.mean(inner)); bm=float(np.mean(bezel))
out={'size':[w,h],'innerMean':round(im,2),'bezelMean':round(bm,2),
     'centerRatio':round(im/max(1,bm),4),
     'bezelCV':round(float(np.std(bezel)/max(1,bm)),4),
     'maxDev':float(dev.max()),
     'activeFrac':round(float((dev>2).mean()),4)}
print(json.dumps(out))`;
const analyze = (f) => JSON.parse(cp.execFileSync('python3', ['-c', PY, f], { encoding: 'utf8' }));

/* 屏幕差分：中心文字带 vs 边缘带 */
const PYD = `import sys,json
import numpy as np
from PIL import Image
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
b=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(float)
d=np.abs(a-b).mean(2);h,w=d.shape
cy,cx=h/2,w/2
center=d[int(cy-h*.18):int(cy+h*.18),int(cx-w*.30):int(cx+w*.30)]
edge=d[:int(h*.16),:].mean() if h>4 else 0
print(json.dumps({'shape':[w,h],'centerMean':round(float(center.mean()),2),
 'centerP90':round(float(np.percentile(center,90)),2),'allMean':round(float(d.mean()),2),
 'allMax':round(float(d.max()),2),'changed3':int((d>3).sum())}))`;
const diff = (x, y) => JSON.parse(cp.execFileSync('python3', ['-c', PYD, x, y], { encoding: 'utf8' }));

/* 组件定位：返回按压点 + 玻璃层选择器 */
const TARGETS = [
  { id: 'segmented-pill', label: '流体磁吸分段透镜胶囊',
    find: `document.querySelector('[role="tablist"][aria-label="流体磁吸分段透镜胶囊"]')`,
    point: (r) => [r.x + r.w * 0.22, r.y + r.h / 2],
    glass: `[data-md3e-glass-layer]` },
  { id: 'switch', label: '开关小球',
    find: `document.querySelector('[role="switch"]')`,
    point: (r) => [r.x + r.w / 2, r.y + r.h / 2],
    glass: `[data-md3e-transient-drop-id]` },
  { id: 'slider', label: '滑块拇指',
    find: `document.querySelector('[role="slider"]:not([data-md3e-wavy-playback])')`,
    point: (r) => [r.x + r.w * 0.34, r.y + r.h / 2],
    glass: `[data-md3e-transient-drop-id]` },
  { id: 'wavy', label: '波浪播放条竖柄',
    find: `document.querySelector('[data-md3e-wavy-playback="1"]')`,
    point: (r) => [r.x + r.w * 0.17, r.y + r.h / 2],
    glass: `[data-md3e-playback-thumb]` },
  { id: 'optical-puck', label: '光学折射台透镜圆盘（全孔径）',
    find: `document.querySelector('[data-md3e-optics-puck]') || document.querySelector('[role="slider"][aria-label*="透镜"]')`,
    point: (r) => [r.x + r.w / 2, r.y + r.h / 2],
    glass: `[data-md3e-glass-layer]` },
  { id: 'medium-disc', label: '光学介质台圆盘（全孔径）',
    find: `document.querySelector('[data-md3e-medium-disc]')`,
    point: (r) => [r.x + r.w / 2, r.y + r.h / 2],
    glass: `[data-md3e-glass-layer]` },
  { id: 'advanced-slider', label: '高级滑块玻璃手柄',
    find: `document.querySelector('[data-md3e-advanced-slider]')`,
    point: (r) => [r.x + r.w * 0.4, r.y + r.h / 2],
    glass: `[data-md3e-glass-layer]` },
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
    const entry = { id: t.id, label: t.label };
    try {
      const info = await page.evaluate(({ find }) => {
        const host = eval(find);
        if (!host) return null;
        host.scrollIntoView({ block: 'center' });
        const r = host.getBoundingClientRect();
        return { rect: { x: r.x, y: r.y, w: r.width, h: r.height } };
      }, { find: t.find });
      if (!info) { entry.error = 'host not found'; report.targets.push(entry); continue; }
      await page.waitForTimeout(400);
      /* 静止截图 */
      const clip = { x: Math.max(0, info.rect.x - 12), y: Math.max(0, info.rect.y - 12),
        width: info.rect.w + 24, height: info.rect.h + 24 };
      await page.screenshot({ path: `${OUT}/${t.id}_rest.png`, clip });
      /* 按压 */
      const [px, py] = t.point(info.rect);
      await page.mouse.move(px, py); await page.mouse.down(); await page.waitForTimeout(520);
      const snap = await page.evaluate(({ find, glass }) => {
        const host = eval(find);
        const els = [...host.querySelectorAll(glass), ...host.querySelectorAll('[data-md3e-transient-drop-id]')];
        const el = els.find((e) => /url\(/.test(getComputedStyle(e).backdropFilter)) || els[0];
        if (!el) return { hostBf: getComputedStyle(host).backdropFilter };
        const bf = getComputedStyle(el).backdropFilter;
        const m = bf.match(/url\(["']?#([^"')]+)/);
        const f = m ? document.getElementById(m[1]) : null;
        const img = f?.querySelector('feImage');
        const maps = f ? [...f.querySelectorAll('feDisplacementMap')] : [];
        const r = el.getBoundingClientRect();
        const chain = []; let n = el.parentElement;
        while (n && chain.length < 7) {
          const s = getComputedStyle(n);
          chain.push({ tag: n.tagName, bf: s.backdropFilter, filter: s.filter,
            iso: s.isolation, op: s.opacity, z: s.zIndex });
          n = n.parentElement;
        }
        return { hostBf: getComputedStyle(host).backdropFilter, bf, filterId: f?.id,
          tree: f ? [...f.children].map((x) => x.tagName) : [],
          channels: maps.length, scales: maps.map((x) => +x.getAttribute('scale')),
          sel: maps.map((x) => (x.getAttribute('xChannelSelector') || '') + (x.getAttribute('yChannelSelector') || '')),
          imgSize: img ? [img.getAttribute('width'), img.getAttribute('height')] : [],
          url: img?.getAttribute('href') || '',
          rect: { x: r.x, y: r.y, w: r.width, h: r.height,
            ow: el.offsetWidth, oh: el.offsetHeight },
          chain,
          state: host.querySelector('[data-md3e-glass]')?.getAttribute('data-md3e-glass-state'),
          layerState: host.querySelector('[data-md3e-glass-layer]')?.getAttribute('data-md3e-glass-layer') };
      }, { find: t.find, glass: t.glass });
      await page.screenshot({ path: `${OUT}/${t.id}_press.png`, clip });
      entry.snap = { ...snap, url: snap.url ? snap.url.slice(0, 30) + '…' : '' };
      if (snap.url) {
        const df = `${OUT}/${t.id}_disp.png`;
        fs.writeFileSync(df, Buffer.from(snap.url.split(',')[1], 'base64'));
        entry.disp = analyze(df);
      }
      await page.mouse.up(); await page.waitForTimeout(600);
      await page.screenshot({ path: `${OUT}/${t.id}_after.png`, clip });
      entry.diffPress = diff(`${OUT}/${t.id}_press.png`, `${OUT}/${t.id}_rest.png`);
      entry.diffAfter = diff(`${OUT}/${t.id}_after.png`, `${OUT}/${t.id}_rest.png`);
    } catch (e) { entry.error = String(e).slice(0, 300); }
    report.targets.push(entry);
  }
  fs.writeFileSync(`${OUT}/audit.json`, JSON.stringify(report, null, 2));
  console.log('=== §63 折射审计 ===');
  for (const e of report.targets) {
    console.log(`\n【${e.label}】${e.error ? 'ERROR ' + e.error : ''}`);
    if (e.snap) console.log('  bf:', e.snap.bf, '\n  tree:', JSON.stringify(e.snap.tree),
      '\n  channels:', e.snap.channels, 'scales:', JSON.stringify(e.snap.scales),
      '\n  imgSize:', JSON.stringify(e.snap.imgSize), 'local:', e.snap.rect?.ow + 'x' + e.snap.rect?.oh,
      '\n  hostBf:', e.snap.hostBf,
      '\n  ancestorRoots:', JSON.stringify((e.snap.chain || []).filter((c) => c.bf !== 'none' || c.iso === 'isolate')));
    if (e.disp) console.log('  DISP:', JSON.stringify(e.disp));
    if (e.diffPress) console.log('  pressDiff:', JSON.stringify(e.diffPress), 'afterDiff center:', e.diffAfter?.centerMean);
  }
  console.log('\njsErrors', jsErrors.length);
  await browser.close(); await new Promise((r) => server.close(r));
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
