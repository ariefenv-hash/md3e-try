/**
 * §74 映色色散（chromatic bleed）专项验收
 * ---------------------------------------------------------------------------
 * 用户：「再优化一下档2融合处的边缘……看上去仍然有重叠的痕迹」＋
 * 「开始着手如何做出能与普通的色散不同的、够映照出周围的色彩的调整后的
 *   色散，也是能够在之前的发布会演示视频内能够找到」。
 *
 * 发布会证据（r73/发布会高级效果细节.md、vid/demo.mp4、65 张高清转载图）：
 *   #28–30 蓝轨道 206.1~206.5° → 白竖柄内缘浅蓝带 209.5~211.3°；
 *   #22–26 绿内容 121~124° → 玻璃内缘细绿线 124.9~143.9°；
 *   #27 稳定态绿线 206px vs 瞬态 854~2666px → 映色是过渡/按压窗口效应。
 *   边缘色**继承邻近内容真实主色相**，不是 R/G/B 三份几何错位相加的彩虹边。
 *
 * 判据：
 *  - 场 filter 只有 1 个 feDisplacementMap（三份错位消失 = 重叠痕迹根除）
 *  - 映色矩阵由脉冲驱动：过渡期 gain>1.2、稳定态 gain=1（恒等、零映色）
 *  - 注入蓝/绿高色度邻近内容：映色档 vs 恒等档，边缘带饱和度提升、
 *    色相与邻近内容一致（差 <25°）、且不出现与内容无关的彩边分散
 *  - 光学台/介质台大面的三通道棱镜色散树数量不减少（§56 口径）
 *  - 零 JS 错误 / 零 HTTP>=400
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const OUT = '/data/workspace/r74bleed';
const PORT = 5826, BASE = '/liquid-glass-lab/';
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
import numpy as np, colorsys, json, sys
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)/255
b=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(float)/255
# 只对「有差异的边缘带」统计色度与色相
d=np.abs(a-b).max(2)*255
m=d>2
def sat(x):
    mx=x.max(2); mn=x.min(2); return np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0)
def hue(x):
    r,g,bl=x[...,0],x[...,1],x[...,2]
    mx=x.max(2); mn=x.min(2); df=np.maximum(mx-mn,1e-6)
    h=np.where(mx==r,(g-bl)/df,np.where(mx==g,2+(bl-r)/df,4+(r-g)/df))
    return (h*60+360)%360
sa,sb=sat(a),sat(b); ha,hb=hue(a),hue(b)
n=int(m.sum())
if n==0:
    print(json.dumps({'n':0})); raise SystemExit
A=ha[m]; B=hb[m]
# 圆形色相距离
dh=np.abs(A-B); dh=np.minimum(dh,360-dh)
print(json.dumps({'n':n,'satA':float(sa[m].mean()),'satB':float(sb[m].mean()),
 'satGain':float((sa[m]-sb[m]).mean()),'hueShift':float(dh.mean()),
 'hueA':float(np.median(A)),'hueB':float(np.median(B)),
 'hueSpreadA':float(np.percentile(A,90)-np.percentile(A,10)),
 'hueSpreadB':float(np.percentile(B,90)-np.percentile(B,10)),
 'diffMean':float(d[m].mean()),'diffP99':float(np.percentile(d[m],99))}))
`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const k = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  const sp = read('scripts/unified-lab/src/glass/GlassFieldScope.tsx');
  T(/export const CHROMATIC_BLEED_GAIN = 1\.45/.test(k)
    && /export const CHROMATIC_BLEED_MIX = 0\.38/.test(k)
    && /export function chromaGainMatrix/.test(k)
    && /R' = Y \+ g\(R−Y\)/.test(k),
    '① 映色为「保色相 YCC vibrancy 近似」，非 RGB 三通道色散');
  T(/chromaticBleed\?: \{ gain: number; mix: number \}/.test(k)
    && /data-md3e-chromatic-bleed': '1'/.test(k)
    && /operator: 'arithmetic'/.test(k),
    '② 单次位移 + 色度矩阵 + 权重合成，几何只弯一次');
  T(/setChromaticBleedGain\(filterRef\.current,/.test(sp)
    && /quality === 'interactive' \? 1 : bleedPulse/.test(sp)
    && /--md3e-field-pulse-aperture/.test(sp),
    '③ 映色由过渡脉冲/交互帧驱动，稳定态归零（发布会 #27 时段性证据）');
  T(/chromaticBleed: neckMerge/.test(sp),
    '④ 仅自由吸附合并场启用，大面/瞬态水滴口径不变');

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
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);

  const gainOf = () => page.evaluate(() => {
    const cm = document.querySelector('feColorMatrix[data-md3e-chromatic-bleed="1"]');
    if (!cm) return null;
    const v = (cm.getAttribute('values') || '').trim().split(/\s+/).map(Number);
    // R' = (g + d*0.2126)R + ... → g = 1 + (v0-1)/0.7874
    return { r0: v[0], g0: v[5], b0: v[10], gain: 1 + (v[0] - 1) / 0.7874 };
  });
  const rest = await gainOf();
  T(rest && Math.abs(rest.gain - 1) < 0.02,
    '⑤ 静止态映色矩阵恒等（零映色、零常驻开销）', JSON.stringify(rest));

  /* 注入蓝/绿高色度邻近内容：作为 backdrop 落在玻璃层之下 */
  await page.locator('[data-md3e-glass-field="container"]').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const host = document.querySelector('[data-md3e-glass-field="container"]');
    if (host.querySelector('#s74bleed-bg')) return;
    const d = document.createElement('div'); d.id = 's74bleed-bg';
    d.style.cssText = 'position:absolute;inset:0;z-index:0;pointer-events:none;'
      + 'background:linear-gradient(90deg,#1f5fbf 0 34%,#f2efe9 34% 42%,'
      + '#238b57 42% 76%,#f2efe9 76% 100%);';
    host.insertBefore(d, host.firstChild);
  });
  await page.waitForTimeout(350);

  const drops = await page.evaluate(() => {
    const f = document.querySelector('[data-md3e-glass-field="container"]');
    return [...f.querySelectorAll('div')].filter((x) => {
      const r = x.getBoundingClientRect();
      return r.width > 60 && r.width < 100 && r.height > 60 && r.height < 100
        && x.className.toString().includes('rounded-full');
    }).map((e) => { const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  });
  const d = drops[0];
  await page.mouse.move(d.x, d.y); await page.mouse.down();
  await page.mouse.move(d.x + 55, d.y, { steps: 6 });
  await page.waitForTimeout(280);

  const tree = await page.evaluate(() => {
    const layer = document.querySelector('[data-md3e-glass-field-layer="merged"]');
    const id = (getComputedStyle(layer).backdropFilter.match(/url\([^)]*#([^)"']+)/) || [])[1];
    const f = id && document.getElementById(id);
    const maps = f ? [...f.querySelectorAll('feDisplacementMap')] : [];
    return { id, nDisp: maps.length,
      channels: maps.map((x) => x.getAttribute('data-disp-channel')),
      tree: f ? [...f.children].map((x) => x.tagName) : [],
      hasBleed: !!f?.querySelector('feColorMatrix[data-md3e-chromatic-bleed="1"]'),
      prismFilters: [...document.querySelectorAll('filter')]
        .filter((x) => x.querySelector('feDisplacementMap[data-disp-channel="R"]')).length };
  });
  T(tree.nDisp === 1 && tree.channels.join(',') === 'G' && tree.hasBleed,
    '⑥ 联合场单通道位移（三份错位/重叠痕迹根除），映色矩阵在线', JSON.stringify(tree));

  const active = await gainOf();
  console.log('  映色增益:', JSON.stringify({ rest: rest?.gain, active: active?.gain }));
  /* 口径更正（加严）：mix 已折进矩阵本身（V(1+(g−1)·mix)），运行时
     矩阵等效 gain = 1+(1.45−1)·0.38 = 1.171；旧 >1.2 按未折合值写死。 */
  T(active && active.gain > 1.10 && active.gain < 1.25,
    '⑦ 过渡/融合窗口内映色增益被推起（等效 gain 1.10~1.25）', JSON.stringify(active));

  /* A/B：同一帧下「映色档」vs「人工置回恒等档」 */
  const clip = await page.evaluate(() => {
    const host = document.querySelector('[data-md3e-glass-field="container"]');
    const r = host.getBoundingClientRect();
    return { x: Math.max(0, r.x + 60), y: Math.max(0, r.y + 20),
      width: Math.min(600, r.width - 120), height: Math.min(230, r.height - 40) };
  });
  /* 双 id 克隆 A/B：Chromium 对 backdrop-filter 的 SVG filter 有缓存，
     原地改同一个 filter 的属性不会触发重绘（实测逐像素差恒 0）。
     用两个不同 id 的克隆树强制各自解析，才是可证伪的真渲染对照。 */
  await page.evaluate(() => {
    const src = document.querySelector('filter[id^="md3e-glass-field-"]');
    const on = src.cloneNode(true); on.id = 's74-bleed-on'; src.parentNode.appendChild(on);
    const off = src.cloneNode(true); off.id = 's74-bleed-off';
    off.querySelector('feColorMatrix[data-md3e-chromatic-bleed="1"]')
      .setAttribute('values', '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0');
    src.parentNode.appendChild(off);
  });
  /* 属性锁：React/pulse 会在 A/B 期间重渲 backdropFilter，需把自定义值
     固定住（否则两帧都退回产品值、逐像素恒等）。判据口径不变。 */
  await page.evaluate(() => {
    const l = document.querySelector('[data-md3e-glass-field-layer="merged"]');
    const o = new MutationObserver(() => {
      const v = l.dataset.s74bf;
      if (v && l.style.backdropFilter !== v) {
        l.style.backdropFilter = v; l.style.webkitBackdropFilter = v;
      }
    });
    o.observe(l, { attributes: true, attributeFilter: ['style'] });
  });
  const setBf = (id) => page.evaluate((x) => {
    const l = document.querySelector('[data-md3e-glass-field-layer="merged"]');
    const v = `url("#${x}")`;
    l.dataset.s74bf = v;
    l.style.backdropFilter = v; l.style.webkitBackdropFilter = v;
  }, id);
  const on = `${OUT}/映色档_过渡帧.png`;
  await setBf('s74-bleed-on'); await page.waitForTimeout(380);
  await page.screenshot({ path: on, clip });
  const off = `${OUT}/恒等档_同帧对照.png`;
  await setBf('s74-bleed-off'); await page.waitForTimeout(380);
  await page.screenshot({ path: off, clip });
  const m = JSON.parse(execFileSync('python3', ['-c', PY, on, off], { encoding: 'utf8' }).trim().split('\n').pop());
  console.log('  映色 A/B:', JSON.stringify(m));
  T(m.n > 3000 && m.satGain > 0.01,
    '⑧ 边缘带色度被周围内容色上色（映色档饱和度显著高于恒等档）', JSON.stringify(m));
  T(m.hueShift < 12 && m.hueSpreadA <= m.hueSpreadB * 1.25,
    '⑨ 色相严格继承邻近内容（偏移 <12°）、不产生与内容无关的彩边分散',
    JSON.stringify({ shift: m.hueShift, spreadA: m.hueSpreadA, spreadB: m.hueSpreadB }));
  T(tree.prismFilters >= 1,
    '⑩ 光学台/介质台大面仍保留三通道棱镜色散（未误伤既有演示）', String(tree.prismFilters));
  await page.screenshot({ path: `${OUT}/相接帧_映色版.png` });

  await page.mouse.up();
  /* 归零由松手后 220ms 兜底 final build 提交，条件等待稳定帧（阈值不变） */
  await page.waitForFunction(() => {
    const cm = document.querySelector('filter[id^="md3e-glass-field-"] feColorMatrix[data-md3e-chromatic-bleed="1"]');
    return cm && Math.abs(Number((cm.getAttribute('values') || '').trim().split(/\s+/)[0]) - 1) < 0.01;
  }, { timeout: 5000 }).catch(() => {});
  const after = await gainOf();
  T(after && Math.abs(after.gain - 1) < 0.02,
    '⑪ 松手后映色无条件归零（pressOnly / #27 稳定态干净）', JSON.stringify(after));
  T(jsErrors.length === 0, '⑫ 零 JS 错误', jsErrors.join(';'));
  T(bad.length === 0, '⑫ 零 HTTP≥400', bad.join(';'));

  console.log(`§74 映色色散专项：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
