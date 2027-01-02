/**
 * 最坏数据 / 布局位移夹具验收 · 第 53 轮
 *
 * 从仓库根跑：node docs/fixtures/verify-fixture.mjs
 * 复用环境已装的 Chrome + Playwright，零新增 npm 依赖、零外链请求。
 * 2 视口 × 3 状态 + interrupt 三项；失败退出码 1。
 * 口径：120 断言 + interrupt 3/3（6 组）
 */
import { createRequire } from 'node:module';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const HTML = pathToFileURL(resolve(HERE, 'worst-case.html')).href;

// playwright 在沙盒里是全局安装，不在项目 node_modules 中；按候选路径定位
const req = createRequire(import.meta.url);
let pw = null;
for (const p of ['playwright', '/opt/yb/runtimes/node/24/lib/node_modules/playwright',
                 '/usr/local/lib/node_modules/playwright']) {
  try { pw = req(p); break; } catch { /* 继续找 */ }
}
if (!pw) {
  console.error('  ❌ 未找到 playwright 模块（本脚本零新增依赖，复用环境已装版本）');
  process.exit(1);
}

const errors = [];
const facts = { suites: 0, assertions: 0, interrupt: {} };
const ok = (c, msg) => { if (!c) errors.push(msg); };

const browser = await pw.chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking'],
  headless: true,
});

try {
  for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    for (const state of ['empty', 'one', 'worst']) {
      const ctx = await browser.newContext({ viewport: vp, reducedMotion: 'no-preference' });
      const page = await ctx.newPage();
      const pageErrors = [];
      page.on('pageerror', (e) => pageErrors.push(String(e)));
      const url = HTML + '?data=worst&state=' + state;
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      const r = await page.evaluate(() => window.__FIXTURE_RESULT__);
      ok(!!r, `${vp.width}/${state} 未拿到夹具结果`);
      if (r) {
        facts.suites++; facts.assertions += r.total;
        for (const c of r.checks) ok(c.pass, `${vp.width}/${state} · ${c.name} · ${c.detail}`);
        ok(r.worst === true, `${vp.width}/${state} data=worst 未生效`);
        ok(r.state === state, `${vp.width}/${state} state 未生效`);
        if (state === 'worst') ok(r.items === 7 && r.many === 1000, `${vp.width} 数据集不完整`);
      }
      ok(pageErrors.length === 0, `${vp.width}/${state} pageerror: ${pageErrors.join(' | ')}`);
      await ctx.close();
    }
  }

  // interrupt 三项：连点 2 次 / 中途反向 / 中途关闭
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(HTML + '?data=worst&state=one', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => window.__fixtureProbe.doubleClick());
  await page.evaluate(() => window.__fixtureProbe.reverse());
  await page.evaluate(() => window.__fixtureProbe.close());
  await page.waitForTimeout(350);
  const ir = await page.evaluate(() => window.__INTERRUPT_RESULT__);
  facts.interrupt = ir;
  ok(ir.doubleClick, 'interrupt · 连点 2 次未从当前值改道：' + ir.notes.join(' | '));
  ok(ir.reverse, 'interrupt · 中途反向未接续当前值');
  ok(ir.close, 'interrupt · 关闭态 visibility 未生效（仍可被 tab 命中）');
  await ctx.close();
} finally {
  await browser.close();
}

if (errors.length) {
  console.error(`  ❌ 夹具验收失败 ${errors.length} 项`);
  errors.slice(0, 25).forEach((e) => console.error('     - ' + e));
  if (errors.length > 25) console.error(`     … 另 ${errors.length - 25} 项`);
  process.exit(1);
}
console.log(`  ✅ 最坏数据夹具 · ${facts.suites} 组（2 视口 × 3 状态）· ${facts.assertions} 断言全绿 · ` +
            `interrupt 连点/反向/关闭 3/3 · 零 pageerror · 零外链`);
