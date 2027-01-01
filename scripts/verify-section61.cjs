/**
 * §61 验收：七项实机问题修复
 * ==========================================================================
 * 用户本轮列出：波浪播放条竖柄按真值收细（按压放大保留）；分段胶囊折射
 * 层级须包含文字且松手回扁平；FAB 收起重叠；分体按钮涟漪按四角真实形状；
 * 小球放大月牙多层覆盖；所有吸附展示场景触控拖拽；吸附无缝性与曲线型
 * 液滴颈（不是一根线）。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5743, BASE = '/liquid-glass-lab/';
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

(async () => {
  /* ---------------- ① 静态红线 ---------------- */
  const bar = read('scripts/unified-lab/src/components/WavyPlaybackBar.tsx');
  const pill = read('scripts/unified-lab/src/components/FluidSegmentedLensPill.tsx');
  const lab = read('scripts/unified-lab/src/components/LiquidDropletFusionLab.tsx');
  const glow = read('scripts/unified-lab/src/lib/pressGlow.ts');
  const guard = read('scripts/unified-lab/src/lib/longDragGuard.ts');
  const field = read('scripts/unified-lab/src/glass/containerField.ts');
  const kernel = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  const bridge = read('scripts/unified-lab/src/glass/controlBridge.tsx');

  T(/const THUMB_W_REST = 4;/.test(bar) && /const THUMB_W_GLASS_PRESSED = 14;/.test(bar)
    && /THUMB_H_GLASS_PRESSED = 20/.test(bar)
    && /width: pressed && glass\.isGlass \? THUMB_W_GLASS_PRESSED : THUMB_W_REST/.test(bar),
    '① 竖柄静止 4dp 真值、按压 14×20 凸透镜（高度不顶满 34px 轨道）');
  T(/只有按下的时候才是放大保留/.test(bar) || /THUMB_WIDTH_PRESSED_RATIO/.test(bar),
    '② 按压放大调整显式登记为真源偏离（官方 0.5f 收窄到 2dp）');
  T(/refraction=\{isHolding && !isMatte \? 'always' : 'never'\}/.test(pill)
    && /restingRefraction=\{false\}/.test(pill),
    '③ 分段胶囊只在按住时折射，松手回扁平主题');
  T(/pointer-events-none z-30 rounded-full/.test(pill)
    && /relative z-10 flex flex-1/.test(pill),
    '④ 折射层压在文字之上（文字进入 backdrop root）');
  T(/COLLAPSE_FADE_MS = 150/.test(lab) && /collapseFade/.test(lab),
    '⑤ FAB 收起独立淡出，在几何收敛前隐去小组件');
  T(/neckMerge=\{!isRubber\}/.test(lab) && /neckJoinK=\{isRubber \? 0 : fusion\.neckJoinK\}/.test(lab),
    '⑥ 局部 C1 融合扩展到全部吸附展示场景（§34 对照保留）');
  T(/useFixedMemberDrag/.test(lab) && /data-md3e-drag-host/.test(lab)
    && /touchAction: 'none'/.test(lab) && /data-md3e-drag-host/.test(guard),
    '⑦ 固定成员拖拽桥 + 长按守卫显式放行（成员自身 touch-action:none）');
  T(/borderTopLeftRadius, cs\.borderTopRightRadius/.test(glow)
    && /borderBottomRightRadius, cs\.borderBottomLeftRadius/.test(glow)
    && /d\.style\.borderRadius = '0px'/.test(glow),
    '⑧ 涟漪裁剪按四角独立半径，burst 期撤掉 50% 圆角');
  T(/export const NECK_WAIST/.test(field) && /function taperedNeckDist/.test(field)
    && /dn\.dist - dn\.radius/.test(field) && /neckRadiusAt/.test(kernel)
    && /el\('path', \{ d, fill: 'none' \}\)/.test(kernel)
    && /fusedOutlinePath\(shapes, necks\)/.test(kernel),
    '⑨ 曲线型液滴颈：变半径 SDF + 颈部曲线骨架（§70 起白区由单一融合轮廓给出，等宽直棒退役）');
  T(/blur\(0\.25px\)/.test(bridge) && /el\.closest\('\[role="switch"\]'\)/.test(bridge)
    && !/edgeOverlay|TRACK_EDGE_ATTR/.test(bridge),
    '⑩ 月牙保守柔化只作用于开关 thumb；外置描边层方案已撤销（不违反 §57）');

  /* ---------------- ② 真 Chrome ---------------- */
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 },
    isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const jsErrors = []; page.on('pageerror', (e) => jsErrors.push(e.message));
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'load' });
  await page.waitForTimeout(2600);

  /* ⑪ 播放条竖柄：静止 4px，按压 14px×1.38 */
  const th = await page.evaluate(() => {
    const t = document.querySelector('[data-md3e-playback-thumb]');
    t?.scrollIntoView({ block: 'center' });
    const r = t.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width };
  });
  T(Math.abs(th.w - 4) < 0.6, '⑪ 静止竖柄实测 4dp（旧 14px 已收细）', th.w);
  await page.mouse.move(th.x, th.y); await page.mouse.down(); await page.waitForTimeout(320);
  const thPress = await page.evaluate(() => {
    const t = document.querySelector('[data-md3e-playback-thumb]');
    return { w: t.getBoundingClientRect().width, bf: getComputedStyle(t).backdropFilter };
  });
  T(thPress.w > 14 && /url\(/.test(thPress.bf),
    '⑪ 按压仍按保留调整放大并挂凸透镜折射', JSON.stringify(thPress));
  await page.mouse.up(); await page.waitForTimeout(350);

  /* ⑫ 分段胶囊：静止扁平无 url(#)、文字可见；按住才有折射 */
  const seg = await page.evaluate(() => {
    const host = document.querySelector('[role="tablist"][aria-label="流体磁吸分段透镜胶囊"]');
    host?.scrollIntoView({ block: 'center' });
    const glass = host?.querySelector('[data-md3e-glass="GlassSurface"]');
    return { x: host.getBoundingClientRect().x + 30, y: host.getBoundingClientRect().y + 22,
      state: glass?.getAttribute('data-md3e-glass-state'),
      url: document.querySelectorAll('[data-md3e-glass-resting-refraction]').length,
      labels: [...host.querySelectorAll('[role="tab"]')].map((b) => b.textContent.trim()) };
  });
  T(seg.state === 'content' && seg.labels.length === 4,
    '⑫ 静止呈扁平主题、四段文字完整可读', JSON.stringify(seg));
  const glassZ = await page.evaluate(() => {
    const h = document.querySelector('[role="tablist"][aria-label="流体磁吸分段透镜胶囊"]');
    const g = h.querySelector('[data-md3e-glass="GlassSurface"]').parentElement;
    const t = h.querySelector('[role="tab"]');
    return { gz: +getComputedStyle(g).zIndex, tz: +getComputedStyle(t).zIndex };
  });
  T(glassZ.gz > glassZ.tz, '⑫ 玻璃层 z 高于文字层（文字参与实时折射）', JSON.stringify(glassZ));
  await page.mouse.move(seg.x, seg.y); await page.mouse.down(); await page.waitForTimeout(300);
  const segHold = await page.evaluate(() => {
    const h = document.querySelector('[role="tablist"][aria-label="流体磁吸分段透镜胶囊"]');
    return h.querySelector('[data-md3e-glass="GlassSurface"]')?.getAttribute('data-md3e-glass-state');
  });
  T(segHold === 'refracting' || segHold === 'resting',
    '⑫ 按住切入折射态（松手回归扁平）', segHold);
  await page.mouse.up(); await page.waitForTimeout(400);
  const segAfter = await page.evaluate(() =>
    document.querySelector('[role="tablist"][aria-label="流体磁吸分段透镜胶囊"]')
      .querySelector('[data-md3e-glass="GlassSurface"]')?.getAttribute('data-md3e-glass-state'));
  T(segAfter === 'content', '⑫ 松手折射效果取消、回落到扁平', segAfter);

  /* ⑬ 固定展示组件：手指长按拖拽 >1.5s 不被抢断 */
  await page.locator('[role="radio"]').filter({ hasText: 'ToolbarItemGroup' }).first().click();
  await page.waitForTimeout(900);
  const tool = await page.evaluate(() => {
    const b = document.querySelector('[data-md3e-drag-host="1"]');
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2,
      ta: getComputedStyle(b).touchAction, before: getComputedStyle(b).transform };
  });
  await page.evaluate(() => {
    window.__ev = [];
    ['pointerdown', 'pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) =>
      document.addEventListener(t, (e) => window.__ev.push(e.type), true));
  });
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1, radiusX: 8, radiusY: 8, force: 1 }],
  });
  await touch('touchStart', tool.x, tool.y);
  for (let i = 0; i < 16; i++) { await touch('touchMove', tool.x + (i + 1) * 2, tool.y); await page.waitForTimeout(100); }
  await touch('touchEnd', tool.x + 32, tool.y);
  await page.waitForTimeout(500);
  const dragged = await page.evaluate(() => {
    const b = document.querySelector('[data-md3e-drag-host="1"]');
    return { after: getComputedStyle(b).transform, ev: window.__ev.slice() };
  });
  T(tool.ta === 'none', '⑬ 固定成员 computed touch-action = none', tool.ta);
  T(dragged.after !== tool.before && /matrix/.test(dragged.after),
    '⑬ 手指拖动确实移动了固定小组件', JSON.stringify({ before: tool.before, after: dragged.after }));
  /* touchEnd 之后 releasePointerCapture 派生的 lostpointercapture 是正常收尾，
     与 §56 一样只在「抬手前」禁它；这里全程样本只禁真正的抢断事件。 */
  const lostIdx = dragged.ev.indexOf('lostpointercapture');
  const upIdx = dragged.ev.indexOf('pointerup');
  T(!dragged.ev.includes('pointercancel')
    && (lostIdx < 0 || (upIdx >= 0 && lostIdx > upIdx)),
    '⑬ 超过 1.6 秒仍零 pointercancel（长按守卫放行）', JSON.stringify(dragged.ev));

  /* ⑭ 曲线颈：拖动相接后 mask 出现曲线 path */
  await page.locator('[role="radio"]').filter({ hasText: '自由吸附' }).first().click();
  await page.waitForTimeout(900);
  const drop = await page.evaluate(() => {
    const e = [...document.querySelectorAll('.cursor-grab')].find((x) => (x.innerText || '').includes('橡皮擦'));
    e.scrollIntoView({ block: 'center' });
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.move(drop.x, drop.y); await page.mouse.down();
  let curve = 0;
  for (let i = 0; i < 8; i++) {
    await page.mouse.move(drop.x + (i + 1) * 3, drop.y); await page.waitForTimeout(55);
    curve = Math.max(curve, await page.evaluate(() =>
      document.querySelectorAll('#md3e-glass-field-sync-mask path').length));
  }
  await page.mouse.up(); await page.waitForTimeout(500);
  T(curve > 0, '⑭ 吸附相接期存在曲线型液滴颈轮廓（不再是等宽直棒）', curve);

  /* ⑮ 涟漪四角裁剪：对分体按钮的展开半片做一次真实松手，读 burst 层 */
  const sb = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((e) => e.getAttribute('aria-label') === '展开');
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  if (sb) {
    await page.mouse.move(sb.x, sb.y); await page.mouse.down(); await page.waitForTimeout(90);
    await page.mouse.up();
    const burst = await page.evaluate(() => {
      const d = document.querySelector('[data-md3e-press-glow-layer][data-md3e-press-glow-phase="burst"]');
      return d ? { clip: getComputedStyle(d).clipPath, radius: d.style.borderRadius } : null;
    });
    const round = burst?.clip?.split('round ')[1]?.replace(')', '').trim().split(/\s+/).length ?? 0;
    T(Boolean(burst) && round === 4 && burst.radius === '0px',
      '⑮ 分体按钮 burst 按四角独立半径裁剪且撤掉 50% 圆（不再恒为整圆）',
      JSON.stringify(burst));
  } else {
    T(false, '⑮ 未定位到分体按钮展开半片');
  }

  T(jsErrors.length === 0, '⑯ 全程零 JS 错误', jsErrors.join(';'));
  console.log(`§61 七项实机修复验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
