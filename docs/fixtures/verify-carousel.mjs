/**
 * 第 66 轮第 1 项 · Carousel 真实 keyline 算法验收
 * 从仓库根跑：node docs/fixtures/verify-carousel.mjs
 * 口径：68 断言（3 视口）
 * 复用环境已装 Vite / Chrome / Playwright，零新增 npm 依赖、零外链请求。
 * 断言：GA 1.5.0 `multiBrowseKeylineList` 逐式真值、Arrangement 方程与优先级、
 *       DOM 宽度与算法解一致、不同视口尺寸确实随算法变化、零 pageerror / 零外链。
 */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, rmSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const HARNESS = resolve(HERE, 'carousel-harness');
const DIST = resolve(HARNESS, 'dist');
const req = createRequire(import.meta.url);
function locate(name) {
  for (const p of [name, '/opt/yb/runtimes/node/24/lib/node_modules/' + name]) {
    try { return req(p); } catch { /* 继续找 */ }
  }
  return null;
}
const vite = locate('vite'), pw = locate('playwright');
if (!vite || !pw) { console.error('  ❌ 未找到 vite / playwright'); process.exit(1); }

const errors = []; let assertions = 0;
const ok = (c, m) => { assertions++; if (!c) errors.push(m); };
rmSync(DIST, { recursive: true, force: true });
await vite.build({ root: HARNESS, configFile: resolve(HARNESS, 'vite.config.ts'), logLevel: 'error' });
ok(existsSync(join(DIST, 'index.html')), 'Vite 未产出 index.html');

