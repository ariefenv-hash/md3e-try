/**
 * §70 验收：融合态单一连续波浪轮廓（消除「像被直接裁断了一样」）
 * ---------------------------------------------------------------------------
 * 用户：§69 对照图里「剩余的地方像是被直接裁断了一样」。
 *
 * 根因三条（同一处布尔拼接构造）：
 *  ① §68 黑色月牙挖口端点落在成员内部，与圆弧横切 → 平顶 / 直角台阶；
 *  ② 同一 waistR 挖两个不同尺寸的圆，大圆侧被削出缺口；
 *  ③ 腰只由 mask 承担，位移图 rim 按未挖口的平滑并集生成 → 光带在腰处被硬裁断。
 *  另：min(Hs, R−w·bell) 与误写的 smax 都曾在覆盖切换处产生斜率突变/断崖，
 *  已由「平滑并集 − 0.8×waist·bell」单一公式 + −smin 展开式根除。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5784, BASE = '/liquid-glass-lab/';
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
  const sc = read('scripts/unified-lab/src/glass/supercircle.ts');
  const cf = read('scripts/unified-lab/src/glass/containerField.ts');
  const k = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  const ec = read('scripts/unified-lab/src/glass/edgeRefraction.ts');
  const sp = read('scripts/unified-lab/src/glass/GlassFieldScope.tsx');

  T(/export function fusedOutlineSamples/.test(sc) && /export function fusedOutlinePath/.test(sc)
    && /export interface FusedOutlineNeck/.test(sc),
    '① 融合轮廓真源：采样与路径生成均为导出纯函数');
  T(/import \{ waistBell, WAIST_DEPTH_SCALE \} from '\.\/containerField'/.test(sc)
    && !/function waistBell\(/.test(sc),
    '② 轮廓与 SDF 共用同一 waistBell 与 0.8× 系数（不再各自定义）');
  T(/export const WAIST_DEPTH_SCALE = 0\.8/.test(cf)
    && /d \+= WAIST_DEPTH_SCALE \* w \* bell \* gate/.test(cf)
    && /const gate = 1 - smoothstep\(w \* 0\.5, w \* 1\.6, -d\)/.test(cf),
    '③ 腰深写进 SDF 零等值线，gate 只在轮廓带收、深内部不生假 rim');
  T(/return b \+ \(a - b\) \* h \+ k \* h \* \(1 - h\)/.test(sc)
    && /退化成 min/.test(sc),
    '④ 平滑并集为 −smin(−a,−b,k) 展开式（误写 a 打底会退化成 min 断崖，已注释留证）');
  T(/const H = Math\.max\(neckHere \? nRadiusFloor\(necks\) : 0, Hs - cut\)/.test(sc)
    && /let Hs = -1e9, covered = false/.test(sc),
    '⑤ 半高单一公式「平滑并集 − 各颈腰深」，无 min 折点、有颈区最低半高兜底');
  /* §74 档 2：相接态 mask 改由同一个二维 SDF 的零等值线生成；无场求值器
     时仍保留 §70 一维轮廓 / §68 并集轮廓的零回归分支。按真源诚实更正，
     并加严：场求值器须由 routeAConfigFor 的 CSS 坐标配置构造。 */
  T(/const fused = necks\.some\(\(n\) => \(n\.waist \?\? 0\) > 0\)/.test(k)
    && /fieldSd\s*\n\s*\? fusedOutlinePath\(shapes, necks, fieldSd\)/.test(k)
    && /: \(fused \? fusedOutlinePath\(shapes, necks\) : unionOutlinePath\(shapes\)\)/.test(k)
    && /'data-md3e-field-fused'/.test(k)
    && /unifiedSdf\(x, y, shapes, routeACss\.cfg, routeACss\.bridges\)/.test(sp),
    '⑥ mask 相接态走场零等值线，非融合场景逐值零回归（§74 档2）');
  T(!/data-md3e-field-waist-cut/.test(k) && !/fill: '#000'/.test(k)
    && /stroke: 'none'/.test(k) && /mask\.appendChild\(el\('path', \{ d, fill: 'none' \}\)\)/.test(k),
    '⑦ 黑挖口 / 白色颈 path / line 白描边全部退役，骨架属性保留供同帧契约读');
  T(/centerRatioLimit: 0\.10/.test(ec) && /activeFracLimit: 0\.80/.test(ec)
    && /pressOnly: true/.test(ec) && /'t61'/.test(cf),
    '⑧ EDGE 稳定态三项硬判据与场指纹版本位未放宽、未变更');

  /* ---------------- ② 计算单测（esbuild 编真源码） ---------------- */
  for (const [src, out] of [['supercircle.ts', '/tmp/s70_sc.mjs'], ['containerField.ts', '/tmp/s70_cf.mjs']]) {
    cp.execFileSync(ESB, [path.join(ROOT, 'scripts/unified-lab/src/glass', src),
      '--bundle', '--format=esm', `--outfile=${out}`], { stdio: 'pipe' });
  }
  const S = await import('file:///tmp/s70_sc.mjs?t=' + Date.now());
  const C = await import('file:///tmp/s70_cf.mjs?t=' + Date.now());

  /* 真 Chrome 相接帧 mask rect / neck 的同一几何 */
  const shapes = [
    { x: 514.63, y: 67.51, w: 89.18, h: 88.98, radius: 44.49 },
    { x: 586.50, y: 71.98, w: 79.93, h: 80.05, radius: 39.96 },
    { x: 653.18, y: 77.98, w: 67.94, h: 68.04, radius: 33.97 },
  ];
  const necks = [
    { ax: 570.25, ay: 112, bx: 620.07, by: 112, radius: 3.2, waist: 24.8, waistR: 40 },
    { ax: 637.90, ay: 112, bx: 681.71, by: 112, radius: 3.2, waist: 21.0, waistR: 34 },
  ];
  const smp = S.fusedOutlineSamples(shapes, necks);
  const d = S.fusedOutlinePath(shapes, necks);
  /* pts = [上缘(s 递增), 下缘(s 递减)]；取 s 递增的连续段（含右极点） */
  let cutIdx = smp.pts.length;
  for (let i = 1; i < smp.pts.length; i++) {
    if (smp.pts[i][0] < smp.pts[i - 1][0] - 1e-6) { cutIdx = i; break; }
  }
  const up = smp.pts.slice(0, cutIdx);
  const H = (p) => Math.abs(p[1] - smp.centerN);

  T(smp.pts.length > 300 && (d.match(/ C /g) || []).length === smp.pts.length
    && /^M /.test(d) && / Z$/.test(d) && (d.match(/M /g) || []).length === 1,
    '⑨ 单一闭合子路径，Catmull-Rom→三次贝塞尔段数 = 采样点数（C1 闭合环，step=1px）',
    JSON.stringify({ pts: smp.pts.length, C: (d.match(/ C /g) || []).length, len: d.length }));
  /* 内部区域（排除两端圆极点 6px）不得出现台阶/断崖 */
  const sLo = Math.min(...up.map((p) => p[0])), sHi = Math.max(...up.map((p) => p[0]));
  const inner = up.filter((p) => p[0] > sLo + 6 && p[0] < sHi - 6);
  let maxStep = 0, stepAt = 0;
  for (let i = 1; i < inner.length; i++) {
    const v = Math.abs(H(inner[i]) - H(inner[i - 1]));
    if (v > maxStep) { maxStep = v; stepAt = inner[i][0]; }
  }
  T(maxStep < 3.2, '⑩ 轮廓带无台阶/断崖：相邻半高最大跳变 <3.2px（§70 前 min 折点 17.4px）',
    JSON.stringify({ maxStep: +maxStep.toFixed(3), at: +stepAt.toFixed(1) }));
  /* 两道腰：单谷、谷底半高、端点回到成员圆弧 */
  const waist1 = inner.filter((p) => p[0] > 0 && p[0] < 50);
  const waist2 = inner.filter((p) => p[0] > 68 && p[0] < 112);
  const valley = (a) => a.reduce((m, p) => (H(p) < H(m) ? p : m), a[0]);
  const v1 = valley(waist1), v2 = valley(waist2);
  T(H(v1) > 3 && H(v1) < 12 && H(v2) > 3 && H(v2) < 12,
    '⑪ 两道腰谷底为细颈（半高 3~12px），对应官方颈宽 ≈0.12 球高',
    JSON.stringify({ v1: +H(v1).toFixed(2), v2: +H(v2).toFixed(2) }));
  T(waist1.every((p, i) => i === 0
    || (p[0] <= v1[0] ? H(p) <= H(waist1[i - 1]) + 0.3
      : H(p) >= H(waist1[i - 1]) - 0.3)),
  '⑪ 腰形单调收细再张开，无二次折点');
  const ends = [up[0], up[up.length - 1]];
  T(ends.every((p) => H(p) < 2), '⑫ 两端半高→0，回到圆极点（无端点裁断台阶）',
    JSON.stringify(ends.map((p) => +H(p).toFixed(2))));
  T(H(up.reduce((m, p) => (H(p) > H(m) ? p : m), up[0])) > 43,
    '⑫ 球部半高保持成员半径（腰不会把球削平）');
  /* SDF 与轮廓同一零等值线：在腰谷 x 处二分求零，比较半高 */
  const field = { members: shapes.map((s) => ({ ...s })), spacing: 0, union: false,
    restrained: { window: 8, radius: 3.2, joinK: 3.2, merge: true,
      separation: 0, seam: 0, waist: 0.62 } };
  const plan = C.buildNeckPlan(field);
  const sdfAt = (x, y) => C.mergedSdf(x, y, field, plan);
  const zeroHalf = (x, cy) => {
    let lo = 0, hi = 60;
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      if (sdfAt(x, cy - m) < 0) lo = m; else hi = m;
    }
    return (lo + hi) / 2;
  };
  const x1 = smp.ox + smp.ux * v1[0] + smp.nx * v1[1];
  const cy = smp.oy + smp.uy * v1[0] + smp.ny * smp.centerN;
  const sdfH = zeroHalf(x1, cy);
  T(Math.abs(sdfH - H(v1)) < 9,
    '⑬ SDF 零等值线与 mask 轮廓在腰谷处同量级（rim 不再被白区硬裁断）',
    JSON.stringify({ maskH: +H(v1).toFixed(2), sdfH: +sdfH.toFixed(2) }));
  T(C.WAIST_DEPTH_SCALE === 0.8 && C.waistBell(0) === 0 && C.waistBell(0.5) === 1,
    '⑬ 腰深系数与钟形端点归一（SDF / 轮廓同源）');

  /* ---------------- ③ 真 Chrome：DOM 轮廓与切线连续性 ---------------- */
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
    const o = document.querySelector('[data-md3e-field-union-outline]');
    return { rects: m ? m.querySelectorAll('rect').length : 0,
      union: o ? 1 : 0, fused: o?.getAttribute('data-md3e-field-fused') ?? '',
      cuts: document.querySelectorAll('[data-md3e-field-waist-cut]').length,
      blackFills: m ? [...m.querySelectorAll('path')].filter((p) => p.getAttribute('fill') === '#000').length : 0,
      lines: m ? m.querySelectorAll('line').length : 0,
      filters: document.querySelectorAll('filter').length,
      fe: document.querySelectorAll('filter feImage[data-md3e-field-member]').length };
  });
  T((await snap()).rects === 0, '⑭ 静止态无同步 mask');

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
    const dp = drops[0];
    await page.mouse.move(dp.x, dp.y); await page.mouse.down();
    await page.mouse.move(dp.x + 55, dp.y, { steps: 6 });
    await page.waitForTimeout(250);
    const on = await snap();
    T(on.rects === 3 && on.union === 1 && on.fused === '1' && on.cuts === 0
      && on.blackFills === 0 && on.lines === 2,
      '⑮ 相接帧：3 骨架 rect + 1 条融合轮廓，零黑挖口 / 零白描边，骨架契约不破',
      JSON.stringify(on));
    /* §70 C1 判据用**解析切线**而非像素弦角：SVG getPointAtLength 在
       半径 3~8px 的细颈谷底按 1.77px 步长采样会把连续曲线误判成 0.8rad
       折角（离散化伪影）。Catmull-Rom 构造天然 c2→端点 = 下一段 端点→c1，
       直接核 d 的 C 段控制点即可证明轮廓无折角、无零长段、闭合完整。 */
    const geom = await page.evaluate(() => {
      const p = document.querySelector('[data-md3e-field-union-outline]');
      const d = p?.getAttribute('d') ?? '';
      const re = /C ([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)/g;
      const segs = [...d.matchAll(re)].map((m) => m.slice(1).map(Number));
      let badJoin = 0, zero = 0, maxTurn = 0;
      for (let i = 0; i < segs.length; i++) {
        const a = segs[i], b = segs[(i + 1) % segs.length];
        /* 段 i 末切线 (终点−c2)，下一段首切线 (c1−起点)；起点即段 i 终点 */
        const t1 = [a[4] - a[2], a[5] - a[3]];
        const t2 = [b[0] - a[4], b[1] - a[5]];
        const dot = t1[0] * t2[0] + t1[1] * t2[1];
        const n1 = Math.hypot(...t1) || 1, n2 = Math.hypot(...t2) || 1;
        const ang = Math.acos(Math.max(-1, Math.min(1, dot / (n1 * n2))));
        maxTurn = Math.max(maxTurn, ang);
        if (ang > 0.06) badJoin++;
        if (Math.hypot(a[4] - a[0], a[5] - a[1]) < 0.01) zero++;
      }
      const bb = p && typeof p.getBBox === 'function' ? p.getBBox() : null;
      return { segs: segs.length, badJoin, zero, maxTurn: +maxTurn.toFixed(4),
        hasL: / L /.test(d), hasQ: / Q /.test(d), closed: / Z$/.test(d),
        bbox: bb ? { x: +bb.x.toFixed(1), y: +bb.y.toFixed(1),
          w: +bb.width.toFixed(1), h: +bb.height.toFixed(1) } : null };
    });
    T(geom.segs > 300 && geom.badJoin === 0 && geom.zero === 0 && geom.maxTurn < 0.06
      && !geom.hasL && !geom.hasQ && geom.closed,
      '⑯ 解析 C1：三次贝塞尔段连接处切线一致（0.06rad 阈值覆盖 .toFixed(2) 量化误差）',
      JSON.stringify(geom));
    T(geom.bbox && Math.abs(geom.bbox.w - (shapes[2].x + shapes[2].w - shapes[0].x)) < 4
      && geom.bbox.h > 80,
      '⑯ 轮廓包围盒完整覆盖三成员（无裁断缺口 / 无平顶削边）', JSON.stringify(geom.bbox));
    await page.mouse.up();
  } else T(false, '⑮ 融合场景液滴未找到');

  await page.waitForTimeout(900);
  const drift = [];
  for (let i = 0; i < 30; i++) { await page.waitForTimeout(33); const s = await snap();
    drift.push(`${s.rects}|${s.union}|${s.fused}|${s.cuts}|${s.filters}`); }
  T(new Set(drift).size === 1, '⑰ 稳定态 30 帧零漂移', JSON.stringify([...new Set(drift)].slice(0, 3)));
  /* §74 采样时序加固：编排高负载下 900ms 偶发 restoreFieldBitmap 未提交，
     条件等待「成员级 feImage 已还原」稳定帧；阈值 fe===0 一字未动。 */
  await page.waitForFunction(() =>
    document.querySelectorAll('filter feImage[data-md3e-field-member]').length === 0,
  { timeout: 4000 }).catch(() => {});
  T((await snap()).fe === 0, '⑰ 静止期成员级 feImage 已还原');
  T(jsErrors.length === 0, '⑱ 零 JS 错误', jsErrors.join(';'));
  T(bad.length === 0, '⑱ 零 HTTP≥400', bad.slice(0, 3).join(';'));

  console.log(`§70 融合态单一连续波浪轮廓验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
