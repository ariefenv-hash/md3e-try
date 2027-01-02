/**
 * 第 62 轮 FAB Menu 浏览器验收 · 从仓库根跑：node docs/fixtures/verify-fabmenu.mjs
 * 复用环境已装 Vite / Chrome / Playwright，零新增 npm 依赖、零外链请求。
 * 断言：GA tokens/springs 逐值、ToggleFAB 圆角/图标/颜色 lerp、stagger 自底向上、
 *       宽度与 alpha 弹簧、interrupt 中途反向、Escape、Tab 焦点接管、选择语义。
 * 口径：65 断言（2 视口；第 66 轮第 2 项由 55 扩增）
 */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, rmSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const HARNESS = resolve(HERE, 'fabmenu-harness');
const DIST = resolve(HARNESS, 'dist');
const req = createRequire(import.meta.url);
function locate(name) {
  for (const p of [name, '/opt/yb/runtimes/node/24/lib/node_modules/' + name]) {
    try { return req(p); } catch { /* 继续找 */ }
  }
  return null;
}
const vite = locate('vite');
const pw = locate('playwright');
if (!vite || !pw) { console.error('  ❌ 未找到 vite / playwright'); process.exit(1); }

const errors = [];
let assertions = 0;
const ok = (cond, msg) => { assertions++; if (!cond) errors.push(msg); };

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

