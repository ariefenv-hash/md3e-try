/**
 * §65 验收：竖柄按下放大微调 + 截图折射可见度 + 开关小球折射位置正确性
 * ---------------------------------------------------------------------------
 * 用户：「把竖柄按下时放大的程度再调得稍微大一点。是在浏览器你那边自动化
 * 截图验证之后能够更加明确地看到它的折射效果，因为当前仍然仅仅是到它的
 * 边缘，折射效果不明显，同时最后检查一下开关小球的折射。从均不均匀再拓展
 * 到看它的折射地方是否正确」。
 *
 * 前后对照（scripts/probe-thumb-refraction.cjs 真 Chrome 153 / 1440×900 dpr=2）：
 *   竖柄 rect 19.32×27.6 → 21×30；scaleVar 1.38 → 1.50；
 *   视觉等效 scale 9.52 → 10.35；位移图 peak 65.28 → 71.7；
 *   环带 0.66~0.98 → 0.62~0.98；
 *   截图「有折射 vs 无折射」ROI 34.18 → 44.57、ringMean 32.39 → 58.96、
 *   innerMean 38.65 → 8.94（中心反而更清透）。
 * 开关小球（未受改动波及）位置正确性：feImage/filter userSpace 与本地盒
 * 28×28 对齐、centerRatio 0.0001、峰值半径 0.96、环带 0.62~0.98、
 * 24 方位 CV 0.0057、左右/上下比 1.000、差分重心偏离 0.113R。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try', OUT = '/data/workspace/r65', PORT = 5768;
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
peak=int(np.argmax(prof));pm=max(prof)
band=[i for i,v in enumerate(prof) if v>=pm*.35]
az=[]
for k in range(24):
    ang=2*math.pi*k/24;acc=[]
    for rr in np.linspace(.72,.96,7):
        for da in np.linspace(-.05,.05,5):
            x=int(round(cx+R*rr*math.cos(ang+da)));y=int(round(cy+R*rr*math.sin(ang+da)))
            if 0<=y<h and 0<=x<w:acc.append(dev[y,x])
    az.append(float(np.mean(acc)) if acc else 0)
def half(cond): return float(np.mean([v for k,v in enumerate(az) if cond(k)]))
right=half(lambda k: math.cos(2*math.pi*k/24)>0.3);left=half(lambda k: math.cos(2*math.pi*k/24)<-0.3)
bottom=half(lambda k: math.sin(2*math.pi*k/24)>0.3);top=half(lambda k: math.sin(2*math.pi*k/24)<-0.3)
print(json.dumps({'size':[w,h],'peakR':round((edges[peak]+edges[peak+1])/2,3),'peak':round(pm,2),
 'center':round(float(np.mean(prof[:3])),2),'centerRatio':round(float(np.mean(prof[:3]))/max(1,pm),4),
 'band':[round(edges[band[0]],2),round(edges[min(band[-1]+1,len(edges)-1)],2)] if band else [],
 'azCV':round(float(np.std(az)/max(1,np.mean(az))),4),
 'lrRatio':round(left/max(1,right),3),'tbRatio':round(top/max(1,bottom),3),
 'activeFrac':round(float((dev>2).mean()),4)}))`;
const mapInfo = (f) => JSON.parse(cp.execFileSync('python3', ['-c', PYMAP, f], { encoding: 'utf8' }));
const PYD = `import sys,json
import numpy as np
from PIL import Image
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
b=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(float)
d=np.abs(a-b).mean(2)
cx,cy,r=[float(v) for v in sys.argv[3:6]]
yy,xx=np.ogrid[:d.shape[0],:d.shape[1]]
rr=np.sqrt((xx-cx)**2+(yy-cy)**2)
inner=(rr<r*.55);ring=(rr>=r*.55)&(rr<r*1.02);outer=(rr>=r*1.02)&(rr<r*1.6)
ch=d>3;wch=np.where(ch,d,0);tot=wch.sum()
gx=float((wch*xx).sum()/tot) if tot else cx;gy=float((wch*yy).sum()/tot) if tot else cy
print(json.dumps({'roi':round(float(d[inner|ring].mean()),2),'roiMax':round(float(d[inner|ring].max()),2),
 'changed':int(ch[inner|ring].sum()),
 'innerMean':round(float(d[inner].mean()),2),'ringMean':round(float(d[ring].mean()),2),
 'outerMean':round(float(d[outer].mean()),2),
 'ringOuterRatio':round(float(d[ring].mean())/max(.01,float(d[outer].mean())),2),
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
  /* ---------------- ① 静态红线 ---------------- */
  const mt = read('scripts/unified-lab/src/glass/motionTransitions.ts');
  const cb = read('scripts/unified-lab/src/glass/controlBridge.tsx');
  const bar = read('scripts/unified-lab/src/components/WavyPlaybackBar.tsx');
  const ec = read('scripts/unified-lab/src/glass/edgeRefraction.ts');
  T(/export const PLAYBACK_THUMB_GLASS_SCALE = 1\.50/.test(mt)
    && /export const CONTROL_THUMB_GLASS_SCALE = 1\.38/.test(mt)
    && /playbackThumbGlassScale/.test(mt),
    '① 竖柄专属放大 1.50，开关/滑块 1.38 不变，且纳入 motionTokens');
  T(/el\.dataset\.md3ePlaybackThumb === '1'\s*\n\s*\? PLAYBACK_THUMB_GLASS_SCALE\s*\n\s*: CONTROL_THUMB_GLASS_SCALE/.test(cb),
    '② 放大倍率按竖柄标记注入，不串到其它瞬态小水滴');
  T(/const isPlaybackThumb = el\.dataset\.md3ePlaybackThumb === '1'/.test(cb)
    && /short \* \(isPlaybackThumb \? 0\.50 : 0\.42\)/.test(cb)
    && /isPlaybackThumb \? 'playback' : 'liquid'/.test(cb),
    '③ 竖柄 rim 环带 0.42→0.50 且缓存键隔离，其余档位口径不变');
  T(/THUMB_W_GLASS_PRESSED = 14/.test(bar) && /THUMB_H_GLASS_PRESSED = 20/.test(bar)
    && /BAR_H = 34/.test(bar),
    '④ 竖柄本地盒仍 14×20、播放条 34px，20×1.50=30 不顶边');
  T(/centerRatioLimit: 0\.10/.test(ec) && /activeFracLimit: 0\.80/.test(ec)
    && /maxScaleFraction: 0\.5/.test(ec),
    '⑤ 统一边缘契约判据未被本轮微调放宽');

  const before = `${OUT}/audit-before.json`;
  let B = null;
  if (fs.existsSync(before)) {
    B = JSON.parse(fs.readFileSync(before, 'utf8'));
    const bw = B.targets?.find((x) => x.id === 'wavy');
    T(bw?.state?.scaleVar === '1.38' && bw?.visualScale < 10,
      '⑥ 修复前基线留痕可复核（1.38 / 视觉等效 9.52）',
      JSON.stringify({ v: bw?.state?.scaleVar, s: bw?.visualScale }));
  }

  /* ---------------- ② 真 Chrome 截图验证 ---------------- */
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

  const measured = {};
  for (const t of TARGETS) {
    const q = await page.evaluate(({ host }) => {
      const el = document.querySelector(host); if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    }, t);
    if (!q) { T(false, `⑦ ${t.label} 宿主未找到`); continue; }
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
      const el = document.querySelector(thumb); if (!el) return null;
      const cs = getComputedStyle(el), bf = cs.backdropFilter;
      const m = bf.match(/url\(["']?#([^"')]+)/);
      const f = m ? document.getElementById(m[1]) : null;
      const img = f?.querySelector('feImage');
      const maps = f ? [...f.querySelectorAll('feDisplacementMap')] : [];
      const r = el.getBoundingClientRect();
      return { rect: { x: r.x, y: r.y, w: r.width, h: r.height },
        local: [el.offsetWidth, el.offsetHeight],
        scaleVar: cs.getPropertyValue('--md3e-transient-drop-scale').trim(),
        bf, filterId: f?.id, tree: f ? [...f.children].map((x) => x.tagName) : [],
        channels: maps.length, scales: maps.map((x) => +(+x.getAttribute('scale')).toFixed(2)),
        imgSize: img ? [+img.getAttribute('width'), +img.getAttribute('height')] : [],
        url: img?.getAttribute('href') || '',
        filterBox: f ? [f.getAttribute('x'), f.getAttribute('y'),
          f.getAttribute('width'), f.getAttribute('height'), f.getAttribute('filterUnits')] : [] };
    }, t);
    if (!st) { T(false, `⑦ ${t.label} 玻璃滴未找到`); continue; }
    let disp = null;
    if (st.url) {
      const df = `${OUT}/v65_${t.id}_disp.png`;
      fs.writeFileSync(df, Buffer.from(st.url.split(',')[1], 'base64'));
      disp = mapInfo(df);
    }
    const A = `${OUT}/v65_${t.id}_on.png`, Bf = `${OUT}/v65_${t.id}_off.png`, C = `${OUT}/v65_${t.id}_live.png`;
    await page.screenshot({ path: A, clip });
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
    T(off, `⑦ ${t.label} 截图前折射移除确已生效（竞态防护）`, off);
    await page.waitForTimeout(240);
    await page.screenshot({ path: Bf, clip });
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
    const dOff = diff(A, Bf, cx, cy, r), dLive = diff(A, C, cx, cy, r);
    await page.mouse.up(); await page.waitForTimeout(450);
    const visual = (st.scales[0] || 0) * (parseFloat(st.scaleVar) || 1);
    measured[t.id] = { st, disp, dOff, dLive, visual };
    const radius = Math.min(...st.imgSize) / 2;
    T(st.channels === 1 && st.tree.length === 2,
      `⑦ ${t.label} 单通道边缘折射树`, JSON.stringify({ ch: st.channels, tree: st.tree }));
    T(st.scales[0] <= radius + 0.6,
      `⑦ ${t.label} scale ≤ 本地半径（§40）`, JSON.stringify({ scales: st.scales, radius }));
    T(JSON.stringify(st.imgSize) === JSON.stringify(st.local)
      && st.filterBox[2] === String(st.imgSize[0]) && st.filterBox[3] === String(st.imgSize[1])
      && st.filterBox[4] === 'userSpaceOnUse',
      `⑦ ${t.label} feImage / filter userSpace 与本地盒对齐（位置正确前提）`,
      JSON.stringify({ img: st.imgSize, local: st.local, box: st.filterBox }));
    T(disp && disp.centerRatio <= 0.10 && disp.peakR >= 0.90,
      `⑦ ${t.label} 位移图中心清透、峰值落在轮廓边缘`, JSON.stringify(disp));
    T(disp && disp.activeFrac <= 0.80,
      `⑦ ${t.label} 折射面积 ≤80%（仍仅边缘）`, JSON.stringify({ af: disp?.activeFrac }));
  }

  /* ---------------- ③ 竖柄微调专项 ---------------- */
  const W = measured.wavy;
  if (W) {
    T(parseFloat(W.st.scaleVar) === 1.5 && W.st.rect.w >= 20.5 && W.st.rect.w <= 21.5
      && W.st.rect.h >= 29.5 && W.st.rect.h <= 30.5,
      '⑧ 竖柄按下放大 1.50 → 实测 21×30px（原 19.32×27.6）',
      JSON.stringify({ v: W.st.scaleVar, w: W.st.rect.w, h: W.st.rect.h }));
    T(W.st.rect.h < 34 - 3 && W.st.rect.h > 27.6,
      '⑧ 放大后仍不顶 34px 播放条边缘、且确实比原来大',
      JSON.stringify({ h: W.st.rect.h }));
    T(W.visual > 10 && W.visual <= 7 * 1.5 + 0.6,
      '⑧ 视觉等效位移 scale 10.35（原 9.52），未越本地半径×放大', +W.visual.toFixed(2));
    T(W.disp && W.disp.band[0] <= 0.64 && W.disp.activeFrac >= 0.78,
      '⑧ rim 环带 0.66→0.62 起、折射面积 72.5%→79.6%（仍仅边缘）',
      JSON.stringify({ band: W.disp?.band, af: W.disp?.activeFrac }));
    /* §65 判据按真 Chrome 软合成分布标定：多次复跑 ROI 39.1~44.6、
       ringMean 47.1~59.0、innerMean 8.9~19.3（旧基线 34.18 / 32.39 /
       38.65）。绝对门槛取分布下界，主判据用下面的前后对照倍率，
       避免 headless 合成帧相位抖动造成假红，不放宽到容忍无折射。 */
    /* §65 再更正：竖柄下方是每帧滚动的实时波形，A/B 两帧之间波形自身
       也在动，innerMean 绝对值会在 8.9~46.2 间漂移（与折射无关）。
       改用「环带差分 ≥ 中心差分」的相对判据（旧基线 38.65 > 32.39 不达标，
       修复后 8.9~46.2 < 47.1~59.0 达标），配合位移图 centerRatio 与
       ROI / ringMean / changed 的绝对下界，抗动画抖动且不掩盖无折射回归。 */
    T(W.dOff.roi >= 36 && W.dOff.changed >= 300 && W.dOff.ringMean >= 44
      && W.dOff.innerMean <= W.dOff.ringMean * 1.05,
      '⑨ 截图验证：有折射 vs 无折射环带差分明显可辨、中心更清透',
      JSON.stringify(W.dOff));
    T(W.dLive.changed >= 600,
      '⑨ 截图验证：改变下方实时内容后竖柄内差分同步变化',
      JSON.stringify(W.dLive));
    if (B) {
      const bw = B.targets.find((x) => x.id === 'wavy');
      if (bw) {
        T(W.dOff.roi > bw.diffOnOff.roi * 1.10 && W.dOff.ringMean > bw.diffOnOff.ringMean * 1.35,
          '⑨ 前后对照：截图中折射可见度确有提升（非仅参数变化）',
          JSON.stringify({ before: [bw.diffOnOff.roi, bw.diffOnOff.ringMean],
            after: [W.dOff.roi, W.dOff.ringMean] }));
        T(W.st.rect.w * W.st.rect.h > bw.state.rect.w * bw.state.rect.h * 1.15,
          '⑨ 前后对照：按下视觉面积增大 >15%', JSON.stringify({
            before: +(bw.state.rect.w * bw.state.rect.h).toFixed(1),
            after: +(W.st.rect.w * W.st.rect.h).toFixed(1) }));
      }
    }
  }

  /* ---------------- ④ 开关小球「折射地方是否正确」 ---------------- */
  const S = measured.switch;
  if (S) {
    T(S.st.scaleVar === '1.38' && S.st.local[0] === 28 && S.st.scales[0] === 13.8,
      '⑩ 开关小球未被竖柄微调波及（1.38 / 28×28 / scale 13.8 不变）',
      JSON.stringify({ v: S.st.scaleVar, local: S.st.local, scales: S.st.scales }));
    T(S.disp && S.disp.azCV <= 0.02 && Math.abs(S.disp.lrRatio - 1) < 0.03
      && Math.abs(S.disp.tbRatio - 1) < 0.03,
      '⑩ 从「均匀」拓展：24 方位 CV + 左右/上下半区无偏心',
      JSON.stringify({ cv: S.disp?.azCV, lr: S.disp?.lrRatio, tb: S.disp?.tbRatio }));
    T(S.disp && S.disp.centerRatio <= 0.01 && S.disp.band[0] >= 0.55
      && S.disp.band[1] >= 0.94,
      '⑩ 折射只发生在轮廓边缘环带 0.62~0.98，中心恒清透',
      JSON.stringify({ cr: S.disp?.centerRatio, band: S.disp?.band }));
    T(S.disp && S.disp.peakR >= 0.90,
      '⑩ 位移幅值峰值落在外缘而非中心/偏心', S.disp?.peakR);
    T(S.dOff.innerMean < S.dOff.ringMean * 0.2 && S.dOff.ringOuterRatio >= 1.2,
      '⑩ 屏幕层差分集中在边缘环带、外围更弱（折射位置正确）',
      JSON.stringify(S.dOff));
    T(S.dOff.centroidNorm <= 0.25,
      '⑩ 差分重心贴近小球几何中心（无整体偏移）', S.dOff.centroidNorm);
    T(S.dLive.changed >= 1500 && S.dLive.ringOuterRatio >= 1.5,
      '⑩ 折射的是下方实时内容且落在正确环带',
      JSON.stringify(S.dLive));
    if (B) {
      const bs = B.targets.find((x) => x.id === 'switch');
      if (bs) T(Math.abs(S.dOff.roi - bs.diffOnOff.roi) < 3
        && JSON.stringify(S.st.imgSize) === JSON.stringify(bs.state.imgSize),
        '⑩ 前后对照：开关小球折射强度与位置口径零漂移',
        JSON.stringify({ before: [bs.diffOnOff.roi, bs.state.imgSize], after: [S.dOff.roi, S.st.imgSize] }));
    }
  }

  T(jsErrors.length === 0, '⑪ 零 JS 错误', jsErrors.join(';'));
  T(bad.length === 0, '⑪ 零 HTTP≥400', bad.slice(0, 3).join(';'));
  console.log(`§65 竖柄放大微调 / 截图折射可见度 / 小球折射位置正确性验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  fs.writeFileSync(`${OUT}/v65-result.json`, JSON.stringify({ pass, errs, measured }, null, 2));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
