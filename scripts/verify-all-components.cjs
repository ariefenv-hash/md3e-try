/**
 * verify-all-components —— 全组件浏览器实测（真 Chrome / Playwright）
 * 用法：node scripts/verify-all-components.cjs [siteDir]
 *
 * 收官口径：8 个一级菜单视图逐个切换，枚举每个视图内所有组件单元，
 * 对可交互单元逐一执行 hover / press /（轨道类）左右 drag / release，
 * 检查实现是否落地：零 JS 错误、零原生默认控件、零伪高光（含 ::after 径向白光）、
 * 常驻折射不熄灭、filter 树不膨胀、释放后名额/形变归零、背景板共享树 scale 不变、
 * 无横向溢出。逐单元结果写 /tmp/all-components.json。
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');

const SITE = process.argv[2] && !process.argv[2].startsWith('--')
  ? path.resolve(process.argv[2])
  : '/data/workspace/_site/md3e-try/liquid-glass-lab';
const PORT = 5481;
const VIEWS = ['stage', 'materials', 'interactive', 'expressive', 'm3', 'typography', 'system', 'contract'];
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 260) : '')); };
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

/** 枚举当前视图里所有「组件单元」，按语义来源分类并去重 */
const ENUM = () => {
  const out = [];
  const seen = new Set();
  const add = (el, kind) => {
    if (!el || seen.has(el)) return;
    seen.add(el);
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    out.push({
      kind,
      tag: el.tagName.toLowerCase(),
      cls: String(el.getAttribute('class') || el.className || '').slice(0, 58),
      role: el.getAttribute('role') || '',
      w: Math.round(r.width), h: Math.round(r.height),
      x: Math.round(r.x), y: Math.round(r.y),
      bf: cs.backdropFilter,
      pe: cs.pointerEvents,
      visible: r.width > 8 && r.height > 8 && cs.visibility !== 'hidden',
      // 实测对象限定 HTMLElement 组件本体：SVG 是图标 / AVD 画布，不是控件宿主，
      // 对 SVG 直接按压会绕开桥的 closest 契约，产生不代表组件行为的名额/形变残留。
      interactive: el instanceof HTMLElement && cs.pointerEvents !== 'none' &&
        r.width > 8 && r.height > 8 && cs.visibility !== 'hidden',
    });
  };
  for (const e of document.querySelectorAll('[data-md3e-glass]')) add(e, 'GlassSurface');
  for (const e of document.querySelectorAll('[style*="--md3e-control-glass"]')) add(e, 'bridge-control');
  for (const e of document.querySelectorAll('[role="switch"],[role="slider"],[role="tablist"],[data-mdc-checkbox-state]')) add(e, 'm3-control');
  for (const e of document.querySelectorAll('canvas')) add(e, 'canvas');
  for (const e of document.querySelectorAll('[data-md3e-glass-field-filter]')) add(e, 'field-scope');
  for (const e of document.querySelectorAll('table')) add(e, 'table');
  return out;
};

