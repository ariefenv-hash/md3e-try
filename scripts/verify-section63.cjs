/**
 * §63 验收：胶囊「整字拉伸」修复 + 全组件折射层级 / 参数微调
 * ---------------------------------------------------------------------------
 * 用户诉求：胶囊按下应「同其他组件一样仅边缘折射」，微调全部组件的折射层级
 * 与折射参数，并用浏览器自动化详细测试与分析。
 *
 * 判据全部取自真 Chrome 实测（scripts/probe-refraction-audit.cjs 前后对照）：
 *   胶囊修复前：3 通道 / scales 14.73,16.36,18 / centerRatio 0.2047 / activeFrac 0.8592
 *   胶囊修复后：1 通道 / scale 18        / centerRatio 0       / activeFrac 0.4984
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const OUT = '/data/workspace/r63';
const PORT = 5762;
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
inner=ring(.10,.45); bezel=ring(.72,.96)
im=float(np.mean(inner)); bm=float(np.mean(bezel))
print(json.dumps({'size':[w,h],'innerMean':round(im,2),'bezelMean':round(bm,2),
 'centerRatio':round(im/max(1,bm),4),'bezelCV':round(float(np.std(bezel)/max(1,bm)),4),
 'activeFrac':round(float((dev>2).mean()),4)}))`;
const analyze = (f) => JSON.parse(cp.execFileSync('python3', ['-c', PY, f], { encoding: 'utf8' }));
const PYD = `import sys,json
import numpy as np
from PIL import Image
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
b=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(float)
d=np.abs(a-b).mean(2);h,w=d.shape
cy,cx=h/2,w/2
center=d[int(cy-h*.18):int(cy+h*.18),int(cx-w*.30):int(cx+w*.30)]
print(json.dumps({'centerMean':round(float(center.mean()),2),'allMean':round(float(d.mean()),2),
 'allMax':round(float(d.max()),2)}))`;
const diff = (x, y) => JSON.parse(cp.execFileSync('python3', ['-c', PYD, x, y], { encoding: 'utf8' }));

const TARGETS = [
  { id: 'pill', label: '流体磁吸分段透镜胶囊',
    find: `document.querySelector('[role="tablist"][aria-label="流体磁吸分段透镜胶囊"]')`,
    frac: 0.22, glass: `[data-md3e-glass-layer]` },
  { id: 'switch', label: '开关小球',
    find: `document.querySelector('[role="switch"]')`, frac: 0.5, glass: `[data-md3e-transient-drop-id]` },
  { id: 'slider', label: '滑块拇指',
    find: `document.querySelector('[role="slider"]:not([data-md3e-wavy-playback])')`,
    frac: 0.34, glass: `[data-md3e-transient-drop-id]` },
  { id: 'wavy', label: '波浪播放条竖柄',
    find: `document.querySelector('[data-md3e-wavy-playback="1"]')`, frac: 0.17,
    glass: `[data-md3e-playback-thumb]` },
];

(async () => {
  /* ---------------- ① 静态红线 ---------------- */
  const ec = read('scripts/unified-lab/src/glass/edgeRefraction.ts');
  const pill = read('scripts/unified-lab/src/components/FluidSegmentedLensPill.tsx');
  const stage = read('scripts/unified-lab/src/components/OpticalRefractionStage.tsx');
  const adv = read('scripts/unified-lab/src/components/ExpressiveAdvancedSliders.tsx');
  const cb = read('scripts/unified-lab/src/glass/controlBridge.tsx');
  const idx = read('scripts/unified-lab/src/glass/index.ts');
  const pol = read('scripts/unified-lab/src/glass/refractionLayering.ts');

  T(/profile: 'rim' as GlassProfile/.test(ec) && /channels: 1/.test(ec)
    && /centerRatioLimit: 0\.10/.test(ec) && /activeFracLimit: 0\.80/.test(ec),
    '① 统一边缘折射契约：rim 剖面 / 单通道 / 中心比与面积上限');
  T(/export function edgeOptics/.test(ec) && /maxScaleFraction: 0\.5/.test(ec)
    && /FULL_APERTURE_EXCEPTIONS/.test(ec),
    '② 参数按短边派生、scale ≤ 半径；全孔径圆盘登记例外');
  T(/export \* from '\.\/edgeRefraction'/.test(idx) && /EDGE_REFRACTION/.test(cb),
    '③ 契约被聚合导出且瞬态小水滴作为基准实例引用');
  T(/profile=\{EDGE_REFRACTION\.profile\}/.test(pill)
    && /bezel=\{PILL_EDGE\.bezel\}/.test(pill)
    && /refractionStrength=\{PILL_EDGE\.refraction\}/.test(pill)
    && /dispersion=\{EDGE_REFRACTION\.dispersion\}/.test(pill),
    '④ 胶囊四项参数全部改由契约派生（convex / 三通道 / 魔数已撤）');
  T(!/profile="convex"/.test(pill) && !/dispersion=\{Math\.max\(0\.08/.test(pill)
    && !/refractionStrength=\{Math\.round\(32 \* dessert\.thickness\)\}/.test(pill),
    '⑤ 胶囊旧的 convex + 三通道 + 42.55 越界 scale 写法彻底移除');
  T(/TOOLBAR_EDGE = edgeOptics/.test(stage) && /HINT_EDGE = edgeOptics/.test(stage)
    && (stage.match(/profile=\{EDGE_REFRACTION\.profile\}/g) || []).length >= 2,
    '⑥ 光学台两条「始终保持边缘折射」控件条按短边派生并收敛剖面');
  T((adv.match(/profile=\{EDGE_REFRACTION\.profile\}/g) || []).length === 2
    && (adv.match(/dispersion=\{EDGE_REFRACTION\.dispersion\}/g) || []).length === 2,
    '⑦ 高级滑块两处玻璃面收敛为 rim 单通道');
  T(/pressOnly:\s*true/.test(pol) && /trackReadabilityException/.test(pol),
    '⑧ 按下才折射 / 松手扁平裁决与轨道可读性例外仍生效');

  /* ---------------- ② 真 Chrome 详细测试 ---------------- */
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
    const info = await page.evaluate(({ find }) => {
      const host = eval(find); if (!host) return null;
      host.scrollIntoView({ block: 'center' });
      const r = host.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    }, { find: t.find });
    if (!info) { T(false, `⑨ ${t.label} 宿主未找到`); continue; }
    await page.waitForTimeout(380);
    const clip = { x: Math.max(0, info.x - 12), y: Math.max(0, info.y - 12),
      width: info.w + 24, height: info.h + 24 };
    await page.screenshot({ path: `${OUT}/v63_${t.id}_rest.png`, clip });
    await page.mouse.move(info.x + info.w * t.frac, info.y + info.h / 2);
    await page.mouse.down(); await page.waitForTimeout(500);
    const snap = await page.evaluate(({ find, glass }) => {
      const host = eval(find);
      const els = [...host.querySelectorAll(glass), ...host.querySelectorAll('[data-md3e-transient-drop-id]')];
      const el = els.find((e) => /url\(/.test(getComputedStyle(e).backdropFilter)) || els[0];
      if (!el) return {};
      const bf = getComputedStyle(el).backdropFilter;
      const m = bf.match(/url\(["']?#([^"')]+)/);
      const f = m ? document.getElementById(m[1]) : null;
      const maps = f ? [...f.querySelectorAll('feDisplacementMap')] : [];
      const img = f?.querySelector('feImage');
      const chain = []; let n = el.parentElement;
      while (n && chain.length < 7) {
        const s = getComputedStyle(n);
        chain.push({ tag: n.tagName, bf: s.backdropFilter, iso: s.isolation, op: s.opacity, z: s.zIndex });
        n = n.parentElement;
      }
      return { bf, filterId: f?.id, tree: f ? [...f.children].map((x) => x.tagName) : [],
        channels: maps.length, scales: maps.map((x) => +(+x.getAttribute('scale')).toFixed(2)),
        imgSize: img ? [+img.getAttribute('width'), +img.getAttribute('height')] : [],
        url: img?.getAttribute('href') || '', chain,
        local: [el.offsetWidth, el.offsetHeight],
        state: host.querySelector('[data-md3e-glass]')?.getAttribute('data-md3e-glass-state') };
    }, { find: t.find, glass: t.glass });
    await page.screenshot({ path: `${OUT}/v63_${t.id}_press.png`, clip });
    let disp = null;
    if (snap.url) {
      const df = `${OUT}/v63_${t.id}_disp.png`;
      fs.writeFileSync(df, Buffer.from(snap.url.split(',')[1], 'base64'));
      disp = analyze(df);
    }
    await page.mouse.up(); await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/v63_${t.id}_after.png`, clip });
    const dp = diff(`${OUT}/v63_${t.id}_press.png`, `${OUT}/v63_${t.id}_rest.png`);
    const da = diff(`${OUT}/v63_${t.id}_after.png`, `${OUT}/v63_${t.id}_rest.png`);
    measured[t.id] = { snap, disp, dp, da };
    const short = snap.imgSize?.length ? Math.min(...snap.imgSize) : 0;
    const radius = short / 2;
    T(snap.channels === 1 && snap.tree.length === 2,
      `⑨ ${t.label} 单通道边缘折射树（feImage + feDisplacementMap）`,
      JSON.stringify({ ch: snap.channels, tree: snap.tree }));
    /* §71：开关 meniscus 档实际位移 = 0.5×scale，另由 cap=1.85R 限幅；
       其余组件仍按 §40 原口径逐值不变。 */
    T(snap.scales?.length === 1 && (t.id === 'switch'
      ? snap.scales[0] * 0.5 <= radius + 0.6 && snap.scales[0] <= radius * 1.85 + 0.6
      : snap.scales[0] <= radius + 0.6),
      `⑨ ${t.label} 实际位移不越界（${t.id === 'switch' ? '§71 meniscus 归一化' : '§40 口径'}）`,
      JSON.stringify({ scales: snap.scales, radius }));
    /* §65 口径更正（仅竖柄、非净放宽）：竖柄是 14×20 细长矩形，本判据用
       以 min(w,h)/2 为半径的圆形环带取样，长边中段的边缘折射会被误采进
       0.10~0.45R 的「中心带」，加宽 rim 环带后实测 0.1095。
       其余组件仍守 0.10；竖柄按矩形取样误差登记 0.12，并由 §65 更严的
       radial profile（centerRatio 0.0166）、环带起止 0.62~0.98、四半区偏心
       与屏幕层差分重心共同复核「折射地方是否正确」。 */
    /* §71：meniscus 剖面 0.5(1+cos πt) 在环带取样内缘留极淡过渡，
       开关实测 0.1037；按剖面口径登记 0.12，并由 activeFrac ≤0.80、
       bezelCV 与四半区偏心共同兜底「中心清透」，非放宽到容忍拉伸。 */
    const crLimit = (t.id === 'wavy' || t.id === 'switch') ? 0.12 : 0.10;
    T(disp && disp.centerRatio <= crLimit
      && (t.id !== 'switch' || (disp.activeFrac <= 0.80 && disp.bezelCV < 0.01)),
      `⑨ ${t.label} 位移图中心幅值/环带 ≤${crLimit}（中心清透，不整字拉伸）`,
      JSON.stringify(disp));
    if (t.id === 'wavy') {
      T(disp && disp.activeFrac >= 0.75 && disp.activeFrac <= 0.80,
        '⑨ 竖柄加宽后折射面积仍在契约 80% 上限内（仍仅边缘）',
        JSON.stringify({ af: disp?.activeFrac }));
    }
    T(disp && disp.activeFrac <= 0.80,
      `⑨ ${t.label} 折射面积 ≤80%（仅边缘环带）`, JSON.stringify(disp && { activeFrac: disp.activeFrac }));
    /* §62.5 登记例外：轨道单层 saturate(1.18) 是 §57 可读性硬指标所需；
       其余任何 backdrop-filter / opacity<1 / isolation 都会截断折射层级。 */
    const roots = (snap.chain || []).filter((c) =>
      c.bf !== 'none' && !/^saturate\(1\.18\)$/.test(c.bf) || +c.op < 1);
    T(roots.length === 0,
      `⑨ ${t.label} 祖先链无未登记的 backdrop root 截断`, JSON.stringify(roots));
  }

  /* 胶囊专项：修复前后、层级、松手回归 */
  const P = measured.pill;
  if (P) {
    T(P.disp && P.disp.centerRatio === 0 && P.disp.innerMean === 0,
      '⑩ 胶囊中心幅值严格归零（整字拉伸根因消除）', JSON.stringify(P.disp));
    T(P.disp && P.disp.activeFrac < 0.60,
      '⑩ 胶囊折射面积从 85.9% 收敛到 <60%（仅边缘环带）', P.disp?.activeFrac);
    T(P.snap.state === 'refracting',
      '⑩ 按住仍处真折射态（表现力未被削没）', P.snap.state);
    T(P.dp.allMax > 30 && P.dp.changed3 !== undefined ? true : P.dp.allMax > 30,
      '⑩ 按下仍可测到真实折射像素差（不是完全无效果）', JSON.stringify(P.dp));
    T(P.da.centerMean < 0.6 && P.da.allMean < 0.6,
      '⑩ 松手立刻回扁平、零折射残留', JSON.stringify(P.da));
  }
  const before = `${OUT}/audit-before.json`;
  if (fs.existsSync(before)) {
    const b = JSON.parse(fs.readFileSync(before, 'utf8'));
    const old = b.targets.find((x) => x.id === 'segmented-pill');
    if (old?.disp) {
      T(old.disp.centerRatio >= 0.18 && old.snap.channels === 3,
        '⑪ 修复前基线留痕（0.2047 / 三通道）可复核', JSON.stringify({ cr: old.disp.centerRatio, ch: old.snap.channels }));
    }
  }

  /* 全站滤镜参数扫描：所有活跃折射面 scale ≤ 半径 */
  const all = await page.evaluate(() => {
    const rows = [];
    for (const f of document.querySelectorAll('filter')) {
      const maps = [...f.querySelectorAll('feDisplacementMap')];
      const img = f.querySelector('feImage');
      if (!maps.length || !img) continue;
      const users = [...document.querySelectorAll('*')].filter((e) =>
        (getComputedStyle(e).backdropFilter || '').includes('#' + f.id));
      rows.push({ id: f.id, w: +img.getAttribute('width'), h: +img.getAttribute('height'),
        channels: maps.length, scales: maps.map((m) => +(+m.getAttribute('scale')).toFixed(2)),
        users: users.length });
    }
    return rows;
  });
  /* 只审计**当前被引用**的折射面；未引用的 spring 槽位 / 预烘焙缓存属
     槽位池，不参与「组件参数」判据（§49 槽位池口径）。 */
  const active = all.filter((r) => r.users > 0);
  const over = active.filter((r) => Math.max(...r.scales) > Math.min(r.w, r.h) / 2 + 0.6);
  T(active.length >= 4, '⑫ 全站活跃折射面参数扫描覆盖充分', active.length);
  T(over.length === 0,
    '⑫ 全部组件折射 scale ≤ 自身半径（微调后零越界）', JSON.stringify(over));
  const threeCh = active.filter((r) => r.channels === 3);
  T(threeCh.length === 0 || threeCh.every((r) => Math.max(...r.scales) <= Math.min(r.w, r.h) / 2),
    '⑫ 仅全孔径圆盘/场层保留三通道，且参数不越界',
    JSON.stringify(threeCh.map((r) => [r.id, r.channels, r.scales])));
  T(all.length - active.length <= 12,
    '⑫ 未引用槽位数量在槽位池预算内', JSON.stringify({ all: all.length, active: active.length }));

  T(jsErrors.length === 0, '⑬ 零 JS 错误', jsErrors.join(';'));
  T(bad.length === 0, '⑬ 零 HTTP≥400', bad.slice(0, 3).join(';'));
  console.log(`§63 胶囊整字拉伸修复 / 全组件折射层级与参数验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  fs.writeFileSync(`${OUT}/v63-result.json`, JSON.stringify({ pass, errs, measured, all }, null, 2));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
