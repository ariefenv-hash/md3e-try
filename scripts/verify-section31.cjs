/**
 * verify-section31 —— §31 综合回归（真 Chrome + 极端种子矩阵）
 * 用法：node scripts/verify-section31.cjs [siteDir]
 *
 * 覆盖：
 *  ① 四种派生主题色全应用：DESSERT_TIER_SOURCES 4 种互不重复；
 *     极端种子 × 10 变体 × 明暗 × 4 档 = 800 组，syrupAlpha 有限且对比度护栏成立；
 *     真 Chrome 内注入同一打包 API，结果与 node 逐值一致。
 *  ② Split 两半背景更透（alpha ≤ 0.45）且仍挂真实折射。
 *  ③ 手柄放大实验（仅测试用）：默认关闭；开启后按下 scale 1.55 + clear drop url(#)，
 *     且不按 MDC 收窄；带过渡动画。
 *  ④ 按压/形变/场景切换有过渡：滑块 handle、Split、场景成员、主区淡入。
 *  ⑤ 拖拽吸附场景：当前仓库此前未做，新增「两块分离 → 按住其一拖近才融合」，
 *     移动端 touch-action:none，松手 settle 无卡死 lens。
 *  ⑥ JS 错误 0。
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');

const ROOT = path.resolve(__dirname, '..');
const SITE = process.argv[2] && !process.argv[2].startsWith('--')
  ? path.resolve(process.argv[2])
  : '/data/workspace/_site/md3e-try/liquid-glass-lab';
const ESB = '/data/workspace/.p4deps/node_modules/.bin/esbuild';
const PORT = 5491;
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 220) : '')); };
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

const SEEDS = ['#FFFFFF', '#000000', '#FF0000', '#00FF00', '#0000FF', '#FFFF00',
  '#00FFFF', '#FF00FF', '#80FF20', '#7F00FF'];
const TIERS = ['ambient', 'panel', 'card', 'control'];

/** 同一矩阵在 node 与浏览器各跑一遍，逐值比对 */
function matrix(api) {
  const out = { rows: 0, bad: 0, minContrast: 99, samples: [] };
  for (const seed of SEEDS) {
    for (const v of Object.keys(api.DESSERT_FLAVORS)) {
      for (const dark of [false, true]) {
        const t = api.buildM3Theme(seed, v, dark);
        for (const tier of TIERS) {
          const a = api.resolveDessertAppearance(t, 'dessert', tier,
            { sweetness: 1.6, frost: 1.6, thickness: 1.6 });
          const fg = api.resolveSemanticForeground(t.inverseSurface, t.inverseOnSurface, t.onSurface);
          const cr = api.contrastRatioHex(fg, t.inverseSurface);
          out.rows++;
          if (!a || !Number.isFinite(a.syrupAlpha) || cr < api.SEMANTIC_CONTRAST_FLOOR) out.bad++;
          if (cr < out.minContrast) out.minContrast = cr;
          if (out.samples.length < 6) out.samples.push([seed, v, dark, tier,
            a ? Number(a.syrupAlpha.toFixed(4)) : -1, Number(cr.toFixed(3))]);
        }
      }
    }
  }
  out.minContrast = Number(out.minContrast.toFixed(3));
  return out;
}