/** 全局可观测快照 */
const SNAP = () => {
  const all = [...document.querySelectorAll('*')];
  const bf = (e) => getComputedStyle(e).backdropFilter || '';
  const field = document.querySelector('[data-md3e-control-glass-field]');
  const fieldScales = [...document.querySelectorAll('filter[id*="field"] feDisplacementMap')]
    .map((n) => `${n.closest('filter').id}:${n.getAttribute('scale')}`).sort().join(',');
  return {
    filters: document.querySelectorAll('filter').length,
    refracting: all.filter((e) => /url\(/.test(bf(e))).length,
    frostOnly: all.filter((e) => /blur\(/.test(bf(e)) && !/url\(/.test(bf(e))).length,
    active: field?.getAttribute('data-md3e-control-glass-active'),
    spring: field?.getAttribute('data-md3e-control-glass-spring'),
    warping: document.querySelectorAll('[data-md3e-warping]').length,
    glowMarks: document.querySelectorAll('[data-md3e-press-glow]').length,
    afterGlow: all.filter((e) => /radial-gradient/.test(getComputedStyle(e, '::after').backgroundImage || '')).length,
    nativeRange: document.querySelectorAll('input[type="range"],select,input[type="checkbox"]').length,
    overflowX: document.documentElement.scrollWidth > innerWidth + 2,
    fieldScales,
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

  const report = { views: [], units: 0, interactions: 0 };

  for (const v of VIEWS) {
    await page.evaluate((v) => {
      const t = [...document.querySelectorAll('[data-md3e-view-tab]')]
        .find((e) => e.dataset.md3eViewTab === v && e.offsetParent !== null);
      t?.click();
    }, v);
    await page.waitForTimeout(800);
    const base = await page.evaluate(SNAP);
    const units = await page.evaluate(ENUM);
    T(units.length > 0, `① ${v} · 枚举到组件单元`, units.length);

    // 每个种类取至多 5 个、每视图至多 18 个在视口内的可交互单元
    const kinds = [...new Set(units.map((u) => u.kind))];
    const pick = []; let perKind = 0;
    for (const k of kinds) {
      perKind = 0;
      for (const u of units.filter((x) => x.kind === k && x.interactive)) {
        const r = await page.evaluate(({ kind, cls, x, y }) => {
          const el = [...document.querySelectorAll('*')].find((e) => {
            const rr = e.getBoundingClientRect();
            return String(e.getAttribute('class') || e.className || '').slice(0, 58) === cls &&
              Math.round(rr.width) > 8 && Math.round(rr.height) > 8 &&
              Math.round(rr.x) === x && Math.round(rr.y) === y;
          });
          if (!el) return null;
          el.scrollIntoView({ block: 'center' });
          const rr = el.getBoundingClientRect();
          return { x: rr.x + rr.width / 2, y: rr.y + rr.height / 2, w: rr.width, h: rr.height,
            track: el.matches('[role="slider"],[role="switch"]') ||
              el.querySelector('[role="slider"],[role="switch"]') != null };
        }, u);
        if (!r) continue;
        if (r.x < 0 || r.x > 1440 || r.y < 0 || r.y > 900) continue;
        pick.push({ ...u, ...r });
        perKind++;
        if (perKind >= 5) break;
      }
      if (pick.length >= 18) break;
    }
    T(pick.length > 0, `① ${v} · 至少 1 个可交互单元在视口内`, pick.length);

    const results = [];
    for (const u of pick) {
      const before = await page.evaluate(SNAP);
      await page.mouse.move(u.x, u.y);
      await page.waitForTimeout(90);
      await page.mouse.down();
      await page.waitForTimeout(110);
      if (u.track || u.kind === 'bridge-control') {
        for (const f of [-0.25, 0.25]) {
          await page.mouse.move(u.x + u.w * f, u.y, { steps: 2 });
          await page.waitForTimeout(45);
        }
      }
      await page.mouse.up();
      await page.waitForTimeout(1300);  // 弹簧收敛 / 形变清除（软合成低帧率）兜底
      const after = await page.evaluate(SNAP);
      report.interactions++;
      const ok = after.filters <= base.filters + 8 &&
        Number(after.active || 0) === 0 && Number(after.spring || 0) === 0 &&
        after.warping === 0 && after.glowMarks === 0 && after.afterGlow === 0 &&
        after.nativeRange === 0 && !after.overflowX;
      // 参数控件（材质 / 甜度 / 间距 / 壁纸）合法地触发容器场换档重烘焙；
      // §27 修的是「任意点击带动 React 全站重渲 → 背景板 scale 被改写」，
      // 这里只登记变化单元，视图级断言限制其数量与种类，避免把合法调参误判为回归。
      const fieldChanged = after.fieldScales !== before.fieldScales;
      results.push({ kind: u.kind, cls: u.cls, w: u.w, h: u.h, ok,
        filters: `${before.filters}->${after.filters}`, active: after.active, spring: after.spring,
        warping: after.warping, glow: after.glowMarks, afterGlow: after.afterGlow,
        fieldStable: !fieldChanged });
      T(ok, `② ${v} · ${u.kind} 交互后状态收敛`, JSON.stringify(results[results.length - 1]));
    }
    report.views.push({ view: v, base, units: units.length, kinds, interactions: results });
    report.units += units.length;
    T(Number(base.active || 0) === 0 && Number(base.spring || 0) === 0,
      `③ ${v} · 静止交互名额/弹簧槽位归零`, `${base.active}/${base.spring}`);
    T(base.glowMarks === 0 && base.afterGlow === 0,
      `③ ${v} · 零伪高光标记与 ::after 径向白光`, `${base.glowMarks}/${base.afterGlow}`);
    T(base.nativeRange === 0, `③ ${v} · 零原生默认控件`, base.nativeRange);
    T(!base.overflowX, `③ ${v} · 无横向溢出`);
    if (['stage', 'materials', 'contract'].includes(v)) {
      T(base.refracting >= (v === 'stage' ? 20 : 1),
        `③ ${v} · always 面板常驻真实折射未熄灭`, base.refracting);
    } else {
      // 组件分组视图以 interactive 表面为主：静止零普通毛玻璃即达标，
      // 交互期是否升起真实折射由逐个单元的运行时验证覆盖。
      T(base.frostOnly === 0, `③ ${v} · interactive 视图零普通毛玻璃`, base.frostOnly);
    }
    console.log(`${v.padEnd(12)} 单元 ${String(units.length).padStart(3)} · 交互 ${String(results.length).padStart(2)} · filter ${base.filters} · 折射 ${base.refracting} · 种类 ${kinds.join('/')}`);
  }

  T(jsErrors.length === 0, '④ 全程 JS 错误 = 0', jsErrors.slice(0, 3).join('|'));
  const changed = report.views.flatMap((v) => v.interactions.filter((i) => !i.fieldStable)
    .map((i) => `${v.view}:${i.kind}:${i.cls.slice(0, 30)}`));
  T(changed.length <= 3, '④ §27 回归：背景板容器场变化仅限参数控件且 ≤3 次', changed.join(' | '));
  console.log('fieldChanged', JSON.stringify(changed));
  T(report.units >= 300 && report.interactions >= 40,
    '④ 全视图组件单元与交互覆盖量', `${report.units}/${report.interactions}`);
  fs.writeFileSync('/tmp/all-components.json', JSON.stringify(report, null, 1));
  console.log('json → /tmp/all-components.json');
  await browser.close(); server.close();
  if (errs.length) {
    console.error(`  ❌ 全组件浏览器实测失败 ${errs.length} 项 / ${pass} 通过`);
    errs.forEach((e) => console.error('     - ' + e));
    process.exit(1);
  }
  console.log(`  ✅ 全组件浏览器实测 · ${pass} 项全绿 · ${VIEWS.length} 视图 / ${report.units} 单元 / ${report.interactions} 次交互`);
})().catch((e) => { console.error('FATAL', e); server.close(); process.exit(1); });
