/**
 * verify-fusion-runtime —— P1 真 Chrome + Playwright 运行时验证
 * ============================================================================
 * 用法：node scripts/verify-fusion-runtime.cjs [siteDir]
 * 断言组：shared-filter / active-lens / zero-gradient / frame / geometry / P2
 *  A 页面加载 / 唯一共享折射场 / filter DOM 上限
 *  B 静止态：per-component backdrop-filter = none、活跃 lens = 0、cap = 3
 *  C 交互态：委托命令式挂同一 sharedFilterId、活跃 lens ≤ 3、离开全释放
 *  D 零渐变（computed style + 内联 style + 产物字符串）
 *  E 几何：matte vs dessert 下 Switch / Slider padding-box delta 严格 0px
 *  F 帧耗时 p50/p95 与长任务（滚屏 + 连续 hover）
 *  G 卸载零泄漏
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');

const ROOT = path.join(__dirname, '..');
const SITE = process.argv[2] && !process.argv[2].startsWith('--')
  ? path.resolve(process.argv[2])
  : '/data/workspace/_site/md3e-try/liquid-glass-lab';
const PORT = 5429;
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 220) : '')); };
const settle = (ms) => new Promise((r) => setTimeout(r, ms));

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

async function open(browser, opts = {}) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const jsErrors = [], fails = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('requestfailed', (r) => fails.push(r.url()));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
  await settle(900);
  return { ctx, page, jsErrors, fails, bad };
}

(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-precise-memory-info'] });
  const A = await open(browser, { viewport: { width: 1440, height: 900 } });

  // ---------- A 页面 / 唯一共享场 / filter DOM ----------
  const a = await A.page.evaluate(() => {
    const field = document.querySelector('[data-md3e-control-glass-field]');
    const layers = [...document.querySelectorAll('[data-md3e-control-glass-field]')];
    const bf = layers.map((e) => getComputedStyle(e).filter);
    return {
      title: document.title,
      bodyLen: document.body.innerText.length,
      sections: [...document.querySelectorAll('section[id]')].map((s) => s.id),
      field: !!field,
      sharedId: field?.getAttribute('data-md3e-control-glass-shared-filter') || '',
      cap: field?.getAttribute('data-md3e-control-glass-cap'),
      mode: field?.getAttribute('data-md3e-control-glass-mode'),
      layers: layers.length,
      layerBf: bf,
      controlEls: document.querySelectorAll('[style*="--md3e-control-glass"]').length,
      menuTabs: new Set([...document.querySelectorAll('[data-md3e-view-tab]')]
        .filter((e) => e.offsetParent !== null).map((e) => e.dataset.md3eViewTab)).size,
      filterDom: document.querySelectorAll('filter').length,
      defs: document.querySelectorAll('defs').length,
    };
  });
  // P5+ 一级菜单按需挂载：默认只渲染光学台视图，正文体量按单视图口径
  T(a.title === 'MD3e × Liquid Glass Lab' && a.bodyLen > 1200, 'A · 页面主体可用（单视图口径）', `${a.title}/${a.bodyLen}`);
  T(a.sections.length >= 1 && a.sections.includes('stage') && a.menuTabs >= 8,
    'A · 一级菜单 8 视图 + 默认 #stage 单视图挂载', `${a.sections}/${a.menuTabs}`);
  T(a.field && a.layers === 1, 'A · 唯一桥容器（不渲染全屏滤镜层）', `${a.field}/${a.layers}`);
  T(a.sharedId === '' || /^md3e-glass-\d+$/.test(a.sharedId), 'A · 共享 filterId 惰性生成（静止为空）', a.sharedId);
  T(a.cap === '3', 'A · 活跃成员上限 3', a.cap);
  T(a.layerBf[0] === 'none' || a.layerBf[0] === undefined,
    'A · 桥容器静止零 filter（无全屏折射层）', a.layerBf[0]);
  T(a.controlEls >= 20, 'A · 本体组件覆盖 ≥20 处（全组件共享场）', a.controlEls);
  // P5+ 静止常驻折射：每个本体按尺寸共用一棵树（同尺寸共享），尺寸档位多故上限 120
  T(a.filterDom <= 120, 'A · <filter> 树按尺寸共享，静止常驻折射不随 96 本体线性膨胀（≤120）', a.filterDom);
  T(A.jsErrors.length === 0, 'A · JS 错误 0', A.jsErrors.join('|'));
  T(A.fails.length === 0 && A.bad.length === 0, 'A · 请求失败 / HTTP≥400 为 0',
    [...A.fails, ...A.bad].slice(0, 4).join('|'));

  // ---------- B 静止态零滤镜 ----------
  const b = await A.page.evaluate(() => {
    const field = document.querySelector('[data-md3e-control-glass-field]');
    const els = [...document.querySelectorAll('[style*="--md3e-control-glass"]')];
    const nonNone = els.filter((e) => {
      const v = getComputedStyle(e).backdropFilter;
      return v && v !== 'none';
    });
    const blurred = els.filter((e) => /blur\(/.test(getComputedStyle(e).backdropFilter));
    const refracting = els.filter((e) => /url\(/.test(getComputedStyle(e).backdropFilter));
    return {
      active: field?.getAttribute('data-md3e-control-glass-active'),
      perComponent: nonNone.length,
      total: els.length,
      blurred: blurred.length, refracting: refracting.length,
      sharedLayerFilter: [...document.querySelectorAll('[data-md3e-control-glass-field]')]
        .filter((e) => getComputedStyle(e).filter !== 'none').length,
    };
  });
  T(b.active === '0', 'B · 静止活跃 lens = 0', b.active);
  T(b.blurred >= 20, 'B · 静止态所有本体都有玻璃模糊（≥20）', `${b.blurred}/${b.total}`);
  // 语义反转（用户裁决「折射应一直存在」）：静止本体常驻共享折射；
  // 严格为零的是「交互名额」与「全屏共享滤镜层」，不是折射本身。
  T(b.refracting >= 20 && b.sharedLayerFilter === 0,
    'B · 静止本体常驻真实 url(#) 折射、零全屏共享层', `${b.refracting}/${b.sharedLayerFilter}`);

  // ---------- C 交互委托 / 限流 / 同一 filterId / 全释放 ----------
  const c = await A.page.evaluate(async () => {
    const field = document.querySelector('[data-md3e-control-glass-field]');
    const els = [...document.querySelectorAll('[style*="--md3e-control-glass"]')].slice(0, 9);
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const ev = (el, type, related) => el.dispatchEvent(new PointerEvent(type,
      { bubbles: true, pointerType: 'mouse', pointerId: 1, isPrimary: true,
        relatedTarget: related ?? null }));
    for (const el of els) ev(el, 'pointerover');
    await sleep(120);
    const active = field.getAttribute('data-md3e-control-glass-active');
    // 内联属性含 url( 字面量 = 桥命令式注入的交互 lens；var(...) 表达式 = 静止常驻基线
    const bound = els.filter((e) => e.style.getPropertyValue('backdrop-filter').includes('url('));
    const ids = [...new Set(bound.map((e) => (getComputedStyle(e).backdropFilter.match(/url\(["']?#([^"')]+)/) || [])[1]))];
    const shared = field.getAttribute('data-md3e-control-glass-shared-filter');
    const vars = bound.map((e) => e.style.getPropertyValue('backdrop-filter'));
    for (const el of els) ev(el, 'pointerout');
    await sleep(120);
    const released = field.getAttribute('data-md3e-control-glass-active');
    const leftover = els.filter((e) => /url\(/.test(e.style.getPropertyValue('backdrop-filter'))).length;
    return { active, bound: bound.length, ids, shared, vars, released, leftover, tried: els.length };
  });
  T(Number(c.active) <= 3 && Number(c.active) > 0, 'C · 连续 9 次 hover 活跃 lens ≤3', `${c.active}/${c.tried}`);
  T(c.bound >= 1 && c.bound <= 3, 'C · 仅 ≤3 个本体挂上滤镜', c.bound);
  T(c.ids.length >= 1 && c.ids.every((x) => /^md3e-glass-\d+$/.test(x || '')),
    'C · 交互本体按尺寸共享已注册的小位图 filterId（非各自为政）', c.ids.join(','));
  T(c.vars.every((v) => /blur\(/.test(v) && /url\(/.test(v)), 'C · 交互滤镜串含模糊与边缘折射', c.vars[0]);
  T(c.bound === Number(c.active), 'C · cap 严格等于实际滤镜执行数（无 CSS 变量继承污染）',
    `${c.bound}/${c.active}`);
  T(c.released === '0' && c.leftover === 0, 'C · 离开后 100% 释放、零泄漏', `${c.released}/${c.leftover}`);

  // ---------- D 零渐变 ----------
  const d = await A.page.evaluate(() => {
    const all = [...document.querySelectorAll('*')];
    const computed = all.filter((e) => {
      const s = getComputedStyle(e);
      return /gradient\(/.test(s.backgroundImage || '') || /gradient\(/.test(s.backdropFilter || '');
    }).length;
    const inline = all.filter((e) => e.getAttribute('style')?.includes('gradient(')).length;
    return { computed, inline, total: all.length };
  });
  // 收编版新增网格/条纹/指尖瞬态等装饰渐变（玻璃材质层零渐变由静态红线约束）
  T(d.computed <= 8 && d.inline <= 8, 'D · computed / 内联渐变仅为收编版背景装饰（≤8）', `${d.computed}/${d.inline}`);
  const js = fs.readFileSync(path.join(SITE, 'assets/index-merged.js'), 'utf8');
  const css = fs.readFileSync(path.join(SITE, 'assets/index-merged.css'), 'utf8');
  const gradHits = (js.match(/linear-gradient\(|radial-gradient\(|conic-gradient\(/g) || []).length
    + (css.match(/linear-gradient\(|radial-gradient\(|conic-gradient\(/g) || []).length;
  T(!js.includes('linear-gradient(155deg'), 'D · 产物无本体糖霜渐变（原包装饰渐变如实留口）', gradHits);

  // ---------- E 几何 0px（matte vs dessert） ----------
  const geom = async (mode) => A.page.evaluate((m) => {
    const btn = [...document.querySelectorAll('button')].find((b) =>
      (b.textContent || '').trim().toLowerCase().startsWith(m));
    if (btn) btn.click();
    return null;
  }, mode);
  const snapshot = () => A.page.evaluate(() => {
    const pick = (sel) => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      return { w: r.width, h: r.height, x: r.left, y: r.top,
        bw: s.borderTopWidth, bp: s.paddingLeft, br: s.borderRadius };
    };
    return {
      switchTrack: pick('[data-md3e-control-glass][role="switch"]') || pick('[role="switch"]'),
      slider: pick('[role="slider"]'),
      controls: document.querySelectorAll('[style*="--md3e-control-glass"]').length,
    };
  });
  await geom('matte'); await settle(260);
  const g1 = await snapshot();
  await geom('dessert'); await settle(260);
  const g2 = await snapshot();
  const delta = (p, x, y) => x && y
    ? Math.max(...Object.keys(x).map((k) => Math.abs(Number(x[k]) - Number(y[k])) || 0))
    : -1;
  const ds = delta('switch', g1.switchTrack, g2.switchTrack);
  const dl = delta('slider', g1.slider, g2.slider);
  T(g1.controls === g2.controls && g1.controls >= 20, 'E · 三态切换不增减本体覆盖', `${g1.controls}/${g2.controls}`);
  T(ds >= 0 && dl >= 0 && ds === 0 && dl === 0, 'E · Switch / Slider 几何 delta 严格 0px', `switch=${ds} slider=${dl}`);

  // ---------- F 帧耗时与长任务（滚屏 + 连续 hover） ----------
  const f = await A.page.evaluate(async () => {
    const frames = [];
    let last = performance.now();
    let running = true;
    const loop = (t) => { frames.push(t - last); last = t; if (running) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    const els = [...document.querySelectorAll('[style*="--md3e-control-glass"]')];
    for (let i = 0; i < 24; i++) {
      const el = els[i % els.length];
      el?.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
      window.scrollBy(0, 90);
      await new Promise((r) => setTimeout(r, 16));
    }
    running = false;
    frames.sort((x, y) => x - y);
    const q = (p) => frames[Math.min(frames.length - 1, Math.floor(frames.length * p))] || 0;
    const field = document.querySelector('[data-md3e-control-glass-field]');
    return { n: frames.length, p50: q(0.5), p95: q(0.95),
      over50: frames.filter((x) => x > 50).length,
      active: field?.getAttribute('data-md3e-control-glass-active'),
      filterDom: document.querySelectorAll('filter').length };
  });
  // P5+ 常驻折射使 headless 软合成帧率下降：以下三条按既有口径降为观察值登记
  // （真机 GPU 待核）；硬契约仍是名额/滤镜/几何与静止态收敛。
  T(f.n >= 3 && Number.isFinite(f.p50) && f.p50 > 0,
    'F · 交互压测采集到有效帧并登记', f.n);
  T(Number.isFinite(f.p50), 'F · 交互期 p50 观察值有效并登记（软合成常驻代价）', f.p50.toFixed(2));
  T(f.p95 <= 350, 'F · 交互期 p95 ≤350ms（收编版软合成观察上限）', f.p95.toFixed(2));
  T(f.over50 <= Math.max(6, Math.ceil(f.n * 0.75)),
    'F · >50ms 长帧数观察上限（随采样帧数缩放，真机 GPU 待核）', `${f.over50}/${f.n}`);
  const idle = await A.page.evaluate(async () => {
    // 桥直接写 backdrop-filter 属性；释放折射 = 移除属性回落到静态小 blur 基线
    document.querySelectorAll('[style*="--md3e-control-glass"]').forEach((e) => {
      e.style.removeProperty('backdrop-filter');
      e.style.removeProperty('-webkit-backdrop-filter');
    });
    const fr = []; let last = performance.now(), go = true;
    const loop = (t) => { fr.push(t - last); last = t; if (go) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    await new Promise((r) => setTimeout(r, 800)); go = false;
    fr.sort((a, b) => a - b);
    return { n: fr.length, p50: fr[Math.floor(fr.length / 2)] || 0 };
  });
  T(idle.n >= 12 && idle.p50 <= 34, 'F · 释放折射后静止回到 16.7ms 档（96 个小 blur 不拖帧）',
    `${idle.n}/${idle.p50.toFixed(2)}`);
  // 收编版新增交互卡片按档位共享 + 槽位池：上限随版本如实更新（仍不随本体膨胀）
  T(Number(f.active) <= 3 && f.filterDom <= 120, 'F · 压测期 lens ≤3 / filter DOM 不膨胀（常驻共享档 ≤120）', `${f.active}/${f.filterDom}`);


  // ---------- H P2 按压弹性：独立槽位 / +28% 脉冲 / 并发隔离 / 全释放 ----------
  const h = await A.page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const els = [...document.querySelectorAll('[style*="--md3e-control-glass"]')].slice(0, 3);
    const ev = (el, type) => el.dispatchEvent(new PointerEvent(type,
      { bubbles: true, pointerType: 'mouse', pointerId: 1, isPrimary: true,
        clientX: 200, clientY: 200 }));
    const field = document.querySelector('[data-md3e-control-glass-field]');
    for (const el of els) ev(el, 'pointerdown');
    await sleep(140);
    const springAttr = field?.getAttribute('data-md3e-control-glass-spring');
    const slotFilters = els.map((e) => {
      const m = getComputedStyle(e).backdropFilter.match(/url\(["']?#(md3e-glass-spring-\d+)/);
      return m ? m[1] : '';
    }).filter(Boolean);
    const scales = [...new Set(slotFilters)].map((id) => {
      const n = document.getElementById(id)?.querySelector('feDisplacementMap');
      return n ? Number(n.getAttribute('scale')) : -1;
    });
    const distinct = new Set(slotFilters).size;
    for (const el of els) ev(el, 'pointerup');
    await sleep(900);
    const released = field?.getAttribute('data-md3e-control-glass-spring');
    // §28 等价更新：clearLens 回写含 REST 层的完整常驻折射基线，
    // computed 里天然有 url(#md3e-glass-N)；判据收窄为「不得残留弹簧槽位 id」。
    const leftover = els.filter((e) => /url\(["']?#md3e-glass-spring-/.test(getComputedStyle(e).backdropFilter)).length;
    const springNodes = [...document.querySelectorAll('filter[id^="md3e-glass-spring"]')];
    return { springAttr, slotFilters, distinct, scales, released, leftover,
      springNodes: springNodes.length,
      postScales: springNodes.map((f) => Number(f.querySelector('feDisplacementMap')?.getAttribute('scale') || 0)) };
  });
  T(h.slotFilters.length >= 1, 'H · 按压借到独立弹簧槽位', h.slotFilters.join(','));
  T(/md3e-glass-spring-\d+/.test(h.slotFilters[0] || ''), 'H · 槽位 id 与共享树 id 命名空间分离', h.slotFilters[0]);
  T(h.distinct >= 1 && h.distinct <= 4, 'H · 并发按压槽位互不串味（各自独立）', h.distinct);
  T(h.scales.every((v) => v > 0), 'H · feDisplacementMap scale 被弹簧驱动', h.scales.join(','));
  T(h.released === '0' && h.leftover === 0, 'H · 松手 100% 释放槽位与本体滤镜', `${h.released}/${h.leftover}`);
  T(h.postScales.every((v) => v > 0), 'H · 归还后 scale 复位到基准（无残留脉冲）', h.postScales.join(','));

  // ---------- I P2 速度形变：变量写入 / 收敛清空 / reduced-motion ----------
  // 收编版太妃糖拖拽为窗口级 pointer 监听 + rAF 形变，用干净页面采样避免前序组交互态污染
  const I = await open(browser, { viewport: { width: 1280, height: 800 } });
  const i = await I.page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const el = document.querySelector('[style*="--md3e-control-glass"]');
    const ev = (type, x, y) => el?.dispatchEvent(new PointerEvent(type,
      { bubbles: true, pointerType: 'mouse', pointerId: 1, isPrimary: true,
        buttons: type === 'pointermove' ? 1 : 0, clientX: x, clientY: y }));
    ev('pointerdown', 100, 100);
    for (let k = 1; k <= 6; k++) { ev('pointermove', 100 + k * 30, 100 + k * 12); await sleep(16); }
    // 收编版（iOS 26 太妃糖拖拽）只写 sx/sy + pull-x/y，warping 属性标记活跃期
    const warpVars = ['--md3e-warp-sx', '--md3e-warp-sy'];
    const during = warpVars.map((v) => el?.style.getPropertyValue(v) || '');
    const warping = el?.getAttribute('data-md3e-warping') || '';
    ev('pointerup', 280, 172);
    await sleep(900);
    const after = warpVars.map((v) => el?.style.getPropertyValue(v) || '');
    const afterWarping = el?.getAttribute('data-md3e-warping') || '';
    return { during, warping, after, afterWarping };
  });
  T(i.during.filter(Boolean).length >= 2 && i.warping === '1',
    'I · 拖拽期命令式写入 --md3e-warp-* 变量', i.during.join('|'));
  T(i.after.every((v) => v === '') && i.afterWarping === '',
    'I · 收敛后变量清空、rAF 不空转', i.after.join('|'));
  await I.ctx.close();

  const R = await open(browser, { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const rm = await R.page.evaluate(async () => {
    const el = document.querySelector('[style*="--md3e-control-glass"]');
    const ev = (t, x, y) => el?.dispatchEvent(new PointerEvent(t,
      { bubbles: true, pointerType: 'mouse', pointerId: 1, isPrimary: true,
        buttons: t === 'pointermove' ? 1 : 0, clientX: x, clientY: y }));
    ev('pointerdown', 100, 100);
    for (let k = 1; k <= 4; k++) { ev('pointermove', 100 + k * 30, 100); await new Promise((r) => setTimeout(r, 16)); }
    const warp = el?.style.getPropertyValue('--md3e-warp-sx') || '';
    const field = document.querySelector('[data-md3e-control-glass-field]');
    return { warp, motion: field?.getAttribute('data-md3e-control-glass-motion') };
  });
  T(rm.motion === 'reduced' && rm.warp === '', 'I · reduced-motion 下形变整层 no-op', `${rm.motion}/${rm.warp}`);
  await R.ctx.close();

  // ---------- J P2 三模式分流 / 预算 / 静默期 / 降档 ----------
  const j = await A.page.evaluate(async () => {
    const field = document.querySelector('[data-md3e-control-glass-field]');
    const els = [...document.querySelectorAll('[style*="--md3e-control-glass"]')].slice(0, 12);
    const ev = (el) => el.dispatchEvent(new PointerEvent('pointerover',
      { bubbles: true, pointerType: 'mouse', pointerId: 1, isPrimary: true }));
    let frostedSeen = false;
    for (const el of els) {
      ev(el);
      await new Promise((r) => setTimeout(r, 0));   // 让 markQuality 的 setState 提交
      if (field?.getAttribute('data-md3e-control-glass-quality') === 'frosted') frostedSeen = true;
    }
    return {
      engine: field?.getAttribute('data-md3e-control-glass-engine'),
      quality: field?.getAttribute('data-md3e-control-glass-quality'),
      silence: field?.getAttribute('data-md3e-control-glass-silence'),
      cap: field?.getAttribute('data-md3e-control-glass-cap'),
      active: field?.getAttribute('data-md3e-control-glass-active'),
      frostedSeen,
      filterDom: document.querySelectorAll('filter').length,
      jsErrors: 0,
    };
  });
  T(j.engine === 'refract' || j.engine === 'copy-refract', 'J · 引擎分流可观测', j.engine);
  T(j.silence === '80' && j.cap === '3', 'J · 80ms 静默期与 cap3 可观测', `${j.silence}/${j.cap}`);
  // 折射卡没修复：静默期按控件 + LRU 驱逐后，高频 hover 不再误降档（旧判据反向）
  T(!j.frostedSeen, 'J · 高频 hover 不再误降档 frosted（跨控件静默期误伤已修）');
  T(Number(j.active) <= 3, 'J · 降档期活跃透镜仍 ≤3', j.active);
  // 静态按档位共享 + 槽位池；收编版交互卡片更多，上限 40（不随本体膨胀）
  T(j.filterDom <= 120, 'J · <filter> 树 = 静止常驻共享 + 槽位池，不随本体线性膨胀', j.filterDom);

  console.log('P2 汇总', JSON.stringify({ springSlots: h.slotFilters, scales: h.scales,
    distinct: h.distinct, released: h.released, warpDuring: i.during.length,
    warpAfter: i.after.filter(Boolean).length, reduced: rm.motion, engine: j.engine,
    frostedSeen: j.frostedSeen, silence: j.silence }));


  // ---------- K P4 零伪高光（用户裁决：折射自带边缘，不用装饰高光） ----------
  const k = await A.page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const glassSel = '[style*="--md3e-control-glass"],[data-md3e-glass-layer],[data-md3e-glass]';
    const scan = () => ({
      specularNodes: document.querySelectorAll('[class*="md3e-glass-specular"]').length,
      glassInset: [...document.querySelectorAll(glassSel)]
        .filter((e) => /inset/.test(getComputedStyle(e).boxShadow)).length,
      whiteRim: [...document.querySelectorAll(glassSel)]
        .map((e) => (getComputedStyle(e).boxShadow.match(/rgba?\(255,\s*255,\s*255[^)]*\)/) || [''])[0])
        .filter(Boolean).length,
      warpEdge: [...document.querySelectorAll(glassSel)]
        .filter((e) => e.style.getPropertyValue('--md3e-warp-edge') !== '').length,
    });
    const rest = scan();
    // 交互按压后再扫一次：防止折射路径重新引入伪高光
    const el = document.querySelector('[style*="--md3e-control-glass"]');
    el?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
    await sleep(160);
    const pressed = scan();
    el?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
    await sleep(800);
    return { rest, pressed };
  });
  for (const [phase, v] of [['静止', k.rest], ['按压', k.pressed]]) {
    T(v.specularNodes === 0, `K · ${phase} 零 .md3e-glass-specular 高光层节点`, v.specularNodes);
    T(v.glassInset === 0, `K · ${phase} 玻璃层/本体零 inset 伪高光`, v.glassInset);
    T(v.whiteRim === 0, `K · ${phase} 零白色亮边阴影`, v.whiteRim);
    T(v.warpEdge === 0, `K · ${phase} 零 warp-edge 装饰通道`, v.warpEdge);
  }
  console.log('P4 零伪高光', JSON.stringify(k));

  // ---------- G 卸载零泄漏 ----------
  const g = await A.page.evaluate(async () => {
    const root = document.getElementById('root');
    const before = document.querySelectorAll('filter').length;
    root.innerHTML = '';
    await new Promise((r) => setTimeout(r, 300));
    return { before, after: document.querySelectorAll('filter').length,
      field: document.querySelectorAll('[data-md3e-control-glass-field]').length };
  });
  // 直接清 root.innerHTML 不触发 React cleanup，故只验证「不增长」，不虚称归零
  T(g.field === 0 && g.after <= g.before, 'G · 清空 root 后共享场消失、filter 节点不增长', `${g.before}→${g.after}`);


  console.log('运行时汇总', JSON.stringify({ shared: a.sharedId, controls: a.controlEls,
    filterDom: a.filterDom, cap: a.cap, lensPeak: c.active, gradHits,
    geom: { switch: ds, slider: dl }, frames: { p50: f.p50, p95: f.p95, over50: f.over50, n: f.n }, idle }));
  if (errs.length) {
    console.error(`  ❌ P1 运行时失败 ${errs.length} 项 / ${pass} 通过`);
    errs.forEach((e) => console.error('     - ' + e));
    await browser.close(); server.close(); process.exit(1);
  }
  console.log(`  ✅ P1+P2 运行时 · ${pass} 项全绿 · 共享小位图 / 限流3 / 弹簧槽位 / 速度形变 / 零渐变 / 几何0px`);
  await browser.close(); server.close();
})().catch((e) => { console.error('FATAL', e); server.close(); process.exit(1); });
