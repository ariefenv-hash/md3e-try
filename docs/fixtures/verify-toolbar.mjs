/**
 * M3E 工具栏组件浏览器验收 · 第 55 轮（第 62 轮扩增 R62 第 2 项守卫断言）
 *
 * 从仓库根跑：node docs/fixtures/verify-toolbar.mjs
 * 复用环境已装的 Vite / Chrome / Playwright，零新增 npm 依赖、零外链请求。
 * 流程：Vite 构建 harness → 本地 http 服务 → Playwright 几何/状态/打断断言。
 * 失败退出码 1。
 * 口径：95 断言（2 视口；第 62 轮第 2 项由 63 扩增）
 */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, rmSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const HARNESS = resolve(HERE, 'toolbar-harness');
const DIST = resolve(HARNESS, 'dist');
const req = createRequire(import.meta.url);
function locate(name) {
  for (const p of [name, '/opt/yb/runtimes/node/24/lib/node_modules/' + name,
                   '/usr/local/lib/node_modules/' + name]) {
    try { return req(p); } catch { /* 继续找 */ }
  }
  return null;
}
const vite = locate('vite');
const pw = locate('playwright');
if (!vite || !pw) {
  console.error('  ❌ 未找到 vite / playwright（本脚本复用环境已装版本，不新增依赖）');
  process.exit(1);
}

const errors = [];
const facts = { assertions: 0 };
const ok = (cond, msg) => { facts.assertions++; if (!cond) errors.push(msg); };

// ① 构建（Vite 会把 harness 与 drop-in 组件打成一个本地 bundle）
rmSync(DIST, { recursive: true, force: true });
await vite.build({ root: HARNESS, configFile: resolve(HARNESS, 'vite.config.ts'), logLevel: 'error' });
ok(existsSync(join(DIST, 'index.html')), 'Vite 未产出 index.html');

