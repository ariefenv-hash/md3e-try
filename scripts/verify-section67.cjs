/**
 * §67 验收：吸附态数值修复（脉冲分档 / 颈分离轴）+ 样式整改（连续圆角）
 * ---------------------------------------------------------------------------
 * 用户：「还有关于吸附态的数值修复以及样式整改没有弄完」。
 *
 * 依据：发布会视频逐帧量级（0.30s/+15.7% 过冲、内容滞后 0.10s、
 * 融合 0.27/0.15/0.70、颈断裂 0.34s、materialize 0.53s、透镜单帧、
 * superellipse n≈3）——全是工程量级，官方零公开渲染数值。
 *
 * 判据分三层：静态红线 / esbuild 编真源码计算单测 / 真 Chrome 观测。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5772, BASE = '/liquid-glass-lab/';
const ESB = '/data/workspace/.p4deps/node_modules/.bin/esbuild';
const OUT = '/data/workspace/r67';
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
const clean = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

(async () => {
  /* ---------------- ① 静态红线 ---------------- */
  const sc = read('scripts/unified-lab/src/glass/supercircle.ts');
  const ec = read('scripts/unified-lab/src/glass/edgeRefraction.ts');
  const up = read('scripts/unified-lab/src/glass/unionPulse.ts');
  const cf = read('scripts/unified-lab/src/glass/containerField.ts');
  const k = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  const gs = read('scripts/unified-lab/src/glass/GlassFieldScope.tsx');
  const lab = read('scripts/unified-lab/src/components/LiquidDropletFusionLab.tsx');

  T(/CONTINUOUS_CORNER_N = 3/.test(sc) && /continuousRectPath/.test(sc)
    && /continuousCornerField/.test(sc) && !/Math\.pow/.test(clean(sc)),
    '① 样式真源：n=3 连续圆角 + path/角部场，源码零 Math.pow（§44 性能红线）');
  T(/CONTINUOUS_CORNER_K = 1\.5286649465560913/.test(sc)
    && /形状起点的工程量级/.test(sc), '① K 仅登记真源口径，不冒充官方常数');
  T(/corner: 'continuous'/.test(ec) && /cornerN: 3/.test(ec)
    && /centerRatioLimit: 0\.10/.test(ec) && /activeFracLimit: 0\.80/.test(ec)
    && /pressOnly: true/.test(ec),
    '② 边缘契约新增连续圆角形制，稳定态三项硬判据一字未放宽');
  T(/unionOutlinePath\(shapes\)/.test(k) && /data-md3e-field-union-outline/.test(k)
    && /continuousRectPath/.test(read('scripts/unified-lab/src/glass/supercircle.ts')),
    '③ mask 用单一联合轮廓表达成员（§68 口径：圆形走圆弧、矩形走连续角部），骨架 rect 保留');
  T(!/Math\.pow/.test(clean(k)) && /Math\.sqrt\(Math\.sqrt/.test(k),
    '③ squircle 角部 0.25 次幂改两次 sqrt，逐值等价且零 pow');
  T(/const continuousCorner = g\.corner === 'continuous'/.test(k)
    && /CONTINUOUS_CORNER_N/.test(k),
    '③ 连续圆角场仅由 continuous 档消费（§71 胶囊档已撤除）');
  T(/separation\?: number/.test(k) && /seam\?: number/.test(k)
    && /separation: activeField\.restrained\?\.separation \?\? 0/.test(k),
    '④ 分离轴贯通 GlassField → scaledField，默认 0');
  /* §74 P0 更正：分离度与 seam 合并为单次 getComputedStyle，原 IIFE 形态已退役。
     判据改核「单次读取 + 变量消费」，并加严：该文件里 getComputedStyle(host) 只能出现 1 次。 */
  T(/const separationPulse = Math\.max\(0, Math\.min\(1,/.test(gs)
    && /--md3e-field-pulse-separation/.test(gs)
    && /separation: separationPulse/.test(gs)
    && /seam: neckRadius \* 0\.12 \* 4 \* separationPulse \* \(1 - separationPulse\)/.test(gs)
    && (gs.match(/getComputedStyle\(host\)/g) || []).length === 1,
    '④ 场 scope 从命令式 CSS 变量读分离度（零 React 重渲，单次 computed fallback）');
  T(/--md3e-field-pulse-aperture/.test(gs) && /--md3e-field-pulse-aperture-px/.test(gs)
    && /data-md3e-field-pulse-aperture="0"/.test(gs),
    '⑤ 全孔径脉冲消费侧接线，稳定态缺省 0');
  T(/PULSE_TIERS = \{/.test(up) && /control:\s*\{ riseMs: 300/.test(up)
    && /fusion:\s*\{ riseMs: 270, holdMs: 150, decayMs: 700/.test(up)
    && /materialize:\s*\{ riseMs: 400, holdMs: 0,\s*decayMs: 130/.test(up)
    && /singleFrame: true/.test(up),
    '⑥ 脉冲四档逐帧量级落地（0.30 / 0.27+0.15+0.70 / 0.53 / 单帧）');
  T(/overshoot: 0\.157/.test(up) && /on: \[0\.07, 0\.51\]/.test(up),
    '⑥ 菜单 morph +15.7% 过冲走轻欠阻尼，不另写缓动函数');
  T(/PULSE_CLARITY_DELAY_MS = 100/.test(up) && /PULSE_SEPARATION_MS = 340/.test(up)
    && /goTier\(tier: PulseTierId/.test(up) && /go\(open: boolean, nowMs: number\)/.test(up),
    '⑦ 内容滞后 100ms / 断裂 340ms；goTier 新增且 go(open) 旧签名保留');
  T(/export function neckRadiusAt\(radius: number, t: number, separation = 0\)/.test(cf)
    && /SIN_LUT_SIZE = 32/.test(cf) && /neckSeamAt/.test(cf)
    && !/Math\.pow/.test(clean(cf)),
    '⑧ 颈半径第三参默认 0、S 形接缝 32 项 LUT、零 pow');
  T(/,s\$\{.*separation/.test(cf) || /,s/.test(cf) && /separation \?\? 0/.test(cf),
    '⑧ 场指纹纳入 separation/seam，改档不会复用旧位图');
  T(/firePulse\(true, 'fusion'\)/.test(lab) && /goTier\(tier, now\)/.test(lab)
    && /clarityAtRef\.current = now \+ PULSE_CLARITY_DELAY_MS/.test(lab),
    '⑨ 相接事件走 fusion 档，内容清晰恢复延迟 100ms');
  T(/beginSeparation\(performance\.now\(\)\)/.test(lab)
    && /p\.separation\(now\)/.test(lab) && /sep >= 1\) p\.go\(false, now\)/.test(lab)
    && /--md3e-field-pulse-separation/.test(lab),
    '⑨ 颈分离由真实断开事件驱动，到 1 后收回脉冲（断裂后无回弹）');

  /* ---------------- ② 计算单测（esbuild 编真源码） ---------------- */
  const tmp = '/tmp/s67_up.mjs', tmp2 = '/tmp/s67_cf.mjs', tmp3 = '/tmp/s67_sc.mjs';
  for (const [src, out] of [
    ['unionPulse.ts', tmp], ['containerField.ts', tmp2], ['supercircle.ts', tmp3]]) {
    cp.execFileSync(ESB, [path.join(ROOT, 'scripts/unified-lab/src/glass', src),
      '--bundle', '--format=esm', `--outfile=${out}`], { stdio: 'pipe' });
  }
  const U = await import('file://' + tmp + '?t=' + Date.now());
  const C = await import('file://' + tmp2 + '?t=' + Date.now());
  const S = await import('file://' + tmp3 + '?t=' + Date.now());

  const pt = U.PULSE_TIERS;
  T(pt.control.riseMs === 300 && pt.fusion.riseMs + pt.fusion.holdMs + pt.fusion.decayMs === 1120
    && pt.materialize.riseMs + pt.materialize.decayMs === 530
    && pt.lens.singleFrame === true,
    '⑩ 分档合计：control 300ms / fusion 1120ms(≈1.07s) / materialize 530ms / lens 单帧',
    JSON.stringify({ c: pt.control.riseMs, f: 1120, m: 530 }));
  T(U.PULSE_CLARITY_DELAY_MS === 100 && U.PULSE_SEPARATION_MS === 340,
    '⑩ 内容滞后 100ms、颈断裂 340ms');

  const p = new U.UnionPulse();
  const t0 = 10000;
  p.goTier('control', t0);
  const ctrl = [], ap = [];
  for (const dt of [0, 20, 40, 60, 100, 150, 220, 300, 420, 700, 1200, 2000]) {
    ctrl.push(+p.value(t0 + dt).toFixed(3));
    ap.push(+p.aperture(t0 + dt).toFixed(3));
  }
  T(ctrl[0] === 0 && ctrl[3] > 0 && ctrl[ctrl.length - 1] === 0,
    '⑪ control 档有起止：上升→收敛→归零（不是持续状态）', JSON.stringify(ctrl));
  T(Math.max(...ctrl) > U.UNION_PULSE.peak * 1.10,
    '⑪ +15.7% 过冲由轻欠阻尼自然产生（峰值 > UNION=20）', Math.max(...ctrl));
  T(ap[3] > 0 && ap[ap.length - 1] === 0 && ap.every((v) => v >= 0 && v <= 1),
    '⑪ 全孔径 aperture 起止归零且归一化到 [0,1]', JSON.stringify(ap));

  const q = new U.UnionPulse();
  const t1 = 20000;
  q.goTier('fusion', t1);
  T(q.separation(t1 + 900) === 0 && q.aperture(t1 + 300) > 0 && q.aperture(t1 + 3000) === 0,
    '⑫ 相接态颈分离度恒 0（融合滞留不该丢颈），脉冲有起止、结束无条件回落');
  const sepStart = t1 + 420;
  q.beginSeparation(sepStart);
  const seps = [0, 50, 100, 170, 250, 340, 500].map((dt) => +q.separation(sepStart + dt).toFixed(4));
  T(seps[0] === 0 && seps[seps.length - 1] === 1
    && seps.every((v, i) => i === 0 || v >= seps[i - 1]),
    '⑫ 分离事件后 340ms 单调收敛到 1、断裂后无回弹', JSON.stringify(seps));
  q.goTier('fusion', sepStart + 900);
  T(q.separation(sepStart + 900) === 0, '⑫ 下一次相接把分离轴归零，颈部重新可见');

  const r0 = C.neckRadiusAt(2.5, 0.5), rSame = C.neckRadiusAt(2.5, 0.5, 0);
  const nr = [0, 0.25, 0.5, 0.75, 1].map((s) => +C.neckRadiusAt(2.5, 0.5, s).toFixed(4));
  T(Math.abs(r0 - rSame) < 1e-12 && Math.abs(nr[0] - r0) < 1e-4 && nr[nr.length - 1] === 0
    && nr.every((v, i) => i === 0 || v <= nr[i - 1]),
    '⑬ 默认 separation=0 旧口径逐位不变；0→1 单调收细到 0', JSON.stringify(nr));
  T(C.neckRadiusAt(2.5, 0) > C.neckRadiusAt(2.5, 0.5)
    && C.neckSeamAt(0.3, 0) === 0 && Math.abs(C.neckSeamAt(0.3, 1)) <= 1,
    '⑬ 腰身剖面与 S 形接缝 LUT 边界正确');
  const fp = C.fieldFingerprint({ members: [{ x: 0, y: 0, w: 40, h: 40, radius: 20 }],
    spacing: 8, union: false, restrained: { window: 4, radius: 1.6, joinK: 1.6 } });
  const fp2 = C.fieldFingerprint({ members: [{ x: 0, y: 0, w: 40, h: 40, radius: 20 }],
    spacing: 8, union: false, restrained: { window: 4, radius: 1.6, joinK: 1.6, separation: 0.5 } });
  T(fp !== fp2 && /,s0\.50/.test(fp2), '⑬ 场指纹随 separation 变化，LRU 不复用旧位图');

  const d = S.continuousRectPath(100, 40, 12);
  T(/^M /.test(d) && / Z$/.test(d) && (d.match(/ C /g) || []).length >= 32,
    '⑭ 连续圆角 path：闭合、4 角 × 8 段三次贝塞尔', `C=${(d.match(/ C /g) || []).length}`);
  const shape = { x: 0, y: 0, w: 100, h: 40, radius: 12 };
  const corner = S.continuousCornerField(96, 36, shape);
  const sdf = C.sdfRoundedRect(96, 36, shape);
  T(Number.isFinite(corner) && Number.isFinite(sdf) && Math.abs(corner - sdf) > 0.01,
    '⑭ 角部场与 CSS 圆弧有可测差异（n=3 更饱满）', JSON.stringify({ corner, sdf }));
  T(S.CONTINUOUS_CORNER_N === 3 && S.supercircleContract().noMathPow === true,
    '⑭ 形状契约导出 n=3 与零 pow 事实');

  /* ---------------- ③ 真 Chrome 观测 ---------------- */
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const jsErrors = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url().slice(-70)}`); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);

  const snap = () => page.evaluate(() => {
    const lab = document.querySelector('[data-md3e-field-pulse]');
    const f = document.querySelector('[data-md3e-glass-field="container"]');
    const layer = document.querySelector('[data-md3e-glass-field-layer="merged"]');
    return {
      aperture: lab?.getAttribute('data-md3e-field-pulse-aperture') ?? '',
      sep: lab?.getAttribute('data-md3e-field-pulse-separation') ?? '',
      clarity: lab?.getAttribute('data-md3e-field-pulse-clarity') ?? '',
      tier: lab?.getAttribute('data-md3e-field-pulse-tier') ?? '',
      hostAperture: f?.getAttribute('data-md3e-field-pulse-aperture') ?? '0',
      layerFilter: layer ? getComputedStyle(layer).backdropFilter : '',
      maskPaths: document.querySelectorAll('[data-md3e-continuous-corner-outline]').length,
      unionPaths: document.querySelectorAll('[data-md3e-field-union-outline]').length,
      waistCuts: document.querySelectorAll('[data-md3e-field-waist-cut]').length,
      maskRects: document.querySelectorAll('#md3e-glass-field-sync-mask rect').length,
      filters: document.querySelectorAll('filter').length,
    };
  });
  const rest = await snap();
  T(rest.aperture === '' || rest.aperture === '0', '⑮ 静止态 aperture=0（稳定态零开销）', JSON.stringify(rest));
  T(rest.hostAperture === '0' && /var\(--md3e-field-pulse-aperture/.test(rest.layerFilter) === false,
    '⑮ 场层消费的是 CSS 变量链（computed 已解析，静止值不含额外涂抹）',
    JSON.stringify({ a: rest.hostAperture, f: rest.layerFilter.slice(0, 120) }));

  /* 30 帧静止零漂移：脉冲变量、filter 树、mask 数量全部不动 */
  const drift = [];
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(33);
    const s = await snap();
    drift.push(`${s.aperture}|${s.sep}|${s.filters}|${s.maskPaths}|${s.unionPaths}|${s.maskRects}`);
  }
  T(new Set(drift).size === 1, '⑯ 稳定态 30 帧零漂移（脉冲有起止、无残留）',
    JSON.stringify([...new Set(drift)].slice(0, 3)));

  /* 触发交互帧 → 同步 SVG mask 建立 → 连续圆角 path 落地（骨架 rect 不丢） */
  const field = page.locator('[data-md3e-glass-field="container"]').first();
  await field.scrollIntoViewIfNeeded(); await page.waitForTimeout(350);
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
    const drop = drops[0];
    await page.mouse.move(drop.x, drop.y); await page.mouse.down();
    await page.mouse.move(drop.x + 55, drop.y, { steps: 6 });
    await page.waitForTimeout(180);
    const s = await snap();
    /* §67 接线回归：颈分离必须由真实断开事件驱动，且 340ms 内单调到 1。
       曾出现 rAF 提前停摆使 sep 卡在 0.853、以及 host.style 读不到继承变量
       使场 scope 恒读 0 —— 两者都会让「收细→断裂」在真页面上完全失效。 */
    await page.evaluate(() => {
      window.__sepLog = [];
      const tick = () => {
        const f = document.querySelector('[data-md3e-glass-field="container"]');
        window.__sepLog.push(+((f?.getAttribute('data-md3e-field-pulse-separation'))
          ?? f?.style.getPropertyValue('--md3e-field-pulse-separation') ?? 0));
        if (window.__sepLog.length < 400) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    /* A 拉到极左（2 处 → 1 处），再拖 C 到极右（1 处 → 0 处）触发断开 */
    await page.mouse.move(drop.x - 260, drop.y, { steps: 10 });
    await page.waitForTimeout(150); await page.mouse.up(); await page.waitForTimeout(150);
    const d2 = await page.evaluate(() => {
      const f = document.querySelector('[data-md3e-glass-field="container"]');
      return [...f.querySelectorAll('div')].filter((x) => {
        const r = x.getBoundingClientRect();
        return r.width > 60 && r.width < 100 && r.height > 60 && r.height < 100
          && x.className.toString().includes('rounded-full');
      }).map((e) => { const r = e.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    });
    await page.mouse.move(d2[2].x, d2[2].y); await page.mouse.down();
    await page.mouse.move(d2[2].x + 260, d2[2].y, { steps: 10 });
    await page.waitForTimeout(900); await page.mouse.up();
    const sepSeq = await page.evaluate(() => window.__sepLog ?? []);
    const nz = sepSeq.filter((v) => v > 0);
    T(s.maskRects > 0 && s.maskPaths === 0 && s.unionPaths >= 1,
      '⑰ 样式整改：圆形不再叠超椭圆（防变方），白区由 1 条联合轮廓给出',
      JSON.stringify({ rects: s.maskRects, cornerPaths: s.maskPaths, unionPaths: s.unionPaths }));
    T(Math.max(...sepSeq) >= 0.99 && nz.length > 2
      && sepSeq.every((v, i) => i === 0 || v >= sepSeq[i - 1] - 1e-6),
      '⑰ 数值修复接线：断开后真页面观测到颈分离度单调到 1（无回弹）',
      JSON.stringify({ n: sepSeq.length, first: sepSeq[0], max: Math.max(...sepSeq),
        last: sepSeq[sepSeq.length - 1],
        sample: sepSeq.filter((_, i) => i % 10 === 0).map((v) => +v.toFixed(2)) }));
  } else {
    T(false, '⑰ 融合场景液滴未找到');
  }
  T(jsErrors.length === 0, '⑱ 零 JS 错误', jsErrors.join(';'));
  T(bad.length === 0, '⑱ 零 HTTP≥400', bad.slice(0, 3).join(';'));

  console.log(`§67 吸附态数值修复与样式整改验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
