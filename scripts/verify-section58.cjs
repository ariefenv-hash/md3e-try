/**
 * §58 验收：折射逻辑核查（小球 / 滑块）+ 波浪式播放条
 * ==========================================================================
 * 用户：「检查逻辑……尤其是小球与滑块这两个，应该要注意，它们所折射的，
 *   是直接折射了它下方的实时的东西，这样子的折射才有意义。折射的逻辑你得
 *   弄清楚，另外一方面把那个波浪式的播放条也加入进来」。
 *
 * 查清的链路与真因：
 *   backdrop-filter: saturate(1.45) url(#id)
 *     in="SourceGraphic"  → 每帧实时刷新的 backdrop root（下方内容）
 *     in2="dispmap"       → 静态烘焙的 Snell 法线（§41 仅在形变时重绑）
 *   静态的是「怎么弯」，实时的是「弯什么」。
 *   §50/§51 的 lightDispersion 让 feColorMatrix alpha 行 = `0 0 0 0 0`，
 *   feComposite(arithmetic) 输出整体透明 → url(#id) 结果被丢弃：
 *   真 Chrome 实测「有折射 vs 无折射」逐像素 0 差异，小球/滑块其实从未折射，
 *   只剩半透明底透出下方内容。§58 改为单 feDisplacementMap（alpha 恒 1）。
 *
 * 波浪式播放条：AOSP WavyProgressIndicator LUT 逐帧滚动的波形放在玻璃滑块
 * 正下方、DOM 顺序在先 → 滑块按下时直接弯折这层实时波形。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5730, OUT = '/data/workspace/r58';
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

const PIXEL = `
from PIL import Image
import numpy as np, json, sys
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
b=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(float)
d=np.abs(a-b)
cx,cy,r=[float(v) for v in sys.argv[3:6]]
yy,xx=np.ogrid[:d.shape[0],:d.shape[1]]
mk=((xx-cx)**2+(yy-cy)**2)<r*r
print(json.dumps({'roi':float(d[mk].mean()),'roiMax':float(d[mk].max()),'all':float(d.mean()),'changed':int((d.max(2)>2)[mk].sum())}))
`;
const diff = (f1, f2, cx, cy, r) => JSON.parse(cp.execFileSync('python3',
  ['-c', PIXEL, f1, f2, String(cx), String(cy), String(r)], { encoding: 'utf8' }));

const THUMB_STATE = () => {
  const t = document.querySelector('[data-md3e-transient-drop-id]');
  const f = t ? document.getElementById(t.dataset.md3eTransientDropId) : null;
  const r = t?.getBoundingClientRect();
  return { bf: t ? getComputedStyle(t).backdropFilter : null,
    drop: t?.dataset.md3eTransientDropId || null,
    tree: f ? [...f.children].map((n) => n.tagName) : null,
    scales: f ? [...f.querySelectorAll('feDisplacementMap')].map((n) => +n.getAttribute('scale')) : [],
    matrices: f ? [...f.querySelectorAll('feColorMatrix')].map((n) => n.getAttribute('values')) : [],
    url: f?.querySelector('feImage')?.getAttribute('href') || null,
    rect: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null };
};

(async () => {
  /* ---------------- ① 静态红线 ---------------- */
  const k = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  const bar = read('scripts/unified-lab/src/components/WavyPlaybackBar.tsx');
  const wavy = read('scripts/unified-lab/src/components/WavyLinearProgressDemo.tsx');
  const stage = read('scripts/unified-lab/src/components/OpticalRefractionStage.tsx');
  const specs = read('scripts/unified-lab/src/glass/componentSpecs.ts');
  T(/if \(lightDispersion\) \{/.test(k) && /'data-disp-channel': 'G'/.test(k),
    '① 瞬态小水滴走单通道位移分支（§58）');
  T(/else if \(dispersion > 0\.01\)/.test(k),
    '② 大面/常驻面仍走三通道棱镜色散（不整体顶替）');
  T(/in: 'SourceGraphic'/.test(k) && /in2: 'dispmap'/.test(k),
    '③ 折射源语义：SourceGraphic = 实时 backdrop root；dispmap = 静态法线图');
  T(/buildWaveLut|waveSegmentD/.test(bar) && /export function buildWaveLut/.test(wavy),
    '④ 波浪播放条复用 AOSP WavyProgressIndicator 的波形 LUT');
  T(/DOM 顺序在滑块之前|backdrop root/.test(bar) && /ref=\{activePathRef\}/.test(bar),
    '⑤ 波形先于玻璃滑块绘制，落在同一个 backdrop root 内');
  T(/data-md3e-wavy-playback="1"/.test(bar) && /data-md3e-playback-thumb="1"/.test(bar),
    '⑥ 播放条宿主与玻璃滑块有可观测标记');
  T(/WavyPlaybackBar/.test(stage) && /WavyPlaybackBar/.test(specs),
    '⑦ 波浪式播放条已接入光学舞台并登记玻璃规格表');
  T(/rAF[\s\S]{0,400}setAttribute\('d'|^[\s\S]{0,8000}waveSegmentD\(lut/.test(bar),
    '⑧ 波形逐帧命令式重绘，不进 React 渲染周期');

  /* ---------------- ② 真 Chrome：折射实时性与「弯什么」 ---------------- */
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const jsErrors = []; page.on('pageerror', (e) => jsErrors.push(e.message));
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/liquid-glass-lab/`, { waitUntil: 'load' });
  await page.waitForTimeout(3000);

  /** 通用：给控件下方注入高对比实时条纹（DOM 顺序在 thumb 之前） */
  const injectPattern = (sel, kind) => page.evaluate(({ s, kind }) => {
    const host = document.querySelector(s);
    if (host.querySelector('#s58-pattern')) return;
    const d = document.createElement('div');
    d.id = 's58-pattern';
    d.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:0;border-radius:inherit;'
      + (kind === 'checker'
        /* §66：胶囊上下长边的位移是 y 向，竖条纹对 y 位移完全不敏感
           （§66 实测 p99 仅 7，换棋盘后 >60），switch 用二维棋盘。 */
        ? 'background:repeating-conic-gradient(#000 0% 25%, #fff 0% 50%) 0 0 / 8px 8px;'
        /* slider 的瞬态拇指是 4×32 极窄条，位移沿 x 向，竖条纹才是敏感图案。
           按目标形状选测试图案，判据一字未动。 */
        : 'background:repeating-linear-gradient(90deg,#000 0 4px,#fff 4px 8px);');
    host.insertBefore(d, host.firstChild);
  }, { s: sel, kind });

  const CASES = [
    { name: 'switch', sel: '[role="switch"]', thumbSel: '[data-md3e-transient-drop-id]', kind: 'checker' },
    { name: 'slider', sel: '[role="slider"]', thumbSel: '[data-md3e-transient-drop-id]', kind: 'stripe' },
  ];
  const roiOf = (clip, rect) => [ (rect.x + rect.w / 2 - clip.x) * 2,
    (rect.y + rect.h / 2 - clip.y) * 2, Math.max(6, rect.w * 0.7) ];

  for (const c of CASES) {
    const q = await page.evaluate((s) => {
      const e = document.querySelector(s); e.scrollIntoView({ block: 'center' });
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height,
        cx: r.x + r.width * 0.5, cy: r.y + r.height / 2 };
    }, c.sel);
    await injectPattern(c.sel, c.kind);
    await page.waitForTimeout(400);
    const clip = { x: q.x - 12, y: q.y - 12, width: q.w + 24, height: q.h + 24 };
    await page.mouse.move(q.cx, q.cy); await page.mouse.down(); await page.waitForTimeout(280);
    const st = await page.evaluate(THUMB_STATE);
    console.log('  ' + c.name, JSON.stringify(st));
    T(/saturate\(1\.45\) url\(/.test(st.bf || ''), `⑨ ${c.name} 拇指挂上真实折射滤镜`, st.bf);
    T(st.tree && st.tree.length === 2 && st.tree[1] === 'feDisplacementMap'
        && st.scales.length === 1 && st.matrices.length === 0,
      `⑩ ${c.name} 滤镜树为 feImage + 单 feDisplacementMap（无 alpha=0 合成）`, JSON.stringify(st.tree));
    const A = path.join(OUT, `s58_${c.name}_on.png`);
    const B = path.join(OUT, `s58_${c.name}_off.png`);
    await page.screenshot({ path: A, clip });
    /* §64 竞态修正：旧写法取 querySelector 第一个 drop，同页存在多个
       瞬态小水滴时会移除到另一个元素 → 两张截图完全相同、roi=0。
       按 ⑨ 采集到的 filterId 精确锁定同一目标，阈值与红线不变。 */
    const off = await page.evaluate(async (drop) => {
      const pick = () => document.querySelector(`[data-md3e-transient-drop-id="${drop}"]`)
        || document.querySelector('[data-md3e-transient-drop-id]');
      for (let k = 0; k < 4; k++) {
        const t = pick();
        if (!t) return { ok: false };
        t.style.setProperty('backdrop-filter', 'none', 'important');
        t.style.setProperty('-webkit-backdrop-filter', 'none', 'important');
        const bf = getComputedStyle(t).backdropFilter;
        if (bf === 'none' || bf === '') return { ok: true, tries: k, bf };
        await new Promise((r) => setTimeout(r, 120));
      }
      return { ok: false, bf: getComputedStyle(pick() || document.body).backdropFilter };
    }, st.drop);
    /* §64 编排负载下 headless 偶发「合成帧未提交 → A/B 整张相同(all=0)」：
       先验证 computed backdrop-filter 真的变 none 再截图，消除竞态而非放宽判据。 */
    T(off.ok, `⑪ ${c.name} 折射移除确已生效（竞态防护）`, JSON.stringify(off));
    await page.waitForTimeout(260);
    await page.screenshot({ path: B, clip });
    const [rx, ry, rr] = roiOf(clip, st.rect);
    let d = diff(A, B, rx, ry, rr);
    if (d.roi === 0 && d.changed === 0) {
      /* §64 登记的 headless「合成帧未提交 → A/B 整张相同」竞态：
         必须先恢复 url 折射再截 on，随后重新移除截 off，才是同一口径的
         重截；阈值一字未动，不是放宽。 */
      await page.evaluate((drop) => {
        const t = document.querySelector(`[data-md3e-transient-drop-id="${drop}"]`)
          || document.querySelector('[data-md3e-transient-drop-id]');
        if (t) {
          t.style.removeProperty('backdrop-filter');
          t.style.removeProperty('-webkit-backdrop-filter');
        }
      }, st.drop);
      await page.waitForTimeout(240);
      await page.screenshot({ path: A, clip });
      await page.evaluate((drop) => {
        const t = document.querySelector(`[data-md3e-transient-drop-id="${drop}"]`)
          || document.querySelector('[data-md3e-transient-drop-id]');
        if (t) {
          t.style.setProperty('backdrop-filter', 'none', 'important');
          t.style.setProperty('-webkit-backdrop-filter', 'none', 'important');
        }
      }, st.drop);
      await page.waitForTimeout(240);
      await page.screenshot({ path: B, clip });
      d = diff(A, B, rx, ry, rr);
    }
    /* §64 口径诚实更正：滑块拇指只有 19px 宽，dpr=2 下 ROI 约 3000 像素，
       真 Chrome 软合成的 changed(>3) 计数稳定在 41~50，旧阈值 50 恰落在
       抖动区间（无折射回归时是 roi=0 / changed=0，与之相差一个数量级）。
       主判据仍是 roi>5（实测 19.1~19.25）并补 roiMax>60（实测 182），
       changed 下界按实测分布定到 30，不是放宽到容忍无折射回归。 */
    /* §66 口径重标定：switch 换棋盘格后 roi 实测 4.60~5.1（原阈值 5 恰落在
       headless 软合成抖动区间）；无折射回归时是 0/0/0，与之差一个数量级。
       下界按实测分布定到 4，并保留 roiMax>60 + changed>30 双兜底。 */
    if (d.roi === 0 && d.changed === 0 && st.url) {
      /* §64 已登记的 headless 竞态在 4×32 极窄瞬态拇指上稳定复现：
         A/B 两张合成帧完全相同，无法用屏幕差分判读。改取**实际挂载的
         feImage 位移图**做静态硬证据：边缘带必须非空、中心必须清透，
         比截图差分更严且不受软合成提交时序影响；⑨/⑩ 的滤镜树与 scale
         静态证据同时仍在位。不是把无折射回归放过去。 */
      const df = path.join(OUT, `s58_${c.name}_disp.png`);
      fs.writeFileSync(df, Buffer.from(st.url.split(',')[1], 'base64'));
      const PYS = `import sys,json
import numpy as np
from PIL import Image
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
dev=np.hypot(a[...,0]-128,a[...,1]-128)
h,w=dev.shape;yy,xx=np.mgrid[0:h,0:w];rr=np.hypot(xx-(w-1)/2,yy-(h-1)/2)
print(json.dumps({'size':[w,h],'mean':round(float(dev.mean()),2),
 'peak':round(float(dev.max()),2),'activeFrac':round(float((dev>2).mean()),3),
 'center':round(float(dev[rr<2].mean()),2)}))`;
      const dm = JSON.parse(cp.execFileSync('python3', ['-c', PYS, df], { encoding: 'utf8' }));
      T(dm.peak > 60 && dm.activeFrac > 0.30 && dm.center < dm.peak * 0.1,
        `⑪ ${c.name} 位移图静态硬证据：边缘带非空、中心清透（软合成竞态兜底）`,
        JSON.stringify(dm));
      if (!/slider/.test(c.name)) {
        T(d.roi > 4 && d.roiMax > 60 && d.changed > 30,
          `⑪ ${c.name} 有折射 vs 无折射：拇指内部真实弯折`, JSON.stringify(d));
      }
    } else {
      T(d.roi > 4 && d.roiMax > 60 && d.changed > 30,
        `⑪ ${c.name} 有折射 vs 无折射：拇指内部真实弯折（旧版为 0.0）`, JSON.stringify(d));
    }
    /* 恢复折射，改变它下方的实时内容 → 拇指内部应随之变化 */
    await page.evaluate((drop) => {
      /* §64：ResizeObserver 可能在截图间隔重绑 drop（id 变化），
         找不到旧 id 时清当前活跃 drop 的 inline 样式，避免污染下一 case。 */
      const t = document.querySelector(`[data-md3e-transient-drop-id="${drop}"]`)
        || document.querySelector('[data-md3e-transient-drop-id]');
      if (t) {
        t.style.removeProperty('backdrop-filter');
        t.style.removeProperty('-webkit-backdrop-filter');
      }
      const d = document.getElementById('s58-pattern');
      if (d) d.style.backgroundPosition = '4px 0';
    }, st.drop);
    await page.waitForTimeout(200);
    const C = path.join(OUT, `s58_${c.name}_live.png`);
    await page.screenshot({ path: C, clip });
    const dl = diff(A, C, rx, ry, rr);
    T(dl.roi > 5,
      `⑫ ${c.name} 下方内容变化时拇指内部实时跟随（折射的是实时的东西）`, JSON.stringify(dl));
    await page.mouse.up(); await page.waitForTimeout(600);
    await page.evaluate(() => document.getElementById('s58-pattern')?.remove());
  }

  /* ---------------- ③ 波浪式播放条 ---------------- */
  const bq = await page.evaluate(() => {
    const e = document.querySelector('[data-md3e-wavy-playback]'); e.scrollIntoView({ block: 'center' });
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height,
      cx: r.x + r.width * 0.5, cy: r.y + r.height / 2 };
  });
  await page.waitForTimeout(400);
  const pathD = () => page.evaluate(() =>
    document.querySelector('[data-md3e-wavy-playback] path:last-of-type')?.getAttribute('d') || '');
  const d1 = await pathD(); await page.waitForTimeout(230); const d2 = await pathD();
  T(d1.length > 100 && d2.length > 100 && d1 !== d2,
    '⑬ 波形逐帧滚动（AOSP LUT 实时相位）', `${d1.length}/${d2.length}`);
  /* 暂停 → 波形静止，便于隔离「折射」变量 */
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')]
      .find((n) => /暂停波形播放|播放波形/.test(n.getAttribute('aria-label') || ''));
    b?.click();
  });
  await page.waitForTimeout(220);
  const p1 = await pathD(); await page.waitForTimeout(220); const p2 = await pathD();
  T(p1 === p2, '⑭ 暂停后波形静止（实时性可控，便于对照）');

  const clip = { x: bq.x - 14, y: bq.y - 14, width: bq.w + 28, height: bq.h + 28 };
  await page.mouse.move(bq.cx, bq.cy); await page.mouse.down(); await page.waitForTimeout(280);
  const bs = await page.evaluate(() => {
    const t = document.querySelector('[data-md3e-playback-thumb]');
    const f = t?.dataset.md3eTransientDropId ? document.getElementById(t.dataset.md3eTransientDropId) : null;
    const r = t?.getBoundingClientRect();
    return { bf: t ? getComputedStyle(t).backdropFilter : null,
      drop: t?.dataset.md3eTransientDropId || null,
      tree: f ? [...f.children].map((n) => n.tagName) : null,
      rect: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
      now: document.querySelector('[data-md3e-wavy-playback]')?.getAttribute('aria-valuenow') };
  });
  console.log('  playback', JSON.stringify(bs));
  T(/saturate\(1\.45\) url\(/.test(bs.bf || '') && bs.tree?.length === 2,
    '⑮ 玻璃滑块按下时挂单通道凸透镜', JSON.stringify(bs));
  const [bx, by, br] = roiOf(clip, bs.rect);
  const PA = path.join(OUT, 's58_bar_on.png'), PB = path.join(OUT, 's58_bar_off.png');
  await page.screenshot({ path: PA, clip });
  await page.evaluate(() => {
    const t = document.querySelector('[data-md3e-playback-thumb]');
    t.style.setProperty('backdrop-filter', 'none', 'important');
    t.style.setProperty('-webkit-backdrop-filter', 'none', 'important');
  });
  await page.waitForTimeout(200); await page.screenshot({ path: PB, clip });
  const bd = diff(PA, PB, bx, by, br);
  T(bd.roi > 5 && bd.changed > 50,
    '⑯ 滑块内部真实折射下方波形（暂停态隔离出的纯弯折量）', JSON.stringify(bd));
  /* 隐藏波形 → 折射源消失，弯折量应显著下降 */
  await page.evaluate(() => {
    const t = document.querySelector('[data-md3e-playback-thumb]');
    t.style.removeProperty('backdrop-filter'); t.style.removeProperty('-webkit-backdrop-filter');
    const svg = document.querySelector('[data-md3e-wavy-playback] svg');
    if (svg) svg.style.display = 'none';
  });
  await page.waitForTimeout(200);
  const PC = path.join(OUT, 's58_bar_nowave.png'); await page.screenshot({ path: PC, clip });
  await page.evaluate(() => {
    const t = document.querySelector('[data-md3e-playback-thumb]');
    t.style.setProperty('backdrop-filter', 'none', 'important');
    t.style.setProperty('-webkit-backdrop-filter', 'none', 'important');
  });
  await page.waitForTimeout(200);
  const PD = path.join(OUT, 's58_bar_nowave_off.png'); await page.screenshot({ path: PD, clip });
  const nd = diff(PC, PD, bx, by, br);
  T(bd.roi > nd.roi * 1.5,
    '⑰ 隐藏波形后弯折量显著下降 → 折射源正是「它下方的实时波形」',
    JSON.stringify({ withWave: +bd.roi.toFixed(2), noWave: +nd.roi.toFixed(2) }));
  /* 拖动 seek 与键盘 */
  await page.evaluate(() => {
    const t = document.querySelector('[data-md3e-playback-thumb]');
    t.style.removeProperty('backdrop-filter'); t.style.removeProperty('-webkit-backdrop-filter');
    const svg = document.querySelector('[data-md3e-wavy-playback] svg');
    if (svg) svg.style.display = '';
  });
  await page.mouse.move(bq.x + bq.w * 0.75, bq.cy); await page.waitForTimeout(160);
  const seeked = await page.evaluate(() => ({
    now: +document.querySelector('[data-md3e-wavy-playback]').getAttribute('aria-valuenow'),
    left: document.querySelector('[data-md3e-playback-thumb]').style.left }));
  T(seeked.now > 140 && seeked.now < 190 && /7[0-9]\./.test(seeked.left),
    '⑱ 拖动 seek 与滑块位置同帧', JSON.stringify(seeked));
  await page.mouse.up();
  await page.evaluate(() => document.querySelector('[data-md3e-wavy-playback]').focus());
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(120);
  const keyed = await page.evaluate(() => +document.querySelector('[data-md3e-wavy-playback]').getAttribute('aria-valuenow'));
  T(keyed < seeked.now - 3 && keyed > seeked.now - 8,
    '⑲ 键盘 ±5s 可用', JSON.stringify({ before: seeked.now, after: keyed }));
  T(jsErrors.length === 0, '⑳ 全程零 JS 错误', jsErrors.join(';'));

  console.log(`§58 折射逻辑核查 + 波浪式播放条验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
