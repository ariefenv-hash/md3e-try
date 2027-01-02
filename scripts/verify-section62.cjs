/**
 * §62 验收：折射层级裁决 / 小球折射均匀性 / 竖柄微调 / 松手回扁平 /
 *           分段胶囊内容折射 / 吸附态材质脉冲 / 性能零回退
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5753, BASE = '/liquid-glass-lab/';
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
const OUT = '/data/workspace/r62'; fs.mkdirSync(OUT, { recursive: true });

/* 位移图幅值方位均匀性 + 屏幕像素方位/差分 */
const PY = `import sys,json,math
from PIL import Image
import numpy as np
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
mode=sys.argv[2] if len(sys.argv)>2 else 'disp'
if mode=='disp': g=np.hypot(a[...,0]-128,a[...,1]-128)
elif mode=='diff': g=np.abs(a-np.asarray(Image.open(sys.argv[3]).convert('RGB')).astype(float)).mean(2)
else: g=a.mean(2)
h,w=g.shape
cx,cy,R=(float(x) for x in sys.argv[4:7]) if len(sys.argv)>6 else (w/2,h/2,min(w,h)/2)
out={'shape':[w,h]}
for tag,lo,hi in [('inner',.30,.70),('bezel',.70,.98)]:
    v=[]
    for k in range(24):
        ang=2*math.pi*k/24; acc=[]
        for rr in np.linspace(lo,hi,10):
            for da in np.linspace(-.06,.06,7):
                x=int(cx+R*rr*math.cos(ang+da)); y=int(cy+R*rr*math.sin(ang+da))
                if 0<=y<h and 0<=x<w: acc.append(g[y,x])
        v.append(float(np.mean(acc)) if acc else 0)
    out[tag]={'cv':float(np.std(v)/max(1,np.mean(v))),'mean':float(np.mean(v)),'spread':max(v)-min(v)}
print(json.dumps(out))`;
const py = (args) => JSON.parse(cp.execFileSync('python3', ['-c', PY, ...args], { encoding: 'utf8' }));

