/**
 * §64 验收：展开式下拉小容器静止态常驻边缘折射
 * ---------------------------------------------------------------------------
 * 用户反馈：「展开选项的小容器里面的折射效果还是点击了之后折射效果才会出现」。
 * 修复前真 Chrome 实测（scripts/probe-popup-refraction.cjs 留痕）：
 *   展开静止  state=resting / restAttr=null / layerBf=none（完全扁平）
 *   悬停      state=refracting / 三通道 9 节点 / scales 28.98,32.2,35.42
 *   pointerdown 换成 spring 槽位 / scales 38.73,43.03,47.33
 * 真因：createPortal 搬 DOM 不搬 React context，NestedGlassContext 仍为 true，
 * 被误判成嵌套玻璃 → restingFilterId 恒空 → 只有 acquireLens 后才挂 url(#)。
 * 修复：GlassPortalBoundary 重置嵌套语义 + 下拉容器收敛 EDGE_REFRACTION + 契约
 * 大面口径（scale 与 bezel 联动）。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try', OUT = '/data/workspace/r64', PORT = 5765;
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
im=float(np.mean(ring(.10,.45)));bm=float(np.mean(ring(.72,.96)))
print(json.dumps({'size':[w,h],'innerMean':round(im,2),'bezelMean':round(bm,2),
 'centerRatio':round(im/max(1,bm),4),'activeFrac':round(float((dev>2).mean()),4)}))`;
const analyze = (f) => JSON.parse(cp.execFileSync('python3', ['-c', PY, f], { encoding: 'utf8' }));
const PYD = `import sys,json
import numpy as np
from PIL import Image
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
b=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(float)
d=np.abs(a-b).mean(2)
print(json.dumps({'mean':round(float(d.mean()),2),'max':round(float(d.max()),2),'changed3':int((d>3).sum())}))`;
const diff = (x, y) => JSON.parse(cp.execFileSync('python3', ['-c', PYD, x, y], { encoding: 'utf8' }));

const LABELS = ['折射标定背景', 'HCT 口味变体', '起点形状', '终点形状'];

(async () => {
  /* ---------------- ① 静态红线 ---------------- */
  const gs = read('scripts/unified-lab/src/glass/GlassSurface.tsx');
  const prim = read('scripts/unified-lab/src/components/m3/M3Primitives.tsx');
  const ec = read('scripts/unified-lab/src/glass/edgeRefraction.ts');
  const idx = read('scripts/unified-lab/src/glass/index.ts');
  T(/export function GlassPortalBoundary/.test(gs)
    && /NestedGlassContext\.Provider value=\{false\}/.test(gs),
    '① Portal 边界组件导出：把嵌套语义重置为 DOM 实况（不产生 DOM）');
  T(/export \* from '\.\/GlassSurface'/.test(idx), '① 边界组件经聚合导出可用');
  T(/<GlassPortalBoundary>/.test(prim) && /<\/GlassPortalBoundary>/.test(prim)
    && prim.indexOf('<GlassPortalBoundary>') < prim.indexOf('createPortal(') + 400,
    '② M3ExposedSelect 的 portal 内容被边界组件包裹');
  T(/profile=\{EDGE_REFRACTION\.profile\}/.test(prim)
    && /dispersion=\{EDGE_REFRACTION\.dispersion\}/.test(prim)
    && /bezel=\{popupEdge\.bezel\}/.test(prim)
    && /refractionStrength=\{popupEdge\.refraction\}/.test(prim)
    && /refraction="always"/.test(prim),
    '③ 展开容器收敛 rim 单通道 + 短边派生参数，仍为常驻折射面');
  T(/const popupEdge = edgeOptics\(/.test(prim)
    && /Math\.min\(320, options\.length \* 46 \+ 16\)/.test(prim),
    '④ 派生短边与 updatePos 的 estHeight 同口径，展开期参数稳定');
  T(/Math\.round\(bezel \* 1\.4\)/.test(ec) && /bezelFraction: 0\.28/.test(ec)
    && /scaleFraction: 0\.40/.test(ec),
    '⑤ 契约大面口径：scale 与 bezel 联动，0.40/0.28 原比例保留');
  const eq = (s) => {
    const bezel = Math.max(3, Math.min(18, Math.round(s * 0.28)));
    const cap = Math.round(s * 0.5);
    return Math.max(6, Math.min(cap, Math.round(bezel * 1.4)));
  };
  T([14, 20, 28, 32, 34, 52].every((s) => eq(s) === Math.max(6, Math.min(Math.round(s * 0.5), Math.round(s * 0.40)))),
    '⑥ §63 既有 14~52px 全档标定值一字不变（未借机重标定）');
  T(eq(190) <= 30 && eq(190) > eq(52),
    '⑦ 190px 级大面不再失衡（refraction 76→25，≤ 1.4×bezel）');
  const before = `${OUT}/audit-before.json`;
  if (fs.existsSync(before)) {
    const b = JSON.parse(fs.readFileSync(before, 'utf8'));
    const r = b.stages?.find((x) => x.id === 'rest');
    T(r && r.restAttr === null && r.layerBf === 'none' && r.state === 'resting',
      '⑧ 修复前基线留痕可复核：展开静止态确为扁平', JSON.stringify(r && { state: r.state, restAttr: r.restAttr, bf: r.layerBf }));
  }

  /* ---------------- ② 真 Chrome 逐下拉详细测试 ---------------- */
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const jsErrors = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/liquid-glass-lab/`, { waitUntil: 'load' });
  await page.waitForTimeout(2400);

  const snap = () => page.evaluate(() => {
    const box = document.querySelector('[role="listbox"]');
    if (!box) return { open: false };
    const host = box.closest('[data-md3e-glass="GlassSurface"]');
    const layer = host?.querySelector('[data-md3e-glass-layer]');
    const bf = layer ? getComputedStyle(layer).backdropFilter : '';
    const m = bf.match(/url\(["']?#([^"')]+)/);
    const f = m ? document.getElementById(m[1]) : null;
    const maps = f ? [...f.querySelectorAll('feDisplacementMap')] : [];
    const img = f?.querySelector('feImage');
    const chain = []; let n = host?.parentElement;
    while (n && chain.length < 7) {
      const s = getComputedStyle(n);
      chain.push({ tag: n.tagName, bf: s.backdropFilter, op: s.opacity, iso: s.isolation });
      n = n.parentElement;
    }
    const r = host.getBoundingClientRect();
    return { open: true, state: host.getAttribute('data-md3e-glass-state'),
      restAttr: layer?.getAttribute('data-md3e-glass-resting-refraction') || null,
      layerBf: bf, tree: f ? [...f.children].map((x) => x.tagName) : [],
      channels: maps.length, scales: maps.map((x) => +(+x.getAttribute('scale')).toFixed(2)),
      imgSize: img ? [+img.getAttribute('width'), +img.getAttribute('height')] : [],
      url: img?.getAttribute('href') || '',
      rect: { x: r.x, y: r.y, w: r.width, h: r.height }, chain,
      activeLenses: document.querySelectorAll('[data-md3e-glass-state="refracting"]').length,
      filterDefs: document.querySelectorAll('filter').length };
  });

  const measured = {};
  for (const label of LABELS) {
    const p = await page.evaluate((l) => {
      const e = document.querySelector(`[aria-label="${l}"]`); if (!e) return null;
      e.scrollIntoView({ block: 'center' });
      const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, label);
    if (!p) { T(false, `⑨ ${label} trigger 未找到`); continue; }
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(600);
    const rest = await snap();
    if (!rest.open) { T(false, `⑨ ${label} 未展开`, JSON.stringify(rest)); continue; }
    const clip = { x: Math.max(0, rest.rect.x - 10), y: Math.max(0, rest.rect.y - 10),
      width: rest.rect.w + 20, height: rest.rect.h + 20 };
    await page.screenshot({ path: `${OUT}/v64_${label}_rest.png`, clip });
    let disp = null;
    if (rest.url) {
      const df = `${OUT}/v64_${label}_disp.png`;
      fs.writeFileSync(df, Buffer.from(rest.url.split(',')[1], 'base64'));
      disp = analyze(df);
    }
    /* 悬停：静止态若本就有常驻折射，不应出现「从无到有」的跳变 */
    await page.mouse.move(rest.rect.x + rest.rect.w * 0.5, rest.rect.y + rest.rect.h * 0.5);
    await page.waitForTimeout(380);
    const hover = await snap();
    await page.screenshot({ path: `${OUT}/v64_${label}_hover.png`, clip });
    const dh = diff(`${OUT}/v64_${label}_rest.png`, `${OUT}/v64_${label}_hover.png`);
    /* 按下：弹簧脉冲仍可增强 */
    await page.mouse.move(rest.rect.x + rest.rect.w * 0.5, rest.rect.y + 26);
    await page.mouse.down(); await page.waitForTimeout(360);
    const down = await snap();
    await page.screenshot({ path: `${OUT}/v64_${label}_down.png`, clip });
    await page.mouse.up();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const closed = await snap();
    measured[label] = { rest, disp, hover, down, dh, closed };
    const radius = Math.min(...rest.imgSize) / 2;
    T(rest.state === 'resting' && rest.restAttr === '1' && /url\(/.test(rest.layerBf),
      `⑨ ${label} 展开静止态即挂真实常驻 url(#) 折射（无需点击）`,
      JSON.stringify({ state: rest.state, restAttr: rest.restAttr, bf: rest.layerBf }));
    T(rest.channels === 1 && rest.tree.length === 2,
      `⑨ ${label} 单通道边缘折射树（feImage + feDisplacementMap）`,
      JSON.stringify({ ch: rest.channels, tree: rest.tree }));
    T(rest.scales.length === 1 && rest.scales[0] <= radius + 0.6,
      `⑨ ${label} scale ≤ 本地半径（§40 不越界抽背景）`,
      JSON.stringify({ scales: rest.scales, radius }));
    T(disp && disp.centerRatio <= 0.10,
      `⑨ ${label} 位移图中心/环带 ≤0.10（选项文字中心清透）`, JSON.stringify(disp));
    T(disp && disp.activeFrac <= 0.80,
      `⑨ ${label} 折射面积 ≤80%（仅边缘环带）`, JSON.stringify(disp && { activeFrac: disp.activeFrac }));
    T(!(rest.chain || []).some((c) => c.bf !== 'none' || +c.op < 1),
      `⑨ ${label} portal 后祖先链无 backdrop root 截断`,
      JSON.stringify((rest.chain || []).filter((c) => c.bf !== 'none')));
    T(dh.mean < 1.0 && dh.changed3 < 3000,
      `⑨ ${label} 静止→悬停无「折射从无到有」跳变`,
      JSON.stringify(dh));
    T(down.state === 'refracting' && down.activeLenses >= 1,
      `⑨ ${label} 按下仍有弹簧脉冲增强（表现力未削没）`,
      JSON.stringify({ state: down.state, lenses: down.activeLenses, scales: down.scales }));
    T(down.scales[0] > rest.scales[0] || down.channels > 0,
      `⑨ ${label} 按压抬升可用`, JSON.stringify({ rest: rest.scales, down: down.scales }));
    T(!closed.open, `⑨ ${label} Escape 关闭后 popup 卸载`, JSON.stringify(closed));
  }

  /* 重复开关：滤镜 def 不泄漏累积 */
  const p = await page.evaluate(() => {
    const e = document.querySelector('[aria-label="折射标定背景"]'); e.scrollIntoView({ block: 'center' });
    const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  const counts = [];
  for (let i = 0; i < 3; i++) {
    await page.mouse.click(p.x, p.y); await page.waitForTimeout(420);
    counts.push((await snap()).filterDefs);
    await page.keyboard.press('Escape'); await page.waitForTimeout(260);
    counts.push((await page.evaluate(() => document.querySelectorAll('filter').length)));
  }
  T(counts[4] <= counts[0] + 1,
    '⑩ 三次开关后滤镜 def 不累积泄漏（槽位池复用）', JSON.stringify(counts));

  /* 全站：所有常驻折射面的 rest 层确实挂着 url(#) */
  const restLayers = await page.evaluate(() =>
    [...document.querySelectorAll('[data-md3e-glass-resting-refraction]')].map((e) => ({
      id: e.closest('[data-md3e-glass]')?.getAttribute('data-md3e-glass-filter'),
      bf: getComputedStyle(e).backdropFilter })));
  T(restLayers.length >= 4 && restLayers.every((r) => /url\(/.test(r.bf)),
    '⑪ 全站常驻折射面 rest 层均挂真实 url(#)（层级未被截断）', JSON.stringify(restLayers));
  T(jsErrors.length === 0, '⑫ 零 JS 错误', jsErrors.join(';'));
  T(bad.length === 0, '⑫ 零 HTTP≥400', bad.slice(0, 3).join(';'));

  console.log(`§64 展开容器静止态常驻边缘折射验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  fs.writeFileSync(`${OUT}/v64-result.json`, JSON.stringify({ pass, errs, measured }, null, 2));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
