/**
 * 第 69 轮 · 实验田主分支显示问题修复验收
 * 口径：20 断言（WavyCircular 满进度闭合 / 涟漪波色跟随主题 / 全面体检）
 * 复用环境已装 Chrome / Playwright / sharp，零新增 npm 依赖。
 */
// 第 69 轮真浏览器验收：WavyCircular 满进度闭合 + 主题色涟漪接线 + 页面全面体检
// 从仓库根跑：node docs/fixtures/verify-r69.mjs [baseURL]
// 不传 baseURL 时默认指向本沙盒本地静态服务的 /md3e-try/index.html。
import { createRequire } from 'node:module';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { locate, chromeExecutable } from './_env.mjs';
const require = createRequire(import.meta.url);
const { chromium } = locate('playwright');
const sharp = locate('sharp');
const BASE = process.argv[2] || 'http://127.0.0.1:8899/md3e-try/index.html';
const HERE = dirname(fileURLToPath(import.meta.url));
void resolve; void HERE;
const results = [];
const ok = (name, cond, detail = '') => {
  results.push({ name, pass: !!cond, detail });
  console.log(`${cond ? '✅' : '❌'} ${name}${detail ? ' · ' + detail : ''}`);
};
const near = (a, b, eps) => Math.abs(a - b) <= eps;

