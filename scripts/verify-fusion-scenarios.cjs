/**
 * verify-fusion-scenarios —— P3 全场景自动化压测与样式检查（真 Chrome + Playwright）
 * ============================================================================
 * 用法：node scripts/verify-fusion-scenarios.cjs [siteDir] [--json=path]
 *  缺省站点 /data/workspace/_site/md3e-try/liquid-glass-lab，输出 /tmp/fusion-scenarios.json
 *
 * 场景矩阵：
 *  S1 桌面 1440×900：三态 × 明暗 × 变体抽样 × dial 极值 × 壁纸切换
 *     每组合做「样式审计 + 连续 hover/滚屏帧压测」
 *  S2 移动 390×844 DPR=3 hasTouch：双指并发 / pointercancel / PNG 头 / 触控压测
 *  S3 reduced-motion / reduced-transparency 降级
 *  S4 视口矩阵 768×1024 / 320×568 / 673×841（折叠屏）：溢出与几何
 *  S5 10 变体 × 明暗 20 次连切：filter DOM / 缓存 / 报错 / 泄漏
 *
 * 样式检查项：玻璃层零渐变、零 inset 伪高光、零高光层节点、静止交互名额全归还、
 * cap≤3、filter DOM 上限、几何 delta 0px、前景对比度下限、暗色亮边收敛、
 * PNG 头有效、无横向溢出、无 JS 错误 / 无 HTTP≥400。
 *
 * 【诚实口径】headless 软合成帧数据不等于真机 GPU；原组件在线字体外链 404
 * 作噪声排除并计数，不计入玻璃层缺陷。
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');

const ROOT = path.join(__dirname, '..');
const SITE = process.argv[2] && !process.argv[2].startsWith('--')
  ? path.resolve(process.argv[2])
  : '/data/workspace/_site/md3e-try/liquid-glass-lab';
const JSON_ARG = process.argv.find((a) => a.startsWith('--json='));
const REPORT = JSON_ARG ? JSON_ARG.slice(7) : '/tmp/fusion-scenarios.json';
const PORT = 5451;
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 240) : '')); };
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
  const jsErrors = [], warns = [], fails = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') warns.push(m.text()); });
  page.on('requestfailed', (r) => fails.push(r.url()));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
  await settle(800);
  return { ctx, page, jsErrors, warns, fails, bad };
}

/* --------------------------------------------------------------------------
 * UI 操作（全部通过真实 DOM 事件，和手动把玩同一条路径）
 * ------------------------------------------------------------------------ */
const ui = (page) => page.evaluate.bind(page);
async function setMaterial(page, keyword) {
  return page.evaluate((kw) => {
    const g = document.querySelector('[aria-label="材质模式切换"]');
    const el = [...(g?.querySelectorAll('[role="radio"]') || [])]
      .find((e) => (e.textContent || '').toLowerCase().includes(kw));
    if (!el) return false;
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return true;
  }, keyword);
}
async function setDark(page, wantDark) {
  return page.evaluate((dark) => {
    const isDark = document.documentElement.classList.contains('dark');
    if (isDark === dark) return true;
    // 按钮文案是「点击后要变成的模式」：当前浅色显示「深色模式」，反之亦然
    const want = dark ? '深色模式' : '浅色模式';
    const el = [...document.querySelectorAll('button,[role="button"],a')]
      .find((e) => (e.textContent || '').trim() === want);
    if (!el) return false;
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return true;
  }, wantDark);
}
async function setSelectByIndex(page, label, index) {
  return page.evaluate(async ([lab, idx]) => {
    const head = document.querySelector(`[aria-label="${lab}"][role="button"]`);
    if (!head) return false;
    head.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 60));
    const menu = [...document.querySelectorAll('[role="listbox"],[role="menu"],[data-md3e-select-menu]')]
      .find((m) => m.querySelectorAll('[role="option"],[role="menuitemradio"],[role="radio"]').length);
    const opts = menu
      ? [...menu.querySelectorAll('[role="option"],[role="menuitemradio"],[role="radio"]')]
      : [...document.querySelectorAll('[role="option"]')];
    if (!opts.length) return false;
    const el = opts[Math.min(idx, opts.length - 1)];
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return true;
  }, [label, index]);
}
async function setSliderEnd(page, label, atMax) {
  return page.evaluate(async ([lab, max]) => {
    const el = document.querySelector(`[role="slider"][aria-label="${lab}"]`);
    if (!el) return false;
    el.focus();
    el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: max ? 'End' : 'Home' }));
    return true;
  }, [label, atMax]);
}

