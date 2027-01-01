/**
 * §66 验收：开关按下抬起的胶囊透镜视口（形状轴 / 时段 / 内容滑移）
 * ---------------------------------------------------------------------------
 * 用户：「为什么我们做出来的按下之后放大的开关效果，是不是又弄错了折射的
 * 设计方案。看起来甚至没有任何的折射」。
 *
 * 三处错配的修复判据：
 *  载体 —— 位移图/玻璃视口 37×24=1.542 连续圆角胶囊（方位 CV 0.19），
 *          不再是 28×28 各向同性圆环（方位 CV 0.054）；
 *  时段 —— 按住期间 backdrop url 常驻（DOWN+300ms 仍挂），松手零残留；
 *  内容 —— 勾叉图标在框内随手指相对滑移，rubberBand 收束 ±9px。
 * AOSP 24→28dp 圆形 thumb 真值、竖柄 1.50、滑块拇指 1.38 均不受波及。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try', OUT = '/data/workspace/r66', PORT = 5770;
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
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 340) : '')); };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const PYMAP = `import sys,json,math
from PIL import Image
import numpy as np
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
dev=np.hypot(a[...,0]-128,a[...,1]-128)
h,w=dev.shape;cx,cy=(w-1)/2,(h-1)/2;R=min(w,h)/2
ys,xs=np.mgrid[0:h,0:w]
# 24 方位峰值半径（射线连续采样，胶囊长轴方向更远）
pr=[];pv=[]
for k in range(24):
    ang=2*math.pi*k/24;best=(0,0)
    for t in np.arange(1,20,.25):
        ix,iy=int(round(cx+t*math.cos(ang))),int(round(cy+t*math.sin(ang)))
        if 0<=ix<w and 0<=iy<h and dev[iy,ix]>best[1]: best=(t,dev[iy,ix])
    pr.append(best[0]);pv.append(best[1])
pr=np.array(pr);pv=np.array(pv)
right=float(dev[:,int(cx)+1:].mean());left=float(dev[:,:int(cx)].mean())
bottom=float(dev[int(cy)+1:,:].mean());top=float(dev[:int(cy),:].mean())
print(json.dumps({'size':[w,h],'aspect':round(w/h,3),
 'peakRadiusCV':round(float(pr.std()/max(1,pr.mean())),4),
 'peakAmpCV':round(float(pv.std()/max(1,pv.mean())),4),
 'longShort':round(float(pr.max()/max(1,pr.min())),3),
 'center':round(float(dev[np.hypot(xs-cx,ys-cy)<5].mean()),2),
 'peak':round(float(dev.max()),2),
 'lrRatio':round(left/max(.01,right),3),'tbRatio':round(top/max(.01,bottom),3),
 'activeFrac':round(float((dev>2).mean()),4)}))`;
const mapInfo = (f) => JSON.parse(cp.execFileSync('python3', ['-c', PYMAP, f], { encoding: 'utf8' }));

(async () => {
  /* ---------------- ① 静态红线 ---------------- */
  const cb = read('scripts/unified-lab/src/glass/controlBridge.tsx');
  const k = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  const sw = read('scripts/unified-lab/src/components/AospExpressiveSwitch.tsx');
  const mt = read('scripts/unified-lab/src/glass/motionTransitions.ts');
  T(/export const LENS_ASPECT = 37 \/ 24/.test(cb), '① 视口宽高比取真源 37/24=1.542');
  T(/corner\?: 'squircle' \| 'round' \| 'capsule'/.test(k)
    && /const continuousCorner = g\.corner === 'capsule'/.test(k), '① 内核新增连续圆角胶囊形制');
  T(/CONTINUOUS_CORNER_K = 1\.5286649465560913/.test(k)
    && /Math\.cbrt\(qx \* x2 \+ qy \* y2\)/.test(k), '① 角部场用 n=3 超椭圆 + cbrt，无 Math.pow（§44 红线）');
  T(/var\(--md3e-lens-w, \$\{thumbSize\}px\)/.test(sw)
    && /var\(--md3e-lens-h, \$\{thumbSize\}px\)/.test(sw), '① 组件以 var() 消费视口尺寸，React 重渲不争写');
  T(/translateX\(var\(--md3e-lens-shift, 0px\)\)/.test(sw), '① 框内内容滑移接线');
  T(/rubberBand\(dx, LENS_SHIFT_MAX\)/.test(cb), '① 滑移由 rubberBand 渐近收束');
  T(/isLensTarget \? 'capsule' : 'round'/.test(cb), '① 仅透镜走 capsule，其余瞬态水滴口径不变');
  T(/export const PLAYBACK_THUMB_GLASS_SCALE = 1\.50/.test(mt)
    && /export const CONTROL_THUMB_GLASS_SCALE = 1\.38/.test(mt), '① 竖柄 1.50 / 通用 1.38 未被波及');

  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const jsErrors = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url().slice(-80)); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/liquid-glass-lab/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const host = page.locator('[role="switch"]').first();
  await host.scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
  const b = await host.boundingBox();
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2;

  const state = () => page.evaluate(() => {
    const e = document.querySelector('[role="switch"]');
    const t = e.querySelector('span');
    const f = t.dataset.md3eTransientDropId ? document.getElementById(t.dataset.md3eTransientDropId) : null;
    const r = t.getBoundingClientRect();
    return {
      w: +r.width.toFixed(2), h: +r.height.toFixed(2),
      lensW: t.style.getPropertyValue('--md3e-lens-w'),
      lensH: t.style.getPropertyValue('--md3e-lens-h'),
      shift: t.style.getPropertyValue('--md3e-lens-shift'),
      attr: t.getAttribute('data-md3e-lens'),
      dropScale: t.style.getPropertyValue('--md3e-transient-drop-scale'),
      backdrop: getComputedStyle(t).backdropFilter,
      filter: f ? { id: f.id, w: +f.getAttribute('width'), h: +f.getAttribute('height'),
        tree: [...f.children].map((n) => n.tagName), img: f.querySelector('feImage')?.getAttribute('href') || '' } : null,
      children: e.children.length,
      lensNodes: document.querySelectorAll('[data-md3e-lens]').length,
      drops: document.querySelectorAll('[data-md3e-transient-drop-id]').length,
    };
  });

  /* ---------------- ② 静止零开销 ---------------- */
  const rest = await state();
  T(rest.backdrop === 'none' && rest.drops === 0 && rest.lensNodes === 0,
    '② 静止扁平：零 url 滤镜 / 零透镜残留', JSON.stringify(rest));
  T(rest.w === 24 && rest.h === 24, '② 静止仍是 AOSP 24dp 圆形 thumb', JSON.stringify([rest.w, rest.h]));

  /* ---------------- ③ 按住：胶囊视口 + 单层 url ---------------- */
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.waitForTimeout(350);
  const down = await state();
  T(down.filter && down.filter.w === 37 && down.filter.h === 24,
    '③ 位移图视口 37×24（1.542 胶囊），不再是 28×28 圆', JSON.stringify(down.filter));
  T(down.filter && down.filter.tree.length === 2 && down.filter.tree[1] === 'feDisplacementMap',
    '③ §48/§58 滤镜树仍是 feImage + 单 feDisplacementMap', JSON.stringify(down.filter?.tree));
  T(down.children === 2 && down.lensNodes === 1,
    '③ 未新增 DOM 层（伪变量驱动），§48 两层裁决保持', JSON.stringify({ c: down.children, n: down.lensNodes }));
  T(/url\(/.test(down.backdrop) && /saturate/.test(down.backdrop),
    '③ 按住期 backdrop 单层 url 折射真实挂载', down.backdrop);
  T(down.lensW === '37px' && down.lensH === '24px' && down.attr === '1',
    '③ 视口尺寸变量与激活态写入', JSON.stringify([down.lensW, down.lensH, down.attr]));
  /* CSS var() 重算与 React isPressed 重渲可能错开一帧，按条件等待而非固定 sleep */
  await page.waitForFunction(() => {
    const t = document.querySelector('[role="switch"] span');
    const r = t?.getBoundingClientRect();
    return !!r && r.width > 50 && r.height > 33;
  }, { timeout: 4000 }).catch(() => {});
  const shaped = await state();
  T(shaped.w > 50 && shaped.h > 33 && shaped.w / shaped.h > 1.5,
    '③ 放大态呈胶囊而非圆（宽高比 >1.5）', JSON.stringify([shaped.w, shaped.h]));

  // 提取实际 feImage 位图并量化形状
  const b64 = down.filter.img.split(',')[1];
  const mapFile = path.join(OUT, 'capsule_map.png');
  if (b64) fs.writeFileSync(mapFile, Buffer.from(b64, 'base64'));
  const mi = b64 ? mapInfo(mapFile) : null;
  T(mi && mi.size[0] === 37 && mi.size[1] === 24, '③ feImage 位图与滤镜视口逐尺寸一致', JSON.stringify(mi?.size));
  T(mi && mi.peakRadiusCV >= 0.12 && mi.longShort >= 1.4,
    '③ 形状轴：24 方位峰值半径 CV ≥0.12（圆为 0.054），长/短 ≥1.4', JSON.stringify(mi));
  T(mi && mi.center / Math.max(1, mi.peak) <= 0.02 && Math.abs(mi.lrRatio - 1) < 0.05
    && Math.abs(mi.tbRatio - 1) < 0.05,
    '③ 中心仍清透、左右/上下对称无偏心', JSON.stringify(mi));

  /* ---------------- ④ 时段：按住期常驻 ---------------- */
  await page.waitForTimeout(400);
  const held = await state();
  T(/url\(/.test(held.backdrop) && held.w > 50,
    '④ 时段轴：按住 750ms 后「放大态 + url 折射」仍同在（不再分离）', JSON.stringify({ bd: held.backdrop, w: held.w }));

  /* ---------------- ⑤ 内容滑移 ---------------- */
  await page.mouse.move(cx + 16, cy, { steps: 4 }); await page.waitForTimeout(120);
  const shifted = await state();
  const sv = parseFloat(shifted.shift || '0');
  T(Math.abs(sv) > 0.2 && Math.abs(sv) <= 9,
    '⑤ 框内内容相对滑移生效且未越 rubberBand 上限', JSON.stringify({ shift: shifted.shift }));

  /* ---------------- ⑥ 截图折射可见度 ---------------- */
  await page.evaluate(() => {
    const e = document.querySelector('[role="switch"]');
    const d = document.createElement('div');
    d.setAttribute('data-audit-stripe', '1');
    /* 二维棋盘而非竖条纹：胶囊上下长边的位移是 y 方向，竖条纹对 y 位移
       不可见，会低估折射（差分只剩左右两端）。棋盘让 x/y 两向都可判读。 */
    d.style.cssText = 'position:absolute;inset:0;z-index:5;pointer-events:none;' +
      'background:repeating-conic-gradient(#111 0% 25%, #f5f5f5 0% 50%) 0 0 / 6px 6px;';
    e.appendChild(d);
  });
  await page.waitForTimeout(300);
  const clip = { x: b.x - 70, y: b.y - 70, width: b.width + 140, height: b.height + 140 };
  const onBd = await page.evaluate(() =>
    getComputedStyle(document.querySelector('[role="switch"] span')).backdropFilter);
  await page.screenshot({ path: path.join(OUT, 'lens_on.png'), clip });
  /* 用 setProperty 覆盖（与桥同一写入方式），并复核 computed 确已去掉 url */
  await page.evaluate(() => {
    const t = document.querySelector('[role="switch"] span');
    /* 桥同时写标准与 -webkit 别名，A/B 必须一并覆盖，否则 Chrome 仍用旧的 url */
    t.style.setProperty('backdrop-filter', 'blur(0.25px) saturate(1.45)');
    t.style.setProperty('-webkit-backdrop-filter', 'blur(0.25px) saturate(1.45)');
  });
  await page.waitForTimeout(250);
  const offDiag = await page.evaluate(() => {
    const t = document.querySelector('[role="switch"] span');
    return { bd: getComputedStyle(t).backdropFilter,
      inline: t.style.getPropertyValue('backdrop-filter'),
      webkit: t.style.getPropertyValue('-webkit-backdrop-filter'),
      webkitComputed: getComputedStyle(t).getPropertyValue('-webkit-backdrop-filter') };
  });
  const offBd = offDiag.bd;
  T(/url\(/.test(onBd) && !/url\(/.test(offBd),
    '⑥ A/B 实验口径有效：on 含 url / off 已去 url', JSON.stringify({ onBd, offDiag }));
  await page.screenshot({ path: path.join(OUT, 'lens_off.png'), clip });
  const afterBd = await page.evaluate(() =>
    getComputedStyle(document.querySelector('[role="switch"] span')).backdropFilter);
  T(!/url\(/.test(afterBd), '⑥ 截图期间 url 未被桥重绑', afterBd);
  const PYD = `import sys,json
import numpy as np
from PIL import Image
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
b=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(float)
d=np.abs(a-b).mean(2)
print(json.dumps({'mean':round(float(d.mean()),2),'p99':round(float(np.percentile(d,99)),2),
 'changed':int((d>20).sum())}))`;
  const di = JSON.parse(cp.execFileSync('python3', ['-c', PYD,
    path.join(OUT, 'lens_on.png'), path.join(OUT, 'lens_off.png')], { encoding: 'utf8' }));
  T(di.p99 > 60 && di.changed > 300,
    '⑥ 真截图 A/B：胶囊位移图确实弯折背后内容（p99>60 / >300 像素变化）', JSON.stringify(di));
  await page.evaluate(() => {
    const t = document.querySelector('[role="switch"] span');
    t.style.removeProperty('backdrop-filter');
    t.style.removeProperty('-webkit-backdrop-filter');
  });

  /* ---------------- ⑦ 松手回扁平 ---------------- */
  await page.mouse.up();
  await page.waitForFunction(() => {
    const t = document.querySelector('[role="switch"] span');
    const r = t?.getBoundingClientRect();
    return !!r && Math.abs(r.width - 24) < 0.6;
  }, { timeout: 4000 }).catch(() => {});
  const up = await state();
  T(up.backdrop === 'none' && up.drops === 0 && up.lensNodes === 0 && !up.attr
    && !up.lensW && !up.lensH && !up.shift,
    '⑦ 松手零残留：滤镜 / 视口变量 / 内容滑移一并撤销', JSON.stringify(up));
  T(Math.abs(up.w - 24) < 0.6 && Math.abs(up.h - 24) < 0.6,
    '⑦ 松手回到 AOSP 24dp 圆（亚像素容差 0.6）', JSON.stringify([up.w, up.h]));
  T(jsErrors.length === 0, '⑧ 零 JS 错误', jsErrors.join(';'));
  T(bad.length === 0, '⑧ 零 HTTP≥400', bad.slice(0, 3).join(';'));

  console.log(`§66 胶囊透镜视口（形状轴 / 时段 / 内容滑移）验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
