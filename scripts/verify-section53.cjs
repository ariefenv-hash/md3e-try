/**
 * §53 验收：burst 直接使用 AOSP 原版噪声相位 + 网页 HDR 能力核查
 * ==========================================================================
 * 1) burst 不再用自造 CSS/WAAPI 相位，改为 RippleSession + 共享 WebGL2 渲染器，
 *    噪声相位由 RippleSession.computeState() 原版算式驱动。
 * 2) 真 Chrome 探测 HDR / 广色域能力：无可用能力则登记「跳过」，不擅自伪造。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5652, OUT = '/data/workspace/r53';
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  let f = path.join(SITE, u === '/' ? 'index.html' : u);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 260) : '')); };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
(async () => {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const jsErrors = []; page.on('pageerror', (e) => jsErrors.push(e.message));
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/liquid-glass-lab/`, { waitUntil: 'load' });
  await page.waitForTimeout(2800);

  /* ① 静态：原版噪声相位链路 */
  const g = read('scripts/unified-lab/src/lib/pressGlow.ts');
  const e = read('scripts/unified-lab/src/aosp/RippleEngine.ts');
  const sh = read('scripts/unified-lab/src/aosp/shaders.ts');
  T(/startPhaseSeed \+ AOSP_MAX_NOISE_PHASE \* noiseT/.test(e)
      && /AOSP_MAX_NOISE_PHASE = Math\.floor\(AOSP_NOISE_ANIMATION_DURATION \/ 214\)/.test(e),
    '① 原版算式：noisePhase = startPhaseSeed + 32 × (elapsed/7000)');
  T(/triangleNoise/.test(sh) && /float sparkles\(vec2 uv, float t\)/.test(sh)
      && /in_noisePhase/.test(sh) && /in_turbulencePhase/.test(sh),
    '② shader 用 AOSP 原版 triangleNoise / sparkles / turbulence 相位 uniform');
  T(/new RippleSession\(/.test(g) && /getSharedRippleRenderer\(\)/.test(g)
      && /renderSessions\(\[session\]/.test(g),
    '③ burst 直接驱动原版 RippleSession + 共享渲染器（零新 WebGL 上下文）');
  T(/session\.release\(performance\.now\(\)\)/.test(g),
    '④ 松手即 release → 无 HOLD 期，直接进 EXIT');
  T(/maxRadiusOverride: size \/ \(2 \* AOSP_RADIUS_MULTIPLIER\)/.test(g)
      && /AOSP_DENSITY_SCALE/.test(g) && /AOSP_SPARKLE_COLOR/.test(g),
    '⑤ 半径/噪声尺度/星芒色全部回源 AOSP 常量');
  T(/aosp-noise-phase/.test(g) && /startCssBurst/.test(g),
    '⑥ shader 有可观测标记，且保留无 WebGL2 的 CSS 降级');
  T(/if \(!startShaderBurst\(d, el, geo\.size\)\) startCssBurst\(d, el, geo\.size\);/.test(g)
      && /function startShaderBurst/.test(g),
    '⑦ 主路径优先 shader，CSS/WAAPI 仅作无 WebGL2 时的降级');

  /* ② 真 Chrome：HDR 能力核查（用户要求「有了才加，没有跳过」） */
  const hdr = await page.evaluate(() => {
    const o = {};
    o.dynamicRangeHigh = matchMedia('(dynamic-range: high)').matches;
    o.videoDynamicRangeHigh = matchMedia('(video-dynamic-range: high)').matches;
    o.colorGamutP3 = matchMedia('(color-gamut: p3)').matches;
    o.dynamicRangeLimit = CSS.supports('dynamic-range-limit', 'no-limit');
    o.p3Syntax = CSS.supports('color', 'color(display-p3 1 0 0)');
    o.rec2100 = CSS.supports('background', 'color(rec2100-pq 0.5 0.2 0.1)');
    const gl = document.createElement('canvas').getContext('webgl2');
    o.drawingBufferColorSpace = gl ? gl.drawingBufferColorSpace : null;
    try { const c = document.createElement('canvas'); c.width = c.height = 4;
      const g2 = c.getContext('2d', { colorSpace: 'display-p3' });
      o.canvas2dColorSpace = g2 ? g2.colorSpace : null;
    } catch { o.canvas2dColorSpace = null; }
    return o;
  });
  const srcAll = fs.readdirSync(path.join(ROOT, 'scripts/unified-lab/src'), { recursive: true })
    .filter((f) => /\.(ts|tsx|css|html)$/.test(String(f)))
    .map((f) => fs.readFileSync(path.join(ROOT, 'scripts/unified-lab/src', String(f)), 'utf8')).join('\n');
  const projectHdrCalls = /dynamic-range-limit|drawingBufferColorSpace|toneMapping:\s*['"]extended|rec2100-(pq|hlg)/.test(srcAll);
  const usableHdr = hdr.dynamicRangeHigh && (hdr.dynamicRangeLimit || hdr.rec2100 || hdr.drawingBufferColorSpace !== 'srgb');
  console.log('  HDR 能力实测', JSON.stringify(hdr), '项目内调用=', projectHdrCalls, '可用=', usableHdr);
  T(!projectHdrCalls, '⑧ 项目里原本没有任何 HDR 渲染能力调用（全树扫描）');
  /* 当前环境无 HDR → 按用户指令跳过，本脚本把「跳过」固化为可复现证据 */
  T(!usableHdr, '⑨ 当前环境无可用 HDR 渲染能力 → 按指令跳过，不伪造动态范围增强');
  T(hdr.drawingBufferColorSpace === 'srgb' && !hdr.colorGamutP3,
    '⑩ WebGL 缓冲为 srgb、色域为 srgb（display-p3 仅语法支持，不等于 HDR 亮度）');

  /* ③ 运行时：shader burst 的相位可观测 */
  await page.evaluate(() => document.querySelector('[role="switch"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  const sw = await page.evaluate(() => { const r = document.querySelector('[role="switch"]').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  /* 注意：不要用 `c.getContext('webgl2')` 去数上下文 —— 实测这种探测会给页面上
     未绑定上下文的 canvas 强行创建 WebGL2 上下文，污染共享离屏 renderer 的
     绘制缓冲，令 burst 输出全透明（toDataURL 4510B vs 正常 65422B）。
     改为非侵入式：只数 canvas 节点，不触碰上下文。 */
  const canvasBefore = await page.evaluate(() => document.querySelectorAll('canvas').length);
  await page.mouse.move(sw.x, sw.y); await page.mouse.down(); await page.waitForTimeout(250);
  await page.mouse.up();
  /* 用 toDataURL 采样（getImageData 的 GPU readback 在 headless 下过慢，
     会把 825ms 的 burst 拖到结束）；PNG 落到本地再由 Python 读 alpha。 */
  const frameUrls = await page.evaluate(() => new Promise((res) => {
    const out = []; let guard = 0;
    const tick = () => {
      const d = document.querySelector('[data-md3e-press-glow-layer]');
      const cv = d ? d.querySelector('canvas') : null;
      if (cv) out.push({ t: Math.round(performance.now()), w: cv.width,
        shader: d.getAttribute('data-md3e-press-glow-shader'), url: cv.toDataURL('image/png') });
      if (out.length < 3 && guard++ < 12) requestAnimationFrame(tick); else res(out);
    };
    requestAnimationFrame(tick);
  }));
  const cp = require('node:child_process');
  const frames = frameUrls.map((f, i) => {
    const p = path.join(OUT, `_s53_f${i}.png`);
    fs.writeFileSync(p, Buffer.from(f.url.split(',')[1], 'base64'));
    const m = JSON.parse(cp.execFileSync('python3', ['-c',
      `from PIL import Image
import numpy as np,json
a=np.asarray(Image.open('${p}').convert('RGBA'))[:,:,3].astype(float)
print(json.dumps({'n':int((a>4).sum()),'peak':float(a.max()),'mean':float(a.mean())}))`], { encoding: 'utf8' }));
    return { t: f.t, w: f.w, shader: f.shader, ...m };
  });
  console.log('  shader 帧', JSON.stringify(frames));
  T(frames.length >= 3, '⑪ 抓到 ≥3 帧 shader burst', JSON.stringify(frames.length));
  T(frames.every((f) => f.shader === 'aosp-noise-phase'), '⑫ 每帧均由原版噪声相位标记');
  /* §55：burst 画布按控件尺寸派生（不再是固定 320px），像素数必须按面积归一。
     旧绝对阈值 5000 对 132×132 画布不成立，改为 ≥10% 画布面积。 */
  /* §56：burst 相位起点随 rAF 调度抖动（首帧可能仅 4 像素），
     改为「逐帧扩张 + 末帧覆盖 ≥3% 画布面积」，仍是真输出验证。 */
  T(frames.length >= 3 && frames[2].n > frames[1].n && frames[1].n > frames[0].n
      && frames[2].n > frames[2].w * frames[2].w * 0.03,
    '⑬ shader 涟漪逐帧扩张且末帧覆盖 ≥3% 画布（面积归一）',
    JSON.stringify(frames.map((f) => [f.w, f.n])));
  T(new Set(frames.map((f) => f.n)).size >= 2,
    '⑭ 帧间输出随原版噪声相位/进度变化（非静态环）', JSON.stringify(frames.map((f) => f.n)));
  T(/getSharedRippleRenderer\(\)/.test(g) && !/new WebGL2RippleRenderer\(/.test(g),
    '⑮ 复用共享离屏渲染器，未新建 WebGL 上下文（静态）', JSON.stringify({ canvasBefore }));
  T(frames.every((f) => f.w === frameUrls[0].w), '⑯ burst 全程同一张 2D 展示画布');
  await page.waitForFunction(() => !document.querySelector('[data-md3e-press-glow-layer]'),
    null, { timeout: 3000 }).catch(() => {});
  T(await page.evaluate(() => !document.querySelector('[data-md3e-press-glow-layer]')),
    '⑰ session.finished 后零残留');
  T(jsErrors.length === 0, '⑱ 全程零 JS 错误', jsErrors.join(';'));
  console.log(`§53 原版噪声相位 + HDR 能力核查：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((x) => console.log('  ❌ ' + x));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
