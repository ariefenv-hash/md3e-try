/**
 * §68 验收：吸附态「边缘处理」对齐官方波浪轮廓
 * ---------------------------------------------------------------------------
 * 用户：「明显发现，与官方吸附边缘处理差别仍在」，附官方 ○ △ Done 三帧
 *      与当前线上自由吸附场景截图对照。
 *
 * 量化到的差别（同口径相对量，非官方 token）：
 *  官方：颈最窄 ≈ 球高 0.33~0.56，一条连续内凹 S 腰、边缘光带不断线、
 *        球保持正圆/胶囊、无各自亮环、无额外外框。
 *  旧版：三个圆角方形并排、竖直接缝、背后多一层外框、腰深≈0。
 *
 * 本轮三处修复：① 圆形不再叠超椭圆；② 单一联合轮廓白区；③ 融合态内凹腰
 *（局部 smin k 升级 + mask 黑色月牙挖口，与 waistBell 同一剖面）。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5782, BASE = '/liquid-glass-lab/';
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
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 340) : '')); };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const clean = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

(async () => {
  /* ---------------- ① 静态红线 ---------------- */
  const cf = read('scripts/unified-lab/src/glass/containerField.ts');
  const k = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  const sc = read('scripts/unified-lab/src/glass/supercircle.ts');
  const gs = read('scripts/unified-lab/src/glass/GlassFieldScope.tsx');
  const ec = read('scripts/unified-lab/src/glass/edgeRefraction.ts');

  const bellBody = cf.slice(cf.indexOf('export function waistBell'), cf.indexOf('export function waistBell') + 260);
  T(/export function waistBell\(t: number\)/.test(cf)
    && /return 16 \* v \* v/.test(cf) && !/Math\.pow|Math\.sin/.test(bellBody),
    '① 腰形剖面 16t²(1-t)² 纯乘 C1 钟形，函数体零 pow / 零三角函数');
  T(/waist\?: number/.test(cf) && /waistR\?: number/.test(cf) && /extend\?: number/.test(cf)
    && /waist\?: number/.test(k),
    '② 腰深 / 成员半径 / 展开轴贯通 NeckSegment → RestrainedNeck → FieldMaskNeck');
  T(/const ext = waist > 0 \? shortMin \* 0\.42 : 0/.test(cf)
    && /const from = exitA - ext, to = enterB \+ ext/.test(cf),
    '③ 相接时 gap≈0，颈中心线按 0.42×短边向两成员内部展开（防退化为竖直黑带）');
  T(/const gap = Math\.max\(0, enterB - exitA\)/.test(cf)
    && /weight = smoothstep\(cfg\.window, 0, gap\)/.test(cf),
    '③ 触发距离仍按真实边间隙 / spacing 派生，§60 口径未被展开轴改写');
  T(/Math\.max\(2, n\.radius \* 2\.2, waist\)/.test(cf)
    && /const reach = Math\.max\(n\.radius \* 3\.6, waist \* 2\.6\)/.test(cf),
    '④ 局部平滑并集 k 由细颈半径升级为外轮廓腰深，near 门控同步放大');
  T(/near 仍只在两成员之间的间隙带内非零/.test(cf)
    && /const near = 1 - smoothstep/.test(cf),
    '④ 凹陷只在腰邻域生效，§34 背向侧凸起恒为 0 的结构性红线不破');
  T(/export function unionOutlinePath/.test(sc)
    && /round \? 2 : CONTINUOUS_CORNER_N/.test(sc)
    && /continuousRectPath\(s\.w, s\.h, s\.radius,/.test(sc),
    '⑤ 联合轮廓：圆形/胶囊走圆弧(n=2)，圆角矩形走连续角部(n=3)');
  T(/A \$\{rr\.toFixed\(2\)\} \$\{rr\.toFixed\(2\)\}/.test(sc),
    '⑤ 圆弧半径不带坐标偏移（防 ox 把半径放大成圆角方形）');
  /* §74 档 2：mask 白区仍只有 1 条轮廓 path，但改由**场零等值线**扫描
     （fusedOutlinePath(shapes,necks,fieldSd)）；旧判据按一维融合轮廓写死，
     按真源诚实更正并加严：必须存在场同源标记与求值器透传。 */
  T(/data-md3e-field-union-outline/.test(k)
    && /fusedOutlinePath\(shapes, necks, fieldSd\)/.test(k)
    && /'data-md3e-field-sd-outline': fieldSd \? '1' : undefined/.test(k)
    && /data-md3e-field-fused/.test(k)
    && /rx: s\.radius, ry: s\.radius, fill: 'none'/.test(k),
    '⑥ 白区由 1 条场同源轮廓 path 一次算出（§74 档2），骨架 rect fill:none 不叠加');
  T(!/data-md3e-field-waist-cut/.test(k) && /fusedOutlinePath/.test(k)
    && /export function fusedOutlinePath/.test(sc)
    && /WAIST_DEPTH_SCALE \* w \* waistBell/.test(sc)
    && /WAIST_DEPTH_SCALE \* w \* bell \* gate/.test(cf)
    && /return b \+ \(a - b\) \* h \+ k \* h \* \(1 - h\)/.test(sc),
    '⑦ §70 口径：黑色月牙挖口已退役，腰由单一融合轮廓 + SDF 同一 0.8×waistBell 给出；smax 为 −smin 展开式');
  T(/waist: neckMerge \? 0\.62 : 0/.test(gs) && /waistR: n\.waistR \?\? 0/.test(gs),
    '⑧ 只有自由吸附(merge)通道开内凹腰，其余场景 waist=0 逐值等价 §67');
  T(/centerRatioLimit: 0\.10/.test(ec) && /activeFracLimit: 0\.80/.test(ec)
    && /pressOnly: true/.test(ec) && /,w\$\{/.test(cf),
    '⑨ 稳定态 EDGE 三项硬判据未放宽；场指纹纳入 waist，改档不复用旧位图');

  /* ---------------- ② 计算单测（esbuild 编真源码） ---------------- */
  const outs = { cf: '/tmp/s68_cf.mjs', sc: '/tmp/s68_sc.mjs' };
  for (const [src, out] of [['containerField.ts', outs.cf], ['supercircle.ts', outs.sc]]) {
    cp.execFileSync(ESB, [path.join(ROOT, 'scripts/unified-lab/src/glass', src),
      '--bundle', '--format=esm', `--outfile=${out}`], { stdio: 'pipe' });
  }
  const C = await import('file://' + outs.cf + '?t=' + Date.now());
  const S = await import('file://' + outs.sc + '?t=' + Date.now());

  const bell = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].map((t) => +C.waistBell(t).toFixed(4));
  T(bell[0] === 0 && bell[bell.length - 1] === 0 && bell[3] === 1
    && bell.every((v, i) => i === 0 || (i <= 3 ? v >= bell[i - 1] : v <= bell[i - 1]))
    && Math.abs(bell[1] - bell[5]) < 1e-9 && Math.abs(bell[2] - bell[4]) < 1e-9,
    '⑩ waistBell 两端尖灭、中点最深、严格对称', JSON.stringify(bell));
  const dCircle = S.unionOutlinePath([{ x: 10, y: 20, w: 84, h: 84, radius: 42 }]);
  T(/A 42\.00 42\.00/.test(dCircle) && /M 52\.00 20\.00/.test(dCircle)
    && (dCircle.match(/M /g) || []).length === 1,
    '⑪ 圆形联合轮廓：圆弧半径 = 半径本身，坐标偏移只作用于起点', dCircle.slice(0, 90));
  const dUnion = S.unionOutlinePath([
    { x: 100, y: 100, w: 84, h: 84, radius: 42 },
    { x: 190, y: 100, w: 80, h: 80, radius: 40 },
    { x: 276, y: 100, w: 68, h: 68, radius: 34 },
  ]);
  T((dUnion.match(/M /g) || []).length === 3 && (dUnion.match(/ Z/g) || []).length === 3,
    '⑪ 3 成员合并为 1 条 path 的 3 个闭合 subpath（nonzero 并集、零叠加边）');
  const dRect = S.unionOutlinePath([{ x: 0, y: 0, w: 120, h: 60, radius: 16 }]);
  T((dRect.match(/ C /g) || []).length >= 32,
    '⑪ 圆角矩形仍走 4 角 × 8 段连续曲率，§67 形状真源未被推翻');

  const mkField = (sep, waist, merge = true) => ({
    members: [
      { x: 0, y: 0, w: 84, h: 84, radius: 42 },
      { x: 80, y: 0, w: 80, h: 80, radius: 40 },
    ],
    spacing: 8, union: false,
    restrained: { window: 4, radius: 1.6, joinK: 1.6, merge, separation: sep, waist },
  });
  const planOn = C.buildNeckPlan(mkField(0, 0.62));
  const planOff = C.buildNeckPlan(mkField(0, 0, false));
  const planSep = C.buildNeckPlan(mkField(1, 0.62));
  T(planOn.length === 1 && (planOn[0].waist ?? 0) > 0 && (planOn[0].extend ?? 0) > 0,
    '⑫ merge 通道派生 waist / extend / waistR', JSON.stringify(planOn[0]).slice(0, 260));
  T(planOff.length === 1 && (planOff[0].waist ?? 0) === 0 && (planOff[0].extend ?? 0) === 0,
    '⑫ waist=0 时逐值退回 §67 克制细颈口径（零回归）');
  T((planSep[0].waist ?? 0) === 0 && (planSep[0].extend ?? 0) === 0,
    '⑫ 分离度到 1（断裂）后腰与展开轴同时归零，无残留凹口');
  const n = planOn[0];
  const L = Math.hypot(n.bx - n.ax, n.by - n.ay);
  T(L > 50, '⑬ 展开后的颈中心线是有长度的 S 曲线，不是 gap≈0 的一点', L.toFixed(1));
  const halfR = n.waistR ?? 0;
  const neckHalf = Math.max(n.radius * C.NECK_WAIST, halfR - (n.waist ?? 0) * C.waistBell(0.5));
  const ratio = 2 * neckHalf / (2 * halfR);
  T(ratio >= 0.30 && ratio <= 0.60,
    '⑬ 腰最窄处颈宽/球高落在官方 0.33~0.56 量级',
    JSON.stringify({ ratio: +ratio.toFixed(3), waist: n.waist, R: halfR, neckHalf }));
  const fpA = C.fieldFingerprint(mkField(0, 0.62)), fpB = C.fieldFingerprint(mkField(0, 0.31));
  T(fpA !== fpB && /,w0\.62/.test(fpA), '⑬ 场指纹随 waist 变化，LRU 不复用旧位图');

  /* ---------------- ③ 真 Chrome 观测 ---------------- */
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const jsErrors = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url().slice(-70)}`); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);
  const field = page.locator('[data-md3e-glass-field="container"]').first();
  await field.scrollIntoViewIfNeeded(); await page.waitForTimeout(350);

  const snap = () => page.evaluate(() => {
    const m = document.querySelector('#md3e-glass-field-sync-mask');
    const cuts = m ? [...m.querySelectorAll('[data-md3e-field-waist-cut]')] : [];
    return {
      rects: m ? m.querySelectorAll('rect').length : 0,
      union: document.querySelectorAll('[data-md3e-field-union-outline]').length,
      corner: document.querySelectorAll('[data-md3e-continuous-corner-outline]').length,
      cuts: cuts.length,
      fused: document.querySelectorAll('[data-md3e-field-fused="1"]').length,
      unionD: (document.querySelector('[data-md3e-field-union-outline]')?.getAttribute('d') ?? '').length,
      Cs: ((document.querySelector('[data-md3e-field-union-outline]')?.getAttribute('d') ?? '').match(/ C /g) || []).length,
      waistCutNodes: document.querySelectorAll('#md3e-glass-field-sync-mask path[fill="#000"]').length,
      cutFill: cuts[0]?.getAttribute('fill') ?? '',
      cutLen: cuts[0]?.getAttribute('d')?.length ?? 0,
      lines: m ? m.querySelectorAll('line').length : 0,
      filters: document.querySelectorAll('filter').length,
    };
  });
  const rest = await snap();
  T(rest.rects === 0 && rest.cuts === 0,
    '⑭ 静止态无同步 mask、无腰挖口（未相接不该有内凹轮廓）', JSON.stringify(rest));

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
    await page.waitForTimeout(220);
    const on = await snap();
    await page.mouse.up();
    T(on.rects === 3 && on.union === 1 && on.corner === 0,
      '⑮ 相接帧：3 个骨架 rect + 1 条联合轮廓，圆形零超椭圆叠加（不变方 / 无额外外框）',
      JSON.stringify(on));
    T(on.cuts === 0 && on.union === 1 && on.fused === 1 && on.unionD > 5000
      && on.Cs > 100 && on.waistCutNodes === 0,
      '⑮ 相接帧：单一闭合融合轮廓（>100 段三次贝塞尔）取代黑挖口，无裁断节点',
      JSON.stringify(on));
    T(on.filters > 0, '⑮ 位移图 / filter 树未因 mask 改写而丢失');
  } else T(false, '⑮ 融合场景液滴未找到');

  /* 稳定态 30 帧零漂移 */
  await page.waitForTimeout(900);
  const drift = [];
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(33);
    const s = await snap();
    drift.push(`${s.rects}|${s.union}|${s.corner}|${s.cuts}|${s.filters}`);
  }
  T(new Set(drift).size === 1, '⑯ 稳定态 30 帧零漂移（腰挖口不残留）',
    JSON.stringify([...new Set(drift)].slice(0, 3)));
  T(jsErrors.length === 0, '⑰ 零 JS 错误', jsErrors.join(';'));
  T(bad.length === 0, '⑰ 零 HTTP≥400', bad.slice(0, 3).join(';'));

  console.log(`§68 吸附边缘处理（官方波浪轮廓）验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
