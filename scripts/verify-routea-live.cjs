/**
 * §74 Route A 主切换 · 线上实验展台真实渲染验收
 * ---------------------------------------------------------------------------
 * 用户：「官方演示图不行啊，得应用到实际的上面的实验展示中，实验展示内容仍是旧版」。
 * 本脚本证明：GlassEffectContainer 相邻玻璃融合实验室（自由吸附 / 橡皮擦↔铅笔）
 * 的**实际位移图**已改由 unifiedField 单一二维 SDF 场求值，而不是仅多了一个
 * 独立对照展台。做法：真 Chrome 拖拽成员触发相接态，解码 filter 里真实
 * feImage[data-md3e-field-member] 的 PNG 位图，量中心行折射幅值剖面。
 *
 * 另一半：把旧版 bundle（git HEAD 之前的 index-merged.js）作为 A/B 基线，
 * 同几何同拖拽，比较位图尺寸与数据 URL，确认「实验展示内容真的换了」。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5806, BASE = '/liquid-glass-lab/';
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
let JS = '';
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  let f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (u.endsWith('index-merged.js')) f = JS;
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  r.end(fs.readFileSync(f));
});
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 260) : '')); };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/** 解码真实 feImage 位移图，量中心行幅值剖面（§69 同口径 + C6 外扩平移） */
async function dragAndMeasure(page, tag) {
  await page.locator('[data-md3e-glass-field="container"]').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(350);
  const drops = await page.evaluate(() => {
    const f = document.querySelector('[data-md3e-glass-field="container"]');
    return [...f.querySelectorAll('div')].filter((x) => {
      const r = x.getBoundingClientRect();
      return r.width > 60 && r.width < 100 && r.height > 60 && r.height < 100
        && x.className.toString().includes('rounded-full');
    }).map((e) => { const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  });
  if (drops.length < 3) return { tag, error: '液滴未找到' };
  const d = drops[0];
  await page.mouse.move(d.x, d.y); await page.mouse.down();
  await page.mouse.move(d.x + 55, d.y, { steps: 6 });
  await page.waitForTimeout(250);
  const hrefs = await page.evaluate(() =>
    [...document.querySelectorAll('filter feImage[data-md3e-field-member]')]
      .map((x) => x.getAttribute('href')));
  const out = { tag, hrefs: hrefs.length, hrefLen: hrefs[0]?.length ?? 0 };
  if (hrefs.length && hrefs[0]?.startsWith('data:image/png;base64,')) {
    const b64 = hrefs[0].slice(22);
    const dev = await page.evaluate(async (b) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const cx = c.getContext('2d'); cx.drawImage(img, 0, 0);
      const data = cx.getImageData(0, 0, c.width, c.height).data;
      const row = Math.round(c.height / 2);
      const at = (x) => { const i = (row * c.width + Math.round(x)) * 4;
        return (Math.abs(data[i] - 128) + Math.abs(data[i + 1] - 128) + Math.abs(data[i + 2] - 128)) / 3; };
      const shift = (c.width - 487) / 2;
      const maxIn = (a, b2) => { let m = 0; for (let x = a; x <= b2; x++) m = Math.max(m, at(x + shift)); return m; };
      return { w: c.width, h: c.height, shift,
        outerL: maxIn(35, 60), outerR: maxIn(415, 450),
        innerAB: maxIn(185, 220), innerBC: maxIn(310, 345) };
    }, b64);
    Object.assign(out, dev);
    out.rAB = dev.innerAB / dev.outerL;
    out.rBC = dev.innerBC / dev.outerR;
    if (tag === 'new') fs.writeFileSync('/data/workspace/r74ab/pair_routea_live.png', Buffer.from(b64, 'base64'));
  }
  await page.mouse.up();
  return out;
}

(async () => {
  /* ---------------- ① 静态接线 ---------------- */
  const cf = read('scripts/unified-lab/src/glass/containerField.ts');
  const k = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  const scope = read('scripts/unified-lab/src/glass/GlassFieldScope.tsx');
  T(/export function routeAConfigFor\(/.test(cf) && /bridgeFadeAt\(/.test(cf),
    '① containerField 提供 Route A 配置与桥接间隙带淡出（真源侧）');
  T(/const routeA = scaledField && g\.routeAField/.test(k)
    && /fieldGradient\(px \+ 0\.5, py \+ 0\.5, scaledField, dBezel, neckPlan, routeA\)/.test(k),
    '② 烘焙像素循环把 routeA 配置传给场求值（默认 undefined 旧口径）');
  T(/merge: activeField\.restrained\?\.merge/.test(k),
    '③ scaledField 透传 merge，首帧整场烘焙与 pair 位图同口径');
  T(/const pad = Math\.max\(6, Math\.round\(bezel \* 1\.6\)\)/.test(k),
    '④ C6：pair 位图按 1.6×bezel 对称外扩，防薄边裁断');
  T(/routeAField: neckMerge/.test(scope) && /useMergedField,/.test(scope),
    '⑤ GlassFieldScope 自由吸附通道置位，其余三展示场景零回归');
  T(/if \(q\.bridgeFade > 0\) mag \*= 1 - FUSION_RIM_FADE \* q\.bridgeFade/.test(k),
    '⑥ 融合间隙带按 §69 同强度淡出，内侧 rim 几乎消失');

  /* ---------------- ② 真 Chrome A/B ---------------- */
  const old = '/data/workspace/r74ab/old/index-merged.js';
  const cur = path.join(ROOT, 'scripts/unified-lab/assets/index-merged.js');
  fs.mkdirSync('/data/workspace/r74ab', { recursive: true });
  if (!fs.existsSync(old)) {
    cp.execFileSync('git', ['-c', 'safe.directory=' + ROOT, 'show',
      'HEAD:scripts/unified-lab/assets/index-merged.js'], { cwd: ROOT, stdio: 'pipe' });
  }
  T(fs.existsSync(old) && fs.existsSync(cur), '⑦ 新旧 bundle 均可取（A/B 基线）');

  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const results = {};
  for (const [tag, file] of [['old', old], ['new', cur]]) {
    JS = file;
    const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 });
    const jsErrors = [], bad = [];
    page.on('pageerror', (e) => jsErrors.push(e.message));
    page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status()); });
    await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/,
      (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1800);
    results[tag] = await dragAndMeasure(page, tag);
    results[tag].jsErrors = jsErrors.length;
    results[tag].bad = bad.length;
    await page.close();
  }
  console.log('  A/B：' + JSON.stringify(results));

  T(results.old.hrefs === 1 && results.new.hrefs === 1,
    '⑧ 两版都真实生成相接态局部合并场位移图', JSON.stringify([results.old.hrefs, results.new.hrefs]));
  T(results.new.jsErrors === 0 && results.new.bad === 0,
    '⑨ 新版零 JS 错误 / 零 HTTP≥400');
  T(results.new.w > results.old.w && results.new.shift > 0 && results.new.shift < 30,
    '⑩ C6 外扩在真实位图上生效（宽度增加、平移量可审计）',
    JSON.stringify({ oldW: results.old.w, newW: results.new.w, shift: results.new.shift }));
  T(results.new.hrefLen !== results.old.hrefLen,
    '⑪ 实验展台位图内容与旧补丁路线不同（不是只加一个独立展台）',
    JSON.stringify({ oldLen: results.old.hrefLen, newLen: results.new.hrefLen }));
  T(results.new.outerL >= 30 && results.new.outerR >= 30,
    '⑫ 外轮廓 rim 完整保留（Route A 未误伤外缘）',
    JSON.stringify({ outerL: results.new.outerL, outerR: results.new.outerR }));
  T(results.new.rAB <= 0.30 && results.new.rBC <= 0.45,
    '⑬ 融合区内轮廓 rim ≤30% / ≤45%（§69 判据在新表示层仍成立）',
    JSON.stringify({ rAB: +results.new.rAB.toFixed(3), rBC: +results.new.rBC.toFixed(3) }));
  T(results.new.w > 400 && results.new.h > 200,
    '⑭ 位移图仍是 CSS px 1:1（dispScale=2 口径），未降级');

  console.log(`§74 Route A 主切换 · 实验展台实渲染验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