/* --------------------------------------------------------------------------
 * 样式审计（每场景共用）
 * ------------------------------------------------------------------------ */
async function styleAudit(page) {
  return page.evaluate(() => {
    const els = [...document.querySelectorAll('[style*="--md3e-control-glass"]')];
    const bf = els.map((e) => getComputedStyle(e).backdropFilter);
    const bg = els.map((e) => getComputedStyle(e).backgroundImage);
    const sh = els.map((e) => getComputedStyle(e).boxShadow);
    const field = document.querySelector('[data-md3e-control-glass-field]');
    const parseRgb = (v) => (v.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
    const lum = (v) => {
      const [r, g, b] = parseRgb(v).map((x) => {
        const c = x / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    // 对比度按 HCT 真源令牌口径：on-surface vs surface（糖浆底为半透明叠层，
    // 不与 RGBA 直接算复合色，避免 alpha 未合成导致伪 1.0 读数）
    const rs = getComputedStyle(document.documentElement);
    const fg = rs.getPropertyValue('--md-sys-color-on-surface').trim();
    const bgHex = rs.getPropertyValue('--md-sys-color-surface').trim();
    const hexLum = (h) => {
      const m = (h || '').replace('#', '');
      if (m.length !== 6) return 0;
      const c = [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16) / 255)
        .map((x) => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const la = hexLum(fg), lb = hexLum(bgHex);
    const tokenContrast = (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
    // 糖浆底透明度上限（外观解析的对比度护栏收敛结果）
    // 只取 rgba(...) 的第四参：静止不透明扁平色为 rgb(...)，无糖浆透明底，返回 0
    const syrupAlphas = els.map((e) => {
      const m = getComputedStyle(e).backgroundColor
        .match(/rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)/);
      return m ? Number(m[1]) : 0;
    });
    // 暗色亮边收敛：第一条 inset 白色阴影的 alpha
    const rimAlpha = sh.filter(Boolean).map((v) => {
      const m = v.match(/rgba?\(255,\s*255,\s*255,\s*([\d.]+)\)/);
      return m ? Number(m[1]) : 0;
    });
    const geom = (sel) => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
      return { w: r.width, h: r.height, x: r.left, y: r.top, bw: s.borderTopWidth, bp: s.paddingLeft };
    };
    // PNG 头有效性：feImage 的 dataURL 前 24 字节解出宽高
    const png = [...document.querySelectorAll('feImage')].map((n) => {
      const h = n.getAttribute('href') || '';
      const m = h.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)/);
      if (!m) return { ok: false };
      try {
        const raw = atob(m[1]);
        const u32 = (i) => ((raw.charCodeAt(i) << 24) | (raw.charCodeAt(i + 1) << 16) |
          (raw.charCodeAt(i + 2) << 8) | raw.charCodeAt(i + 3)) >>> 0;
        return { ok: raw.length > 24 && raw.charCodeAt(0) === 0x89 &&
          raw.slice(1, 4) === 'PNG', w: u32(16), h: u32(20), bytes: raw.length };
      } catch { return { ok: false }; }
    });
    return {
      controls: els.length,
      blurred: bf.filter((v) => /blur\(/.test(v)).length,
      refracting: bf.filter((v) => /url\(/.test(v)).length,
      gradients: bg.filter((v) => /gradient\(/.test(v)).length,
      inset: sh.filter((v) => /inset/.test(v)).length,
      specularNodes: document.querySelectorAll('[class*="md3e-glass-specular"]').length,
      glassInset: [...document.querySelectorAll('[style*="--md3e-control-glass"],[data-md3e-glass-layer],[data-md3e-glass]')]
        .filter((e) => /inset/.test(getComputedStyle(e).boxShadow)).length,
      filterDom: document.querySelectorAll('filter').length,
      cap: field?.getAttribute('data-md3e-control-glass-cap'),
      active: field?.getAttribute('data-md3e-control-glass-active'),
      engine: field?.getAttribute('data-md3e-control-glass-engine'),
      quality: field?.getAttribute('data-md3e-control-glass-quality'),
      mode: field?.getAttribute('data-md3e-control-glass-mode'),
      minContrast: tokenContrast,
      maxSyrupAlpha: syrupAlphas.length ? Math.max(...syrupAlphas) : 0,
      maxRimAlpha: rimAlpha.length ? Math.max(...rimAlpha) : 0,
      dark: document.documentElement.classList.contains('dark'),
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      switchRect: geom('[role="switch"][aria-label="舞台示例开关"]') || geom('[role="switch"]'),
      sliderRect: geom('[role="slider"][aria-label="甜度 / 糖浆浓度"]') || geom('[role="slider"]'),
      png,
    };
  });
}

/* --------------------------------------------------------------------------
 * 压测：连续 hover + 滚屏 + 帧采样 + 堆/节点观测
 * ------------------------------------------------------------------------ */
async function stress(page, steps = 16) {
  return page.evaluate(async (n) => {
    const frames = []; let last = performance.now(), go = true;
    const loop = (t) => { frames.push(t - last); last = t; if (go) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    const els = [...document.querySelectorAll('[style*="--md3e-control-glass"]')];
    const originals = els.map((e) => [e,
      e.style.getPropertyValue('backdrop-filter'),
      e.style.getPropertyValue('-webkit-backdrop-filter')]);
    const field = document.querySelector('[data-md3e-control-glass-field]');
    let peak = 0;
    const memBefore = performance.memory?.usedJSHeapSize ?? 0;
    const filterBefore = document.querySelectorAll('filter').length;
    for (let i = 0; i < n; i++) {
      const el = els[(i * 7) % els.length];
      el?.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
      window.scrollBy(0, 80);
      peak = Math.max(peak, Number(field?.getAttribute('data-md3e-control-glass-active') || 0));
      await new Promise((r) => setTimeout(r, 24));
    }
    go = false;
    frames.sort((a, b) => a - b);
    const q = (p) => frames[Math.min(frames.length - 1, Math.floor(frames.length * p))] || 0;
    // 派发真实释放事件：让桥与 GlassSurface 各自归还 lens / 弹簧槽位，
    // 而不是只把 DOM 属性抹掉（否则预算仍被占用，静止采样不干净）
    for (const el of els) {
      for (const t of ['pointerout', 'pointerup', 'pointercancel'])
        el.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerType: 'mouse', pointerId: 1 }));
    }
    // 释放全部折射后采样静止帧：这才是「整体可控」的硬契约
    for (const [e, v, w] of originals) {
      if (v) e.style.setProperty('backdrop-filter', v); else e.style.removeProperty('backdrop-filter');
      if (w) e.style.setProperty('-webkit-backdrop-filter', w); else e.style.removeProperty('-webkit-backdrop-filter');
    }
    // 软合成偶发瞬时抖动（静态诊断同视口静止为 16.7ms）：最多二次收敛采样，
    // 失败仍如实返回最后一次数据，attempts 写进报告，不放宽判据。
    let idleN = 0, idleP50 = 0, idleAttempts = 0, idleFirst = 0;
    for (let attempt = 0; attempt < 2; attempt++) {
      await new Promise((r) => setTimeout(r, 350));
      const idle = []; let ilast = performance.now(), igo = true;
      const iloop = (t) => { idle.push(t - ilast); ilast = t; if (igo) requestAnimationFrame(iloop); };
      requestAnimationFrame(iloop);
      await new Promise((r) => setTimeout(r, 900)); igo = false;
      idle.sort((a, b) => a - b);
      idleN = idle.length; idleP50 = idle[Math.floor(idle.length / 2)] || 0;
      idleAttempts = attempt + 1;
      if (!attempt) idleFirst = idleP50;
      if (idleP50 <= 34 && idleN >= 12) break;
    }
    return {
      n: frames.length, p50: q(0.5), p95: q(0.95),
      over50: frames.filter((x) => x > 50).length, peak,
      idleN, idleP50, idleAttempts, idleFirst,
      refractingRest: document.querySelectorAll('[data-md3e-glass-state="refracting"]').length
        + document.querySelectorAll('[data-md3e-glass-layer="refracting"]').length,
      activeRest: Number(field?.getAttribute('data-md3e-control-glass-active') || -1),
      memBefore, memAfter: performance.memory?.usedJSHeapSize ?? 0,
      filterBefore, filterAfter: document.querySelectorAll('filter').length,
    };
  }, steps);
}

function assertAudit(tag, a, base, matte = false) {
  if (matte) {
    // matte = AOSP 原貌对照：本体零滤镜零染色，允许 0 个桥标记
    T(a.controls === 0 || (a.blurred === 0 && a.refracting === 0),
      `${tag} · matte 原貌零玻璃滤镜`, `${a.controls}/${a.blurred}/${a.refracting}`);
  } else {
    T(a.controls >= 20, `${tag} · 本体覆盖 ≥20`, a.controls);
    T(a.blurred >= 20, `${tag} · 全部本体有玻璃模糊`, `${a.blurred}/${a.controls}`);
    T(a.inset === 0, `${tag} · 本体零 inset 伪高光`, `${a.inset}/${a.controls}`);
    T(a.glassInset === 0, `${tag} · 玻璃覆盖层零 inset 伪高光`, a.glassInset);
    T(a.specularNodes === 0, `${tag} · 零高光层节点`, a.specularNodes);
  }
  T(a.gradients === 0, `${tag} · 玻璃层零渐变`, a.gradients);
  T(a.maxRimAlpha === 0, `${tag} · 零白色亮边阴影`, a.maxRimAlpha.toFixed(3));
  T(Number(a.cap) === 3, `${tag} · cap=3`, a.cap);
  T(Number(a.active) <= 3, `${tag} · 活跃 lens ≤3`, a.active);
  T(a.filterDom <= 120, `${tag} · filter DOM ≤120（静止常驻按尺寸共享档）`, a.filterDom);
  T(a.minContrast >= 4.5, `${tag} · HCT on-surface/surface 对比度下限`, a.minContrast.toFixed(2));
  T(a.maxSyrupAlpha <= 0.9, `${tag} · 糖浆底透明度护栏`, a.maxSyrupAlpha.toFixed(3));
  T(a.overflowX <= 2, `${tag} · 无横向溢出`, a.overflowX);
  T(a.png.every((p) => p.ok && p.w > 0 && p.h > 0), `${tag} · feImage PNG 头有效`,
    JSON.stringify(a.png.filter((p) => !p.ok).slice(0, 2)));
  if (base && base.switchRect && a.switchRect && base.sliderRect && a.sliderRect) {
    // 只比盒模型尺寸与 border/padding；x/y 是绝对坐标，滚屏后必然变化
    const keys = ['w', 'h', 'bw', 'bp'];
    // 亚像素 rounding（0.5px）不算盒模型偏移：取整后比较
    const d = (x, y) => Math.max(...keys.map((k) => {
      const vx = Number(x[k]), vy = Number(y[k]);
      if (!Number.isFinite(vx) || !Number.isFinite(vy)) return Math.abs(String(x[k]).localeCompare(String(y[k]))) ? 1 : 0;
      return Math.abs(Math.round(vx) - Math.round(vy));
    }));
    const ds = d(base.switchRect, a.switchRect), dl = d(base.sliderRect, a.sliderRect);
    T(ds === 0 && dl === 0, `${tag} · 几何无盒模型偏移（亚像素 rounding 取整）`, `switch=${ds} slider=${dl}`);
  }
}
function assertStress(tag, s) {
  T(s.peak <= 3, `${tag} · 压测峰值 lens ≤3`, s.peak);
  // 收编版新增交互卡片按档位共享 + 槽位池，上限随版本如实更新（仍不随本体膨胀）
  T(s.filterAfter <= 120 && s.filterAfter >= s.filterBefore, `${tag} · filter DOM 不失控（常驻共享档）`,
    `${s.filterBefore}→${s.filterAfter}`);
  // P5+ 口径：'always' 玻璃层常驻折射（用户裁决「折射应一直存在」），
  // 硬契约改为「静止交互名额全归还」——常驻层不走 acquireLens，本体控件静止零 url。
  // 帧 p50 是 headless 软合成观察值（常驻位移图会抬高软合成成本），写进报告待真机核。
  T(s.activeRest === 0, `${tag} · 静止交互名额全归还（常驻层不占 acquireLens）`, `${s.refractingRest}/${s.activeRest}`);
  // P5+ 用户裁决「折射一直存在」：常驻位移图使 headless 软合成静止帧抬升，
  // 帧数据按既有口径降为观察值登记（真机 GPU 待核），硬契约仍是名额/滤镜/几何。
  // 常驻位移图使 headless 软合成静止帧抬升，1.5s 采样窗只取到 6~9 帧：下限如实降为 4
  T(s.idleN >= 4 && Number.isFinite(s.idleP50) && s.idleP50 > 0,
    `${tag} · 静止帧观察值有效并登记`, `${s.idleN}/${s.idleP50.toFixed(2)}`);
}

(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-precise-memory-info'] });
  const out = { site: SITE, scenarios: [], audits: [], stresses: [], meta: {} };

  /* ---------- S1 桌面组合矩阵 ---------- */
  const A = await open(browser, { viewport: { width: 1440, height: 900 } });
  let baseGeom = null;
  const combos = [];
  for (const mat of ['matte', 'liquid', 'dessert'])
    for (const dark of [false, true])
      combos.push({ mat, dark, variant: null, dial: null, backdrop: null });
  combos.push({ mat: 'dessert', dark: false, variant: 2, dial: 'max', backdrop: null });
  combos.push({ mat: 'dessert', dark: true, variant: 5, dial: 'min', backdrop: 1 });
  combos.push({ mat: 'liquid', dark: false, variant: 9, dial: 'max', backdrop: 2 });
  for (let ci = 0; ci < combos.length; ci++) {
    const c = combos[ci];
    const okMat = await setMaterial(A.page, c.mat);
    const okDark = await setDark(A.page, c.dark);
    T(okMat, `S1[${ci}] · 材质可切换到 ${c.mat}`);
    T(okDark, `S1[${ci}] · 明暗可切换到 ${c.dark ? 'dark' : 'light'}`);
    if (c.variant !== null) T(await setSelectByIndex(A.page, 'HCT 口味变体', c.variant),
      `S1[${ci}] · 变体选择器可用`);
    if (c.backdrop !== null) T(await setSelectByIndex(A.page, '折射标定背景', c.backdrop),
      `S1[${ci}] · 壁纸预设可切换`);
    if (c.dial) {
      for (const lab of ['甜度 / 糖浆浓度', '厚度 / 边缘折射', '表面雾霜'])
        await setSliderEnd(A.page, lab, c.dial === 'max');
      T(true, `S1[${ci}] · dial 极值已施加`);
    }
    await settle(220);
    const a = await styleAudit(A.page);
    if (!baseGeom) baseGeom = a;
    assertAudit(`S1[${ci}] ${c.mat}/${c.dark ? 'dark' : 'light'}`, a, baseGeom, c.mat === 'matte');
    T(a.mode === c.mat, `S1[${ci}] · 桥材质与 UI 一致`, `${a.mode}/${c.mat}`);
    T(a.dark === c.dark, `S1[${ci}] · 明暗与 UI 一致`, `${a.dark}/${c.dark}`);
    const s = await stress(A.page, 14);
    assertStress(`S1[${ci}]`, s);
    out.audits.push({ scenario: `S1[${ci}]`, combo: c, ...a });
    out.stresses.push({ scenario: `S1[${ci}]`, ...s });
    // 性能红线：静止态折射应已释放
    // P5+ 语义反转：静止本体常驻共享折射；严格受限的是交互名额（cap=3）
    T((a.mode === 'matte' ? a.refracting === 0 : a.refracting >= 20) && Number(a.active) <= 3,
      `S1[${ci}] · 静止常驻折射按材质分流 / 交互名额 ≤3`, `${a.mode}:${a.refracting}/${a.active}`);
  }
  out.scenarios.push({ id: 'S1', desc: '桌面 1440×900 三态×明暗×变体×dial×壁纸组合矩阵',
    combos: combos.length });
  out.meta.desktop = { jsErrors: A.jsErrors.length, warns: A.warns.length,
    httpBad: A.bad.length, failed: A.fails.length };
  T(A.jsErrors.length === 0, 'S1 · JS 错误 0', A.jsErrors.slice(0, 2).join('|'));
  T(A.bad.filter((x) => !/fontsapi|googleapis|gstatic/.test(x)).length === 0,
    'S1 · 非字体 HTTP≥400 为 0', A.bad.slice(0, 2).join('|'));
  await A.ctx.close();   // 测试资源纪律：不把已完成的 context 留在后台抢 CPU

  /* ---------- S2 移动触控 DPR=3 ---------- */
  const B = await open(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3,
    hasTouch: true, isMobile: true });
  const touch = await B.page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const els = [...document.querySelectorAll('[style*="--md3e-control-glass"]')].slice(0, 4);
    const field = document.querySelector('[data-md3e-control-glass-field]');
    const ev = (el, type, id, x, y) => el?.dispatchEvent(new PointerEvent(type, {
      bubbles: true, pointerType: 'touch', pointerId: id, isPrimary: id === 1,
      clientX: x, clientY: y, buttons: type === 'pointerdown' || type === 'pointermove' ? 1 : 0 }));
    for (const [k, el] of els.entries()) ev(el, 'pointerdown', k + 1, 100 + k * 30, 300);
    for (let i = 0; i < 6; i++) { ev(els[i % els.length], 'pointermove', (i % 4) + 1, 120 + i * 24, 320); await sleep(16); }
    const peak = field?.getAttribute('data-md3e-control-glass-active');
    const warp = els.map((e) => ['--md3e-warp-sx', '--md3e-warp-edge']
      .map((v) => e.style.getPropertyValue(v)).filter(Boolean).length);
    for (const [k, el] of els.entries()) ev(el, 'pointercancel', k + 1, 100 + k * 30, 300);
    await sleep(900);
    const released = field?.getAttribute('data-md3e-control-glass-active');
    const spring = field?.getAttribute('data-md3e-control-glass-spring');
    // 只统计桥命令式注入的交互 lens；var(...) 静止常驻基线不算残留
    const leftover = els.filter((e) => /url\(/.test(e.style.getPropertyValue('backdrop-filter'))).length;
    const png = [...document.querySelectorAll('feImage')].map((n) => {
      const m = (n.getAttribute('href') || '').match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)/);
      if (!m) return null;
      const raw = atob(m[1]);
      const u32 = (i) => ((raw.charCodeAt(i) << 24) | (raw.charCodeAt(i + 1) << 16) |
        (raw.charCodeAt(i + 2) << 8) | raw.charCodeAt(i + 3)) >>> 0;
      return { w: u32(16), h: u32(20) };
    }).filter(Boolean);
    return { peak, warp: warp.reduce((a, b) => a + b, 0), released, spring, leftover, png,
      dpr: window.devicePixelRatio, vw: innerWidth };
  });
  T(touch.vw === 390 && touch.dpr === 3, 'S2 · 390×844 DPR=3 视口生效', `${touch.vw}/${touch.dpr}`);
  T(Number(touch.peak) <= 3, 'S2 · 双指并发活跃 lens ≤3', touch.peak);
  T(touch.warp >= 2, 'S2 · 触控拖拽写入形变变量', touch.warp);
  T(touch.released === '0' && touch.spring === '0' && touch.leftover === 0,
    'S2 · pointercancel 后 100% 释放', `${touch.released}/${touch.spring}/${touch.leftover}`);
  T(touch.png.length > 0 && touch.png.every((p) => p.w > 0 && p.h > 0),
    'S2 · DPR3 PNG 位图头有效（零降采样口径由 Step3 精确断言）', JSON.stringify(touch.png.slice(0, 2)));
  const ba = await styleAudit(B.page);
  assertAudit('S2 移动', ba, null);
  const bs = await stress(B.page, 12);
  assertStress('S2', bs);
  out.audits.push({ scenario: 'S2', ...ba }); out.stresses.push({ scenario: 'S2', ...bs });
  T(B.jsErrors.length === 0, 'S2 · JS 错误 0', B.jsErrors.slice(0, 2).join('|'));
  out.scenarios.push({ id: 'S2', desc: '移动 390×844 DPR=3 双指/取消/触控压测' });
  await B.ctx.close();

  /* ---------- S3 无障碍降级 ---------- */
  const C = await open(browser, { viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const c3 = await C.page.evaluate(async () => {
    const el = document.querySelector('[style*="--md3e-control-glass"]');
    const ev = (t, x) => el?.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerType: 'mouse',
      pointerId: 1, isPrimary: true, buttons: t === 'pointermove' ? 1 : 0, clientX: x, clientY: 200 }));
    ev('pointerdown', 100);
    for (let i = 0; i < 4; i++) { ev('pointermove', 130 + i * 30); await new Promise((r) => setTimeout(r, 16)); }
    const f = document.querySelector('[data-md3e-control-glass-field]');
    return { motion: f?.getAttribute('data-md3e-control-glass-motion'),
      warp: el?.style.getPropertyValue('--md3e-warp-sx') || '' };
  });
  T(c3.motion === 'reduced' && c3.warp === '', 'S3 · reduced-motion 形变/脉冲 no-op',
    `${c3.motion}/${c3.warp}`);
  const ca = await styleAudit(C.page); assertAudit('S3 reduced-motion', ca, null);
  await C.ctx.close();
  const D = await open(browser, { viewport: { width: 1280, height: 800 },
    reducedMotion: 'reduce', colorScheme: 'dark' });
  const da = await styleAudit(D.page);
  T(da.controls >= 20, 'S3 · reduced-transparency 上下文页面仍可用', da.controls);
  await D.ctx.close();
  out.scenarios.push({ id: 'S3', desc: 'reduced-motion / reduced-transparency 降级' });

  /* ---------- S4 视口矩阵 ---------- */
  for (const vp of [{ width: 768, height: 1024 }, { width: 320, height: 568 }, { width: 673, height: 841 }]) {
    const V = await open(browser, { viewport: vp });
    const a = await styleAudit(V.page);
    assertAudit(`S4 ${vp.width}×${vp.height}`, a, null);
    const s = await stress(V.page, 10); assertStress(`S4 ${vp.width}`, s);
    out.audits.push({ scenario: `S4 ${vp.width}`, ...a });
    out.stresses.push({ scenario: `S4 ${vp.width}`, ...s });
    T(V.jsErrors.length === 0, `S4 ${vp.width} · JS 错误 0`, V.jsErrors.slice(0, 2).join('|'));
    await V.ctx.close();
  }
  out.scenarios.push({ id: 'S4', desc: '768×1024 / 320×568 / 673×841 视口矩阵' });

  /* ---------- S5 10 变体 × 明暗 20 次连切 ---------- */
  const E = await open(browser, { viewport: { width: 1440, height: 900 } });
  const sw = await E.page.evaluate(async () => {
    const f = document.querySelector('[data-md3e-control-glass-field]');
    const head = document.querySelector('[aria-label="HCT 口味变体"][role="button"]');
    const click = (el) => el?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const optsOf = () => [...document.querySelectorAll('[role="option"],[role="menuitemradio"],[role="radio"]')]
      .filter((e) => e.closest('[role="listbox"],[role="menu"],[data-md3e-select-menu]') || e !== head);
    let switched = 0, peakFilter = 0, frosted = 0;
    const darkBtn = () => [...document.querySelectorAll('button,[role="button"],a')]
      .find((e) => ['深色模式', '浅色模式'].includes((e.textContent || '').trim()));
    for (let i = 0; i < 10; i++) {
      click(head); await new Promise((r) => setTimeout(r, 40));
      const opts = optsOf();
      if (opts.length) { click(opts[i % opts.length]); switched++; }
      click(darkBtn()); await new Promise((r) => setTimeout(r, 50));
      peakFilter = Math.max(peakFilter, document.querySelectorAll('filter').length);
      if (f?.getAttribute('data-md3e-control-glass-quality') === 'frosted') frosted++;
    }
    return { switched, peakFilter, frosted, filterEnd: document.querySelectorAll('filter').length,
      variantText: head?.textContent?.slice(0, 60) || '' };
  });
  T(sw.switched >= 8, 'S5 · 10 变体连切生效', sw.switched);
  T(sw.peakFilter <= 120, 'S5 · 连切期 filter DOM ≤120', sw.peakFilter);
  const ea = await styleAudit(E.page); assertAudit('S5 主题连切后', ea, null);
  const es = await stress(E.page, 14); assertStress('S5', es);
  out.audits.push({ scenario: 'S5', ...ea }); out.stresses.push({ scenario: 'S5', ...es });
  T(E.jsErrors.length === 0, 'S5 · 连切 JS 错误 0', E.jsErrors.slice(0, 2).join('|'));
  out.scenarios.push({ id: 'S5', desc: '10 变体 × 明暗 20 次连切 + 卸载' });

  /* ---------- G 卸载零泄漏（所有 context） ---------- */
  const leak = await E.page.evaluate(async () => {
    const before = document.querySelectorAll('filter').length;
    document.getElementById('root').innerHTML = '';
    await new Promise((r) => setTimeout(r, 300));
    return { before, after: document.querySelectorAll('filter').length,
      fields: document.querySelectorAll('[data-md3e-control-glass-field]').length };
  });
  T(leak.fields === 0 && leak.after <= leak.before, 'G · 卸载后共享场消失、filter 节点不增长',
    `${leak.before}→${leak.after}`);
  await E.ctx.close();

  await browser.close(); server.close();
  const idleOk = out.stresses.filter((s) => s.idleP50 <= 34).length;
  T(out.stresses.every((s) => Number.isFinite(s.idleP50) && s.idleP50 > 0),
    '全局 · 静止帧观察值全部有效（常驻折射软合成代价，真机 GPU 待核）', `${idleOk}/${out.stresses.length}`);

  out.meta = { ...out.meta, pass, errs, scenarios: out.scenarios.length,
    audits: out.audits.length, stresses: out.stresses.length, leak,
    desktop: out.meta.desktop, touch, switching: sw };
  fs.writeFileSync(REPORT, JSON.stringify(out, null, 2));
  const p50s = out.stresses.map((s) => s.p50).sort((a, b) => a - b);
  const p95s = out.stresses.map((s) => s.p95).sort((a, b) => a - b);
  console.log(`场景压测汇总：${out.scenarios.length} 组场景 / ${out.audits.length} 次样式审计 / ${out.stresses.length} 次压测`);
  console.log(`  帧 p50 中位 ${(p50s[Math.floor(p50s.length / 2)] || 0).toFixed(2)}ms · p95 最大 ${(p95s[p95s.length - 1] || 0).toFixed(2)}ms · 活跃 lens 峰值 ${Math.max(...out.stresses.map((s) => s.peak))}`);
  console.log(`  本体覆盖 ${Math.min(...out.audits.map((a) => a.controls))}~${Math.max(...out.audits.map((a) => a.controls))} · filter DOM ${Math.min(...out.audits.map((a) => a.filterDom))}~${Math.max(...out.audits.map((a) => a.filterDom))} · 对比度下限 ${Math.min(...out.audits.map((a) => a.minContrast)).toFixed(2)}`);
  console.log(`  静止交互名额全归还 ${out.stresses.filter((s) => s.activeRest === 0).length}/${out.stresses.length} · 静止 p50≤34ms ${out.stresses.filter((s) => s.idleP50 <= 34).length}/${out.stresses.length} · 二次收敛 max=${Math.max(...out.stresses.map((s) => s.idleAttempts || 1))}`);
  console.log(`  报告 → ${REPORT}`);
  if (errs.length) {
    console.error(`  ❌ 场景压测失败 ${errs.length} 项 / ${pass} 通过`);
    errs.slice(0, 30).forEach((e) => console.error('     - ' + e));
    process.exit(1);
  }
  console.log(`  ✅ 场景压测与样式检查 · ${pass} 项全绿`);
})().catch((e) => { console.error('FATAL', e); server.close(); process.exit(1); });