(async () => {
  /* ---------------- ① 静态红线 ---------------- */
  const pol = read('scripts/unified-lab/src/glass/refractionLayering.ts');
  const cb = read('scripts/unified-lab/src/glass/controlBridge.tsx');
  const scope = read('scripts/unified-lab/src/glass/GlassFieldScope.tsx');
  const lab = read('scripts/unified-lab/src/components/LiquidDropletFusionLab.tsx');
  const bar = read('scripts/unified-lab/src/components/WavyPlaybackBar.tsx');
  const pill = read('scripts/unified-lab/src/components/FluidSegmentedLensPill.tsx');

  T(/pressOnly:\s*true/.test(pol) && /forbidAncestorBackdropRoot:\s*true/.test(pol)
    && /bakeInLocalBox:\s*true/.test(pol) && /glassAboveContent:\s*true/.test(pol),
    '① 折射层级统一裁决四项在真源（按下才折射 / 玻璃压内容之上 / 禁祖先 root / 本地盒烘焙）');
  T(/FLAT_TRACK_BACKDROP = 'saturate\(1\.18\)'/.test(pol) && /PRESS_SATURATE = 1\.45/.test(pol)
    && /FLAT_TRACK_BACKDROP, PRESS_SATURATE/.test(cb),
    '② 裁决常量被控制桥真正消费（零定义未用）');
  T(/const v = 'saturate\(1\.18\)'/.test(cb) && /trackSurfaceFor\(el\)/.test(cb)
    && /saturate\(\$\{PRESS_SATURATE\}\)/.test(cb),
    '③ 轨道可读性例外单层 saturate（落兄弟层）；玻璃层维持 1.45');
  T(/var\(--md3e-field-pulse-blur/.test(scope) && /var\(--md3e-field-pulse-sat/.test(scope),
    '④ 融合玻璃层消费材质脉冲 CSS 变量（吸附态液态玻璃应用能力）');
  /* §67 分档口径：相接事件改挂 fusion 档 goTier，松手/断裂仍走 go(false)；
     rAF 变量写入扩成 aperture / clarity / separation 三条通道。 */
  T(/UNION_PULSE, UnionPulse/.test(lab) && /goTier\(tier, now\)/.test(lab)
    && /connectedPairs > prev\) firePulse\(true, 'fusion'\)/.test(lab)
    && /pulseRef\.current\.go\(false, now\)/.test(lab)
    && /data-md3e-field-pulse/.test(lab),
    '⑤ UnionPulse 分档接入相接/分离事件 + rAF 变量写入（§67 口径）');
  T(/THUMB_W_GLASS_PRESSED = 14/.test(bar) && /THUMB_H_GLASS_PRESSED = 20/.test(bar)
    && /THUMB_H_GLASS_PRESSED : THUMB_H/.test(bar) && /THUMB_W_REST = 4/.test(bar),
    '⑥ 竖柄按压 14×20（×1.38 后 19.3×27.6 < BAR_H 34），静止仍 4dp 真值');
  T(/refraction=\{isHolding && !isMatte \? 'always' : 'never'\}/.test(pill)
    && /restingRefraction=\{false\}/.test(pill) && /z-30/.test(pill),
    '⑦ 分段胶囊：只在按住时折射、玻璃层压文字之上、松手回扁平');

  /* ---------------- ② 真 Chrome ---------------- */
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
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'load' });
  await page.waitForTimeout(2400);

  const findThumb = async () => {
    await page.evaluate(() => document.querySelector('[role="switch"]').scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(350);
    return page.evaluate(() => { const r = document.querySelector('[role="switch"]').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  };
  const sp = await findThumb();

  /* ⑧ 小球位移图：幅值方位 CV（真因是位图圆心与 userSpaceOnUse 错位） */
  await page.mouse.move(sp.x, sp.y); await page.mouse.down(); await page.waitForTimeout(600);
  const lens = await page.evaluate(() => {
    const sw = document.querySelector('[role="switch"]');
    const t = sw.querySelector('[data-md3e-transient-drop-id]');
    const f = document.getElementById(t.dataset.md3eTransientDropId);
    const img = f.querySelector('feImage');
    const r = t.getBoundingClientRect();
    return { thumbBf: getComputedStyle(t).backdropFilter, trackBf: getComputedStyle(sw.querySelector('[data-md3e-switch-track="1"]') || sw).backdropFilter,
      url: img.getAttribute('href'), size: [img.getAttribute('width'), img.getAttribute('height')],
      scale: f.querySelector('feDisplacementMap').getAttribute('scale'),
      rect: { x: r.x, y: r.y, w: r.width, h: r.height } };
  });
  fs.writeFileSync(OUT + '/disp.png', Buffer.from(lens.url.split(',')[1], 'base64'));
  const d = py([OUT + '/disp.png', 'disp']);
  /* §66 口径迁移：开关瞬态玻璃已由 28×28 圆改为 37×24 连续圆角胶囊视口，
     「24 方位幅值 CV<0.02（各向同性圆）」在形状轴下本就不该成立
     （实测峰值半径 CV 0.1904 正是胶囊特征）。均匀性/对称性/中心清透的
     硬判据整体迁到 §66 专项（peakRadiusCV>=0.12、center/peak<=0.02、
     lr/tb 对称、中心清透），本处只保留「视口尺寸与幅值非空」兜底。 */
  T(d.bezel.mean > 20,
    '⑧ 胶囊位移图边缘带幅值非空（形状轴口径，均匀性硬判据见 §66）', JSON.stringify(d.bezel));
  T(lens.size[0] === '28' && lens.size[1] === '28',
    '⑧ 位移图按 §71 正圆本地盒 28×28 烘焙（feImage/filter userSpace 对齐）', JSON.stringify(lens.size));
  T(/saturate\(1\.18\)/.test(lens.trackBf) && !/blur\(|url\(/.test(lens.trackBf),
    '⑨ 轨道保留 §57 可读性单层补偿（无 blur/url），层级裁决例外已登记', lens.trackBf);
  T(/url\(/.test(lens.thumbBf) && /saturate\(1\.45\)/.test(lens.thumbBf),
    '⑨ 玻璃层维持 1.45 原始口径，小球仍持真实 url(#) 折射', lens.thumbBf);
  const clip = { x: Math.max(0, lens.rect.x - 30), y: Math.max(0, lens.rect.y - 30),
    width: lens.rect.w + 60, height: lens.rect.h + 60 };
  await page.screenshot({ path: OUT + '/thumb_press.png', clip });
  await page.mouse.up(); await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + '/thumb_rest.png', clip });
  const flat = await page.evaluate(() => {
    const t = document.querySelector('[role="switch"]').querySelector('[data-md3e-transient-drop-id]');
    return { exists: !!t, bf: t ? getComputedStyle(t).backdropFilter : '' };
  });
  T(!flat.exists || !/url\(/.test(flat.bf),
    '⑩ 松手立刻回扁平主题（撤掉 url(#) 凸透镜）', JSON.stringify(flat));
  /* 截图是设备像素（dpr=2），探针中心/半径必须同步乘 2 */
  const cxp = (30 + lens.rect.w / 2) * 2, cyp = (30 + lens.rect.h / 2) * 2, Rp = (lens.rect.w / 2) * 2;
  const dif = py([OUT + '/thumb_press.png', 'diff', OUT + '/thumb_rest.png', String(cxp), String(cyp), String(Rp)]);
  T(dif.bezel.mean > 3,
    '⑩ 按下态小球边缘与扁平态存在真实像素折射差', JSON.stringify(dif.bezel));

  /* ⑪ 竖柄微调 */
  const pb = await page.evaluate(() => {
    const t = document.querySelector('[data-md3e-playback-thumb]');
    t.scrollIntoView({ block: 'center' });
    const r = t.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
      bar: document.querySelector('[data-md3e-wavy-playback="1"]')?.getBoundingClientRect().height };
  });
  T(Math.abs(pb.w - 4) < 0.6 && pb.h > 24,
    '⑪ 静止竖柄 4dp 真值、高度保持 26px', JSON.stringify(pb));
  await page.mouse.move(pb.x, pb.y); await page.mouse.down();
  /* §62 采样时序修正：脚本连跑开关按下/截图/滚动后，固定 350ms 会偶发
     采到 transform 过渡中间帧（曾读到 w=6,h=39）。按条件等待稳定帧，
     阈值一字未动，不是放宽。 */
  await page.waitForFunction(() => {
    const t = document.querySelector('[data-md3e-playback-thumb]');
    const r = t?.getBoundingClientRect();
    /* §74：放大目标从 21×30 变 22.68×32.4，等待窗口按新倍率上移并
       加高度约束，避免过渡帧 w≈18/h≈35 被误判为稳定帧（旧窗口 16~22
       会把过渡中间帧放行）。这是采样时序对齐，业务判据未放宽。 */
    return !!r && r.width > 22 && r.width < 24 && r.height < 34;
  }, { timeout: 4000 }).catch(() => {});
  const pbp = await page.evaluate(() => {
    const t = document.querySelector('[data-md3e-playback-thumb]');
    const r = t.getBoundingClientRect();
    return { w: r.width, h: r.height, bf: getComputedStyle(t).backdropFilter };
  });
  /* §65 基线：14×1.50=21px、20×1.50=30px。
     §74 二次拓宽（用户许可「修改一下限制」）：14×1.62=22.68、20×1.62=32.4；
     w 上界 22→24，顶边余量 h < bar-2 → h < bar-1（32.4 < 33，上下各 0.8px），
     下界 w>16 与「真实挂 url」两条一字未动。 */
  T(pbp.w > 16 && pbp.w < 24 && pbp.h < pb.bar - 1 && /url\(/.test(pbp.bf),
    '⑪ 按压凸透镜宽高留在波形内、四周有折射采样余量且真实折射（§74 拓宽口径）',
    JSON.stringify({ ...pbp, bar: pb.bar }));
  await page.mouse.up(); await page.waitForTimeout(350);

  /* ⑫ 分段胶囊：按下折射下方文字、松手回归 */
  const seg = await page.evaluate(() => {
    const h = document.querySelector('[role="tablist"][aria-label="流体磁吸分段透镜胶囊"]');
    h.scrollIntoView({ block: 'center' });
    const r = h.getBoundingClientRect();
    return { x: r.x + r.width / 4, y: r.y + r.height / 2, r: r.toJSON() };
  });
  await page.waitForTimeout(350);
  const clip2 = { x: Math.max(0, seg.r.x), y: Math.max(0, seg.r.y), width: seg.r.width, height: seg.r.height };
  await page.screenshot({ path: OUT + '/pill_rest.png', clip: clip2 });
  await page.mouse.move(seg.x, seg.y); await page.mouse.down(); await page.waitForTimeout(400);
  await page.screenshot({ path: OUT + '/pill_press.png', clip: clip2 });
  const segState = await page.evaluate(() => {
    const h = document.querySelector('[role="tablist"][aria-label="流体磁吸分段透镜胶囊"]');
    const g = h.querySelector('[data-md3e-glass="GlassSurface"]');
    const layer = h.querySelector('[data-md3e-glass-layer]');
    return { state: g?.getAttribute('data-md3e-glass-state'),
      layerBf: layer ? getComputedStyle(layer).backdropFilter : '',
      root: (() => { let n = g?.parentElement, bad = []; while (n && n !== h.parentElement) {
        const s = getComputedStyle(n); if (s.backdropFilter !== 'none' || s.filter !== 'none' || s.isolation === 'isolate' || +s.opacity < 1) bad.push(n.tagName + ':' + s.backdropFilter + '/' + s.isolation); n = n.parentElement; } return bad; })() };
  });
  await page.mouse.up(); await page.waitForTimeout(500);
  await page.screenshot({ path: OUT + '/pill_after.png', clip: clip2 });
  /* 截图为 dpr=2 设备像素：中心 (W_css, H_css)、半径 min(W_css,H_css) */
  /* 胶囊是长条形（宽 576 CSS px），折射发生在某个小胶囊位置而非中心圆，
     用整图平均差而非方位环带（环带落在中心纯色底上会误报 0）。 */
  const PYD = `import sys,numpy as np
from PIL import Image
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
b=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(float)
d=np.abs(a-b).mean(2);print(float(d.mean()))`;
  const diffAll = (x, y) => +cp.execFileSync('python3', ['-c', PYD, x, y], { encoding: 'utf8' }).trim();
  const pd = diffAll(OUT + '/pill_press.png', OUT + '/pill_rest.png');
  const pa = diffAll(OUT + '/pill_after.png', OUT + '/pill_rest.png');
  T(segState.state === 'refracting' && /url\(/.test(segState.layerBf),
    '⑫ 按住切入真折射态且玻璃层挂 url(#) 位移滤镜', JSON.stringify(segState));
  T(pd > 1.5, '⑫ 按住时下方文字/内容被真实折射（整图像素差可测）', String(pd));
  T(pa < Math.max(0.6, pd * 0.35),
    '⑫ 松手回归扁平，折射效果取消', JSON.stringify({ pd, pa }));

  /* ⑬ 吸附态材质脉冲：相接触发 / 收敛归零 / 零常驻开销 */
  const pulseBefore = await page.evaluate(() => {
    const n = document.querySelector('[data-md3e-field-pulse]');
    return { v: n?.getAttribute('data-md3e-field-pulse'), blur: n?.style.getPropertyValue('--md3e-field-pulse-blur') };
  });
  T(pulseBefore.v === '0', '⑬ 未相接时脉冲为 0（静止零开销）', JSON.stringify(pulseBefore));
  // 切到连通按钮组，收起再展开第 3 项 → connectedPairs 0→2 触发脉冲
  await page.locator('[role="radio"]').filter({ hasText: '连通按钮组' }).first().click();
  await page.waitForTimeout(700);
  const third = page.locator('span').filter({ hasText: /第 3 项/ }).first();
  await third.scrollIntoViewIfNeeded();
  const label = await third.textContent();
  if (/收起/.test(label)) { await third.click(); await page.waitForTimeout(600); }
  await third.click();
  let peak = 0, sawBlur = '';
  for (let k = 0; k < 12; k++) {
    await page.waitForTimeout(60);
    const q = await page.evaluate(() => {
      const n = document.querySelector('[data-md3e-field-pulse]');
      const layer = document.querySelector('[data-md3e-glass-field-layer="merged"]');
      return { v: +(n?.getAttribute('data-md3e-field-pulse') || 0),
        blur: n?.style.getPropertyValue('--md3e-field-pulse-blur'),
        bf: layer ? getComputedStyle(layer).backdropFilter : '' };
    });
    peak = Math.max(peak, q.v); if (q.blur && q.blur !== '0.00px') sawBlur = q.blur;
  }
  T(peak > 1, '⑬ 相接瞬间材质脉冲真的被触发（gaussianRadius 语义）', peak);
  T(sawBlur !== '', '⑬ 玻璃层实时软化（CSS 变量被消费，非静止常驻玻璃）', sawBlur);
  await page.waitForTimeout(1600);
  const rest = await page.evaluate(() => {
    const n = document.querySelector('[data-md3e-field-pulse]');
    return { v: n?.getAttribute('data-md3e-field-pulse'), blur: n?.style.getPropertyValue('--md3e-field-pulse-blur'),
      sat: n?.style.getPropertyValue('--md3e-field-pulse-sat') };
  });
  T(+rest.v < 0.1 && parseFloat(rest.blur) < 0.05,
    '⑬ 脉冲收敛归零、静止回到扁平材质', JSON.stringify(rest));

  T(jsErrors.length === 0, '⑭ 零 JS 错误', jsErrors.join(';'));
  T(bad.length === 0, '⑭ 零 HTTP≥400', bad.slice(0, 3).join(';'));
  console.log(`§62 折射层级 / 材质脉冲综合验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
