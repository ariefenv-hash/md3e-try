/**
 * §75 P1 专项验收：单体真值口径三态表 + 7 通道色散角部调制
 * ---------------------------------------------------------------------------
 * 用户裁决：① 展台改事件驱动 ② 方向高光先试点再迁回 ③ 角部映色并入 P1。
 * 本脚本只验 P1：三态表（借/不借/只借判据，[K]/[R]/[C] 分层）与
 * 角部调制落地（角部强、边中弱、不拆 RGB、稳定态归零）。
 *
 * 判据：
 *  - 三态表 7 项齐全、每条带层级标签与锚点，且不把 [K]/[R]/[C] 写成官方常数
 *  - 源码：常量/权重函数/烘焙应用点/pair 透传/缓存分档/归一化倒数预算
 *  - 真 Chrome 解码相接帧 feImage 位移图：角部幅值 > 边中幅值（方向性）
 *  - 注入高色度底纹做映色档 vs 恒等档 A/B：色相不分散（无彩虹边）
 *  - 静止态与松手后矩阵恒等归零；零 JS 错误 / 零 HTTP>=400
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const OUT = '/data/workspace/r75p1';
const PORT = 5831, BASE = '/liquid-glass-lab/';
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  let f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  r.end(fs.readFileSync(f));
});
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 340) : '')); };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const PY = `
from PIL import Image
import numpy as np, json, sys
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)/255
b=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(float)/255
d=np.abs(a-b).max(2)*255
m=d>2
def hue(x):
    r,g,bl=x[...,0],x[...,1],x[...,2]
    mx=x.max(2); mn=x.min(2); df=np.maximum(mx-mn,1e-6)
    h=np.where(mx==r,(g-bl)/df,np.where(mx==g,2+(bl-r)/df,4+(r-g)/df))
    return (h*60+360)%360
n=int(m.sum())
if n==0:
    print(json.dumps({'n':0})); raise SystemExit
A=hue(a)[m]; B=hue(b)[m]
print(json.dumps({'n':n,
 'spreadA':float(np.percentile(A,90)-np.percentile(A,10)),
 'spreadB':float(np.percentile(B,90)-np.percentile(B,10)),
 'diffMean':float(d[m].mean())}))
`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  /* ---------- ① 三态表静态断言 ---------- */
  const tbl = read('docs/research/单体真值口径三态表.md');
  const rows = tbl.split('\n').filter((l) => /^\| [1-7] \|/.test(l));
  T(rows.length === 7, '① 三态表 7 项齐全', rows.length);
  T(rows.every((r) => /\*\*(借|只借|不借|只做)/.test(r)),
    '② 每项都有明确三态裁决（借/不借/只借判据/只做对照）');
  T(/\[K\]/.test(tbl) && /\[R\]/.test(tbl) && /\[C\]/.test(tbl) && /\[O\]/.test(tbl),
    '③ 四层证据标签齐全（官方语义/Kotlin 真源/第三方逆向/工程量级）');
  T(/element\.ts:472-476/.test(tbl) && /CombinedBackdrop\.kt/.test(tbl)
    && /methods-animation\.ts:48-49/.test(tbl) && /33 文件|锚点/.test(tbl),
    '④ 锚点带「仓库@分支:文件:行号」，可逐条回溯');
  T(/不是 Apple 公开常量|不是 Apple 官方常数|无官方依据/.test(tbl),
    '⑤ 明确否认把 [K]/[R]/[C] 写成官方常数（防误导）');

  /* ---------- ② 源码落地断言 ---------- */
  const k = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  const sp = read('scripts/unified-lab/src/glass/GlassFieldScope.tsx');
  T(/CORNER_DISPERSION_FLOOR = 0\.94/.test(k)
    && /CORNER_DISPERSION_GAIN = 0\.24/.test(k)
    && /export function cornerDispersionWeight/.test(k)
    && /CORNER_DISPERSION_FLOOR \+ CORNER_DISPERSION_GAIN/.test(k),
    '⑥ 角部权重为 [C] 工程量级：0.94 + 0.24·|u·v|，全域均值≈1');
  T(/if \(g\.chromaticBleed && mag > 0\)/.test(k)
    && /mag \*= cornerDispersionWeight/.test(k),
    '⑦ 只作用于映色档合并场的 mag，单体/大面折射逐值不变');
  T(/const invHx2 = 2 \/ dw/.test(k) && /const invHy2 = 2 \/ dh/.test(k),
    '⑧ 归一化倒数烘焙期预算，像素循环零除法（§44 热路径红线）');
  T(/chromaticBleed: routeAField/.test(k) && /routeA-bleedCorner/.test(k),
    '⑨ pair 位图透传映色档且 cacheKey 分档，不与旧位图串味');
  T(/R' = Y \+ g\(R−Y\)/.test(k)
    && /CHROMATIC_BLEED_GAIN = 1\.45/.test(k)
    && /CHROMATIC_BLEED_MIX = 0\.38/.test(k),
    '⑩ chromaGainMatrix 与 §74 增益/混合逐值未改（不动映色矩阵本身）');
  T(/chromaticBleed: neckMerge/.test(sp) && /setChromaticBleedGain\(filterRef\.current,/.test(sp),
    '⑪ 仍仅自由吸附合并场启用，稳定态归零链路未动');
  T(!/cornerDispersionWeight/.test(read('scripts/unified-lab/src/glass/edgeRefraction.ts')),
    '⑫ 角部权重未混入边缘契约（EDGE_REFRACTION 口径隔离）');

  /* ---------- ③ 真 Chrome ---------- */
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader',
      '--use-gl=angle', '--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 });
  const jsErrors = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status()); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/,
    (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));

  /* 对照构建：把角部权重两项置为恒等（floor=1, gain=0），其余源码逐字节相同。
     仅用于本次 A/B 的临时副本，不写入仓库、不上线。 */
  const CTRL = path.join(OUT, '_ctrl');
  fs.cpSync(path.join(ROOT, 'scripts/unified-lab/src'), path.join(CTRL, 'src'), { recursive: true });
  const kp = path.join(CTRL, 'src/glass/liquidGlassKernel.ts');
  const ks = fs.readFileSync(kp, 'utf8')
    .replace('CORNER_DISPERSION_FLOOR = 0.94', 'CORNER_DISPERSION_FLOOR = 1')
    .replace('CORNER_DISPERSION_GAIN = 0.24', 'CORNER_DISPERSION_GAIN = 0');
  T(ks.includes('CORNER_DISPERSION_FLOOR = 1') && ks.includes('CORNER_DISPERSION_GAIN = 0'),
    '⑫b 对照构建确为「无角部权重」版本（可证伪 A/B 的前提）');
  fs.writeFileSync(kp, ks);
  const ctrlJs = execFileSync('/data/workspace/.p4deps/node_modules/.bin/esbuild',
    ['src/main.tsx', '--bundle', '--format=iife', '--jsx=automatic', '--loader:.css=empty',
      '--define:process.env.NODE_ENV="production"', '--log-level=error'],
    { cwd: CTRL, maxBuffer: 16 * 1024 * 1024 }).toString();
  const page2 = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 });
  await page2.route('**/assets/index-merged.js',
    (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: ctrlJs }));
  await page2.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/,
    (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page2.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'networkidle' });
  await page2.waitForTimeout(1600);

  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1600);

  const gainOf = () => page.evaluate(() => {
    const cm = document.querySelector('feColorMatrix[data-md3e-chromatic-bleed="1"]');
    if (!cm) return null;
    const v = (cm.getAttribute('values') || '').trim().split(/\s+/).map(Number);
    return { gain: 1 + (v[0] - 1) / 0.7874 };
  });
  T(Math.abs((await gainOf()).gain - 1) < 0.02, '⑬ 静止态映色矩阵恒等（零常驻开销）');

  const cornerProbe = async (pg) => {
    await pg.locator('[data-md3e-glass-field="container"]').first().scrollIntoViewIfNeeded();
    await pg.waitForTimeout(300);
    await pg.evaluate(() => {
      const host = document.querySelector('[data-md3e-glass-field="container"]');
      if (host.querySelector('#s75-bg')) return;
      const d = document.createElement('div'); d.id = 's75-bg';
      d.style.cssText = 'position:absolute;inset:0;z-index:0;pointer-events:none;'
        + 'background:linear-gradient(90deg,#1f5fbf 0 34%,#f2efe9 34% 42%,'
        + '#238b57 42% 76%,#f2efe9 76% 100%);';
      host.insertBefore(d, host.firstChild);
    });
    await pg.waitForTimeout(350);
    const drops = await pg.evaluate(() => {
      const f = document.querySelector('[data-md3e-glass-field="container"]');
      return [...f.querySelectorAll('div')].filter((x) => {
        const r = x.getBoundingClientRect();
        return r.width > 60 && r.width < 100 && r.height > 60 && r.height < 100
          && x.className.toString().includes('rounded-full');
      }).map((e) => { const r = e.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    });
    const d0 = drops[0];
    await pg.mouse.move(d0.x, d0.y); await pg.mouse.down();
    await pg.mouse.move(d0.x + 55, d0.y, { steps: 6 });
    await pg.waitForTimeout(320);
    /* 解码真实成员级 feImage 位移图；按 |u·v| 相对分位分「角部向/边中向」两组，
       比较两组的位移幅值。与烘焙里 cornerDispersionWeight 的 u/v 同一归一化口径。 */
    return pg.evaluate(async () => {
      const fe = document.querySelector('filter feImage[data-md3e-field-member]');
      const href = fe?.getAttribute('href') || '';
      if (!href.startsWith('data:image/png;base64,')) return null;
      const img = new Image(); img.src = href; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const cx = c.getContext('2d'); cx.drawImage(img, 0, 0);
      const D = cx.getImageData(0, 0, c.width, c.height).data;
      const A = [];
      for (let y = 0; y < c.height; y++) {
        for (let x = 0; x < c.width; x++) {
          const i = (y * c.width + x) * 4;
          const amp = Math.max(Math.abs(D[i] - 128), Math.abs(D[i + 1] - 128));
          if (amp <= 3 || D[i + 3] === 0) continue;
          const u = Math.abs(x + 0.5 - c.width / 2) / (c.width / 2);
          const v = Math.abs(y + 0.5 - c.height / 2) / (c.height / 2);
          A.push([Math.min(1, u * v), amp]);
        }
      }
      if (A.length < 200) return { n: A.length };
      A.sort((p, q) => p[0] - q[0]);
      const q = Math.floor(A.length * 0.3);
      const lo = A.slice(0, q), hi = A.slice(-q);
      const avg = (z) => z.reduce((s, t) => s + t[1], 0) / z.length;
      return { n: A.length, lo: avg(lo), hi: avg(hi), ratio: avg(hi) / avg(lo),
        wMax: A[A.length - 1][0], w: c.width, h: c.height };
    });
  };
  const prod = await cornerProbe(page);
  const ctrl = await cornerProbe(page2);
  console.log('  角部调制 A/B:', JSON.stringify({ prod, ctrl }));
  T(prod && ctrl && prod.n > 2000 && ctrl.n > 2000,
    '⑭ 产品版与无权重对照版相接帧位移图都有足够折射像素',
    JSON.stringify({ prod: prod?.n, ctrl: ctrl?.n }));
  T(prod && ctrl && prod.w === ctrl.w && prod.h === ctrl.h,
    '⑮ 两版相接帧几何同尺寸（A/B 可归因，非采样错位）',
    JSON.stringify({ prod: [prod?.w, prod?.h], ctrl: [ctrl?.w, ctrl?.h] }));
  T(prod && ctrl && prod.ratio > ctrl.ratio * 1.02,
    '⑯ 角部向/边中向幅值比被权重抬高（cx·cy/hx·hy 调制的净效应，可证伪）',
    JSON.stringify({ prod: prod?.ratio, ctrl: ctrl?.ratio }));
  T(prod && ctrl && prod.ratio < ctrl.ratio * 1.6,
    '⑰ 角部增强受控（≤1.6×），几何位移整体量级守恒、不越 §70 轮廓',
    JSON.stringify({ prod: prod?.ratio, ctrl: ctrl?.ratio }));

  /* 映色档 vs 恒等档：双 id 克隆强制重绘，色相分散不增（无彩虹边） */
  await page.evaluate(() => {
    const src = document.querySelector('filter[id^="md3e-glass-field-"]');
    if (!src || document.getElementById('s75-on')) return;
    const on = src.cloneNode(true); on.id = 's75-on'; src.parentNode.appendChild(on);
    const off = src.cloneNode(true); off.id = 's75-off';
    off.querySelector('feColorMatrix[data-md3e-chromatic-bleed="1"]')
      .setAttribute('values', '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0');
    src.parentNode.appendChild(off);
    const l = document.querySelector('[data-md3e-glass-field-layer="merged"]');
    new MutationObserver(() => {
      const v = l.dataset.s75bf;
      if (v && l.style.backdropFilter !== v) {
        l.style.backdropFilter = v; l.style.webkitBackdropFilter = v;
      }
    }).observe(l, { attributes: true, attributeFilter: ['style'] });
  });
  const setBf = (id) => page.evaluate((x) => {
    const l = document.querySelector('[data-md3e-glass-field-layer="merged"]');
    const v = `url("#${x}")`;
    l.dataset.s75bf = v; l.style.backdropFilter = v; l.style.webkitBackdropFilter = v;
  }, id);
  const clip = await page.evaluate(() => {
    const host = document.querySelector('[data-md3e-glass-field="container"]');
    const r = host.getBoundingClientRect();
    return { x: Math.max(0, r.x + 60), y: Math.max(0, r.y + 20),
      width: Math.min(600, r.width - 120), height: Math.min(230, r.height - 40) };
  });
  const onP = `${OUT}/映色档_角部调制.png`;
  await setBf('s75-on'); await page.waitForTimeout(380);
  await page.screenshot({ path: onP, clip });
  const offP = `${OUT}/恒等档_同帧对照.png`;
  await setBf('s75-off'); await page.waitForTimeout(380);
  await page.screenshot({ path: offP, clip });
  const m = JSON.parse(execFileSync('python3', ['-c', PY, onP, offP], { encoding: 'utf8' }).trim().split('\n').pop());
  console.log('  映色 A/B:', JSON.stringify(m));
  T(m.n > 2000, '⑱ 角部调制后映色档仍与恒等档有显著可见差异', JSON.stringify(m));
  T(m.spreadA <= m.spreadB * 1.25,
    '⑲ 色相不分散、不产生与内容无关的彩虹边（保色相 YCC 口径未破）',
    JSON.stringify({ spreadA: m.spreadA, spreadB: m.spreadB }));

  await page.mouse.up(); await page2.mouse.up();
  await page.waitForFunction(() => {
    const cm = document.querySelector('filter[id^="md3e-glass-field-"] feColorMatrix[data-md3e-chromatic-bleed="1"]');
    return cm && Math.abs(Number((cm.getAttribute('values') || '').trim().split(/\s+/)[0]) - 1) < 0.01;
  }, { timeout: 5000 }).catch(() => {});
  T(Math.abs((await gainOf()).gain - 1) < 0.02, '⑳ 松手后映色无条件归零（角部权重不产生常驻色度）');
  T(jsErrors.length === 0, '㉑ 零 JS 错误', jsErrors.join(';'));
  T(bad.length === 0, '㉑ 零 HTTP≥400', bad.join(';'));

  console.log(`§75 P1 验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