// ② 本地静态服务（仅 127.0.0.1，零外网请求）
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = createServer((rq, rs) => {
  const p = decodeURIComponent((rq.url || '/').split('?')[0]);
  const f = join(DIST, p === '/' ? 'index.html' : p.replace(/^\/+/, ''));
  if (!f.startsWith(DIST) || !existsSync(f)) { rs.writeHead(404); rs.end(); return; }
  const ext = f.slice(f.lastIndexOf('.'));
  rs.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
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
  for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    const ctx = await browser.newContext({ viewport: vp });
    const page = await ctx.newPage();
    const pageErrors = [], external = [];
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    page.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1:' + port) && !r.url().startsWith('data:')) external.push(r.url()); });
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
    const tag = `${vp.width}px`;

    // 真值表（组件与静态自检共用）
    const t = await page.evaluate(() => window.__TOOLBAR_TOKENS__);
    ok(t && t.floatingHorizontalHeight === 64, `${tag} MDC floatingHeight != 64`);
    ok(t.floatingPadding === 8 && t.betweenSpace === 4, `${tag} padding/gap 真值错`);
    ok(t.screenOffset === 16 && t.verticalExternalSpace === 24, `${tag} ScreenOffset 真值错`);
    ok(t.fabSize === 56 && t.fabIconSize === 24 && t.fabBetweenSpace === 8, `${tag} FAB 真值错`);
    ok(t.scrollDistanceThreshold === 40 && t.touchTarget === 48, `${tag} 阈值/触控目标真值错`);
    ok(t.fastSpatial.stiffness === 800 && t.fastSpatial.dampingRatio === 0.6, `${tag} FastSpatial 真值错`);
    ok(t.statePressed === 0.1, `${tag} pressed 状态层 != 0.1`);
    // 第 56 轮镜像 sources.jar 补证：系统 inset 默认值（左/右/底 true，顶 false）
    const ins = await page.evaluate(() => window.__TOOLBAR_INSETS__);
    ok(ins.left && ins.right && ins.bottom && ins.top === false,
       `${tag} inset 默认值不符官方 FloatingToolbarLayout.java`);
    ok(ins.insetTypes.join(',') === 'systemBars,displayCutout,ime',
       `${tag} inset 类型不符官方源码`);
    ok(ins.source.includes('sources.jar'), `${tag} inset 缺镜像真源标注`);

    // 几何：胶囊 64dp 高 + Corner.Full；FAB 56dp + 16dp 圆角（CornerLarge）
    const geo = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="scene-restore"] .m3ft-root');
      const fab = document.querySelector('[data-testid="scene-restore"] .m3ft-fab');
      const act = document.querySelector('[data-testid="scene-restore"] .m3ft-action');
      const r = root.getBoundingClientRect(), f = fab.getBoundingClientRect(), a = act.getBoundingClientRect();
      const cs = getComputedStyle(root), cf = getComputedStyle(fab);
      return { rh: r.height, rb: cs.borderTopLeftRadius, rp: cs.paddingLeft, rg: cs.gap,
               fw: f.width, fh: f.height, fb: cf.borderTopLeftRadius,
               aw: a.width, ah: a.height,
               container: cs.backgroundColor, fabBg: cf.backgroundColor,
               theme: window.__TOOLBAR_THEME__ };
    });
    ok(Math.abs(geo.rh - 64) < 0.6, `${tag} 悬浮容器高 ${geo.rh} != 64dp`);
    ok(parseFloat(geo.rb) >= 32, `${tag} 胶囊不是 Corner.Full (${geo.rb})`);
    ok(parseFloat(geo.rp) === 8 && parseFloat(geo.rg) === 4, `${tag} padding/gap 未落地`);
    ok(Math.abs(geo.fw - 56) < 0.6 && Math.abs(geo.fh - 56) < 0.6, `${tag} FAB 不是 56dp`);
    ok(Math.abs(parseFloat(geo.fb) - 16) < 0.6, `${tag} FAB 不是 CornerLarge 16dp (${geo.fb})`);
    ok(Math.abs(geo.aw - 48) < 0.6 && Math.abs(geo.ah - 48) < 0.6, `${tag} 触控目标 != 48dp`);
    // 颜色角色：vibrant 容器 = primaryContainer，FAB = tertiaryContainer
    const hex = (rgb) => {
      const m = rgb.match(/\d+/g); if (!m) return rgb;
      return '#' + m.slice(0, 3).map((x) => Number(x).toString(16).padStart(2, '0')).join('');
    };
    ok(hex(geo.container).toLowerCase() === geo.theme.primaryContainer.toLowerCase(),
       `${tag} vibrant 容器未取 primaryContainer (${hex(geo.container)} vs ${geo.theme.primaryContainer})`);
    ok(hex(geo.fabBg).toLowerCase() === geo.theme.tertiaryContainer.toLowerCase(),
       `${tag} vibrant FAB 未取 tertiaryContainer`);

    // 状态：选中态色、溢出菜单、配置切换
    const pressed = await page.locator('[data-testid="scene-restore"] .m3ft-action[aria-pressed="true"]').count();
    ok(pressed >= 1, `${tag} 无选中态动作`);
    await page.locator('[data-testid="variant-toggle"]').click();
    const docked = await page.locator('[data-testid="docked-demo"] .m3ft-docked').evaluate(
      (el) => ({ h: el.getBoundingClientRect().height, r: getComputedStyle(el).borderTopLeftRadius,
                 p: getComputedStyle(el).paddingLeft }));
    ok(Math.abs(docked.h - 64) < 0.6 && parseFloat(docked.r) === 0 && parseFloat(docked.p) === 16,
       `${tag} docked 64dp / Corner.None / 16dp 未落地`);
    await page.locator('[data-testid="orientation-toggle"]').click();
    const orient = await page.locator('[data-testid="toolbar-config"] .m3ft-root').getAttribute('data-orientation');
    ok(orient === 'vertical', `${tag} 横竖切换未生效`);
    const vw = await page.locator('[data-testid="toolbar-config"] .m3ft-root').evaluate(
      (el) => el.getBoundingClientRect().width);
    ok(Math.abs(vw - 64) < 0.6, `${tag} 竖向容器宽 != 64dp`);
    await page.locator('[data-testid="elevation-toggle"]').click();
    ok((await page.locator('[data-testid="toolbar-config"] .m3ft-root').getAttribute('data-elevation-source')) === 'compose',
       `${tag} 高程口径切换未生效`);
    // 溢出：4 个可见 + 1 个溢出按钮，点开菜单后 3 个 menuitem
    const overflowBtn = page.locator('[data-testid="toolbar-config"] .m3ft-action[aria-label="更多操作"]');
    ok(await overflowBtn.count() === 1, `${tag} 缺溢出按钮`);
    await overflowBtn.click();
    ok(await page.locator('[data-testid="toolbar-config"] [role="menuitem"]').count() === 3,
       `${tag} 溢出项数不对`);

    // interrupt：连点 2 次 / 中途反向，弹簧从当前值改道（不重启 rAF）
    const cfgRoot = page.locator('[data-testid="toolbar-config"] .m3ft-collapse');
    const c0 = await cfgRoot.evaluate((el) => getComputedStyle(el).getPropertyValue('--m3ft-collapse'));
    await page.locator('[data-testid="expanded-toggle"]').click();
    await page.waitForTimeout(60);
    const c1 = await cfgRoot.evaluate((el) => getComputedStyle(el).getPropertyValue('--m3ft-collapse'));
    await page.locator('[data-testid="expanded-toggle"]').click();
    await page.waitForTimeout(60);
    const c2 = await cfgRoot.evaluate((el) => getComputedStyle(el).getPropertyValue('--m3ft-collapse'));
    ok(parseFloat(c1) > parseFloat(c0) + 0.05, `${tag} 折叠弹簧未启动 (${c0}→${c1})`);
    ok(parseFloat(c2) < parseFloat(c1) - 0.02, `${tag} 中途反向未从当前值改道 (${c1}→${c2})`);
    await page.waitForTimeout(700);
    const c3 = await cfgRoot.evaluate((el) => getComputedStyle(el).getPropertyValue('--m3ft-collapse'));
    ok(Math.abs(parseFloat(c3)) < 0.03, `${tag} 弹簧未收敛 (${c3})`);

    // 滚动折叠：累计 40dp 触发
    await page.locator('[data-testid="scroll-host"]').evaluate((el) => { el.scrollTop = 120; });
    await page.waitForTimeout(80);
    ok((await page.locator('[data-testid="expanded-toggle"]').textContent()).includes('false'),
       `${tag} 下滚未触发收起`);

    // 第 62 轮 R62 第 2 项：DockedToolbar GA tokens / inset 语义分离 / 规范层布局守卫
    const r62 = await page.evaluate(() => ({
      t: window.__TOOLBAR_TOKENS__,
      di: window.__DOCKED_INSETS__,
      mi: window.__TOOLBAR_INSETS__,
      g: window.__TOOLBAR_GUARD__,
      css: window.__TOOLBAR_CSS__,
      fn: [
        window.__SHOULD_SHOW_TOOLBAR__('primary', true),
        window.__SHOULD_SHOW_TOOLBAR__('primary', false),
        window.__SHOULD_SHOW_TOOLBAR__('secondary', true),
        window.__SHOULD_SHOW_TOOLBAR__('secondary', false),
      ],
    }));
    ok(r62.t.dockedContainerHeight === 64 && r62.t.dockedMinSpacing === 4 &&
       r62.t.dockedMaxSpacing === 32 && r62.t.dockedLeadingSpace === 16 &&
       r62.t.dockedTrailingSpace === 16 && r62.t.dockedContainerShape === 0,
       `${tag} DockedToolbarTokens (1.5.0 GA) 逐值不符`);
    ok(r62.t.dockedHeight === 64 && r62.t.dockedPadding === 16,
       `${tag} MDC docked 高/内边距与 GA 值口径混写`);
    ok(r62.di.kind === 'padding' && r62.di.top === 'gravity-auto' &&
       r62.di.bottom === 'gravity-auto' && r62.di.insetTypes.join(',') === 'systemBars,displayCutout,ime',
       `${tag} Docked inset 未按 DockedToolbarLayout.java 记 padding 型`);
    ok(r62.di.autoGravityContainers.join(',') === 'CoordinatorLayout,FrameLayout' &&
       r62.di.source.includes('DockedToolbarLayout.java'), `${tag} Docked inset 缺 gravity 自动口径`);
    ok(r62.mi.source.includes('sources.jar') && r62.mi.left && r62.mi.right && r62.mi.bottom && r62.mi.top === false,
       `${tag} Floating 仍是 margin 型默认（左/右/底 true、顶 false）`);
    ok(r62.css.includes('.m3ft-root[data-insets="true"]') && r62.css.includes('margin-left:var(--m3ft-inset-l)') &&
       r62.css.includes('.m3ft-docked[data-insets="true"]') && r62.css.includes('padding-bottom:var(--m3ft-inset-b'),
       `${tag} CSS 未把 margin 型与 padding 型 inset 分离`);
    ok(r62.css.includes('--m3ft-docked-min-spacing:4px') && r62.css.includes('--m3ft-docked-max-spacing:32px'),
       `${tag} CSS 未登记 4/32dp 间距边界`);
    ok(r62.g.rule.includes('不得同时显示') && r62.g.level === 'spec-guideline' &&
       r62.g.primaryPage === 'navigation bar' && r62.g.secondaryPage === 'toolbar',
       `${tag} 布局守卫未标注规范层口径`);
    ok(r62.fn.join(',') === 'false,false,false,true',
       `${tag} shouldShowToolbar 互斥语义不符：${r62.fn.join(',')}`);

    const guardNav = page.locator('[data-testid="guard-nav"]');
    const guardDocked = page.locator('[data-testid="layout-guard"] .m3ft-docked');
    ok(await guardNav.count() === 1 && await guardDocked.count() === 0,
       `${tag} 主页面守卫失败：nav/toolbar 同时出现或均缺失`);
    ok((await page.locator('[data-testid="guard-state"]').textContent()).includes('nav=true · toolbar=false'),
       `${tag} 主页面守卫状态文案不符`);
    await page.locator('[data-testid="guard-page-toggle"]').click();
    ok(await guardNav.count() === 0 && await guardDocked.count() === 1,
       `${tag} 次级页面守卫失败：toolbar/nav 未互斥`);
    ok((await page.locator('[data-testid="guard-state"]').textContent()).includes('nav=false · toolbar=true'),
       `${tag} 次级页面守卫状态文案不符`);
    // padding 型落地：注入 7px inset，只应进 padding-bottom，不得变成 margin
    const insetGeom = await guardDocked.evaluate((el) => {
      el.setAttribute('data-insets', 'true');
      el.setAttribute('data-inset-edge', 'bottom');
      el.style.setProperty('--m3ft-inset-b', '7px');
      const cs = getComputedStyle(el);
      return { pb: cs.paddingBottom, mb: cs.marginBottom, ml: cs.marginLeft, pt: cs.paddingTop };
    });
    ok(insetGeom.pb === '7px' && insetGeom.mb === '0px' && insetGeom.ml === '0px' && insetGeom.pt === '0px',
       `${tag} Docked inset 未走 padding 型：${JSON.stringify(insetGeom)}`);
    // border-box + height:64 下 padding 计入盒内（官方 padding 型语义），
    // 不得像 margin 型那样把占位撑到 71 —— 这正是两种 inset 的可观测差别
    ok(Math.abs(await guardDocked.evaluate((el) => el.getBoundingClientRect().height) - 64) < 0.6,
       `${tag} padding 型 inset 被误当 margin 型撑高盒体`);
    await page.locator('[data-testid="guard-page-toggle"]').click();
    ok(await guardNav.count() === 1 && await guardDocked.count() === 0,
       `${tag} 切回主页面后守卫未复位`);

    ok(pageErrors.length === 0, `${tag} pageerror: ${pageErrors.join(' | ')}`);
    ok(external.length === 0, `${tag} 出现外部请求: ${external.slice(0, 3).join(' | ')}`);
    await ctx.close();
  }
} finally {
  if (browser) await browser.close();
  await new Promise((r) => server.close(r));
  rmSync(DIST, { recursive: true, force: true });
}

if (errors.length) {
  console.error(`  ❌ 工具栏验收失败 ${errors.length} 项`);
  errors.forEach((e) => console.error('     - ' + e));
  process.exit(1);
}
console.log(`  ✅ 工具栏验收 · 2 视口 / ${facts.assertions} 断言全绿 · ` +
            `真值/几何/角色色/溢出/打断/滚动折叠/R62 守卫与 inset 分离 · 零 pageerror · 零外链`);
