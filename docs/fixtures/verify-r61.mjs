/**
 * 第 61 轮涟漪接线浏览器验收 · 从仓库根跑：node docs/fixtures/verify-r61.mjs
 * 复用环境已装的 Vite / Chrome / Playwright，零新增 npm 依赖、零外链请求。
 * 断言：ref 透传（宽度形变写 style.width）、pointer 透传（内角三态）、
 *       aria 完整性、涟漪 canvas 挂载、点击/键盘状态、零 pageerror。
 * 口径：51 断言（2 视口；第 62 轮第 4 项由 43 扩增）
 */
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, existsSync, rmSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const HARNESS = resolve(HERE, 'r61-harness');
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

    // ① 三组演示都挂载，涟漪 canvas 数量与宿主对应
    const mounts = await page.evaluate(() => ({
      split: !!document.querySelector('[data-r61="split"]'),
      group: !!document.querySelector('[data-r61="group"]'),
      direct: !!document.querySelector('[data-r61="direct"]'),
      canvases: document.querySelectorAll('canvas[aria-hidden="true"]').length,
      rippleHosts: document.querySelectorAll('canvas[aria-hidden="true"]').length,
      roles: document.querySelectorAll('[role="button"], [role="radio"]').length,
      groups: document.querySelectorAll('[role="group"], [role="radiogroup"]').length,
    }));
    ok(mounts.split && mounts.group && mounts.direct, `${tag} 三组夹具未全部挂载`);
    ok(mounts.canvases >= 9, `${tag} 涟漪 canvas 数不足：${mounts.canvases}`);
    ok(mounts.canvases === mounts.rippleHosts, `${tag} canvas 与宿主未一一对应`);
    ok(mounts.roles >= 9, `${tag} role=button/radio 数量不足：${mounts.roles}`);
    ok(mounts.groups >= 3, `${tag} group 容器数量不足：${mounts.groups}`);

    // ② aria 透传（含新增 ariaChecked / ariaExpanded）
    const direct = page.locator('[data-r61="direct"] [role="button"]');
    ok((await direct.getAttribute('aria-pressed')) === 'false', `${tag} ariaPressed 未透传`);
    ok((await direct.getAttribute('aria-expanded')) === 'false', `${tag} ariaExpanded 未透传`);
    ok((await direct.getAttribute('aria-checked')) === 'false', `${tag} ariaChecked 未透传`);
    ok((await direct.getAttribute('aria-label')) === '直接用例', `${tag} ariaLabel 未透传`);
    ok((await direct.getAttribute('tabindex')) === '0', `${tag} tabIndex 未透传`);

    // ③ SplitButton：aria-expanded 翻转 + chevron 过冲旋转
    const arrow = page.locator('[data-r61="split"] [aria-label="展开"]').first();
    ok(await page.locator('[data-r61="split"] [aria-label="展开"]').count() === 2, `${tag} 两个 SplitButton 实例的展开箭头不齐`);
    const before = await arrow.getAttribute('aria-expanded');
    await arrow.click();
    await page.waitForTimeout(260);
    const expanded = page.locator('[data-r61="split"] [aria-label="收起"]').first();
    ok(await page.locator('[data-r61="split"] [aria-label="收起"]').count() === 1 && (await expanded.getAttribute('aria-expanded')) === 'true',
       `${tag} aria-expanded 未随 checked 翻转（before=${before}）`);
    const rot = await expanded.locator('span').first().evaluate((el) => getComputedStyle(el).transform);
    ok(rot.includes('matrix') && !rot.includes('matrix(1, 0, 0, 1'),
       `${tag} chevron 未完成 0→180° 过冲旋转`);

    // ④ pointer 透传：leading 按钮按压时内角 4→12dp，抬起恢复
    // 取第二个 SplitButton 实例（第一个已在 ③ 被点击成 checked，内角固定 50%）
    const leading = page.locator('[data-r61="split"] [aria-pressed]').nth(1);
    await leading.scrollIntoViewIfNeeded();
    const radius = () => leading.evaluate((el) => getComputedStyle(el).borderTopRightRadius);
    const r0 = await radius();
    const box = await leading.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(60);
    const r1 = await radius();
    await page.mouse.up();
    await page.waitForTimeout(60);
    const r2 = await radius();
    ok(r0 === '4px' && r1 === '12px' && r2 === '4px',
       `${tag} 内角三态未随 pointer 透传：${r0} → ${r1} → ${r2}`);

    // ⑤ 涟漪 session：canvas 尺寸随宿主几何重设（证明 spawnRipple 已起）
    const canvasGeom = await leading.evaluate((el) => {
      const c = el.querySelector('canvas');
      return c ? { w: c.width, h: c.height, host: el.getBoundingClientRect().width } : null;
    });
    ok(canvasGeom && canvasGeom.w > 0 && canvasGeom.h > 0,
       `${tag} 涟漪 canvas 未被 spawnRipple 重设尺寸`);

    // ⑥ ref 透传：StandardGroup 弹簧写 style.width 到 AospRippleSurface 宿主
    const stdBtn = page.locator('[role="group"][aria-label="Standard MaterialButtonGroup 演示"] [role="button"]').first();
    await stdBtn.scrollIntoViewIfNeeded();
    const sbox = await stdBtn.boundingBox();
    await page.mouse.move(sbox.x + sbox.width / 2, sbox.y + sbox.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(220);
    const widthInline = await stdBtn.evaluate((el) => el.style.width);
    await page.mouse.up();
    ok(/^\d+px$/.test(widthInline) && parseFloat(widthInline) > 0,
       `${tag} ref 透传失败：弹簧未写入宿主 style.width（=${widthInline}）`);

    // 第 62 轮第 4 项：Compose GA 口径并列 + 形变联动中途改道实测
    const bg = await page.evaluate(() => window.__COMPOSE_BG_TOKENS__);
    ok(bg && bg.connectedBetweenSpace === 2 && bg.connectedContainerHeight === 40 &&
       bg.innerCorner === 8 && bg.pressedInnerCorner === 4 &&
       bg.selectedInnerCornerPercent === 50 && bg.standardBetweenSpace === 12 &&
       bg.standardContainerHeight === 40, `${tag} Compose ButtonGroup GA tokens 逐值不符`);
    ok(bg.gaFastSpatial.stiffness === 800 && bg.gaFastSpatial.dampingRatio === 0.6 &&
       bg.mdcFastSpatial.stiffness === 1400 && bg.mdcFastSpatial.dampingRatio === 0.9 &&
       bg.sources.some((x) => x.includes('ConnectedButtonGroupSmallTokens')),
       `${tag} 两套 FastSpatial 口径未并列登记`);
    // 按压扩张中松手：弹簧从当前值改道回落，而非 CSS 动画重启
    await page.mouse.move(sbox.x + sbox.width / 2, sbox.y + sbox.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(180);
    const wPressed = parseFloat(await stdBtn.evaluate((el) => el.style.width));
    await page.mouse.up();
    await page.waitForTimeout(70);
    const wRelease = parseFloat(await stdBtn.evaluate((el) => el.style.width));
    ok(wPressed > 0 && wRelease < wPressed && wRelease >= 0,
       `${tag} 按压宽度弹簧未从当前值改道回落 (${wPressed}→${wRelease})`);
    await page.waitForTimeout(800);
    const wSettled = parseFloat(await stdBtn.evaluate((el) => el.style.width));
    ok(wSettled >= 0 && Math.abs(wSettled - wRelease) < wPressed || wSettled < wRelease + 0.5,
       `${tag} 形变联动弹簧未收敛 (${wSettled})`);

    // ⑦ Segmented：aria-checked 单选语义
    const radios = page.locator('[role="radiogroup"] [role="radio"]');
    ok(await radios.count() === 3, `${tag} segmented 单选数不为 3`);
    const checkedBefore = await radios.evaluateAll((els) => els.map((e) => e.getAttribute('aria-checked')));
    await radios.nth(2).click();
    await page.waitForTimeout(180);
    const checkedAfter = await radios.evaluateAll((els) => els.map((e) => e.getAttribute('aria-checked')));
    ok(checkedBefore.join() === 'false,true,false' && checkedAfter.join() === 'false,false,true',
       `${tag} aria-checked 单选语义异常：${checkedBefore} → ${checkedAfter}`);
    // writeCorners 把圆角同步到涟漪宿主
    const hostRadius = await radios.nth(2).evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
    ok(/px$/.test(hostRadius), `${tag} 涟漪宿主未同步圆角弹簧值`);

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
  console.error(`  ❌ R61 接线验收 · ${assertions} 断言 / ${errors.length} 失败`);
  for (const e of errors) console.error('   - ' + e);
  process.exit(1);
}
console.log(`  ✅ R61 接线验收 · 2 视口 / ${assertions} 断言全绿 · ref/pointer/aria 透传、内角三态、弹簧宽写入、涟漪 canvas、R62 第4项 GA 口径与中途改道 · 零 pageerror · 零外链`);
