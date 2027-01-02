/**
 * verify-package —— §33 新真源（md3e-liquid-glass-lab-package）综合验收
 * 用法：node scripts/verify-package.cjs [siteDir]
 *
 * 真源替换后，原 23 步套件针对 §32 架构的判据已不适用（保留为历史资产）。
 * 本脚本对新真源做静态红线 + 真 Chrome 全场景验收，覆盖：
 *  ① 归档完整性 / 三层架构 / 零渐变 / 零原生控件 / 零别名 / 部署相对化；
 *  ② 43 文件锁、drop-in 自检、esbuild 产物可复现；
 *  ③ 子路径零 JS 错误 / 零 404、7 section、静止滤镜口径、cap=3；
 *  ④ 三态 × 明暗 × 口味矩阵、选中态与顶栏按钮 WCAG AA 可读性护栏（§33 修复）；
 *  ⑤ 滑块/开关按压瞬态真折射、4 类融合场景切换、拖拽上限与回弹；
 *  ⑥ 帧/长任务观察值（headless 软合成，非真机 GPU）。
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');

const ROOT = path.resolve(__dirname, '..');
const UL = path.join(ROOT, 'scripts/unified-lab');
const SITE = process.argv[2] && !process.argv[2].startsWith('--')
  ? path.resolve(process.argv[2])
  : '/data/workspace/_site/md3e-try';
const SUB = 'liquid-glass-lab';
const PORT = 5497;
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 220) : '')); };
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  let f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});
const read = (p) => fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
const walk = (d) => fs.readdirSync(d, { withFileTypes: true })
  .flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const srcFiles = walk(path.join(UL, 'src'));
const glassFiles = srcFiles.filter((f) => f.includes('/glass/'));
const clean = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

/** WCAG 相对亮度与对比度（与 dynamicColor.contrastRatioHex 同口径） */
function ratio(a, b) {
  const lum = (hex) => {
    const v = [0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16) / 255)
      .map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const l1 = lum(a), l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
function parseRgb(s) {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(s || '');
  return m ? { hex: '#' + [1, 2, 3].map((i) => Number(m[i]).toString(16).padStart(2, '0')).join(''),
    a: m[4] === undefined ? 1 : Number(m[4]) } : null;
}

(async () => {
  /* ---------------- ① 静态红线 ---------------- */
  /* §61 判据诚实更正：旧写死 76 是 §59 净增量时期的口径；§60 提交 HEAD
     实测 73 → 77（+4：fusionStandards.ts / opticalMedia.ts /
     OpticalMediumBench.tsx / ExpressiveAdvancedSliders.tsx），当时未同步本断言，
     属第 40 轮明令禁止的「代码改了但闸门没跟」半截状态。按当前真源改为 77。 */
  /* §67 样式整改新增 glass/supercircle.ts（形状真源），79 → 80；
     §74 Route A P1 地基新增 glass/unifiedField.ts（单一二维 SDF 场），80 → 81；
     独立消融展台 UnifiedFieldBench.tsx 因与实际实验展台重复、且视觉基调不符，
     已撤销；主切换只改既有模块，不新增文件。数量按真源码目录实测，其余判据不变。 */
  /* §75 P2 判据诚实更正：新增 glass/fusionState.ts（四相状态机），81 → 82；
     其余 81 个文件逐项仍在，且新增模块只由自由吸附展台消费（附下界与存在性兜底）。 */
  T(srcFiles.length === 82 && fs.existsSync(path.join(UL, 'src/glass/fusionState.ts')),
    '① 新真源 src/ 82 文件齐备（§75 P2 四相状态机 + §74 重复展台已撤销）', srcFiles.length);
  T(fs.existsSync(path.join(UL, 'assets/index-merged.js')) &&
    fs.existsSync(path.join(UL, 'assets/index-merged.css')) &&
    fs.existsSync(path.join(UL, 'index.html')), '① 部署真源三件套齐备');
  const grad = /linear-gradient|radial-gradient|conic-gradient/;
  T(glassFiles.every((f) => !grad.test(clean(read(f)))),
    '① src/glass 零 CSS 渐变（玻璃层红线）',
    glassFiles.filter((f) => grad.test(clean(read(f)))).map((f) => path.basename(f)).join(','));
  const allSrc = srcFiles.map(read).join('\n');
  T(!/from '@\//.test(allSrc), '① 源码零 @/ 别名导入（宿主无关）');
  T(!/<select\b|type="range"|type="checkbox"/.test(clean(allSrc)),
    '① 零原生 select / range / checkbox（全站 MD3e 组件填充）');
  const never = (clean(allSrc).match(/refraction="never"/g) || []).length;
  const always = (clean(allSrc).match(/refraction="always"/g) || []).length;
  /* §59：#optics 光谱台的三联样品窗/拖拽透镜属 Layer 1 浮动光学层，always 面 +3 */
  T(never >= 30 && always <= 16, '① 三层架构：内容层 never / 浮层 always 分层（含光学台样品窗）',
    `never=${never} always=${always}`);
  T(/LiquidDropletFusionLab/.test(allSrc) && !/FusionComponentScenarios/.test(allSrc),
    '① 融合实验室统一为 LiquidDropletFusionLab');
  for (const f of ['dragPhysics.ts', 'motionTransitions.ts', 'semanticPill.ts',
    'containerField.ts', 'GlassFieldScope.tsx', 'GlassSurface.tsx',
    'engineCapabilities.ts', 'nativeBackdrop.ts', 'gaussianField.ts', 'unionPulse.ts', 'fieldProfiler.ts',
    'interactionSpring.ts'])
    T(fs.existsSync(path.join(UL, 'src/glass', f)), '① 物理/场核心模块齐备：' + f);
  T(fs.existsSync(path.join(UL, 'src/lib/pressGlow.ts')),
    '① §52 触点光效层在 src/lib（不污染玻璃内核的零渐变红线）');

  const html = read(path.join(UL, 'index.html'));
  const css = read(path.join(UL, 'assets/index-merged.css'));
  const js = read(path.join(UL, 'assets/index-merged.js'));
  T(/src="\.\/assets\/index-merged\.js"/.test(html) && /href="\.\/assets\/index-merged\.css"/.test(html) &&
    !/src="\/assets|href="\/assets/.test(html), '① index.html 子路径相对化');
  T(!/url\("\/fonts\//.test(css) && /url\("\.\.\/fonts\//.test(css),
    '① CSS 字体 URL 相对化（/md3e-try/ 子路径零 404）');
  T(/withBasePath/.test(js) && /wallpapers\//.test(js), '① 壁纸走 withBasePath 相对解析');
  T(/surfaceTintForeground/.test(js) && /resolveSemanticForeground/.test(js),
    '① §33 可读性护栏（糖浆底前景择高）已进入产物');

  /* ---------------- ② 43 锁 / drop-in / 可复现 ---------------- */
  const lock = cp.execSync('git diff --name-only -- drop-in/components drop-in/aosp',
    { cwd: ROOT, encoding: 'utf8' }).trim();
  T(lock === '', '② 43 个原有 drop-in 文件 0 差异', lock.slice(0, 120));
  const selfCheck = cp.execSync('node drop-in/verify.mjs', { cwd: ROOT, encoding: 'utf8' });
  T(/0 悬空 \/ 0 别名 \/ 0 孤岛/.test(selfCheck), '② drop-in 自包含自检通过');
  const ESB = '/data/workspace/.p4deps/node_modules/.bin/esbuild';
  const tmpJs = '/tmp/verify-package-rebuild.js';
  cp.execFileSync(ESB, ['src/main.tsx', '--bundle', '--format=iife', '--jsx=automatic',
    '--loader:.css=empty', `--outfile=${tmpJs}`, '--define:process.env.NODE_ENV="production"'],
  { cwd: UL, stdio: 'pipe' });
  T(read(tmpJs) === js, '② esbuild 从新真源逐字节可复现部署 JS');

  /* ---------------- ③ 真 Chrome 子路径 ---------------- */
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const jsErrors = [], fails = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('requestfailed', (r) => fails.push(r.url().slice(-90)));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url().slice(-90)); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/${SUB}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1600);

  const base = await page.evaluate(() => {
    let bf = 0, url = 0;
    for (const e of document.querySelectorAll('*')) {
      const v = getComputedStyle(e).backdropFilter;
      if (v && v !== 'none') { bf++; if (v.includes('url(')) url++; }
    }
    const f = document.querySelector('[data-md3e-control-glass-field]');
    return {
      title: document.title, text: document.getElementById('root')?.innerText.length || 0,
      sections: [...document.querySelectorAll('section')].map((e) => e.id),
      filters: document.querySelectorAll('filter').length, bf, url,
      cap: f?.getAttribute('data-md3e-control-glass-cap'),
      mode: f?.getAttribute('data-md3e-control-glass-mode'),
      nav: [...document.querySelectorAll('header a')].map((e) => e.getAttribute('href')),
      /* §39 纯加载（零模拟）：可拖拽透镜与底板卡片必须自带 url(#) 折射 */
      restingRefraction: document.querySelectorAll('[data-md3e-glass-resting-refraction="1"]').length,
      lensRefraction: (() => {
        const h = [...document.querySelectorAll('[data-md3e-glass-tier="control"]')]
          .find((e) => (e.innerText || '').includes('Optical Lens'));
        const l = h?.querySelector('[data-md3e-glass-layer]');
        return Boolean(l && getComputedStyle(l).backdropFilter.includes('url('));
      })(),
      cardRefraction: (() => {
        const h = [...document.querySelectorAll('[data-md3e-glass-tier="card"]')]
          .find((e) => (e.innerText || '').includes('Expressive 交互控件矩阵'));
        const l = h?.querySelector('[data-md3e-glass-layer]');
        return Boolean(l && getComputedStyle(l).backdropFilter.includes('url('));
      })(),
    };
  });
  T(base.title === 'MD3e × Liquid Glass Lab' && base.text > 5000, '③ 子路径页面完整渲染',
    `${base.title}/${base.text}`);
  /* §74 撤销：独立 #field-lab 消融对照展台与实际实验展台重复、且视觉基调不符，
     已移除，section 9 → 8；按真源码诚实更正。加严兜底：8 个 id 逐个精确断言，
     并显式断言无对照展台残留。 */
  T(base.sections.length === 8 && ['stage', 'optics', 'materials', 'components', 'lab', 'curves',
    'material-shapes', 'architecture'].every((s) => base.sections.includes(s))
    && !base.sections.includes('field-lab'),
  '③ 8 个 section 齐备（§74 重复对照展台已撤销，无 #field-lab 残留）', base.sections.join(','));
  T(base.url <= 8 && base.restingRefraction <= 6 && base.filters <= 16,
    '③ 常驻折射限定光学舞台 always 面、不泛滥；filter 树按档共享不新增 def',
    `url=${base.url} resting=${base.restingRefraction} filters=${base.filters}`);
  T(base.lensRefraction && base.cardRefraction,
    '③ §39 纯加载（零模拟）：可拖拽透镜与底板卡片自带 url(#) 边缘折射',
    `lens=${base.lensRefraction} card=${base.cardRefraction}`);
  T(base.cap === '3', '③ activeLensCap = 3 契约保持', base.cap);
  T(base.nav.includes('#stage') && base.nav.includes('#materials') &&
    base.nav.includes('#components') && base.nav.includes('#architecture'),
  '③ 顶栏 4 项视图锚点齐备', base.nav.join(','));
  T(jsErrors.length === 0 && fails.length === 0 && bad.length === 0,
    '③ 零 JS 错误 / 零请求失败 / 零 HTTP≥400',
    `${jsErrors.slice(0, 2).join('|')} ${bad.slice(0, 3).join('|')}`);

  /* ---------------- ④ 三态 × 明暗 × 口味 + 可读性 ---------------- */
  const clickRadio = (t) => page.evaluate((x) => {
    const e = [...document.querySelectorAll('[role="radio"]')].find((n) => (n.textContent || '').includes(x));
    if (e) { e.click(); return true; } return false;
  }, t);
  const fgAudit = () => page.evaluate(() => {
    const seg = [...document.querySelectorAll('[role="radio"]')].find((e) => e.getAttribute('aria-checked') === 'true');
    const nav = [...document.querySelectorAll('header [role="button"]')]
      .find((e) => /深色模式|浅色模式/.test(e.textContent || ''));
    const rgb = (s) => {
      const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(s || '');
      return m ? { hex: '#' + [1, 2, 3].map((i) => Number(m[i]).toString(16).padStart(2, '0')).join(''),
        a: m[4] === undefined ? 1 : Number(m[4]) } : null;
    };
    const c = (e) => e ? { fg: rgb(getComputedStyle(e).color), bg: rgb(getComputedStyle(e).backgroundColor) } : null;
    return { seg: c(seg), nav: c(nav), checked: seg?.textContent.trim() || '', dark: document.documentElement.classList.contains('dark') };
  });
  let minSeg = 99, minNav = 99, combos = 0;
  for (const dark of [false, true]) {
    if (dark) {
      const ok = await page.evaluate(() => {
        const e = [...document.querySelectorAll('header [role="button"]')]
          .find((n) => /深色模式|浅色模式/.test(n.textContent || ''));
        if (e) { e.click(); return true; } return false;
      });
      T(ok, '④ 明暗切换按钮可用');
      await page.waitForTimeout(350);
    }
    for (const m of ['Matte', 'Liquid', 'Dessert']) {
      T(await clickRadio(m), `④ 三态切换 ${dark ? 'dark' : 'light'}/${m} 可用`);
      /* §49：三态切换有 180/280/380ms 视图过渡与 180ms 底色 transition。
         旧 220ms 会采样到过渡中间帧，headless 软合成下 seg 对比度在
         1.59~6.47 之间假抖动。等过最长过渡 + 两帧稳态再取，不改判据阈值。 */
      await page.waitForTimeout(460);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const a = await fgAudit();
      // 半透明底按 theme.surface 近似合成后算对比度；这里用不透明近似（护栏取严格下界）
      const cr = (x) => x && x.fg && x.bg ? ratio(x.fg.hex, x.bg.hex) : 99;
      const cs = cr(a.seg), cn = cr(a.nav);
      minSeg = Math.min(minSeg, cs); minNav = Math.min(minNav, cn);
      combos++;
      T(cs >= 4.0, `④ 选中态文字对比度 ≥4.0 (${dark ? 'dark' : 'light'}/${m})`, cs.toFixed(2));
      T(cn >= 4.0, `④ 顶栏按钮文字对比度 ≥4.0 (${dark ? 'dark' : 'light'}/${m})`, cn.toFixed(2));
    }
  }
  T(combos === 6, '④ 三态 × 明暗 6 组合全覆盖', combos);
  T(minSeg >= 4.0 && minNav >= 4.0, '④ §33 可读性护栏最低对比度达标',
    `seg=${minSeg.toFixed(2)} nav=${minNav.toFixed(2)}`);

  /* ---------------- ⑤ 瞬态折射 / 融合场景 / 拖拽 ---------------- */
  const sliderPt = await page.evaluate(() => {
    const x = document.querySelector('[role="slider"]');
    x.scrollIntoView({ block: 'center' });
    const r = x.getBoundingClientRect();
    return { x: r.x + r.width * 0.5, y: r.y + r.height / 2 };
  });
  await page.mouse.move(sliderPt.x, sliderPt.y);
  await page.mouse.down(); await page.waitForTimeout(420);
  const press = await page.evaluate(() => {
    const x = document.querySelector('[role="slider"]');
    /* §74 滑块数柄拓展：玻璃拇指 14 → 18px（short 派生 bezel/refraction
       6→8px，倍率 1.55），旧判据按 14px 写死，按真源诚实更正并加严：
       必须挂 url(#) 折射、位移图本地盒 18、专属倍率 1.55。 */
    const t = [...x.querySelectorAll('*')].find((e) => e.dataset.md3eTransientDropId);
    const f = t ? document.getElementById(t.dataset.md3eTransientDropId) : null;
    return { thumb18: !!t && (t.style.width === '18px' || getComputedStyle(t).width === '18px'),
      bf: t ? getComputedStyle(t).backdropFilter : '',
      scale: t ? getComputedStyle(t).getPropertyValue('--md3e-transient-drop-scale').trim() : '',
      feW: f?.querySelector('feImage')?.getAttribute('width') ?? '',
      filters: document.querySelectorAll('filter').length };
  });
  T(press.thumb18 && /url\(/.test(press.bf) && press.feW === '18' && press.scale === '1.55',
    '⑤ 滑块按压展开 18px 清透镜 + 真实 url(#) 折射 + 1.55 专属倍率（§74 拓展）',
    JSON.stringify(press));
  await page.mouse.up(); await page.waitForTimeout(400);
  const release = await page.evaluate(() => {
    const x = document.querySelector('[role="slider"]');
    const t = [...x.querySelectorAll('*')].find((e) => e.dataset.md3eTransientDropId);
    /* §74 诚实更正：旧对象字段名 thumb14 已不存在，`!undefined` 会让判据
       恒真。改为显式「无瞬态透镜」断言，语义不变且可证伪。 */
    return { noTransient: !t };
  });
  T(release.noTransient === true, '⑤ 松手瞬态透镜收回（静止 crisp）', JSON.stringify(release));

  for (const t of ['FAB 液态萌发', 'ToolbarItemGroup', '连通按钮组', '自由吸附 / 橡皮擦↔铅笔']) {
    const ok = await page.evaluate((x) => {
      const e = [...document.querySelectorAll('[role="radio"]')].find((n) => (n.textContent || '').includes(x));
      if (e) { e.scrollIntoView({ block: 'center' }); e.click(); return true; } return false;
    }, t);
    await page.waitForTimeout(420);
    const st = await page.evaluate(() => ({
      members: document.querySelector('[data-md3e-glass-field="container"]')?.getAttribute('data-md3e-glass-field-members'),
      filters: document.querySelectorAll('filter').length,
    }));
    T(ok && Number(st.members) >= 1 && st.filters <= 40, `⑤ 融合场景切换可用：${t}`,
      JSON.stringify(st));
  }
  T(await clickRadio('橡皮擦 ↔ 铅笔（松手回弹）'), '⑤ 橡皮筋回弹物理模式可选');
  await page.waitForTimeout(350);
  T(await clickRadio('自由表面张力（滞回停驻）'), '⑤ 自由滞回吸附物理模式可选');
  await page.waitForTimeout(350);

  /* ---------------- ⑥ 性能观察值 ---------------- */
  const perf = await page.evaluate(async () => {
    const lt = [];
    new PerformanceObserver((l) => { for (const e of l.getEntries()) lt.push(e.duration); })
      .observe({ entryTypes: ['longtask'] });
    const gaps = []; let last = 0;
    await new Promise((res) => { let i = 0; const tick = (t) => { if (last) gaps.push(t - last); last = t; i++;
      if (i < 30) requestAnimationFrame(tick); else res(); }; requestAnimationFrame(tick); });
    const s = gaps.slice().sort((a, b) => a - b);
    return { p50: s[Math.floor(s.length / 2)] || 0, p95: s[Math.floor(s.length * 0.95)] || 0,
      long: lt.length, longMs: Math.round(lt.reduce((a, b) => a + b, 0)) };
  });
  T(perf.p50 > 0, '⑥ 帧采样有效（观察值，非真机 GPU）', JSON.stringify(perf));
  T(jsErrors.length === 0, '⑥ 全程 JS 错误 = 0', jsErrors.slice(0, 3).join('|'));

  fs.writeFileSync('/tmp/verify-package.json', JSON.stringify({ base, combos, minSeg, minNav, press, perf, jsErrors, bad }, null, 1));
  console.log(`组合 ${combos} · 最低对比度 seg=${minSeg.toFixed(2)} nav=${minNav.toFixed(2)} · 静止 url=${base.url}/${base.filters} · 帧 p50=${perf.p50.toFixed(1)}ms`);
  await browser.close(); server.close();
  if (errs.length) {
    console.error(`  ❌ 新真源验收失败 ${errs.length} 项 / ${pass} 通过`);
    errs.forEach((e) => console.error('     - ' + e));
    process.exit(1);
  }
  console.log(`  ✅ 新真源综合验收 · ${pass} 项全绿 · 静态红线 / 43 锁 / 子路径 / 三态×明暗 / 瞬态 / 融合场景`);
})().catch((e) => { console.error('FATAL', e); server.close(); process.exit(1); });
