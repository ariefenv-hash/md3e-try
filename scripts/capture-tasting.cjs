/**
 * 甜品玻璃对照截图矩阵（分支内独立测试资产）
 * 用法：node scripts/capture-tasting.cjs
 * 输出：/data/workspace/glass-step3-shots/ 下 19 张 2× 高清 PNG（含 P4 折射特写与三态 A/B）
 * （不写入 main / 不进仓库）
 */
const { execFileSync } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const sharp = require('/opt/yb/runtimes/node/24/lib/node_modules/sharp');

const ROOT = path.join(__dirname, '..');
const OUT = '/tmp/glass-tasting';
const SHOTS = '/data/workspace/glass-step3-shots';
const ESBUILD = '/data/workspace/.p4deps/node_modules/.bin/esbuild';
const PORT = 5414;

function bundle() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  execFileSync(ESBUILD, [
    path.join(ROOT, 'scripts/dessert-tasting/main.tsx'),
    '--bundle', '--format=iife', '--jsx=automatic',
    `--outfile=${OUT}/bundle.js`, '--loader:.tsx=tsx',
    '--define:process.env.NODE_ENV="production"',
  ], { stdio: 'pipe' });
  fs.writeFileSync(path.join(OUT, 'index.html'),
    fs.readFileSync(path.join(ROOT, 'scripts/dessert-tasting/index.html'), 'utf8')
      .replace('./main.tsx', './bundle.js'));
}

const server = http.createServer((req, res) => {
  const f = path.join(OUT, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
  if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'text/html' });
  res.end(fs.readFileSync(f));
});

(async () => {
  bundle();
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('**/favicon.ico', (r) => r.fulfill({ status: 200, contentType: 'image/x-icon', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__tasting?.ready === true);

  const set = (fn, ...a) => page.evaluate(([f, args]) => window.__tasting[f](...args), [fn, a]);
  const wait = (ms = 320) => page.waitForTimeout(ms);
  const shot = async (name, loc) => {
    const p = path.join(SHOTS, name);
    if (loc) await loc.screenshot({ path: p }); else await page.screenshot({ path: p });
    console.log('  ✓ ' + name);
  };

  // ① 三态 × 明暗 六联对照
  for (const dark of [false, true]) {
    await set('setDark', dark); await set('setVariant', 'tonal_spot'); await set('setWallpaper', 2);
    for (const m of ['matte', 'liquid', 'dessert']) {
      await set('setMaterial', m); await wait();
      await shot(`${m}-${dark ? 'dark' : 'light'}.png`);
    }
  }

  // ② 四口味 dessert 实拍（壁纸预设 2：Indigo Prism 语义纯色底）
  await set('setDark', false); await set('setMaterial', 'dessert'); await set('setWallpaper', 2);
  for (const v of ['expressive', 'vibrant', 'tonal_spot', 'monochromatic']) {
    await set('setVariant', v); await wait();
    await shot(`dessert-${v}.png`);
  }

  // ③ Switch / Slider 静止 vs 按压瞬态（+20% scale）特写
  await set('setVariant', 'expressive'); await set('setMaterial', 'dessert'); await wait();
  const sw = '#tasting-controls [data-md3e-glass="AospExpressiveSwitch"]';
  const sl = '#tasting-controls [data-md3e-glass="AospExpressiveSlider"]';
  await shot('switch-rest.png', page.locator(sw));
  await set('press', sw); await wait(110);
  await shot('switch-press.png', page.locator(sw));
  await set('release', sw); await wait(950);
  await shot('slider-rest.png', page.locator(sl));
  await set('press', sl); await wait(110);
  await shot('slider-press.png', page.locator(sl));
  await set('release', sl); await wait(950);

  // ④ P4 新增：「本体模糊 + 边缘折射」特写（静止零 url vs 交互真实折射）
  await set('setVariant', 'tonal_spot'); await set('setMaterial', 'dessert'); await wait();
  await shot('refraction-rest.png', page.locator('#tasting-controls'));
  await set('press', sw); await wait(140);
  await shot('refraction-feature.png', page.locator('#tasting-controls'));
  await set('release', sw); await wait(950);

  // ⑤ P4 新增：三态 A/B 拼图（明/暗各一张），供人眼判定「糖浆果冻 vs 塑料感」
  const compose = async (name, parts) => {
    const H = 450, gap = 12;
    const imgs = [];
    for (const f of parts) {
      const buf = await sharp(path.join(SHOTS, f)).resize({ height: H }).toBuffer();
      imgs.push({ buf, w: (await sharp(buf).metadata()).width });
    }
    let left = gap;
    const layers = imgs.map((im) => { const l = { input: im.buf, left, top: 0 }; left += im.w + gap; return l; });
    await sharp({ create: { width: left, height: H, channels: 4, background: '#0b0b10' } })
      .composite(layers).png().toFile(path.join(SHOTS, name));
    console.log('  ✓ ' + name);
  };
  await compose('ab-three-state-light.png', ['matte-light.png', 'liquid-light.png', 'dessert-light.png']);
  await compose('ab-three-state-dark.png', ['matte-dark.png', 'liquid-dark.png', 'dessert-dark.png']);
  await compose('ab-blur-refraction.png', ['refraction-rest.png', 'refraction-feature.png']);

  // 附：按压瞬态的真实 scale 值（供人眼评判时对照）
  const scales = await page.evaluate(() => [...document.querySelectorAll('#md3e-liquid-glass-registry feDisplacementMap')]
    .map((d) => Number(d.getAttribute('scale'))));
  // P4 零伪高光实据：试吃台（drop-in 侧真源）静止态与交互态都不得出现高光层/inset 描边
  const glow = await page.evaluate(() => ({
    specularNodes: document.querySelectorAll('[class*="md3e-glass-specular"]').length,
    specularVar: [...document.querySelectorAll('[data-md3e-glass]')]
      .filter((e) => e.style.getPropertyValue('--md3e-glass-specular') !== '').length,
    glassInset: [...document.querySelectorAll('[data-md3e-glass],[data-md3e-glass-layer]')]
      .filter((e) => /inset/.test(getComputedStyle(e).boxShadow)).length,
    warpEdge: [...document.querySelectorAll('*')]
      .filter((e) => e.style.getPropertyValue('--md3e-warp-edge') !== '').length,
  }));
  await browser.close(); server.close();
  const files = fs.readdirSync(SHOTS).filter((f) => f.endsWith('.png'));
  console.log(`  对照截图矩阵 · ${files.length} 张 → ${SHOTS} · JS 错误 ${errs.length} · filter scales ${JSON.stringify(scales)}`);
  console.log(`  P4 零伪高光 · ${JSON.stringify(glow)}`);
  if (files.length !== 19 || errs.length ||
      glow.specularNodes || glow.specularVar || glow.glassInset || glow.warpEdge) process.exit(1);
})().catch((e) => { console.error('FATAL', e); server.close(); process.exit(1); });
