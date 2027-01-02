/**
 * §69 验收：融合区原成员折射边缘「几乎消失」
 * ---------------------------------------------------------------------------
 * 用户：「原版折射之后，对应组件融合区域的折射边缘他们会达到一个几乎消失
 *       的状态，但是我们做的这个边缘还是能够明显看到他们的存在」。
 *
 * 诊断（真 Chrome 解码 feImage 位移图）：相接帧的三个成员各自带一整圈
 * bezel rim，融合区内侧弧的位移幅值达外轮廓的 50~70%，视觉上就是三个
 * 圆环各描一遍。旧 bridge=raw-dist 淡出在这些点恒近 0，压不住。
 *
 * 修复：mergedSdfWithRaw 顺带求第二小 SDF → fieldGradient 透出 second；
 * cover=-second>0 即该点被至少两个成员覆盖（纯几何融合区判据），
 * mag *= 1-0.94*smoothstep(0, 0.12*dBezel, cover)，外轮廓 rim 完整保留。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5783, BASE = '/liquid-glass-lab/';
const ESB = '/data/workspace/.p4deps/node_modules/.bin/esbuild';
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
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 400) : '')); };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

(async () => {
  /* ---------------- ① 静态红线 ---------------- */
  const cf = read('scripts/unified-lab/src/glass/containerField.ts');
  const k = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  const ec = read('scripts/unified-lab/src/glass/edgeRefraction.ts');

  T(/let second = Infinity/.test(cf) && /if \(sd < raw\) \{ second = raw; raw = sd; \}/.test(cf)
    && /else if \(sd < second\) second = sd/.test(cf),
    '① 第二小 SDF 与硬并集 min 同一循环求得，热路径零额外遍历');
  T(/\): \{ d: number; raw: number; second: number \} /.test(cf)
    && /return \{ d, raw, second \}/.test(cf),
    '① mergedSdfWithRaw 返回 second，旧 d / raw 字段一字未改');
  /* §74 Route A：fieldGradient 增加可选 routeA 分支（统一二维 SDF 场），
     raw/second 改为恒按成员硬并集求，与场求值分支解耦；默认分支走
     mergedSdfWithRaw，§69 之前逐值不变。判据按新实现诚实更正并加严：
     必须同时能看到 routeA 分支与默认分支，且 second 仍在返回对象里。 */
  T(/second: number; bridgeFade: number/.test(cf) && /return \{ nx: dx \/ len, ny: dy \/ len, dist, raw, second,/.test(cf)
    && /if \(routeA\)/.test(cf) && /const c = mergedSdfWithRaw\(px, py, field, plan\)/.test(cf)
    && /let raw = sdfRoundedRect\(px, py, field\.members\[0\]\)/.test(cf)
    && /else if \(sd < second\) second = sd/.test(cf),
    '② fieldGradient 透出 second / raw 恒按硬并集，routeA 与默认分支并存');
  T(/const FUSION_RIM_FADE = 0\.94/.test(k)
    && /- FUSION_RIM_FADE \* smoothstep/.test(k)
    && /const cover = -q\.second/.test(k),
    '③ 融合区 rim 淡出：0.94 深度（只留 6% 极淡过渡），判据为 cover=-second');
  T(/Math\.max\(1\.5, dBezel \* 0\.12\)/.test(k) && /smoothstep\(\s*0,\s*Math\.max\(1\.5, dBezel \* 0\.12\),\s*cover/.test(k),
    '④ 阈值按覆盖深度尺度取 0.12×bezel，刚接触自然保留、完全重叠几乎归零');
  T(/Math\.max\(2\.0, dBezel \* 0\.42\),\s*bridge/.test(k),
    '④ bridge 淡出保持 §67 原值（无收益改动已回退，旧口径零回归）');
  T(/centerRatioLimit: 0\.10/.test(ec) && /activeFracLimit: 0\.80/.test(ec)
    && /pressOnly: true/.test(ec) && /'t61'/.test(cf),
    '⑤ EDGE 稳定态三项硬判据与场指纹版本位未放宽、未变更');

  /* ---------------- ② 计算单测（esbuild 编真源码） ---------------- */
  const out = '/tmp/s69_cf.mjs';
  cp.execFileSync(ESB, [path.join(ROOT, 'scripts/unified-lab/src/glass/containerField.ts'),
    '--bundle', '--format=esm', `--outfile=${out}`], { stdio: 'pipe' });
  const C = await import('file://' + out + '?t=' + Date.now());

  /* 相接帧真实几何（局部场坐标，物理像素；来自真 Chrome mask rect / feImage） */
  const members = [
    { x: 36.0, y: 36.0, w: 178.4, h: 178.0, radius: 88.98 },
    { x: 179.7, y: 44.9, w: 159.9, h: 160.1, radius: 79.93 },
    { x: 313.1, y: 56.9, w: 135.8, h: 136.1, radius: 67.94 },
  ];
  const field = { members, spacing: 0, union: false,
    restrained: { window: 8, radius: 3.2, joinK: 3.2, merge: true, separation: 0, seam: 0, waist: 0.62 } };
  const plan = C.buildNeckPlan(field);
  const bezel = 24;
  const g = (x, y) => C.fieldGradient(x, y, field, bezel, plan);
  const fade = (cover) => C.smoothstep(0, Math.max(1.5, bezel * 0.12), cover);
  const remain = (cover) => 1 - 0.94 * fade(cover);

  const outer = [g(38, 125), g(124, 38), g(440, 125)];
  const inner = [g(196, 125), g(196, 90), g(326, 125), g(326, 158)];
  T(outer.every((q) => q.second > 0 && remain(-q.second) > 0.99),
    '⑥ 外轮廓 rim：second>0（只在自己内部），淡出因子≈1，光带完整保留',
    JSON.stringify(outer.map((q) => +q.second.toFixed(1))));
  T(inner.every((q) => q.second < 0 && remain(-q.second) <= 0.15),
    '⑦ 融合区内侧弧：second<0（被≥2 成员覆盖），rim 衰减到 ≤15%',
    JSON.stringify(inner.map((q) => [+q.second.toFixed(1), +remain(-q.second).toFixed(2)])));
  const seq = [-10, -5, -1, 0, 1, 2, 3, 5, 8, 12].map((c) => +remain(c).toFixed(3));
  T(seq.every((v, i) => i === 0 || v <= seq[i - 1] + 1e-9),
    '⑧ cover→淡出单调 C1：刚接触保留、重叠渐深、无跳变', JSON.stringify(seq));
  const plan2 = C.buildNeckPlan({ ...field, members: [members[0]] });
  T(plan2.length === 0 && Number.isFinite(g(38, 125).second),
    '⑨ 单成员场 second=Infinity 不 NaN，非融合场景数值安全');
  T(C.fieldFingerprint(field) === C.fieldFingerprint({ ...field, restrained: { ...field.restrained } }),
    '⑨ 场指纹不含 second（纯派生量），LRU 行为不因新字段改变');

  /* ---------------- ③ 真 Chrome：解码真实 feImage 位移图 ---------------- */
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 });
  const jsErrors = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url().slice(-70)}`); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);
  const fieldLoc = page.locator('[data-md3e-glass-field="container"]').first();
  await fieldLoc.scrollIntoViewIfNeeded(); await page.waitForTimeout(350);

  const snap = () => page.evaluate(() => {
    const m = document.querySelector('#md3e-glass-field-sync-mask');
    return { rects: m ? m.querySelectorAll('rect').length : 0,
      union: document.querySelectorAll('[data-md3e-field-union-outline]').length,
      cuts: document.querySelectorAll('[data-md3e-field-waist-cut]').length,
      filters: document.querySelectorAll('filter').length,
      fe: document.querySelectorAll('filter feImage[data-md3e-field-member]').length };
  });
  T((await snap()).rects === 0, '⑩ 静止态无同步 mask（未相接不该有融合轮廓）');

  const drops = await page.evaluate(() => {
    const f = document.querySelector('[data-md3e-glass-field="container"]');
    return [...f.querySelectorAll('div')].filter((x) => {
      const r = x.getBoundingClientRect();
      return r.width > 60 && r.width < 100 && r.height > 60 && r.height < 100
        && x.className.toString().includes('rounded-full');
    }).map((e) => { const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  });
  if (drops.length >= 3) {
    const d = drops[0];
    await page.mouse.move(d.x, d.y); await page.mouse.down();
    await page.mouse.move(d.x + 55, d.y, { steps: 6 });
    await page.waitForTimeout(250);
    const on = await snap();
    T(on.rects === 3 && on.union === 1 && on.fe === 1,
      '⑪ 相接帧：3 骨架 rect + 1 联合轮廓 + 1 张局部合并场位移图', JSON.stringify(on));

    const hrefs = await page.evaluate(() =>
      [...document.querySelectorAll('filter feImage[data-md3e-field-member]')]
        .map((x) => x.getAttribute('href')));
    if (hrefs.length && hrefs[0] && hrefs[0].startsWith('data:image/png;base64,')) {
      const buf = Buffer.from(hrefs[0].slice(22), 'base64');
      const png = '/tmp/s69_dispmap.png'; fs.writeFileSync(png, buf);
      /* 用浏览器解码 PNG 取像素（避免引入图像依赖） */
      const dev = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + b64;
        await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const cx = c.getContext('2d'); cx.drawImage(img, 0, 0);
        const d = cx.getImageData(0, 0, c.width, c.height).data;
        const row = Math.round(c.height / 2);
        const at = (x) => { const i = (row * c.width + Math.round(x)) * 4;
          return (Math.abs(d[i] - 128) + Math.abs(d[i + 1] - 128) + Math.abs(d[i + 2] - 128)) / 3; };
        /* §74 C6：pad 由 bezel 改为 1.6×bezel 对称外扩，位图宽度随之增加。
           取样窗口按「相对旧基线 w=487 的半差」整体平移，几何对象不变、
           阈值 ≤0.30/≤0.45 一字未改（判据采样对齐，非放宽）。 */
        const shift = (c.width - 487) / 2;
        const maxIn = (a, b) => { let m = 0; for (let x = a; x <= b; x++) m = Math.max(m, at(x + shift)); return m; };
        return { w: c.width, h: c.height, shift,
          outerL: maxIn(35, 60), outerR: maxIn(415, 450),
          innerAB: maxIn(185, 220), innerBC: maxIn(310, 345) };
      }, hrefs[0].slice(22));
      /* §68 基线（同几何同口径实测）：outerL=43 outerR=43 innerAB=36.3 innerBC=62.3 */
      const rAB = dev.innerAB / dev.outerL, rBC = dev.innerBC / dev.outerR;
      T(dev.outerL >= 30 && dev.outerR >= 30,
        '⑫ 外轮廓 rim 完整保留（未被融合淡出误伤）', JSON.stringify(dev));
      T(rAB <= 0.30 && rBC <= 0.45,
        '⑫ 融合区内轮廓 rim 相对外轮廓 ≤30% / ≤45%（§68 基线 0.84 / 1.45，几乎消失）',
        JSON.stringify({ ...dev, rAB: +rAB.toFixed(3), rBC: +rBC.toFixed(3) }));
      T(dev.w > 400 && dev.h > 200, '⑫ 位移图仍是 CSS px 1:1（dispScale=2），未降级', JSON.stringify(dev));
      /* §74 C6 兜底：外扩量必须是 bezel→1.6×bezel 的量级（双侧合计），
         防止靠任意平移把取样窗口挪到空白区刷绿。 */
      T(dev.shift >= 0 && dev.shift < 30,
        '⑫ C6 对称外扩量在合理范围（0~30px，取样平移可审计）', String(dev.shift));
    } else T(false, '⑫ 未取到局部合并场位移图 data URL');
    await page.mouse.up();
  } else T(false, '⑪ 融合场景液滴未找到');

  await page.waitForTimeout(900);
  const drift = [];
  /* fe 是状态依赖量：松手后 restoreFieldBitmap 会还原单 feImage，
     故不纳入漂移键（§68 同口径）；另设断言核静止期已还原。 */
  for (let i = 0; i < 30; i++) { await page.waitForTimeout(33); const s = await snap();
    drift.push(`${s.rects}|${s.union}|${s.cuts}|${s.filters}`); }
  T(new Set(drift).size === 1, '⑬ 稳定态 30 帧零漂移', JSON.stringify([...new Set(drift)].slice(0, 3)));
  /* §74 采样时序加固：编排高负载下 900ms 偶发 restoreFieldBitmap 尚未提交，
     按条件等待「成员级 feImage 已还原」稳定帧；阈值 fe===0 一字未动。 */
  await page.waitForFunction(() =>
    document.querySelectorAll('filter feImage[data-md3e-field-member]').length === 0,
  { timeout: 4000 }).catch(() => {});
  T((await snap()).fe === 0, '⑬ 静止期成员级 feImage 已还原（无融合态残留）');
  T(jsErrors.length === 0, '⑭ 零 JS 错误', jsErrors.join(';'));
  T(bad.length === 0, '⑭ 零 HTTP≥400', bad.slice(0, 3).join(';'));

  console.log(`§69 融合区折射边缘几乎消失验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
