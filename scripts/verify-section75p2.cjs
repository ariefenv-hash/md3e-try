/**
 * §75 P2 专项验收：四相状态机 + 连续 bond 驱动（撤 NECK_ONSET 阶跃）
 * ---------------------------------------------------------------------------
 * 用户裁决 ①「改事件驱动」；`docs/ROUTE-A-P2-PLAN.md` §4 P2 第 3 项。
 *
 * 判据：
 *  - 状态机 {bond, still, cool, joined} 四相齐全；bond 由 neckWaist(stretch)
 *    连续归一化，无阶跃；snap 后 cool 期 bond=0（不立刻重粘）；joined/still 两结局
 *  - 场层：RestrainedNeck.bond 可选、buildNeckPlan 连续分支、routeA blend 乘 bond、
 *    pair cacheKey 量化 bond（20 档，防恒 miss）、GlassFieldScope 变量缺省 undefined 保护
 *  - 展台接线：每帧把 bond 写入场景根节点，data 相位属性可读
 *  - 真 Chrome：相接帧 bond>0、相位合法、场层同位图口径、零 JS 错误 / 零 HTTP>=400
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const OUT = '/data/workspace/r75p2';
const PORT = 5836, BASE = '/liquid-glass-lab/';
const ESB = '/data/workspace/.p4deps/node_modules/.bin/esbuild';
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  let f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  r.end(fs.readFileSync(f));
});
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 340) : '')); };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const st = read('scripts/unified-lab/src/glass/fusionState.ts');
  const k = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  const cf = read('scripts/unified-lab/src/glass/containerField.ts');
  const sp = read('scripts/unified-lab/src/glass/GlassFieldScope.tsx');
  const lab = read('scripts/unified-lab/src/components/LiquidDropletFusionLab.tsx');

  T(/export type FusionPhase = 'bond' \| 'still' \| 'cool' \| 'joined'/.test(st)
    && /phases: \['bond', 'still', 'cool', 'joined'\]/.test(st),
    '① 四相 {bond, still, cool, joined} 齐全且契约可读');
  T(/continuousBond\(stretch/.test(st) && /neckWaist\(stretch\) \/ BASE_WAIST/.test(st)
    && /BASE_WAIST, CONNECT_STRETCH, neckWaist, SNAP_STRETCH/.test(st),
    '② bond 由 neckWaist(stretch) 归一化，消费既有物理常数、不自造');
  T(/COOL_MS = 340/.test(st) && /BOND_MS = 340/.test(st) && /JOIN_STRETCH = 0\.86/.test(st)
    && /\[C\] 工程量级/.test(st),
    '③ 时长/阈值为 [C] 工程量级并明确标注，非官方常数');
  T(/this\.phase === 'cool'\s*\?\s*0/.test(st)
    && /continuousBond\(stretch\) : 0/.test(st),
    '④ cool 期强制 bond=0（拉断冷却不立刻重粘）');
  T(/this\.phase = stretch <= JOIN_STRETCH \? 'joined' : 'still'/.test(st),
    '⑤ 瞬态液桥结束按 stretch 分「合体单胶囊 / 独立控件」两结局');

  /* 状态机计算单测（esbuild 编成 CJS，零 npm 运行时依赖） */
  const tmp = path.join(OUT, '_fusionState.cjs');
  cp.execFileSync(ESB, [path.join(ROOT, 'scripts/unified-lab/src/glass/fusionState.ts'),
    '--bundle', '--platform=node', '--format=cjs', `--outfile=${tmp}`, '--log-level=error']);
  const { FusionPhaseState, continuousBond } = require(tmp);
  const mono = [];
  for (let s = 1.30; s >= 0.86; s -= 0.02) mono.push(continuousBond(s));
  T(mono.every((v, i) => i === 0 || v >= mono[i - 1] - 1e-9),
    '⑥ continuousBond 随 stretch 单调（无 0.34 阶跃）', JSON.stringify([mono[0], mono[mono.length - 1]]));
  T(continuousBond(1.30) > 0 && continuousBond(0.86) > continuousBond(1.30)
    && continuousBond(0.86) <= 1,
    '⑦ bond 归一化落在 0..1 且相接越紧越宽',
    JSON.stringify({ far: continuousBond(1.30), near: continuousBond(0.86) }));
  const sm = new FusionPhaseState();
  const a = sm.update(1.0, 'connect', 0);
  const b = sm.update(1.0, 'none', 200);
  const c = sm.update(0.9, 'none', 400);
  const d = sm.update(1.35, 'snap', 600);
  const e = sm.update(1.0, 'connect', 700);   // 冷却期内 connect 不得立刻重粘
  const f = sm.update(1.0, 'none', 1000);
  T(a.phase === 'bond' && b.phase === 'bond' && c.phase === 'still',
    '⑧ connect→bond→still 相位推进（340ms 瞬态液桥）', JSON.stringify([a, b, c]));
  T(d.phase === 'cool' && d.bond === 0 && e.bond === 0 && f.phase === 'still',
    '⑨ snap→cool 期间 bond=0、冷却结束回 still（断裂无回弹）', JSON.stringify([d, e, f]));
  T(FusionPhaseState.contract().phases.length === 4
    && FusionPhaseState.contract().connectStretch === 1.02,
    '⑩ contract 暴露真源滞回常数（1.02 / 1.3 同源）');

  /* 场层接线 */
  T(/bond\?: number/.test(k) && /缺省 undefined = 旧口径/.test(k),
    '⑪ RestrainedNeck.bond 可选，缺省 undefined 保旧口径零回归');
  T(/const continuous = bond !== undefined && merging/.test(cf)
    && /const NECK_ONSET = continuous \? 0/.test(cf)
    && /const grow = continuous/.test(cf),
    '⑫ buildNeckPlan 连续分支撤 NECK_ONSET=0.34 阶跃');
  T(/continuous \? grow : \(merging \? 0\.58/.test(cf)
    && /continuous \? grow : \(merging \? 0\.35/.test(cf),
    '⑬ 连续模式取消 0.58 / 0.35 起步跳变（颈宽/平滑半径同源连续）');
  T(/r\.bond === undefined \? 1/.test(cf) && /Math\.max\(0, Math\.min\(1, r\.bond\)\)/.test(cf),
    '⑭ routeA blend 由 bond 连续驱动，缺省 1 = 旧口径');
  T(/const bondQ = cfg\?\.bond === undefined \? '-' : Math\.round/.test(k)
    && /\* 20\)/.test(k) && /bondQ, routeAField/.test(k),
    '⑮ pair cacheKey 按 0.05 量化 bond（20 档，防恒 miss 重编码）');
  T(/bondRaw\.trim\(\) === '' \? undefined/.test(sp) && /bond: bondPulse/.test(sp),
    '⑯ GlassFieldScope 变量缺省 undefined 保护（不会把颈全抹掉）');
  T(/FusionPhaseState/.test(lab) && /--md3e-field-pulse-bond/.test(lab)
    && /data-md3e-field-fusion-phase/.test(lab),
    '⑰ 展台每帧把四相状态机 bond 写入场宿主并留可核验属性');
  /* §75 P2 跨场景隔离守卫（本轮 §45 回归根因，只增不删）： */
  T(/neckMerge \? host\.style\.getPropertyValue\('--md3e-field-pulse-bond'\) : ''/.test(sp),
    '⑰b bond 只认自由吸附合并场的场宿主 inline（无 computed 继承兜底）');
  T(/0\.5 \+ 0\.5 \* Math\.max\(0, Math\.min\(1, r\.bond\)\)/.test(cf),
    '⑰c blend 下限 0.5（bond=0 时 smin 不退化为硬 min）');
  T(/removeProperty\('--md3e-field-pulse-bond'\)/.test(lab)
    && /getAttribute\('data-md3e-field-fusion-bond'\) !== bondText/.test(lab),
    '⑰d 静止期删除变量、且只在值变化时写（杜绝每帧样式失效）');

  /* 真 Chrome */
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader',
      '--use-gl=angle', '--use-angle=swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 });
  const jsErrors = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status()); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/,
    (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1700);
  await page.locator('[data-md3e-glass-field="container"]').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const drops = await page.evaluate(() => {
    const f = document.querySelector('[data-md3e-glass-field="container"]');
    return [...f.querySelectorAll('div')].filter((x) => {
      const r = x.getBoundingClientRect();
      return r.width > 60 && r.width < 100 && r.height > 60 && r.height < 100
        && x.className.toString().includes('rounded-full');
    }).map((e) => { const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  });
  const d0 = drops[0];
  await page.mouse.move(d0.x, d0.y); await page.mouse.down();
  await page.mouse.move(d0.x + 55, d0.y, { steps: 6 });
  await page.waitForTimeout(320);
  const live = await page.evaluate(() => {
    const lab = document.querySelector('[data-md3e-field-pulse]');
    const host = document.querySelector('[data-md3e-glass-field="container"]');
    return { phase: lab?.getAttribute('data-md3e-field-fusion-phase'),
      bondAttr: lab?.getAttribute('data-md3e-field-fusion-bond'),
      varBond: host?.style.getPropertyValue('--md3e-field-pulse-bond'),
      labVarBond: lab?.style.getPropertyValue('--md3e-field-pulse-bond'),
      computed: host ? getComputedStyle(host).getPropertyValue('--md3e-field-pulse-bond') : '',
      hrefs: document.querySelectorAll('filter feImage[data-md3e-field-member]').length };
  });
  console.log('  相接帧状态机:', JSON.stringify(live));
  T(['bond', 'still', 'cool', 'joined'].includes(live.phase),
    '⑱ 相接帧四相属性合法', JSON.stringify(live));
  /* 口径更正（加严）：变量按跨场景隔离修复从场景根节点移到场宿主 inline，
     故比较场宿主 inline 与状态机 data 属性；另断言根节点不再持有该变量。 */
  T(Number(live.bondAttr) > 0 && Number(live.bondAttr) <= 1
    && Math.abs(Number(live.varBond) - Number(live.bondAttr)) < 0.002
    && !live.labVarBond,
    '⑲ 相接帧连续 bond>0、场宿主 inline 与状态机同步、场景根节点零残留', JSON.stringify(live));
  T(Number(live.computed) > 0 && live.hrefs > 0,
    '⑳ 场宿主 computed 读到 bond 且成员级位图在线（无缓存断链）', JSON.stringify(live));
  await page.screenshot({ path: `${OUT}/相接帧_四相状态机.png` });
  await page.mouse.up(); await page.waitForTimeout(600);
  const rest = await page.evaluate(() => {
    const lab = document.querySelector('[data-md3e-field-pulse]');
    return { phase: lab?.getAttribute('data-md3e-field-fusion-phase'),
      bond: lab?.getAttribute('data-md3e-field-fusion-bond') };
  });
  T(Number.isFinite(Number(rest.bond)) && Number(rest.bond) >= 0 && Number(rest.bond) <= 1,
    '㉑ 松手后 bond 仍为合法连续值（无 NaN / 无回弹）', JSON.stringify(rest));
  T(jsErrors.length === 0, '㉒ 零 JS 错误', jsErrors.join(';'));
  T(bad.length === 0, '㉒ 零 HTTP≥400', bad.join(';'));

  console.log(`§75 P2 验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
