/**
 * §74 Route A P1 削边消融四档实验（§74 深度核验报告 §六 的可执行判据）
 * ---------------------------------------------------------------------------
 * 目的：把「一维轮廓 + SDF 补丁」双真源消融为单一 2D 场，同时量化每档代价。
 * 四档：0=现状 mergedSdf（补丁路线）；1=unifiedSdf 硬 min；2=+分组 smin；
 *       3=+noInvert 限幅 + 内凹腰写进 SDF。
 * 每档测：① 颈部法线角一阶导连续性（跳变计数）；② 10 万次场求值 p50/p95
 *   （相对耗时，对照 §44 16.7ms / 66.7ms 红线的量级）；③ 稳态收敛（bond→0
 *   时是否退化为各成员独立 SDF，即「停止输入后平直」）。
 * 另有真 Chrome 纯加载核验，确保新模块进 bundle 后零 JS 错误。
 */
const cp = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http');
const ROOT = path.resolve(__dirname, '..');
const ESB = '/data/workspace/.p4deps/node_modules/.bin/esbuild';
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5793, BASE = '/liquid-glass-lab/';
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 300) : '')); };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

(async () => {
  /* ---------------- ① 静态红线 ---------------- */
  const uf = read('scripts/unified-lab/src/glass/unifiedField.ts');
  const k = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  T(/export function unifiedSdf\(/.test(uf) && /export function unifiedGradient\(/.test(uf),
    '① 单一二维 SDF 场与同源法线已落地（P1-0）');
  T(!/Math\.pow\(/.test(uf) && /mm=m\/mx 归一化防指数溢出|乘法链/.test(uf),
    '② sdRR 归一化防溢出，全程零 Math.pow（§44 热路径红线）');
  T(/export function noInvertLimit\(/.test(uf)
    && /Math\.max\(minHalf - dIn, 0\) \* 0\.9 \+ 0\.5/.test(uf),
    '③ noInvert 位移限幅 P1-2 落地，系数为 [C] 工程量级');
  T(/分组平滑并集只在相接对之间发生|背向侧轮廓严格保持成员自身 SDF/.test(uf),
    '④ 不做全局 smin，§34 k/4 周边凸起不复活');
  T(/\[C\] lzq20121022-tech|Amir-Abushanab/.test(uf)
    && !/官方数值|Apple 值|官方常数/.test(uf.split('硬边界')[0]),
    '⑤ 每条借用带 [仓库@commit:文件:行号] 锚点，无「官方数值」包装');
  const app = read('scripts/unified-lab/src/App.tsx');
  const cf = read('scripts/unified-lab/src/glass/containerField.ts');
  const scope = read('scripts/unified-lab/src/glass/GlassFieldScope.tsx');
  /* §74 收敛：独立消融对照展台与实际实验展台重复、且深色 Canvas 与页面
     主题基调不符，已撤销。消融四档仍由本脚本以纯计算 + 真 Chrome 加载核验，
     Route A 成果由实际实验展台承载（verify-routea-live.cjs）。 */
  T(!/UnifiedFieldBench|field-lab/.test(app)
    && !fs.existsSync(path.join(ROOT, 'scripts/unified-lab/src/components/UnifiedFieldBench.tsx')),
    '⑥ 重复且基调不符的独立消融展台已撤销，源码零残留');
  T(/routeAConfigFor/.test(cf) && /routeAField: neckMerge/.test(scope)
    && /useMergedField,/.test(scope),
    '⑥-b §74 主切换：实验展台自由吸附通道已接统一场（成果未随展台一起撤销）');

  /* ---------------- ② 四档计算单测 ---------------- */
  const outC = '/tmp/s74_cf.mjs', outU = '/tmp/s74_uf.mjs';
  cp.execFileSync(ESB, [path.join(ROOT, 'scripts/unified-lab/src/glass/containerField.ts'),
    '--bundle', '--format=esm', `--outfile=${outC}`], { stdio: 'pipe' });
  cp.execFileSync(ESB, [path.join(ROOT, 'scripts/unified-lab/src/glass/unifiedField.ts'),
    '--bundle', '--format=esm', `--outfile=${outU}`], { stdio: 'pipe' });
  const C = await import('file://' + outC + '?t=' + Date.now());
  const U = await import('file://' + outU + '?t=' + Date.now());

  const shapes = [
    { x: 36.0, y: 36.0, w: 178.4, h: 178.0, radius: 88.98 },
    { x: 179.7, y: 44.9, w: 159.9, h: 160.1, radius: 79.93 },
    { x: 313.1, y: 56.9, w: 135.8, h: 136.1, radius: 67.94 },
  ];
  const field = { members: shapes, spacing: 0, union: false,
    restrained: { window: 8, radius: 3.2, joinK: 3.2, merge: true,
      separation: 0, seam: 0, waist: 0.62 } };
  const cfg = { window: 12, blend: 6, waist: 7.6 };
  const bridges = U.buildBridges(shapes, cfg);
  T(bridges.length === 2, '⑦ 三成员相接对判定（两处液桥）', String(bridges.length));
  T(bridges.every((b) => b.bond >= 0 && b.bond <= 1 && Number.isFinite(b.stretch)),
    '⑧ bond / stretch 为连续量，取代 NECK_ONSET 阶跃');

  // 档函数：同一 (px,py) 返回场值与法线角
  const tiers = [
    { id: 0, name: '现状 mergedSdf（补丁路线）', f: (x, y) => C.mergedSdfWithRaw(x, y, field).d,
      g: (x, y) => C.fieldGradient(x, y, field, 12) },
    { id: 1, name: 'unifiedSdf 硬 min', f: (x, y) => U.unifiedSdf(x, y, shapes,
      { ...cfg, blend: 0, waist: 0 }), g: (x, y) => U.unifiedGradient(x, y, shapes,
      { ...cfg, blend: 0, waist: 0 }) },
    { id: 2, name: '场 + 分组 smin', f: (x, y) => U.unifiedSdf(x, y, shapes,
      { ...cfg, waist: 0 }, bridges), g: (x, y) => U.unifiedGradient(x, y, shapes,
      { ...cfg, waist: 0 }, bridges) },
    { id: 3, name: '场 + noInvert + 腰同源', f: (x, y) => U.unifiedSdf(x, y, shapes,
      cfg, bridges), g: (x, y) => U.unifiedGradient(x, y, shapes, cfg, bridges) },
  ];

  // 沿 A→B 连线中线横切，取 200 点法线角，统计相邻角差 > 0.35rad 的跳变数
  const results = tiers.map((t) => {
    const jumps = [];
    let prev = null;
    for (let i = 0; i < 200; i++) {
      const x = 60 + i * 2.1;
      const y = 120 + Math.sin(i * 0.03) * 0.001; // 避开中轴零折射线
      const g = t.g(x, y);
      const a = Math.atan2(g.ny, g.nx);
      if (prev !== null) {
        let d = Math.abs(a - prev);
        if (d > Math.PI) d = 2 * Math.PI - d;
        if (d > 0.35) jumps.push(d);
      }
      prev = a;
    }
    // 10 万次场求值耗时（p50/p95 按每 1000 次分块）
    const chunks = [];
    for (let c = 0; c < 100; c++) {
      const s = process.hrtime.bigint();
      for (let i = 0; i < 1000; i++) t.f(100 + (i % 97), 100 + (i % 61));
      chunks.push(Number(process.hrtime.bigint() - s) / 1e6);
    }
    chunks.sort((a, b) => a - b);
    return { id: t.id, name: t.name, jumps: jumps.length,
      maxJump: jumps.length ? Math.max(...jumps).toFixed(3) : '0',
      p50: chunks[49].toFixed(2), p95: chunks[94].toFixed(2) };
  });
  results.forEach((r) => console.log(`  档${r.id} ${r.name}: 法线跳变 ${r.jumps} (max ${r.maxJump}rad) · p50 ${r.p50}ms/千次 · p95 ${r.p95}ms/千次`));

  T(results.every((r) => Number.isFinite(+r.p50) && +r.p95 > 0),
    '⑨ 四档场求值均成功，p50/p95 量级已量化');
  /* 核心判据：档 2/3 的法线跳变不得劣于档 0（补丁路线） */
  T(results[2].jumps <= results[0].jumps && results[3].jumps <= results[0].jumps,
    '⑩ 单一 2D 场颈部法线连续性不劣于补丁路线（削边消融主判据）',
    `档0=${results[0].jumps} 档2=${results[2].jumps} 档3=${results[3].jumps}`);
  /* §44 红线：无 pow 的场求值不得比补丁路线慢一个数量级 */
  T(+results[3].p95 < +results[0].p95 * 10,
    '⑪ 档3 无 pow 场求值未撞 §44 长任务红线（相对档0 <10×）',
    `档0=${results[0].p95} 档3=${results[3].p95}`);
  /* 稳态收敛：bond→0（成员远离）时场退化为各成员独立 SDF */
  const far = shapes.map((s) => ({ ...s, x: s.x * 4 }));
  const farBr = U.buildBridges(far, cfg);
  let maxErr = 0;
  for (let i = 0; i < 50; i++) {
    const x = 100 + i * 3, y = 100 + (i % 7) * 4;
    const want = Math.min(...far.map((s) => U.sdRR(x, y, s)));
    maxErr = Math.max(maxErr, Math.abs(U.unifiedSdf(x, y, far, cfg, farBr) - want));
  }
  T(farBr.length === 0 && maxErr < 1e-9,
    '⑫ 稳态收敛：无相接对时场严格退化为独立成员 SDF（瞬态不当稳态）', String(maxErr));
  /* 融合带专项：只量相接区相邻法线角一阶导的 p95，避免把圆边界正常翻转
     误算成「补丁造成的跳变」。如实登记各档收益量级，供 P1 主切换决策。 */
  const bandP95 = tiers.map((t) => {
    const dd = []; let prev = null;
    for (let i = 0; i < 400; i++) {
      const a = Math.atan2(t.g(150 + i * 0.9, 125).ny, t.g(150 + i * 0.9, 125).nx);
      if (prev !== null) { let d = Math.abs(a - prev); if (d > Math.PI) d = 2 * Math.PI - d; dd.push(d); }
      prev = a;
    }
    dd.sort((a, b) => a - b);
    return dd[Math.floor(dd.length * 0.95)];
  });
  console.log('  融合带法线角一阶导 p95：' + bandP95.map((v, i) => `档${i}=${v.toFixed(4)}`).join(' '));
  T(bandP95.every((v) => Number.isFinite(v) && v < 0.02),
    '⑩-b 融合带法线角一阶导 p95 量化且处于平滑量级（收益有限，登记不包装）',
    bandP95.join(','));
  /* noInvert 单调性 */
  T(U.noInvertLimit(0, 20) > U.noInvertLimit(10, 20)
    && U.noInvertLimit(20, 20) === 0.5,
    '⑬ noInvert 限幅随内部深度单调收紧，薄边不反折削边');
  T(U.uWaistBell(0) === 0 && U.uWaistBell(1) === 0 && U.uWaistBell(0.5) === 1,
    '⑭ 腰剖面两端尖灭、中点最深，与 mask 同源');

  /* ---------------- ③ 真 Chrome 纯加载核验 ---------------- */
  const server = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    let f = path.join(SITE, u === '/' ? 'index.html' : u);
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    res.end(fs.readFileSync(f));
  });
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const jsErrors = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url().slice(-60)}`); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/,
    (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  const info = await page.evaluate(() => ({
    sections: document.querySelectorAll('section').length,
    text: document.body.innerText.length,
    filters: document.querySelectorAll('filter').length,
    fieldLab: !!document.getElementById('field-lab'),
    benchCanvas: document.querySelectorAll('#field-lab canvas').length,
    ids: [...document.querySelectorAll('section')].map((e) => e.id),
  }));
  /* §74 撤销重复展台：section 9 → 8，且不允许残留对照展台 DOM。
     加严兜底：8 个 id 逐个精确断言，防止靠数量蒙混。 */
  T(info.sections === 8 && info.text > 5000 && !info.fieldLab && info.benchCanvas === 0
    && ['stage', 'optics', 'materials', 'components', 'lab', 'curves',
      'material-shapes', 'architecture'].every((s) => info.ids.includes(s)),
    '⑮ 真 Chrome 页面完整渲染 + 重复展台已撤销（8 section / 无对照 canvas）', JSON.stringify(info));
  T(jsErrors.length === 0, '⑯ 零 JS 错误', jsErrors.join(';'));
  T(bad.length === 0, '⑰ 零 HTTP≥400', bad.slice(0, 3).join(';'));

  console.log(`§74 Route A P1 削边消融四档验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
