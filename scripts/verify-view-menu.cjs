/**
 * verify-view-menu —— 一级菜单按需挂载 + MD3 对称按压形变 + 多组件性能回归
 * 用法：node scripts/verify-view-menu.cjs [siteDir]
 *
 * 契约（用户裁决：MD3 不能照搬 iOS 液滴拉伸；一级菜单选组件省性能）：
 *  ① 一级菜单 8 项，选中视图才挂载，其余零 DOM / 零常驻折射 / 零 filter 树；
 *  ② 轨道型（switch / slider / 含瞬态拇指）拖拽**完全不形变**：
 *     不写 --md3e-pull-x/y、不写 --md3e-warp-sx/sy（组件自身驱动 thumb 沿轨道）；
 *  ③ 按钮型按 MD3 语义中心对称微胀：pull 恒 0、sx===sy、松手彻底清除；
 *  ④ 8 个视图逐个切换：JS 错误 0、filter DOM 不膨胀、旧树即时回收、透明降低/matte 降级；
 *  ⑤ 默认视图节点 / filter 树显著低于「全挂载」基线；帧数据如实登记待真机核。
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');

const SITE = process.argv[2] && !process.argv[2].startsWith('--')
  ? path.resolve(process.argv[2])
  : '/data/workspace/_site/md3e-try/liquid-glass-lab';
const PORT = 5477;
const VIEWS = ['stage', 'materials', 'interactive', 'expressive', 'm3', 'typography', 'system', 'contract'];
const COMPONENT_VIEWS = ['interactive', 'expressive', 'm3', 'typography', 'system'];
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 240) : '')); };
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

const SNAP = () => {
  const all = [...document.querySelectorAll('*')];
  const bf = (e) => getComputedStyle(e).backdropFilter || '';
  const field = document.querySelector('[data-md3e-control-glass-field]');
  return {
    view: document.querySelector('[data-md3e-view]')?.getAttribute('data-md3e-view'),
    sections: [...document.querySelectorAll('section[id]')].map((s) => s.id),
    nodes: all.length,
    rest: document.querySelectorAll('[data-md3e-control-glass-resting]').length,
    refracting: all.filter((e) => /url\(/.test(bf(e))).length,
    frost: all.filter((e) => /blur\(/.test(bf(e)) && !/url\(/.test(bf(e))).length,
    filters: document.querySelectorAll('filter').length,
    filterIds: [...document.querySelectorAll('filter')].map((f) => f.id),
    trans: document.querySelectorAll('[style*="--md3e-control-glass-transient"]').length,
    active: field?.getAttribute('data-md3e-control-glass-active'),
    spring: field?.getAttribute('data-md3e-control-glass-spring'),
    warping: [...document.querySelectorAll('[data-md3e-warping]')].map((e) => ({
      pullX: e.style.getPropertyValue('--md3e-pull-x'),
      pullY: e.style.getPropertyValue('--md3e-pull-y'),
      sx: e.style.getPropertyValue('--md3e-warp-sx'),
      sy: e.style.getPropertyValue('--md3e-warp-sy'),
      track: e.matches('[role="switch"],[role="slider"]') ||
        e.querySelector('[role="switch"],[role="slider"],[style*="--md3e-control-glass-transient"]') != null,
    })),
    tabs: [...document.querySelectorAll('[data-md3e-view-tab]')]
      .filter((e) => e.offsetParent !== null).map((e) => e.dataset.md3eViewTab),
    bodyLen: document.body.innerText.length,
  };
};

const visibleTarget = (sel) => {
  const e = [...document.querySelectorAll(sel)].find((x) => {
    const r = x.getBoundingClientRect();
    return r.width > 8 && r.height > 8 && r.top >= 0 && r.bottom <= innerHeight &&
      r.left >= 0 && r.right <= innerWidth;
  });
  if (!e) return null;
  const r = e.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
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

  const def = await page.evaluate(SNAP);
  console.log('default', JSON.stringify({ ...def, filterIds: undefined }));
  const uniqTabs = [...new Set(def.tabs)];
  T(uniqTabs.length === VIEWS.length && VIEWS.every((v) => uniqTabs.includes(v)),
    '① 一级菜单 8 项齐备（光学台/材质/5 组件分组/契约）', uniqTabs.join(','));
  T(def.view === 'stage' && def.sections.length === 1 && def.sections[0] === 'stage',
    '① 默认只挂光学台视图（其余零 DOM）', `${def.view}:${def.sections}`);
  // 全挂载基线（上一轮实测 1990 节点 / 86 filter 树）
  T(def.nodes <= 1000 && def.filters <= 50,
    '⑤ 默认视图节点与 filter 树显著低于全挂载基线', `${def.nodes}/${def.filters}`);
  T(def.refracting >= 20 && def.frost === 0,
    '⑤ 默认视图仍常驻真实折射、零普通毛玻璃', `${def.refracting}/${def.frost}`);

  const switchView = async (v) => {
    await page.evaluate((v) => {
      const t = [...document.querySelectorAll('[data-md3e-view-tab]')]
        .find((e) => e.dataset.md3eViewTab === v && e.offsetParent !== null);
      t?.click();
    }, v);
    await page.waitForTimeout(750);
    return page.evaluate(SNAP);
  };

  const snaps = {};
  for (const v of VIEWS) {
    const a = await switchView(v);
    snaps[v] = a;
    console.log(v, JSON.stringify({ view: a.view, sections: a.sections, nodes: a.nodes,
      rest: a.rest, filters: a.filters, trans: a.trans, refracting: a.refracting, warp: a.warping.length }));
    T(a.view === v, `④ 一级菜单切换到 ${v} 生效`, a.view);
    T(a.sections.length >= 1 && (v === 'stage' ? a.sections.includes('stage')
      : v === 'materials' ? a.sections.includes('materials')
      : v === 'contract' ? a.sections.includes('architecture')
      : a.sections.includes('components')),
      `④ ${v} 只挂载本视图 section`, a.sections.join(','));
    T(a.filters <= 120, `④ ${v} · filter DOM 不膨胀（≤120）`, a.filters);
    T(a.rest <= 160, `④ ${v} · 常驻折射按尺寸共享（≤160）`, a.rest);
    T(Number(a.active) <= 3 && Number(a.spring) === 0,
      `④ ${v} · 切换后交互名额与弹簧槽位全归还`, `${a.active}/${a.spring}`);
    T(a.warping.length === 0, `④ ${v} · 切换后零残留形变`, a.warping.length);
    T(a.frost === 0, `④ ${v} · 零普通毛玻璃`, a.frost);
  }
  // 旧视图树即时回收：轻量视图的 filter 数必须远小于最重视图
  const heavy = Math.max(...Object.values(snaps).map((a) => a.filters));
  T(snaps.materials.filters <= 10 && snaps.contract.filters <= 10 && heavy >= 20,
    '④ 轻量视图旧 filter 树即时回收（不累积）', `${snaps.materials.filters}/${snaps.contract.filters}/${heavy}`);

  // ---------- ②③ 形变回归：轨道型零形变、按钮型中心对称 ----------
  const gesture = async (box) => {
    if (!box) return null;
    await page.mouse.move(box.x, box.y);
    await page.mouse.down();
    await page.waitForTimeout(160);
    await page.mouse.move(box.x + 60, box.y + 6, { steps: 6 });
    await page.waitForTimeout(220);
    const during = await page.evaluate(SNAP);
    await page.mouse.up();
    await page.mouse.move(5, 5);
    // 弹簧收敛在低帧率软合成下可能超过固定等待；改成条件等待（语义仍是「松手彻底清除」）
    try {
      await page.waitForFunction(() => document.querySelectorAll('[data-md3e-warping]').length === 0,
        null, { timeout: 3000 });
    } catch { /* 由 after 断言兜底 */ }
    await page.waitForTimeout(120);
    const after = await page.evaluate(SNAP);
    return { during, after };
  };
  const num = (v) => Number.parseFloat(String(v || '0')) || 0;

  for (const v of ['stage', 'interactive', 'expressive', 'm3', 'typography', 'system']) {
    await switchView(v);
    for (const sel of ['[role="slider"]', '[role="switch"]']) {
      const box = await page.evaluate(visibleTarget, sel);
      if (!box) continue;
      const g = await gesture(box);
      const trackWarp = g.during.warping.filter((w) => w.track);
      T(trackWarp.length === 0, `② ${v} · ${sel} 轨道型拖拽零形变（不照搬液滴拉伸）`,
        JSON.stringify(trackWarp.slice(0, 2)));
      T(g.during.warping.every((w) => Math.abs(num(w.pullX)) < 0.01 && Math.abs(num(w.pullY)) < 0.01),
        `② ${v} · ${sel} 拖拽零方向性位移`, JSON.stringify(g.during.warping.slice(0, 2)));
      T(g.after.warping.length === 0, `② ${v} · ${sel} 松手形变彻底清除`, g.after.warping.length);
    }
    // 按钮型：MD3 中心对称微胀
    const bb = await page.evaluate(visibleTarget, 'button:not([data-md3e-view-tab])');
    if (bb) {
      const g = await gesture(bb);
      T(g.during.warping.every((w) => Math.abs(num(w.pullX)) < 0.01 && Math.abs(num(w.pullY)) < 0.01 &&
        Math.abs(num(w.sx) - num(w.sy)) < 0.001),
        `③ ${v} · 按钮中心对称微胀、零 pull`, JSON.stringify(g.during.warping.slice(0, 2)));
      T(g.after.warping.length === 0, `③ ${v} · 按钮松手收敛`, g.after.warping.length);
    }
    // 瞬态 clear drop：按压小球仍有边缘折射 + 1.55× 放大（CSS 变量传递，居中不偏上）
    const tb = await page.evaluate(visibleTarget, '[style*="--md3e-control-glass-transient"]');
    if (tb) {
      // §28：软合成高负载下上一手势的弹簧槽位可能仍在 720ms 兜底内，
      // 先确定性等到 spring=0 再按压，避免把时序抖动误判为实现回归。
      await page.waitForFunction(() => document.querySelector('[data-md3e-control-glass-field]')
        ?.getAttribute('data-md3e-control-glass-spring') === '0', null, { timeout: 4000 }).catch(() => {});
      await page.waitForTimeout(200);
      await page.mouse.move(tb.x, tb.y); await page.mouse.down(); await page.waitForTimeout(900);
      const drop = await page.evaluate(() => {
        const els = [...document.querySelectorAll('[style*="--md3e-control-glass-transient"]')];
        const hit = els.filter((e) => /url\(/.test(getComputedStyle(e).backdropFilter || ''));
        return hit.map((e) => ({ bf: e.style.getPropertyValue('backdrop-filter'),
          scale: e.style.getPropertyValue('--md3e-transient-drop-scale') || e.style.getPropertyValue('scale'), cls: String(e.className || '').slice(0, 50),
          dropId: e.dataset.md3eTransientDropId, rest: e.dataset.md3eControlGlassRest }));
      });
      console.log('drop', v, JSON.stringify(drop), 'state', await page.evaluate(() => {
        const f = document.querySelector('[data-md3e-control-glass-field]');
        return `${f?.getAttribute('data-md3e-control-glass-active')}/${f?.getAttribute('data-md3e-control-glass-spring')}`;
      }));
      const drops = drop.filter((d) => d.scale === '1.55' || d.dropId);
      T(drops.length >= 1 && drops.every((d) => /url\(/.test(d.bf) && !/blur\(/.test(d.bf)),
        `③ ${v} · 瞬态小球按压 clear drop 边缘折射（无 blur）`, JSON.stringify(drops));
      T(drop.some((d) => d.scale === '1.55'), `③ ${v} · 小球按下 1.55× 放大`, JSON.stringify(drop));
      await page.mouse.up(); await page.waitForTimeout(850);
    }
  }

  // 性能观察值（headless 软合成，真机 GPU 待核）
  await switchView('stage');
  const frames = await page.evaluate(async () => {
    const a = []; let last = performance.now(), go = true;
    const loop = (t) => { a.push(t - last); last = t; if (go) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    await new Promise((r) => setTimeout(r, 1200)); go = false;
    a.sort((x, y) => x - y);
    return { n: a.length, p50: a[Math.floor(a.length / 2)], p95: a[Math.floor(a.length * 0.95)] };
  });
  console.log('frames', JSON.stringify(frames));
  T(frames.n >= 4 && frames.p50 > 0, '⑤ 默认视图静止帧观察值有效并登记', `${frames.n}/${frames.p50}`);
  T(jsErrors.length === 0, '④ 全程 JS 错误 = 0', jsErrors.slice(0, 2).join('|'));
  T(bad.length === 0, '④ HTTP≥400 = 0', bad.slice(0, 2).join('|'));

  await page.screenshot({ path: '/data/workspace/view-menu-preview.png', fullPage: false });
  await browser.close(); server.close();
  if (errs.length) {
    console.error(`  ❌ 一级菜单 / 形变 / 性能验证失败 ${errs.length} 项 / ${pass} 通过`);
    errs.forEach((e) => console.error('     - ' + e));
    process.exit(1);
  }
  console.log(`  ✅ 一级菜单 / 形变 / 性能验证 · ${pass} 项全绿 · 8 视图按需挂载 / 轨道零液滴拉伸 / 按钮中心对称 / 无残留`);
})().catch((e) => { console.error('FATAL', e); server.close(); process.exit(1); });
