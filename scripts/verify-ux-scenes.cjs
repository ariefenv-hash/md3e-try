/**
 * verify-ux-scenes —— 默认参数可读性 / 开关小球放大居中 / 吸附融合组件场景（§25）
 * 用法：node scripts/verify-ux-scenes.cjs [siteDir]
 *
 * 契约：
 *  ① 液滴实验室默认参数：说明 ≥14px、开关标签 ≥14px/600、两个滑块标签 ≥14px/600
 *     且高对比，数值 chip ≥16px/700 + 非透明底，状态栏 ≥14px 且桥接数 chip 有色底；
 *  ② 开关小球按下放大（1.55× clear drop）时中心与轨道中心偏差 ≤1px（旧实现偏上 6.6px）；
 *  ③ 组件场景：4 类真实控件（连接按钮组 / 工具栏分组 / 浮动工具栏 / FAB 菜单），
 *     共用 GlassFieldScope 合并场（blur+saturate+url + smin 遮罩）、成员零装饰、
 *     展开/收起成员数与形状变化且同一 filter 树、画布收敛 ≤400px；
 *  ④ 全程 JS 错误 0 / HTTP≥400 = 0 / filter DOM 不膨胀。
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');

const SITE = process.argv[2] && !process.argv[2].startsWith('--')
  ? path.resolve(process.argv[2])
  : '/data/workspace/_site/md3e-try/liquid-glass-lab';
const PORT = 5514;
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

const cardFor = (re) => {
  const h = [...document.querySelectorAll('h3')].find((e) => re.test(e.textContent || ''));
  return h?.closest('div.space-y-4') || null;
};
const styleOf = (e) => { if (!e) return null; const c = getComputedStyle(e); return {
  fs: parseFloat(c.fontSize), weight: Number(c.fontWeight) || 400, color: c.color,
  bg: c.backgroundColor, border: c.borderTopWidth }; };

const READABILITY = () => {
  const lab = window.__cardFor('液态水滴吸附融合实验室');
  const cs = (e) => window.__styleOf(e);
  const labels = ['融合反应范围 spacing (k = 2×spacing)', '水滴磁吸强度'];
  const rows = labels.map((L) => {
    const el = [...(lab?.querySelectorAll('span') || [])].find((s) => s.textContent.trim() === L);
    const row = el?.parentElement;
    return [...(row?.querySelectorAll('span') || [])].filter((s) => s.textContent.trim())
      .map((s) => ({ t: s.textContent.trim().slice(0, 30), ...cs(s) }));
  });
  const swLabels = ['磁吸牵引', 'glassEffectUnion'].map((L) => {
    const el = [...(lab?.querySelectorAll('span') || [])].find((s) => s.textContent.trim() === L);
    return cs(el);
  });
  const status = [...document.querySelectorAll('span')].find((e) => /当前桥接/.test(e.textContent || ''));
  return {
    desc: cs(lab?.querySelector('p')),
    swLabels,
    sliderRows: rows,
    status: status ? { ...cs(status), chip: cs(status.querySelector('strong')) } : null,
  };
};

const SWITCH_GEOM = ({ cx, cy }) => {
  const e = [...document.querySelectorAll('[role="switch"]')].find((b) => {
    const r = b.getBoundingClientRect();
    return Math.abs(r.x + r.width / 2 - cx) < 3 && Math.abs(r.y + r.height / 2 - cy) < 3;
  });
  if (!e) return null;
  const r = e.getBoundingClientRect();
  const th = [...e.querySelectorAll('span')].find((s) => getComputedStyle(s).position === 'absolute'
    && getComputedStyle(s).zIndex === '30');
  const tr = th?.getBoundingClientRect();
  return {
    trackCy: r.y + r.height / 2,
    thumbCy: tr ? tr.y + tr.height / 2 : null,
    thumbH: tr ? tr.height : 0,
    delta: tr ? (tr.y + tr.height / 2) - (r.y + r.height / 2) : null,
    scaleVar: th?.style.getPropertyValue('--md3e-transient-drop-scale') || '',
    transform: th ? getComputedStyle(th).transform : '',
    independentScale: th ? getComputedStyle(th).scale : '',
  };
};

const SCENE = () => {
  const card = window.__cardFor('吸附融合的组件场景');
  const scope = card?.querySelector('[data-md3e-glass-field="container"]');
  const layer = card?.querySelector('[data-md3e-glass-field-layer="merged"]');
  const btns = [...(scope?.querySelectorAll('button.absolute') || [])];
  return {
    tabs: [...(card?.querySelectorAll('[role="tab"]') || [])].map((e) => e.textContent.trim()),
    note: card?.querySelector('h3')?.parentElement?.querySelector('p')?.textContent || '',
    scopeW: scope ? Math.round(scope.getBoundingClientRect().width) : 0,
    members: scope?.getAttribute('data-md3e-glass-field-members'),
    filter: scope?.getAttribute('data-md3e-glass-field-filter'),
    spacing: scope?.getAttribute('data-md3e-glass-field-spacing'),
    layerBf: layer ? getComputedStyle(layer).backdropFilter : '',
    layerMask: layer ? getComputedStyle(layer).maskImage : '',
    buttons: btns.map((e) => { const c = getComputedStyle(e); return {
      label: e.textContent.trim(), bg: c.backgroundColor, border: c.borderTopWidth,
      shadow: c.boxShadow, x: Math.round(e.getBoundingClientRect().x) }; }),
    filters: document.querySelectorAll('filter').length,
  };
};

(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await page.addInitScript(() => {
    window.__styleOf = (e) => { if (!e) return null; const c = getComputedStyle(e); return {
      fs: parseFloat(c.fontSize), weight: Number(c.fontWeight) || 400, color: c.color,
      bg: c.backgroundColor, border: c.borderTopWidth }; };
    window.__cardFor = (pat) => {
      const re = new RegExp(pat);
      const h = [...document.querySelectorAll('h3')].find((e) => re.test(e.textContent || ''));
      return h?.closest('div.space-y-4') || null;
    };
  });
  const jsErrors = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1700);

  // ---------- ① 可读性 ----------
  const r = await page.evaluate(READABILITY);
  console.log('readability', JSON.stringify(r));
  T(r.desc && r.desc.fs >= 14 && r.desc.weight >= 500,
    '① 实验室说明 ≥14px / medium 以上', `${r.desc?.fs}px/${r.desc?.weight}`);
  T(r.swLabels.length >= 2 && r.swLabels.every((l) => l && l.fs >= 14 && l.weight >= 600),
    '① 开关标签 ≥14px / semibold', JSON.stringify(r.swLabels.map((l) => [l?.fs, l?.weight])));
  T(r.sliderRows.length === 2 && r.sliderRows.every((row) => {
    const label = row.find((s) => /spacing|磁吸强度/.test(s.t));
    const value = row.find((s) => s !== label && (s.t.endsWith('px') || /^[0-9.]+[×x]$/.test(s.t)));
    return label && label.fs >= 14 && label.weight >= 600 && value && value.fs >= 16
      && value.weight >= 700 && !/rgba\(0, 0, 0, 0\)|transparent/.test(value.bg);
  }), '① 滑块默认参数：14px/600 标签 + 16px/700 高对比数值 chip',
  JSON.stringify(r.sliderRows));
  T(r.status && r.status.fs >= 14 && r.status.chip && r.status.chip.weight >= 700
    && !/rgba\(0, 0, 0, 0\)|transparent/.test(r.status.chip.bg),
  '① 状态栏 ≥14px 且桥接数用有色 chip', JSON.stringify(r.status));

  // ---------- ② 开关放大居中 ----------
  await page.evaluate(() => {
    const h = [...document.querySelectorAll('h3')].find((e) => /液态水滴吸附融合实验室/.test(e.textContent || ''));
    if (h) window.scrollTo(0, window.scrollY + h.getBoundingClientRect().top - 160);
  });
  await page.waitForTimeout(450);
  const sw = await page.evaluate(() => {
    const c = window.__cardFor('液态水滴吸附融合实验室');
    const e = c?.querySelector('[role="switch"]');
    if (!e) return null;
    const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  T(Boolean(sw), '② 找到实验室开关', JSON.stringify(sw));
  if (sw) {
    const before = await page.evaluate(SWITCH_GEOM, { cx: sw.x, cy: sw.y });
    await page.mouse.move(sw.x, sw.y);
    await page.mouse.down();
    await page.waitForTimeout(700);
    const during = await page.evaluate(SWITCH_GEOM, { cx: sw.x, cy: sw.y });
    await page.mouse.up();
    await page.waitForTimeout(500);
    const after = await page.evaluate(SWITCH_GEOM, { cx: sw.x, cy: sw.y });
    console.log('switch', JSON.stringify({ before, during, after }));
    const amplified = [before, during, after].some((g) => g && (g.scaleVar === '1.55'
      || /matrix\(1\.55/.test(g.transform)));
    T(amplified, '② 按下触发 1.55× clear drop 放大', JSON.stringify({ before, during, after }));
    const worst = Math.max(...[before, during, after].filter(Boolean).map((g) => Math.abs(g.delta ?? 99)));
    T(worst <= 1, '② 放大时小球中心与轨道中心偏差 ≤1px（旧实现偏上 6.6px）', worst.toFixed(2));
    T([during, after].every((g) => g && g.independentScale === 'none'),
      '② 不再使用独立 scale 属性（放大并入同一 transform）', JSON.stringify([during?.independentScale, after?.independentScale]));
  }

  // ---------- ③ 组件场景 ----------
  const s0 = await page.evaluate(SCENE);
  console.log('scene0', JSON.stringify({ ...s0, layerMask: s0.layerMask.slice(0, 40), buttons: s0.buttons.length }));
  // §31 等价更新：新增第 5 类「拖拽吸附」策略（仓库此前未做）
  T(s0.tabs.length === 5 && /连接按钮组/.test(s0.tabs[0]) && /FAB 菜单/.test(s0.tabs[3]) &&
    /拖拽吸附/.test(s0.tabs[4]),
    '③ 5 类真实组件场景齐备（含 §31 拖拽吸附）', JSON.stringify(s0.tabs));
  T(/功能层/.test(s0.note) && /按钮组|工具栏/.test(s0.note),
    '③ 场景说明落在控制与导航功能层（不是画液滴）', s0.note.slice(0, 80));
  T(s0.scopeW > 0 && s0.scopeW <= 400, '③ 场景画布收敛 ≤400px（不占满合成层）', s0.scopeW);
  T(s0.members === '2' && /blur\(/.test(s0.layerBf) && /url\(["']?#md3e-glass-field-/.test(s0.layerBf)
    && /data:image\/png;base64,/.test(s0.layerMask),
  '③ 连接按钮组由统一合并光学层承载（blur+url+smin 遮罩）', `${s0.members}/${s0.layerBf}`);
  T(s0.buttons.length >= 2 && s0.buttons.every((b) => /rgba\(0, 0, 0, 0\)|transparent/.test(b.bg)
    && parseFloat(b.border) === 0 && b.shadow === 'none'),
  '③ 场景成员零底色/零边框/零投影（只注册形状 + 命中区）', JSON.stringify(s0.buttons));

  // 展开按钮组
  const toggle = await page.evaluate(() => {
    const c = window.__cardFor('吸附融合的组件场景');
    const b = [...(c?.querySelectorAll('button') || [])].find((e) => /点击切换/.test(e.textContent || ''));
    if (!b) return null;
    const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  T(Boolean(toggle), '③ 找到形态切换按钮', JSON.stringify(toggle));
  if (toggle) {
    await page.evaluate((t) => window.scrollTo(0, window.scrollY + t.y - 400), toggle);
    await page.waitForTimeout(300);
    const t2 = await page.evaluate(() => {
      const c = window.__cardFor('吸附融合的组件场景');
      const b = [...(c?.querySelectorAll('button') || [])].find((e) => /点击切换/.test(e.textContent || ''));
      const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.click(t2.x, t2.y);
    await page.waitForTimeout(700);
    const s1 = await page.evaluate(SCENE);
    console.log('scene1', JSON.stringify({ members: s1.members, filter: s1.filter, buttons: s1.buttons.length, filters: s1.filters }));
    T(s1.members === '3' && s1.buttons.length === 3,
      '③ 展开后成员从 2 → 3（形状随间距融合）', `${s1.members}/${s1.buttons.length}`);
    T(s1.filter === s0.filter, '③ 成员增删走同一 filter 树原位重绑', `${s0.filter}→${s1.filter}`);
    T(s1.filters <= s0.filters + 3, '③ filter DOM 不膨胀', `${s0.filters}→${s1.filters}`);

    // 切到 FAB 菜单并展开
    const tab = await page.evaluate(() => {
      const c = window.__cardFor('吸附融合的组件场景');
      const b = [...(c?.querySelectorAll('[role="tab"]') || [])].find((e) => /FAB/.test(e.textContent || ''));
      const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.click(tab.x, tab.y);
    await page.waitForTimeout(700);
    const f0 = await page.evaluate(SCENE);
    const t3 = await page.evaluate(() => {
      const c = window.__cardFor('吸附融合的组件场景');
      const b = [...(c?.querySelectorAll('button') || [])].find((e) => /点击切换/.test(e.textContent || ''));
      const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.click(t3.x, t3.y);
    await page.waitForTimeout(700);
    const f1 = await page.evaluate(SCENE);
    console.log('fab', JSON.stringify({ f0: [f0.members, f0.buttons.length], f1: [f1.members, f1.buttons.length] }));
    T(f0.members === '1' && /＋/.test(f0.buttons[0]?.label || ''),
      '③ FAB 菜单收起为单一圆形 FAB', JSON.stringify(f0.buttons));
    T(f1.members === '4' && f1.buttons.length === 4,
      '③ FAB 展开融出 3 个相关动作（2–5 动作规范）', `${f1.members}/${f1.buttons.length}`);
  }

  T(jsErrors.length === 0, '④ 全程 JS 错误 = 0', jsErrors.slice(0, 2).join('|'));
  T(bad.length === 0, '④ HTTP≥400 = 0', bad.slice(0, 2).join('|'));
  await browser.close(); server.close();
  if (errs.length) {
    console.error(`  ❌ 可读性 / 开关居中 / 组件场景回归失败 ${errs.length} 项 / ${pass} 通过`);
    errs.forEach((e) => console.error('     - ' + e));
    process.exit(1);
  }
  console.log(`  ✅ 可读性 / 开关居中 / 组件场景回归 · ${pass} 项全绿 · 4 类真实控件共用 smin 合并场`);
})().catch((e) => { console.error('FATAL', e); server.close(); process.exit(1); });