const browser = await chromium.launch({
  executablePath: chromeExecutable(), headless: true,
  args: ['--no-sandbox', '--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [], failed = [];
page.on('pageerror', e => errs.push(String(e)));
page.on('requestfailed', r => { if (!r.url().startsWith('http://127.0.0.1')) failed.push(r.url()); });
await page.goto(BASE + '#lab', { waitUntil: 'load', timeout: 90000 });
await page.waitForTimeout(2200);

ok('页面标题', (await page.title()).includes('AOSP Ripple Port'));
ok('WebGL2 可用', await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2')));
ok('零 pageerror', errs.length === 0, errs.slice(0, 3).join(' | '));

// ---------- 体检 1：滑块手柄样式（非原生 range） ----------
const sliderAudit = await page.evaluate(() => ({
  nativeRanges: document.querySelectorAll('input[type=range]').length,
  aospSliders: document.querySelectorAll('[role=slider]').length,
  firstStyle: [...document.querySelectorAll('[role=slider]')].slice(0, 3).map(e => getComputedStyle(e).cursor),
}));
ok('零原生 range 圆点', sliderAudit.nativeRanges === 0, `原生 ${sliderAudit.nativeRanges}`);
ok('AospExpressiveSlider 在位', sliderAudit.aospSliders > 10, `${sliderAudit.aospSliders} 个 role=slider`);

// ---------- 体检 2：WavyCircular progress=1.00 闭合 ----------
const snapWavy = () => page.evaluate(() => {
  const h = [...document.querySelectorAll('h3')].find(e => e.textContent.includes('Wavy CircularProgressIndicator'));
  const box = h.closest('div.rounded-xl').querySelector('.space-y-4.rounded-lg');
  const svgs = [...box.querySelectorAll('svg')].filter(s => s.querySelector('path'));
  return svgs.slice(0, 2).map(s => {
    const p = s.querySelector('path'), c = s.querySelector('circle'), d = p?.getAttribute('d') || '';
    const nums = (d.match(/-?\d+\.\d+/g) || []).map(Number);
    const cs = (d.match(/C /g) || []).length;
    // M x y C c0x c0y, c1x c1y, ax ay ... 末两数为最后一段终点
    const start = nums.slice(0, 2), end = nums.slice(-2);
    return { cs, gap: Math.hypot(end[0] - start[0], end[1] - start[1]),
      disp: p?.getAttribute('display'), trackDisp: c?.getAttribute('display') };
  });
});
const slider = (await page.evaluateHandle(() => {
  const h = [...document.querySelectorAll('h3')].find(e => e.textContent.includes('Wavy CircularProgressIndicator'));
  return h.closest('div.rounded-xl').querySelector('[role=slider]');
})).asElement();
await slider.scrollIntoViewIfNeeded();
const bb = await slider.boundingBox();
await page.mouse.move(bb.x + bb.width * 0.5, bb.y + bb.height / 2);
await page.mouse.down();
await page.mouse.move(bb.x + bb.width - 1, bb.y + bb.height / 2, { steps: 12 });
await page.mouse.up();
ok('滑块已到 progress=1.00', (await slider.getAttribute('aria-valuenow')) === '1');
await page.waitForTimeout(750); // > 500ms 振幅 tween
for (const t of [0, 400, 900, 1600]) {
  await page.waitForTimeout(t === 0 ? 0 : (t - [0, 400, 900, 1600][[0, 400, 900, 1600].indexOf(t) - 1]));
  const s = await snapWavy();
  ok(`满进度收敛后 t+${t}ms 双视图均为闭合圆`,
    s.length === 2 && s.every(x => x.gap < 0.05 && x.cs >= 60 && x.disp === null && x.trackDisp === 'none'),
    s.map(x => `C=${x.cs} gap=${x.gap.toFixed(4)}`).join(' | '));
}
// 回退到 0.55 确认波形未失效
await page.mouse.move(bb.x + bb.width - 1, bb.y + bb.height / 2);
await page.mouse.down();
await page.mouse.move(bb.x + bb.width * 0.55, bb.y + bb.height / 2, { steps: 12 });
await page.mouse.up();
await page.waitForTimeout(700);
const back = await snapWavy();
ok('回退 0.55 仍是波形弧', back.every(x => x.cs > 20 && x.gap > 1), back.map(x => `C=${x.cs} gap=${x.gap.toFixed(2)}`).join(' | '));

// ---------- 体检 3：主题色切换后「下拉菜单」涟漪不再是默认紫 ----------
// 先切到 Mineral Terracotta（暖色，与默认蓝紫色相差异最大）
const terracotta = page.locator('button', { hasText: 'Mineral Terracotta' }).first();
if (await terracotta.count()) { await terracotta.click(); await page.waitForTimeout(600); }
const themeProbe = await page.evaluate(() => {
  // 取「打开对话框」按钮（backgroundColor=theme.primary）作为当前主题主色
  const btn = [...document.querySelectorAll('button,[role=button]')].find(e => e.textContent.trim() === '打开对话框');
  const el = btn?.closest('[role=button]') || btn;
  return el ? getComputedStyle(el).backgroundColor : null;
});
ok('主题主色已切换（非默认紫）', !!themeProbe && !/103,\s*80,\s*164|79,\s*70,\s*229/.test(themeProbe), String(themeProbe));

const menuBtn = page.locator('[role=button]', { hasText: '下拉菜单' }).first();
await menuBtn.scrollIntoViewIfNeeded();
const mb = await menuBtn.boundingBox();
// 点击瞬间截图（涟漪扩散期），与按压前逐通道均值做差分：
// 默认紫的 B 通道下降最少（[-18.7,-18.8,-11.5]），暖色主题的 B 下降最多
// （[-12.2,-17.9,-24.7]）——色相方向比绝对像素占比稳，不受 alpha 与底色影响。
const clip = { x: mb.x, y: mb.y, width: mb.width, height: mb.height };
const beforeShot = await page.screenshot({ clip });
await page.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2);
await page.mouse.down();
await page.waitForTimeout(140);
const shot = await page.screenshot({ clip });
await page.mouse.up();
const mean = async buf => {
  const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < data.length; i += info.channels) { r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; }
  return [r / n, g / n, b / n];
};
const [a, c] = [await mean(beforeShot), await mean(shot)];
const delta = c.map((v, i) => v - a[i]);
const { data, info } = await sharp(shot).raw().toBuffer({ resolveWithObject: true });
let purple = 0, total = 0;
for (let i = 0; i < data.length; i += info.channels) {
  const r = data[i], g = data[i + 1], b = data[i + 2];
  if (info.channels === 4 && data[i + 3] < 200) continue;
  total++;
  if (b - r > 28 && b - g > 28 && Math.abs(r - g) < 30) purple++;
}
ok('点击涟漪不再是默认蓝紫', purple / total < 0.08,
  `蓝紫像素 ${purple}/${total} = ${(purple / total * 100).toFixed(1)}%`);
ok('点击涟漪色相跟随当前主题（B 降幅 > R 降幅）', delta[2] - delta[0] < -8,
  `ΔRGB = [${delta.map(v => v.toFixed(1)).join(', ')}]`);
// 菜单本体
const menuOpen = await page.evaluate(() => [...document.querySelectorAll('div')].some(d => d.textContent.trim() === '重命名移动到…删除' && getComputedStyle(d).position === 'absolute'));
ok('下拉菜单可展开', menuOpen);

// ---------- 体检 4：多视口零横向溢出 ----------
for (const vp of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1280, height: 900 }]) {
  await page.setViewportSize(vp);
  await page.waitForTimeout(350);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(`视口 ${vp.width} 零横向溢出`, over <= 1, `溢出 ${over}px`);
}
const KNOWN_BLOCKED = ['fontsapi.zeoseven.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const unexpected = failed.filter(u => !KNOWN_BLOCKED.some(h => u.includes(h)));
ok('零意外外部请求失败', unexpected.length === 0, unexpected.slice(0, 3).join(' | '));
console.log(`   ℹ️ 已知受限外链 ${failed.length} 条（字体 CSS/CDN，回退栈生效，属网络硬限制）`);
ok('零 pageerror（终态）', errs.length === 0, errs.slice(0, 3).join(' | '));

await browser.close();
const pass = results.filter(r => r.pass).length;
console.log(`\n=== 第 69 轮浏览器验收 ${pass}/${results.length} ===`);
if (pass !== results.length) process.exit(1);
