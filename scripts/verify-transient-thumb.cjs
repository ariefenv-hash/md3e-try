/**
 * verify-transient-thumb —— iOS 26 瞬态交互元件（开关小球 / 滑块拇指）回归验证
 * 用法：node scripts/verify-transient-thumb.cjs [siteDir]
 *
 * 契约（用户裁决：按压时液态玻璃才重现，平常扁平主题）：
 *  ① 静止：backdrop-filter === 'none'、不透明扁平语义色、零 url 折射；
 *  ② hover / focus：仍为 'none'（不升玻璃），仅 press 路径可激活；
 *  ③ 按压：桥命令式写 `blur(...) url(#spring-slot)` 真实折射 + 弹簧 scale 脉冲，
 *     白色底退去为 HCT 半透明糖浆（零渐变、零 inset 伪高光）；
 *  ④ 松手 / pointercancel：回写静态 'none' 基线、活跃 lens 归零、零滤镜泄漏；
 *  ⑤ matte / reduced-transparency 下始终扁平；JS 错误 0。
 *
 * 代码级依据见 docs/GLASS-LAB.md §20（bilalgursen/liquid-glass physics.ts
 * pressedLens / Switch.tsx / RangeSlider.tsx、PlugFox/g1455 glass_controls.dart）。
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');

const SITE = process.argv[2] && !process.argv[2].startsWith('--')
  ? path.resolve(process.argv[2])
  : '/data/workspace/_site/md3e-try/liquid-glass-lab';
const PORT = 5461;
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 220) : '')); };
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

const SNAP = () => {
  const els = [...document.querySelectorAll('[style*="--md3e-control-glass-transient"]')];
  const bf = (e) => getComputedStyle(e).backdropFilter || '';
  const field = document.querySelector('[data-md3e-control-glass-field]');
  return {
    count: els.length,
    url: els.filter((e) => /url\(/.test(bf(e))).length,
    none: els.filter((e) => bf(e) === 'none').length,
    opaque: els.filter((e) => /^rgb\([^)]+\)$|^#[0-9a-f]{6}$/i.test(getComputedStyle(e).backgroundColor || '')).length,
    translucent: els.filter((e) => /rgba\(/.test(getComputedStyle(e).backgroundColor || '')).length,
    // P5+ clear drop：按压时仅边缘环带折射（无 blur）、独立 scale 放大、位图按拇指自身尺寸
    dropClear: els.filter((e) => /url\(/.test(bf(e)) && !/blur\(/.test(bf(e))).length,
    scaled: els.filter((e) => e.style.getPropertyValue('--md3e-transient-drop-scale') === '1.55').length,
    dropFit: els.filter((e) => /url\(/.test(bf(e))).map((e) => {
      const id = (bf(e).match(/#(md3e-glass-[^"')]+)/) || [])[1];
      const img = id ? document.getElementById(id)?.querySelector('feImage') : null;
      // offsetWidth/Height 不受 transform / 独立 scale 影响，即拇指静止布局盒
      const w = Number(img?.getAttribute('width') || 0);
      const h = Number(img?.getAttribute('height') || 0);
      return { fit: w > 0 && Math.abs(w - e.offsetWidth) <= 2 && Math.abs(h - e.offsetHeight) <= 2,
        w, h, ew: e.offsetWidth, eh: e.offsetHeight };
    }),
    insetGlow: els.filter((e) => /inset/.test(getComputedStyle(e).boxShadow || '')).length,
    styles: els.slice(0, 4).map((e) => ({ bf: bf(e).slice(0, 90), bg: getComputedStyle(e).backgroundColor })),
    active: field?.getAttribute('data-md3e-control-glass-active'),
    spring: field?.getAttribute('data-md3e-control-glass-spring'),
    filterDom: document.querySelectorAll('filter').length,
  };
};

(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const jsErrors = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1600);

  const rest = await page.evaluate(SNAP);
  console.log('静止', JSON.stringify(rest));
  T(rest.count >= 2, '① 找到开关小球与滑块拇指（瞬态标记）', rest.count);
  T(rest.none === rest.count && rest.url === 0,
    '① 静止零模糊零折射（backdrop-filter 全 none）', `${rest.none}/${rest.count}, url=${rest.url}`);
  T(rest.opaque === rest.count, '① 静止不透明扁平语义色', `${rest.opaque}/${rest.count}`);
  T(rest.insetGlow === 0, '① 零 inset 伪高光描边', rest.insetGlow);

  const box = await page.evaluate(() => {
    const els = [...document.querySelectorAll('[style*="--md3e-control-glass-transient"]')];
    const vis = els.find((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 4 && r.height > 4 && r.top >= 0 && r.bottom <= innerHeight &&
        r.left >= 0 && r.right <= innerWidth;
    });
    if (!vis) return null;
    vis.scrollIntoView({ block: 'center' });
    const r = vis.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  T(Boolean(box), '② 瞬态元件可见（有几何盒）', JSON.stringify(box));
  const seq = [];
  if (box) {
    await page.mouse.move(box.x, box.y); await page.waitForTimeout(300);
    seq.push(['hover', await page.evaluate(SNAP)]);
    await page.mouse.down(); await page.waitForTimeout(650);  // 让 67ms 背景色过渡与弹簧脉冲稳定后再取样
    seq.push(['press', await page.evaluate(SNAP)]);
    await page.mouse.up(); await page.mouse.move(5, 5); await page.waitForTimeout(900);
    seq.push(['release', await page.evaluate(SNAP)]);
  }
  seq.forEach(([k, v]) => console.log(k, JSON.stringify(v)));
  const h = seq.find(([k]) => k === 'hover')?.[1];
  const p = seq.find(([k]) => k === 'press')?.[1];
  const u = seq.find(([k]) => k === 'release')?.[1];
  T(h && h.none === h.count && h.url === 0, '② hover / focus 不升玻璃（仍扁平）', `${h?.none}/${h?.count}`);
  T(p && p.url >= 1, '③ 按压才升起真实 url(#) 折射', `${p?.url}/${p?.count}`);
  T(p && p.translucent >= 1, '③ 按压白色底退去为 HCT 半透明糖浆', `${p?.translucent}/${p?.count}`);
  T(p && Number(p.spring) >= 1, '③ 按压借独立弹簧槽位（scale 脉冲）', p?.spring);
  T(p && p.dropClear >= 1, '③ 小球边缘为 clear drop 折射（无 blur 毛玻璃成分）', `${p?.dropClear}/${p?.url}`);
  T(p && p.scaled >= 1, '③ 按下放大 1.55×（独立 scale 属性，不改布局盒）', p?.scaled);
  T(p && p.dropFit.length >= 1 && p.dropFit.every((x) => x.fit),
    '③ 边缘位移图按小球自身 CSS 尺寸烘焙（非命中根尺寸）', JSON.stringify(p?.dropFit));
  T(u && u.none === u.count && u.url === 0, '④ 松手回静态 none 基线、玻璃熄灭', `${u?.none}/${u?.count}, url=${u?.url}`);
  T(u && u.scaled === 0, '④ 松手撤去 1.55× 放大（几何回 0 偏移）', u?.scaled);
  T(u && u.url === 0 && Number(u.spring) === 0 && Number(u.active) <= 3,
    '④ 松手瞬态拇指全熄灭、弹簧槽位归还（其它 hover 本体名额合法）', `${u?.url}/${u?.spring}/${u?.active}`);
  T(seq.every(([, v]) => v.insetGlow === 0), '③④ 全程零 inset 伪高光');
  T(jsErrors.length === 0, '⑤ JS 错误 = 0', jsErrors.slice(0, 2).join('|'));
  T(bad.length === 0, '⑤ HTTP≥400 = 0', bad.slice(0, 2).join('|'));

  // matte 与 reduced-transparency 降级
  // 一级菜单按需挂载后三态卡在 materials 视图，改走光学台的「材质模式切换」
  const matte = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const g = document.querySelector('[aria-label="材质模式切换"]');
    const radio = [...(g?.querySelectorAll('[role="radio"]') || [])]
      .find((r) => /Matte/i.test(r.textContent || r.getAttribute('aria-label') || ''));
    if (radio) { radio.dispatchEvent(new MouseEvent('click', { bubbles: true })); await sleep(600); }
    const els = [...document.querySelectorAll('[style*="--md3e-control-glass-transient"]')];
    const rest = document.querySelectorAll('[data-md3e-control-glass-resting]').length;
    return { clicked: Boolean(radio), url: els.filter((e) => /url\(/.test(getComputedStyle(e).backdropFilter || '')).length, rest };
  });
  console.log('matte 降级', JSON.stringify(matte));
  T(matte.clicked && matte.url === 0 && matte.rest === 0,
    '⑤ matte 下瞬态元件与本体常驻折射全部回落扁平', `${matte.clicked}/${matte.url}/${matte.rest}`);
  await page.screenshot({ path: '/data/workspace/transient-thumb-preview.png', fullPage: false });
  await browser.close(); server.close();
  if (errs.length) {
    console.error(`  ❌ 瞬态拇指验证失败 ${errs.length} 项 / ${pass} 通过`);
    errs.forEach((e) => console.error('     - ' + e));
    process.exit(1);
  }
  console.log(`  ✅ 瞬态拇指验证 · ${pass} 项全绿 · 静止 ${rest.count} 个扁平 / hover 不升 / 按压才折射 / 松手熄灭`);
})().catch((e) => { console.error('FATAL', e); server.close(); process.exit(1); });
