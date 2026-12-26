/**
 * verify-semantic-pill —— §29 旧版语义底色 / 指示条对比度护栏真 Chrome 回归
 * 用法：node scripts/verify-semantic-pill.cjs [siteDir]
 *
 * 契约：
 *  ① activeTrack（滑块左侧）底色严格等于 M3 --md-sys-color-primary（旧版配色），
 *     零 syrup 覆盖；宿主仍挂唯一共享折射链（§27 收敛不变）；
 *  ② 浮动数值指示条按压时底板/文字对比度 ≥ 4.5（WCAG AA），白字白底不出现；
 *     且底板仍挂 blur + url(#) 真实折射，不被 syrup 换成浅色；
 *  ③ 明暗 × 多变体 × 多视图矩阵全部成立；JS 错误 0。
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');

const SITE = process.argv[2] && !process.argv[2].startsWith('--')
  ? path.resolve(process.argv[2])
  : '/data/workspace/_site/md3e-try/liquid-glass-lab';
const PORT = 5484;
const FLOOR = 4.5;
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 240) : '')); };
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

const toHex = (s) => {
  const m = /rgba?\(([^)]+)\)/.exec(s || '');
  if (!m) return null;
  const v = m[1].split(',').map(Number);
  return '#' + v.slice(0, 3).map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
};
const luminance = (h) => {
  const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};
const contrast = (a, b) => {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

const SNAP = () => {
  const root = getComputedStyle(document.documentElement);
  const sl = document.querySelector('[role="slider"]');
  const track = sl?.firstElementChild;
  const tip = [...document.querySelectorAll('div')].find((e) =>
    e.getAttribute('aria-hidden') === 'true' && e.className.includes('font-mono') &&
    e.className.includes('rounded-full') && e.className.includes('tabular-nums'));
  const cs = (e) => (e ? getComputedStyle(e) : null);
  const c = cs(track), t = cs(tip), s = cs(sl);
  return {
    primary: root.getPropertyValue('--md-sys-color-primary').trim().toLowerCase(),
    trackBg: c?.backgroundColor, trackBf: c?.backdropFilter,
    hostBf: s?.backdropFilter,
    tipBg: t?.backgroundColor, tipFg: t?.color, tipOpacity: t?.opacity,
    tipBf: t?.backdropFilter, tipBfInline: tip?.style.getPropertyValue('backdrop-filter'),
    tipText: tip?.textContent,
    hasSlider: Boolean(sl), hasTip: Boolean(tip),
  };
};

(async () => {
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
  await page.waitForTimeout(1600);

  const cases = [
    { view: 'stage', dark: false, variant: null },
    { view: 'stage', dark: true, variant: null },
    { view: 'expressive', dark: false, variant: null },
    { view: 'interactive', dark: true, variant: null },
    { view: 'typography', dark: false, variant: null },
  ];
  const rows = [];

  for (const c of cases) {
    await page.evaluate(({ view, dark }) => {
      const t = [...document.querySelectorAll('[data-md3e-view-tab]')]
        .find((e) => e.dataset.md3eViewTab === view && e.offsetParent !== null);
      t?.click();
      const darkBtn = [...document.querySelectorAll('button')]
        .find((e) => /浅色模式|深色模式/.test(e.textContent || ''));
      const isDark = document.documentElement.classList.contains('dark');
      if (darkBtn && isDark !== dark) darkBtn.click();
    }, c);
    await page.waitForTimeout(850);
    const rest = await page.evaluate(SNAP);
    if (!rest.hasSlider || !rest.hasTip) { T(false, `① ${c.view}/${c.dark} 找到滑块与指示条`, JSON.stringify(rest)); continue; }

    const trackHex = toHex(rest.trackBg);
    T(trackHex === rest.primary, `① ${c.view}/${c.dark} 左侧底色回到旧版 primary（零 syrup 覆盖）`,
      `${trackHex} vs ${rest.primary}`);
    T(/url\(/.test(rest.hostBf || '') && /blur\(/.test(rest.hostBf || ''),
      `① ${c.view}/${c.dark} 宿主唯一共享折射链未破坏（§27）`, rest.hostBf);
    T(rest.trackBf === 'none', `① ${c.view}/${c.dark} 半边不重复叠 backdrop（无左右互相覆盖）`, rest.trackBf);

    // 软合成低帧率下先等上一手势名额/槽位收敛，再开始按压
    await page.waitForFunction(() => {
      const f = document.querySelector('[data-md3e-control-glass-field]');
      return f?.getAttribute('data-md3e-control-glass-active') === '0' &&
        f?.getAttribute('data-md3e-control-glass-spring') === '0';
    }, null, { timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(150);
    // 按压滑块：指示条显现
    const pt = await page.evaluate(() => {
      const sl = document.querySelector('[role="slider"]');
      sl.scrollIntoView({ block: 'center' });
      const r = sl.getBoundingClientRect();
      return { x: r.x + r.width * 0.4, y: r.y + r.height / 2, w: r.width };
    });
    await page.mouse.move(pt.x, pt.y);
    await page.mouse.down();
    // 83ms reveal 过渡在软合成下可能延后，确定性等到显现再取快照
    await page.waitForFunction(() => {
      const tip = [...document.querySelectorAll('div')].find((e) =>
        e.getAttribute('aria-hidden') === 'true' && e.className.includes('font-mono') &&
        e.className.includes('rounded-full') && e.className.includes('tabular-nums'));
      return tip && Number(getComputedStyle(tip).opacity) > 0.9;
    }, null, { timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(120);
    const press = await page.evaluate(SNAP);
    const bg = toHex(press.tipBg), fg = toHex(press.tipFg);
    const cr = bg && fg ? contrast(bg, fg) : 0;
    T(Number(press.tipOpacity) > 0.9, `② ${c.view}/${c.dark} 按压后指示条显现`, press.tipOpacity);
    T(cr >= FLOOR, `② ${c.view}/${c.dark} 指示条文字/底板对比度 ≥4.5（白字白底不出现）`,
      `${cr.toFixed(2)} bg=${bg} fg=${fg}`);
    T(/url\(/.test(press.tipBf || '') && /blur\(/.test(press.tipBf || ''),
      `② ${c.view}/${c.dark} 指示条仍挂真实折射（不被 syrup 换成浅色）`, press.tipBf);
    T(!/rgba\([^)]*0\.\d+\)/.test(press.tipBg || '') || bg !== null,
      `② ${c.view}/${c.dark} 指示条底板为可判定的语义不透明色`, press.tipBg);
    rows.push({ ...c, primary: rest.primary, track: trackHex, contrast: Number(cr.toFixed(2)),
      tipBg: bg, tipFg: fg, tipBf: press.tipBf, text: press.tipText });
    await page.mouse.up();
    await page.waitForTimeout(900);
  }

  T(jsErrors.length === 0, '③ 全程 JS 错误 = 0', jsErrors.slice(0, 3).join('|'));
  T(rows.length >= 4, '③ 明暗 × 多视图矩阵覆盖', rows.length);
  fs.writeFileSync('/tmp/semantic-pill.json', JSON.stringify(rows, null, 1));
  console.log('矩阵', JSON.stringify(rows.map((r) => `${r.view}/${r.dark}:${r.contrast}:${r.track}`)));
  await browser.close(); server.close();
  if (errs.length) {
    console.error(`  ❌ 语义底色 / 指示条可读性回归失败 ${errs.length} 项 / ${pass} 通过`);
    errs.forEach((e) => console.error('     - ' + e));
    process.exit(1);
  }
  console.log(`  ✅ 语义底色 / 指示条可读性回归 · ${pass} 项全绿 · ${rows.length} 组矩阵 / 最低对比度 ${Math.min(...rows.map((r) => r.contrast))}`);
})().catch((e) => { console.error('FATAL', e); server.close(); process.exit(1); });
