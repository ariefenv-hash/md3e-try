/**
 * 第 62 轮第 3 项 Nested Menu / Segmented List Item 浏览器验收
 * 从仓库根跑：node docs/fixtures/verify-menu.mjs
 * 复用环境已装 Vite / Chrome / Playwright，零新增 npm 依赖、零外链请求。
 * 断言：GA tokens/shape/roles 逐值、首中尾圆角函数、几何与角色色、
 *       FastSpatial 形态 morph 中途反向、选中与配色切换、零 pageerror/零外链。
 * 口径：51 断言（2 视口）
 */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, rmSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const HARNESS = resolve(HERE, 'menu-harness');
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

const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = createServer((rq, rs) => {
  const p = decodeURIComponent((rq.url || '/').split('?')[0]);
  const f = join(DIST, p === '/' ? 'index.html' : p.replace(/^\/+/, ''));
  if (!f.startsWith(DIST) || !existsSync(f)) { rs.writeHead(404); rs.end(); return; }
  rs.writeHead(200, { 'Content-Type': mime[f.slice(f.lastIndexOf('.'))] || 'application/octet-stream' });
  rs.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const rgb = (hex) => { const n = parseInt(hex.replace('#', ''), 16); return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`; };

let browser;
try {
  browser = await pw.chromium.launch({
    executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking'],
  });
  for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const ctx = await browser.newContext({ viewport: vp });
    const page = await ctx.newPage();
    const pageErrors = [], external = [];
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    page.on('request', (r) => {
      if (!r.url().startsWith('http://127.0.0.1:' + port) && !r.url().startsWith('data:')) external.push(r.url());
    });
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
    const tag = `${vp.width}px`;

    const meta = await page.evaluate(() => ({
      t: window.__MENU_TOKENS__, s: window.__MENU_SHAPES__, r: window.__MENU_ROLES__,
      sp: window.__MENU_SPRING__, th: window.__MENU_THEME__,
      corners: {
        g0: window.__MENU_CORNERS__.group(0, 3), g1: window.__MENU_CORNERS__.group(1, 3),
        g2: window.__MENU_CORNERS__.group(2, 3), gSingle: window.__MENU_CORNERS__.group(0, 1),
        i0: window.__MENU_CORNERS__.item(0, 3, false), i1: window.__MENU_CORNERS__.item(1, 3, false),
        i2: window.__MENU_CORNERS__.item(2, 3, false), iSel: window.__MENU_CORNERS__.item(1, 3, true),
      },
    }));
    const t = meta.t, S = meta.s;
    // ① SegmentedMenuTokens 逐值
    ok(t.activeContainerShape === 24 && t.containerShape === 16 && t.groupPadding === 4 &&
       t.groupShape === 8 && t.inactiveContainerShape === 8 && t.segmentedGap === 2 &&
       t.groupSpacing === 2, `${tag} 容器/分组 tokens 不符`);
    ok(t.item === 44 && t.itemBetweenSpace === 12 && t.itemLeadingSpace === 16 &&
       t.itemTrailingSpace === 16 && t.itemLeadingIconSize === 20 && t.itemTrailingIconSize === 20 &&
       t.itemShape === 4 && t.itemSelectedShape === 12, `${tag} 列表项 tokens 不符`);
    ok(t.horizontalSegmentedGap === 2 && t.horizontalIconOnlySegmentedGap === 4 &&
       t.horizontalItemBetweenSpace === 12 && t.horizontalContainerTopSpace === 8 &&
       t.horizontalIconOnlyItemLeadingSpace === 16 && t.horizontalItemTopSpace === 6,
       `${tag} 横向 tokens 不符`);
    ok(t.dividerPaddingHorizontal === 12 && t.dividerPaddingVertical === 2 &&
       t.groupLabelPaddingStart === 12 && t.groupLabelPaddingEnd === 4 &&
       t.menuItemHorizontalPadding === 12 && t.selectableItemVerticalPadding === 12 &&
       t.tonalElevation === 0, `${tag} MenuDefaults 常量不符`);
    ok(t.groupContainerColor === 'SurfaceContainerLow' && t.itemLabelTextFont === 'BodyLarge' &&
       t.itemSupportingTextFont === 'BodyMedium' && t.itemTrailingSupportingTextFont === 'LabelSmall' &&
       t.itemFocusIndicatorColor === 'Secondary', `${tag} 角色/字型 token 名不符`);
    ok(S.extraSmall === 4 && S.small === 8 && S.medium === 12 && S.large === 16 &&
       S.largeIncreased === 20 && S.extraLarge === 28 && S.none === 0, `${tag} ShapeTokens 数值不符`);
    ok(meta.sp.stiffness === 800 && meta.sp.dampingRatio === 0.6, `${tag} FastSpatial 不符`);
    // ② Standard / Vibrant 角色口径不混称
    ok(meta.r.standard.containerColor === 'SurfaceContainerLow' &&
       meta.r.standard.itemSelectedContainerColor === 'TertiaryContainer' &&
       meta.r.standard.itemLabelTextColor === 'OnSurface' &&
       meta.r.vibrant.containerColor === 'TertiaryContainer' &&
       meta.r.vibrant.itemLabelTextColor === 'OnTertiaryContainer' &&
       meta.r.standard.source.includes('StandardMenuTokens') && meta.r.vibrant.source.includes('VibrantMenuTokens'),
       `${tag} Standard/Vibrant 角色口径混写`);
    // ③ 首/中/尾圆角函数（MenuDefaults 逐角）
    const c = meta.corners;
    ok(c.g0.join() === '16,16,8,8' && c.g1.join() === '8,8,8,8' && c.g2.join() === '8,8,16,16' &&
       c.gSingle.join() === '16,16,16,16', `${tag} groupShape 首中尾不符：${JSON.stringify(c)}`);
    ok(c.i0.join() === '12,12,4,4' && c.i1.join() === '4,4,4,4' && c.i2.join() === '4,4,12,12' &&
       c.iSel.join() === '12,12,12,12', `${tag} itemShape 首中尾/选中不符`);

    // ④ DOM 几何与角色色
    const root = page.locator('[data-m3menu]');
    const groups = page.locator('[data-m3menu-group]');
    const items = page.locator('[data-m3menu-item]');
    ok(await root.getAttribute('role') === 'menu' && await root.getAttribute('data-m3menu-variant') === 'standard',
       `${tag} role/配色初值不符`);
    ok(await groups.count() === 3 && await items.count() === 6, `${tag} 分组/项数不符`);
    const geom = await page.evaluate(() => {
      const r = document.querySelector('[data-m3menu]');
      const g = document.querySelector('[data-m3menu-group]');
      const it = document.querySelector('[data-m3menu-item]');
      const cs = getComputedStyle(r), cg = getComputedStyle(g), ci = getComputedStyle(it);
      return { rw: r.getBoundingClientRect().width, rr: cs.borderTopLeftRadius,
               rp: cs.paddingLeft, rg: cs.rowGap, gr: cg.borderTopLeftRadius,
               gpt: cg.paddingTop, gpb: cg.paddingBottom,
               ih: it.getBoundingClientRect().height, ir: ci.borderTopLeftRadius,
               ip: ci.paddingLeft, ig: ci.columnGap,
               icon: parseFloat(getComputedStyle(it.querySelector('span')).width),
               bg: cs.backgroundColor,
               selBg: getComputedStyle(document.querySelector('[data-m3menu-selected="true"]')).backgroundColor,
               selR: getComputedStyle(document.querySelector('[data-m3menu-selected="true"]')).borderTopLeftRadius };
    });
    ok(Math.abs(geom.rw - 280) < 0.6 && parseFloat(geom.rr) === 16 && parseFloat(geom.rp) === 4 &&
       parseFloat(geom.rg) === 2, `${tag} 容器几何不符：${JSON.stringify(geom)}`);
    ok(parseFloat(geom.gr) === 16 && parseFloat(geom.gpt) === 8 && parseFloat(geom.gpb) === 8,
       `${tag} 首组圆角/上下空间不符`);
    ok(geom.ih >= 44 - 0.6 && parseFloat(geom.ir) === 12 && parseFloat(geom.ip) === 16 &&
       parseFloat(geom.ig) === 12 && geom.icon === 20, `${tag} 列表项几何不符`);
    ok(geom.bg === rgb(meta.th.surfaceContainerLow), `${tag} standard 容器色未取 SurfaceContainerLow`);
    ok(geom.selBg === rgb(meta.th.tertiaryContainer) && parseFloat(geom.selR) === 12,
       `${tag} 选中态容器色/圆角不符`);

    // ⑤ morph：hover 触发 FastSpatial，中途离开反向，收敛
    await groups.nth(0).hover();
    await page.waitForTimeout(90);
    const m1 = parseFloat(await groups.nth(0).getAttribute('data-m3menu-morph'));
    ok(m1 > 0.05, `${tag} morph 弹簧未启动 (${m1})`);
    await page.mouse.move(5, 5);
    await page.waitForTimeout(90);
    const m2 = parseFloat(await groups.nth(0).getAttribute('data-m3menu-morph'));
    ok(m2 < m1 - 0.02, `${tag} morph 中途反向未从当前值改道 (${m1}→${m2})`);
    await page.waitForTimeout(800);
    const m3 = parseFloat(await groups.nth(0).getAttribute('data-m3menu-morph'));
    ok(Math.abs(m3) < 0.03, `${tag} morph 未收敛 (${m3})`);

    // ⑥ 选择语义与 Vibrant 配色切换
    await items.nth(2).click();
    ok((await page.locator('[data-testid="menu-selected"]').textContent()).includes('star'),
       `${tag} 选择回执未更新`);
    await page.locator('[data-testid="menu-variant-toggle"]').click();
    ok(await root.getAttribute('data-m3menu-variant') === 'vibrant', `${tag} 配色切换未生效`);
    const vb = await root.evaluate((el) => getComputedStyle(el).backgroundColor);
    ok(vb === rgb(meta.th.tertiaryContainer), `${tag} vibrant 容器色未取 TertiaryContainer：${vb}`);

    ok(pageErrors.length === 0, `${tag} pageerror: ${pageErrors.join(' | ')}`);
    ok(external.length === 0, `${tag} 外链请求: ${external.join(' | ')}`);
    await ctx.close();
  }
} catch (e) {
  errors.push('运行异常: ' + String(e));
} finally {
  if (browser) await browser.close();
  await new Promise((r) => server.close(r));
}
if (errors.length) {
  console.error(`  ❌ R62 第3项 Nested Menu 验收 · ${assertions} 断言 / ${errors.length} 失败`);
  for (const e of errors) console.error('   - ' + e);
  process.exit(1);
}
console.log(`  ✅ R62 第3项 Nested Menu 验收 · 2 视口 / ${assertions} 断言全绿 · GA tokens/形状/Standard-Vibrant 角色逐值、首中尾圆角、morph 可中断、选择语义 · 零 pageerror · 零外链`);