const px = (s) => parseFloat(s) || 0;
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

    // ① GA 真源逐值：tokens + springs
    const meta = await page.evaluate(() => ({ t: window.__FAB_TOKENS__, s: window.__FAB_SPRINGS__, th: window.__FAB_THEME__ }));
    const t = meta.t;
    ok(t.closeButtonSize === 56 && t.closeButtonCorner === 28 && t.closeButtonIconSize === 20 && t.closeButtonBetweenSpace === 8,
       `${tag} CloseButton tokens 不符`);
    ok(t.listItemHeight === 56 && t.listItemMinWidth === 56 && t.listItemCorner === 28 &&
       t.listItemBetweenSpace === 4 && t.listItemIconSize === 24 && t.listItemIconLabelSpace === 8 &&
       t.listItemLeadingSpace === 24 && t.listItemTrailingSpace === 24, `${tag} ListItem tokens 不符`);
    ok(t.initialFabSize === 56 && t.initialFabCorner === 16 && t.initialIconSize === 24 &&
       t.finalFabSize === 56 && t.finalFabCorner === 28 && t.finalIconSize === 20 &&
       t.paddingHorizontal === 16 && t.paddingBottom === 8 && t.buttonPaddingBottom === 16,
       `${tag} FAB/布局 tokens 不符`);
    ok(meta.s.fastSpatial.stiffness === 800 && meta.s.fastSpatial.dampingRatio === 0.6 &&
       meta.s.fastEffects.stiffness === 3800 && meta.s.fastEffects.dampingRatio === 1.0 &&
       meta.s.slowEffects.stiffness === 800 && meta.s.slowEffects.dampingRatio === 1.0,
       `${tag} MotionScheme 弹簧不符`);

    const toggle = page.locator('[data-m3fabmenu-toggle]');
    const column = page.locator('[data-m3fabmenu-column]');
    const items = page.locator('[data-m3fabmenu-item]');
    ok(await items.count() === 4, `${tag} 菜单项不是 4`);
    ok(await toggle.getAttribute('aria-expanded') === 'false', `${tag} 初始未收起`);
    ok(await toggle.getAttribute('aria-haspopup') === 'menu', `${tag} 缺 aria-haspopup`);
    ok(await column.getAttribute('role') === 'menu' && await column.getAttribute('aria-hidden') === 'true',
       `${tag} 收起态 menu 语义不符`);

    // ② 初始 ToggleFAB：56 / 16dp / icon 24 / primaryContainer 端点色
    const init = await toggle.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { w: parseFloat(cs.width), h: parseFloat(cs.height), r: parseFloat(cs.borderTopLeftRadius),
               bg: cs.backgroundColor, icon: parseFloat(getComputedStyle(el.querySelector('span')).width) };
    });
    const rgb = (hex) => {
      const n = parseInt(hex.replace('#', ''), 16);
      return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
    };
    ok(init.w === 56 && init.h === 56 && init.r === 16 && init.icon === 24,
       `${tag} 初始 FAB 几何不符：${JSON.stringify(init)}`);
    ok(init.bg === rgb(meta.th.primaryContainer), `${tag} 初始容器色未取 primaryContainer：${init.bg}`);

    // ③ 展开：stagger 自底向上（150ms 时底部项 alpha 明显高于顶部项）
    await toggle.click();
    await page.waitForTimeout(150);
    const early = await items.evaluateAll((els) => els.map((e) => parseFloat(e.dataset.alpha)));
    ok(early[3] > early[0], `${tag} stagger 未按自底向上次序：${early.join()}`);
    ok(await toggle.getAttribute('aria-expanded') === 'true', `${tag} 展开态 aria-expanded 不符`);
    ok(await column.getAttribute('aria-hidden') === 'false', `${tag} 展开态 menu 仍 aria-hidden`);

    // ④ 收敛后：圆角 28 / icon 20 / primary 端点色 / 每项宽度与 alpha
    await page.waitForTimeout(900);
    const settled = await toggle.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { r: parseFloat(cs.borderTopLeftRadius), bg: cs.backgroundColor,
               icon: parseFloat(getComputedStyle(el.querySelector('span')).width) };
    });
    ok(Math.abs(settled.r - 28) < 0.6 && Math.abs(settled.icon - 20) < 0.6,
       `${tag} ToggleFAB 未收敛到 28dp/20dp：${JSON.stringify(settled)}`);
    ok(settled.bg === rgb(meta.th.primary), `${tag} 展开容器色未到 primary：${settled.bg}`);
    const geom = await items.evaluateAll((els) => els.map((e) => ({
      a: parseFloat(e.dataset.alpha), w: parseFloat(getComputedStyle(e).width),
      h: parseFloat(getComputedStyle(e).height), r: parseFloat(getComputedStyle(e).borderTopLeftRadius),
      bg: getComputedStyle(e).backgroundColor, role: e.getAttribute('role'),
    })));
    ok(geom.every((g) => g.a > 0.99 && Math.abs(g.w - 100) < 1 && g.h === 56 && g.r === 28 &&
                  g.bg === rgb(meta.th.primaryContainer) && g.role === 'menuitem'),
       `${tag} 菜单项收敛几何/角色色不符：${JSON.stringify(geom)}`);

    // ⑤ Tab 从 FAB 接管到首项（源码 onKeyEvent → focusRequester）
    await toggle.focus();
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => document.activeElement?.getAttribute('data-m3fabmenu-item'));
    ok(focused === 'copy', `${tag} Tab 焦点未接管到首项：${focused}`);

    // ⑥ Escape 收起并把焦点还给 FAB
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    ok(await toggle.getAttribute('aria-expanded') === 'false', `${tag} Escape 未收起`);
    const closedAlpha = await items.evaluateAll((els) => els.map((e) => parseFloat(e.dataset.alpha)));
    ok(closedAlpha.every((a) => a < 0.01), `${tag} 收起后 alpha 未归零：${closedAlpha.join()}`);
    ok(await page.evaluate(() => !!document.activeElement?.hasAttribute('data-m3fabmenu-toggle')),
       `${tag} Escape 后焦点未还给 FAB`);

    // ⑦ interrupt：展开中途反向
    await toggle.click();
    await page.waitForTimeout(120);
    await toggle.click();
    await page.waitForTimeout(900);
    ok(await toggle.getAttribute('aria-expanded') === 'false', `${tag} 中途反向后状态异常`);
    const interrupted = await items.evaluateAll((els) => els.map((e) => parseFloat(e.dataset.alpha)));
    ok(interrupted.every((a) => a < 0.01), `${tag} 中途反向未收敛：${interrupted.join()}`);
    ok(await toggle.evaluate((el) => Math.abs(parseFloat(getComputedStyle(el).borderTopLeftRadius) - 16) < 0.6),
       `${tag} 中途反向后 FAB 圆角未回到 16dp`);

    // ⑧ 选择语义：点第 3 项后菜单收起、回执文本更新
    await toggle.click();
    await page.waitForTimeout(900);
    await items.nth(2).click();
    await page.waitForTimeout(700);
    ok(await toggle.getAttribute('aria-expanded') === 'false', `${tag} 选择后未收起`);
    const txt = await page.locator('p').last().innerText();
    ok(txt.includes('最近选择：share'), `${tag} 选择回执未更新：${txt.slice(-40)}`);

    // 第 66 轮第 2 项：Oklab lerp（关闭留口清单 §2.1）
    const oklab = await page.evaluate(() => {
      const { lerpHexOklab, oklabToSrgbHex, srgbHexToOklab, OKLAB_SOURCES } = window.__OKLAB__;
      const th = window.__FAB_THEME__;
      const A = th.primaryContainer, B = th.primary;
      const la = srgbHexToOklab(A), lb = srgbHexToOklab(B);
      const mid = lerpHexOklab(A, B, 0.5);
      const lm = srgbHexToOklab(mid);
      // sRGB 通道线性插值（旧实现）作为对照
      const n = (h) => parseInt(h.replace('#', '').slice(0, 6), 16);
      const x = n(A), y = n(B);
      const ch = (u, v) => Math.round((u + (v - u) * 0.5));
      const srgbMid = '#' + [ch((x >> 16) & 255, (y >> 16) & 255),
        ch((x >> 8) & 255, (y >> 8) & 255), ch(x & 255, y & 255)]
        .map((v) => v.toString(16).padStart(2, '0')).join('');
      return {
        A, B, la, lb, mid, lm, srgbMid,
        start: lerpHexOklab(A, B, 0), stop: lerpHexOklab(A, B, 1),
        roundTrip: oklabToSrgbHex(srgbHexToOklab(A)),
        sources: OKLAB_SOURCES,
      };
    });
    ok(oklab.start.toLowerCase() === oklab.A.toLowerCase() &&
       oklab.stop.toLowerCase() === oklab.B.toLowerCase(),
       `${tag} Oklab lerp 两端角色值不精确：${oklab.start}/${oklab.stop}`);
    ok(oklab.roundTrip.toLowerCase() === oklab.A.toLowerCase(),
       `${tag} sRGB↔Oklab 往返不一致：${oklab.roundTrip}`);
    ok(Math.abs(oklab.lm.L - (oklab.la.L + oklab.lb.L) / 2) < 0.004 &&
       Math.abs(oklab.lm.a - (oklab.la.a + oklab.lb.a) / 2) < 0.004 &&
       Math.abs(oklab.lm.b - (oklab.la.b + oklab.lb.b) / 2) < 0.004,
       `${tag} 中点不在 Oklab 线性路径上`);
    ok(oklab.mid.toLowerCase() !== oklab.srgbMid.toLowerCase(),
       `${tag} Oklab 中点与 sRGB 通道插值完全相同，疑似未升级`);
    ok(oklab.sources.some((x) => x.includes('FloatingActionButtonMenu.kt')) &&
       oklab.sources.some((x) => x.includes('ColorSpaces.Oklab')),
       `${tag} Oklab 出处标注缺失`);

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
  console.error(`  ❌ R62 FAB Menu 验收 · ${assertions} 断言 / ${errors.length} 失败`);
  for (const e of errors) console.error('   - ' + e);
  process.exit(1);
}
console.log(`  ✅ R62 FAB Menu 验收 · 2 视口 / ${assertions} 断言全绿 · GA tokens/springs 逐值、ToggleFAB lerp、stagger 自底向上、interrupt 反向、Escape/Tab/选择/Oklab lerp · 零 pageerror · 零外链`);