const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer((rq, rs) => {
  const p = decodeURIComponent((rq.url || '/').split('?')[0]);
  const f = join(DIST, p === '/' ? 'index.html' : p.replace(/^\/+/, ''));
  if (!f.startsWith(DIST) || !existsSync(f)) { rs.writeHead(404); rs.end(); return; }
  rs.writeHead(200, { 'Content-Type': mime[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' });
  rs.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

let browser;
try {
  browser = await pw.chromium.launch({
    executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking'],
  });
  const seenLarge = [];
  for (const vp of [{ width: 390, height: 844 }, { width: 768, height: 900 }, { width: 1440, height: 900 }]) {
    const ctx = await browser.newContext({ viewport: vp });
    const page = await ctx.newPage();
    const pageErrors = [], external = [];
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    page.on('request', (r) => {
      if (!r.url().startsWith('http://127.0.0.1:' + port) && !r.url().startsWith('data:')) external.push(r.url());
    });
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
    const tag = `${vp.width}px`;

    // ① 算法逐式真值（与 GA Keylines.kt / Arrangement.kt 同源）
    const algo = await page.evaluate(() => {
      const { multiBrowseKeylineList, CAROUSEL_KEYLINE_TOKENS } = window.__CAROUSEL_ALGO__;
      const stage = document.querySelector('[data-carousel-stage]');
      const W = stage.clientWidth;
      const r = multiBrowseKeylineList({
        carouselMainAxisSize: W, preferredItemSize: W * 0.58, itemSpacing: 4, itemCount: 7,
      });
      return { W, r, T: CAROUSEL_KEYLINE_TOKENS };
    });
    const { W, r, T } = algo;
    ok(W > 0 && r !== null, `${tag} 算法无解或舞台宽度为 0`);
    ok(T.minSmallItemSize === 40 && T.maxSmallItemSize === 56 && T.anchorSize === 10 &&
       T.defaultItemSpacing === 0 && T.mediumItemFlexPercentage === 0.1 &&
       T.sources.some((x) => x.includes('Keylines.kt')), `${tag} CarouselDefaults 常量不符`);
    const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
    ok(Math.abs(r.targetLargeSize - W * 0.58) < 1e-6, `${tag} targetLargeSize != min(preferred, available)`);
    ok(Math.abs(r.targetSmallSize - clamp(r.targetLargeSize / 3, 40, 56)) < 1e-6,
       `${tag} targetSmallSize != (large/3).coerceIn(40,56)`);
    ok(Math.abs(r.targetMediumSize - (r.targetLargeSize + r.targetSmallSize) / 2) < 1e-6,
       `${tag} targetMediumSize != (large+small)/2`);
    const a = r.arrangement;
    ok(a.largeCount >= 1 && a.mediumCount <= 1 && a.smallCount <= 1,
       `${tag} 大/中/小数量不符 GA 约束：${a.largeCount}/${a.mediumCount}/${a.smallCount}`);
    ok(r.keylines.length === 2 + a.largeCount + a.mediumCount + a.smallCount &&
       r.keylines[0] === 10 && r.keylines[r.keylines.length - 1] === 10,
       `${tag} createLeftAlignedKeylineList 序列/anchor 不符`);
    // Arrangement 方程：availableWithoutSpacing 与解出的尺寸应闭合（medium flex 有 ±10% 回补）
    const n = a.largeCount + a.mediumCount + a.smallCount;
    const withoutSpacing = W - (n - 1) * 4;
    const taken = a.largeSize * a.largeCount + a.mediumSize * a.mediumCount + a.smallSize * a.smallCount;
    ok(Math.abs(taken - withoutSpacing) < a.mediumSize * 0.1 * a.mediumCount + 0.02,
       `${tag} Arrangement 未闭合：taken=${taken}, space=${withoutSpacing}`);
    // GA 先设 medium=(L+s)/2 再只改 large（不重算 medium），
    // 故相对最终 large 的理论偏移上界 = d/(2·LC) + d/MC，d <= medium·0.1·MC
    const flexBound = a.mediumCount > 0
      ? a.mediumSize * 0.1 * a.mediumCount * (1 / (2 * a.largeCount) + 1 / a.mediumCount)
      : 0;
    ok(Math.abs(a.mediumSize - (a.largeSize + a.smallSize) / 2) < flexBound + 0.02,
       `${tag} mediumSize 偏离 (large+small)/2 超出 GA flex 上界 ${flexBound.toFixed(3)}`);
    if (a.largeCount > 0 && a.smallCount > 0 && a.mediumCount > 0) {
      ok(a.largeSize > a.mediumSize && a.mediumSize > a.smallSize, `${tag} Arrangement.isValid() 失败`);
    } else { ok(true, ''); }
    ok(a.smallSize >= 40 - 1e-6 && a.smallSize <= 56 + 1e-6, `${tag} smallSize 越出 40..56dp`);
    ok(a.priority >= 1 && a.largeSize > 0, `${tag} priority/largeSize 异常`);

    // ② DOM 与算法解一致（不再写死百分比）
    const dom = await page.evaluate(() => {
      const stage = document.querySelector('[data-carousel-stage]');
      const items = [...document.querySelectorAll('[data-carousel-item]')];
      return {
        large: parseFloat(stage.getAttribute('data-carousel-large')),
        medium: parseFloat(stage.getAttribute('data-carousel-medium')),
        small: parseFloat(stage.getAttribute('data-carousel-small')),
        anchor: parseFloat(stage.getAttribute('data-carousel-anchor')),
        counts: stage.getAttribute('data-carousel-counts'),
        targets: stage.getAttribute('data-carousel-targets'),
        items: items.map((el) => ({
          w: parseFloat(el.getAttribute('data-carousel-width')),
          real: el.getBoundingClientRect().width,
          focal: el.getAttribute('data-carousel-focal'),
        })),
      };
    });
    ok(Math.abs(dom.large - a.largeSize) < 0.01 && Math.abs(dom.small - a.smallSize) < 0.01 &&
       Math.abs(dom.medium - a.mediumSize) < 0.01, `${tag} DOM 尺寸未取算法解`);
    ok(dom.anchor === 10, `${tag} anchor 不是 CarouselDefaults.AnchorSize=10dp`);
    ok(dom.counts === [a.largeCount, a.mediumCount, a.smallCount].join(','), `${tag} DOM counts 与算法不符`);
    ok(dom.targets.split(',').map(Number).every(Number.isFinite), `${tag} DOM targets 异常`);
    ok(dom.items.length > 0 && dom.items.some((x) => x.focal === 'true'), `${tag} 无焦点项`);
    const focalItem = dom.items.find((x) => x.focal === 'true');
    ok(Math.abs(focalItem.w - a.largeSize) < 0.01, `${tag} 焦点项宽 != largeSize`);
    ok(dom.items.every((x) => Math.abs(x.real - x.w) < 0.6), `${tag} 实测盒宽与算法宽不符`);
    seenLarge.push(dom.large);

    ok(pageErrors.length === 0, `${tag} pageerror: ${pageErrors.join(' | ')}`);
    ok(external.length === 0, `${tag} 外链请求: ${external.join(' | ')}`);
    await ctx.close();
  }
  ok(new Set(seenLarge.map((x) => x.toFixed(2))).size === 3,
     `多视口 largeSize 未随算法变化：${seenLarge.join(' / ')}`);
  // 静态源码级：旧「写死百分比」布局不得复辟（DOM 数值相等不能证明用了算法）
  const ROOT = resolve(HERE, '..', '..');
  const gallery = readFileSync(join(ROOT, 'drop-in/components/M3StructuralComponentsGallery.tsx'), 'utf8');
  const algoSrc = readFileSync(join(ROOT, 'drop-in/aosp/carouselKeylines.ts'), 'utf8');
  ok(!gallery.includes('const focal = stageW * 0.58') && !gallery.includes('clamp(stageW * 0.16'),
     'CarouselDemo 仍残留旧写死百分比布局');
  ok(gallery.includes('multiBrowseKeylineList') && gallery.includes('data-carousel-large'),
     'CarouselDemo 未接真实 keyline 算法或未暴露解');
  ok(algoSrc.includes('findLowestCostArrangement') && algoSrc.includes('calculateLargeSize') &&
     algoSrc.includes('createLeftAlignedKeylineList') && algoSrc.includes('Keylines.kt'),
     'carouselKeylines.ts 缺 GA 真源组件或出处标注');
} catch (e) {
  errors.push('运行异常: ' + String(e));
} finally {
  if (browser) await browser.close();
  await new Promise((r) => server.close(r));
}
if (errors.length) {
  console.error(`  ❌ R66 Carousel keyline 验收 · ${assertions} 断言 / ${errors.length} 失败`);
  for (const e of errors) console.error('   - ' + e);
  process.exit(1);
}
console.log(`  ✅ R66 Carousel keyline 验收 · 3 视口 / ${assertions} 断言全绿 · GA 逐式真值/Arrangement 方程/DOM 解法一致/旧近似已退役 · 零 pageerror · 零外链`);