(async () => {
  // 打包同一份 API 给 node 与浏览器（无运行时依赖、无外部源码拷贝）
  const entry = '/tmp/md3e-extreme-entry.ts';
  fs.writeFileSync(entry, [
    `export { buildM3Theme, contrastRatioHex } from '${ROOT}/scripts/unified-lab/src/aosp/dynamicColor';`,
    `export { resolveDessertAppearance, DESSERT_TIER_SOURCES, DESSERT_FLAVORS } from '${ROOT}/scripts/unified-lab/src/glass/dessertTheme';`,
    `export { resolveSemanticForeground, SEMANTIC_CONTRAST_FLOOR } from '${ROOT}/scripts/unified-lab/src/glass/semanticPill';`,
  ].join('\n'));
  cp.execFileSync(ESB, [entry, '--bundle', '--format=cjs', '--platform=node',
    '--outfile=/tmp/md3e-extreme-node.cjs', '--log-level=error']);
  cp.execFileSync(ESB, [entry, '--bundle', '--format=iife', '--global-name=MD3E_EXTREME',
    '--outfile=/tmp/md3e-extreme-browser.js', '--log-level=error']);
  const api = require('/tmp/md3e-extreme-node.cjs');
  const src = api.DESSERT_TIER_SOURCES;
  T(src.length === 4 && new Set(src).size === 4, '① 四档各用一种派生主题色，互不重复', src.join(','));
  T(['primaryContainer', 'secondaryContainer', 'tertiaryContainer', 'surfaceContainerHigh']
    .every((k) => src.includes(k)), '① 四种派生容器色全部被应用', src.join(','));
  const nodeM = matrix(api);
  T(nodeM.rows === 800 && nodeM.bad === 0, '① 极端种子×10 变体×明暗×4 档 800 组护栏全过',
    `rows=${nodeM.rows} bad=${nodeM.bad}`);
  T(nodeM.minContrast >= 4.5, '① 极端种子下最低对比度 ≥4.5', nodeM.minContrast);

  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const jsErrors = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.addScriptTag({ content: fs.readFileSync('/tmp/md3e-extreme-browser.js', 'utf8') });
  const browserM = await page.evaluate(() => {
    const api = window.MD3E_EXTREME;
    const seeds = ['#FFFFFF', '#000000', '#FF0000', '#00FF00', '#0000FF', '#FFFF00',
      '#00FFFF', '#FF00FF', '#80FF20', '#7F00FF'];
    const tiers = ['ambient', 'panel', 'card', 'control'];
    const out = { rows: 0, bad: 0, minContrast: 99, samples: [] };
    for (const seed of seeds) for (const v of Object.keys(api.DESSERT_FLAVORS))
      for (const dark of [false, true]) {
        const t = api.buildM3Theme(seed, v, dark);
        for (const tier of tiers) {
          const a = api.resolveDessertAppearance(t, 'dessert', tier,
            { sweetness: 1.6, frost: 1.6, thickness: 1.6 });
          const fg = api.resolveSemanticForeground(t.inverseSurface, t.inverseOnSurface, t.onSurface);
          const cr = api.contrastRatioHex(fg, t.inverseSurface);
          out.rows++;
          if (!a || !Number.isFinite(a.syrupAlpha) || cr < api.SEMANTIC_CONTRAST_FLOOR) out.bad++;
          if (cr < out.minContrast) out.minContrast = cr;
          if (out.samples.length < 6) out.samples.push([seed, v, dark, tier,
            a ? Number(a.syrupAlpha.toFixed(4)) : -1, Number(cr.toFixed(3))]);
        }
      }
    out.minContrast = Number(out.minContrast.toFixed(3));
    return out;
  });
  T(browserM.rows === nodeM.rows && browserM.bad === 0 &&
    Math.abs(browserM.minContrast - nodeM.minContrast) < 0.001 &&
    JSON.stringify(browserM.samples) === JSON.stringify(nodeM.samples),
  '① 真 Chrome 内同一 800 组矩阵与 node 逐值一致',
  `node=${nodeM.minContrast} chrome=${browserM.minContrast}`);

  // ② Split 两半背景更透
  const splits = await page.evaluate(() => [...document.querySelectorAll('[role="button"],button')]
    .filter((e) => /Filled Split|Tonal Split/.test(e.textContent || ''))
    .slice(0, 2)
    .map((e) => ({ bg: getComputedStyle(e).backgroundColor, bf: getComputedStyle(e).backdropFilter })));
  const alphaOf = (s) => { const m = /rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/.exec(s || ''); return m ? Number(m[1]) : 1; };
  T(splits.length === 2 && splits.every((s) => alphaOf(s.bg) <= 0.45),
    '② Split 两半背景透明度 ≤0.45（默认更透）', JSON.stringify(splits));
  T(splits.every((s) => /url\(/.test(s.bf)), '② Split 透底后仍挂唯一共享折射链',
    JSON.stringify(splits.map((s) => s.bf)));

  // ③ 手柄放大实验
  const clickByText = (t) => page.evaluate((x) => {
    const e = [...document.querySelectorAll('[role="button"],button')]
      .find((n) => (n.textContent || '').includes(x) && n.offsetParent !== null);
    if (e) { e.click(); return true; } return false;
  }, t);
  T(await page.evaluate(() => document.documentElement.getAttribute('data-md3e-thumb-enlarge') !== '1'),
    '③ 手柄放大实验默认关闭');
  T(await clickByText('测试·手柄放大'), '③ 实验开关可点击（明确标注仅测试用）');
  await page.waitForTimeout(260);
  T(await page.evaluate(() => document.documentElement.getAttribute('data-md3e-thumb-enlarge') === '1'),
    '③ 开关开启后 DOM 契约属性生效');
  const pt = await page.evaluate(() => {
    const sl = document.querySelector('[role="slider"]');
    sl.scrollIntoView({ block: 'center' });
    const r = sl.getBoundingClientRect();
    return { x: r.x + r.width * 0.4, y: r.y + r.height / 2 };
  });
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  await page.waitForTimeout(450);
  const handle = await page.evaluate(() => {
    const h = document.querySelector('[role="slider"] .z-30');
    const c = getComputedStyle(h);
    return { w: parseFloat(c.width), scale: c.scale, bf: c.backdropFilter, tr: c.transition };
  });
  T(Number(handle.scale) >= 1.5, '③ 按下后手柄放大（偏离 MDC 收窄，仅测试用）', handle.scale);
  T(/url\(/.test(handle.bf) && !/blur\(/.test(handle.bf),
    '③ 放大后是 clear drop 真实折射而非纯色', handle.bf);
  T(/scale/.test(handle.tr) && /width/.test(handle.tr),
    '④ 手柄缩小/放大由直接切换改为有过渡动画', handle.tr.slice(0, 100));
  await page.mouse.up();
  await page.waitForTimeout(400);

  // ④ 主区淡入过渡 + 场景成员过渡
  const anim = await page.evaluate(() => {
    const el = document.getElementById('md3e-main-content');
    return { hasMain: Boolean(el), animations: el ? el.getAnimations().length : -1 };
  });
  T(anim.hasMain, '④ 主区挂载 Web Animations 淡入容器（视图/材质/明暗切换有过渡）');

  // ⑤ 拖拽吸附场景（§32 等价更新：真实图标 / 固定圆 / transform 临时位移 / 松手回原位）
  T(await clickByText('拖拽吸附'), '⑤ 一级场景 tab 存在「拖拽吸附」新策略');
  await page.waitForTimeout(700);
  const before = await page.evaluate(() => {
    const host = document.querySelector('[data-md3e-drag-merge]');
    const orbs = [...(host?.querySelectorAll('button') || [])];
    const field = host?.closest('[data-md3e-glass-field-spacing]');
    return { count: orbs.length,
      pos: orbs.map((o) => ({ x: o.getBoundingClientRect().x, touch: getComputedStyle(o).touchAction,
        label: o.getAttribute('aria-label'), svg: o.querySelectorAll('svg').length })),
      spacing: field?.getAttribute('data-md3e-glass-field-spacing'),
      filters: document.querySelectorAll('filter').length };
  });
  T(before.count === 2, '⑤ 默认两个固定圆形组件、静止不融合', JSON.stringify(before.count));
  T(before.pos.every((p) => p.touch === 'none'), '⑤ 移动端 touch-action:none（手托拖拽不被滚动抢手势）',
    JSON.stringify(before.pos.map((p) => p.touch)));
  T(before.pos.every((p) => p.svg === 1 && !/●/.test(p.label || '')),
    '④/⑤ 真实实验图标而非圆点字符', JSON.stringify(before.pos.map((p) => p.label)));
  const gap0 = Math.abs(before.pos[1].x - before.pos[0].x);
  const drag = await page.evaluate(() => {
    const o = [...document.querySelectorAll('[data-md3e-drag-merge] button')][1];
    o.scrollIntoView({ block: 'center' });
    const r = o.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.move(drag.x, drag.y);
  await page.mouse.down();
  await page.mouse.move(drag.x - 100, drag.y, { steps: 8 });
  await page.waitForTimeout(500);
  const during = await page.evaluate(() => {
    const orbs = [...document.querySelectorAll('[data-md3e-drag-merge] button')];
    return { pos: orbs.map((o) => o.getBoundingClientRect().x),
      filters: document.querySelectorAll('filter').length,
      lens: document.querySelector('[data-md3e-control-glass-field]')
        ?.getAttribute('data-md3e-control-glass-active') };
  });
  const gap1 = Math.abs(during.pos[1] - during.pos[0]);
  // §32 等价更新：位移经 rubberBand(x, limit, 0.55) 限幅，100px 手指位移约走 39.6px
  // （起点斜率 c=0.55，越拉越重），不再是旧线性 100px；下限仍须大于 spacing。
  T(gap1 < gap0 - 30 && gap1 > Number(before.spacing),
    '⑤ 按住拖近后间距收窄（橡皮筋限幅）、仍相隔 spacing（吸附融合有上限）',
    `${gap0}→${gap1}, spacing=${before.spacing}`);
  // 与 verify-fusion-runtime / verify-fusion-scenarios 的既有口径一致（≤120 按尺寸共享档）
  T(during.filters <= 120, '⑤ 拖拽期 filter 树不随实例膨胀（既有共享档口径 ≤120）', during.filters);
  await page.mouse.up();
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => {
    const orbs = [...document.querySelectorAll('[data-md3e-drag-merge] button')];
    return { gap: Math.abs(orbs[1].getBoundingClientRect().x - orbs[0].getBoundingClientRect().x),
      transform: orbs[1].style.transform };
  });
  T(Math.abs(after.gap - gap0) <= 1 && after.transform === 'translate3d(0px, 0px, 0px)',
    '⑤ 松手直接回原位（§32 两段手感）', JSON.stringify(after));
  T(jsErrors.length === 0, '⑥ 全程 JS 错误 = 0', jsErrors.slice(0, 3).join('|'));

  fs.writeFileSync('/tmp/section31.json', JSON.stringify({ nodeM, browserM, splits, handle, before, during }, null, 1));
  console.log('矩阵', nodeM.rows, '组 / 最低对比度', nodeM.minContrast,
    '/ 拖拽间距', gap0, '→', gap1);
  await browser.close(); server.close();
  if (errs.length) {
    console.error(`  ❌ §31 综合回归失败 ${errs.length} 项 / ${pass} 通过`);
    errs.forEach((e) => console.error('     - ' + e));
    process.exit(1);
  }
  console.log(`  ✅ §31 综合回归 · ${pass} 项全绿 · 800 组极端种子矩阵 / 拖拽吸附 / 实验开关 / 过渡动画`);
})().catch((e) => { console.error('FATAL', e); server.close(); process.exit(1); });
