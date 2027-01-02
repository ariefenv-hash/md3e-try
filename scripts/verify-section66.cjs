/**
 * §71/§73 验收：开关按下放大 → 正圆形制 + 折射参数校准 + 清透默认值
 * ===========================================================================
 * 【用户更正 · 本节口径变更】
 * 原 §66 把开关按下态改成 37/24 连续圆角胶囊透镜视口（形状轴）。用户明确指出：
 * 「我说的仅仅是按下放大之后，它的折射参数需要调整，不是直接改成超椭圆样式，
 *   因此请改回去」。故本节撤销 §66 胶囊视口的全部判据，改为验收：
 *   ① AOSP 正圆 thumb 形制回归（24→28dp、按下 transform 1.449）；
 *   ② 折射**参数**校准：meniscus 剖面 / bezel=0.44·short / refraction=0.64·short /
 *      cap=1.40·R（§73 校准，补偿 feDisplacementMap 的 0.5× 归一化且不过量）；
 *   ③ 合并净增量：Backdrop Root 解除（轨道兄弟层）、dropRo→spring.rebind、
 *      §73 再降一档的超清透表面填充（liquid 0.04 / dessert 0.08）与轻接触影；
 *      竖柄 §65 与滑块拇指 §40~§46 口径一字未动。
 * 判据不是放宽：新增「形状比 = 1」「无 lens 变量」「0.5×scale ≤ 半径」等更严约束。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5785, BASE = '/liquid-glass-lab/';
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
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 400) : '')); };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

(async () => {
  /* ---------------- ① 静态红线 ---------------- */
  const cb = read('scripts/unified-lab/src/glass/controlBridge.tsx');
  const k = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  const sw = read('scripts/unified-lab/src/components/AospExpressiveSwitch.tsx');
  const os = read('scripts/unified-lab/src/glass/opticsSpring.ts');
  const gs = read('scripts/unified-lab/src/glass/glassControlStyles.ts');
  const ec = read('scripts/unified-lab/src/glass/edgeRefraction.ts');
  const mt = read('scripts/unified-lab/src/glass/motionTransitions.ts');

  T(!/export const LENS_ASPECT/.test(cb) && !/--md3e-lens-w/.test(cb)
    && !/LENS_SHIFT_VAR|LENS_ACTIVE_ATTR|lensShiftHandlers/.test(cb),
    '① §66 胶囊视口常量 / CSS 变量 / 滑移监听已全部撤销');
  T(!/var\(--md3e-lens-w/.test(sw) && !/--md3e-lens-shift/.test(sw)
    && /width: `\$\{thumbSize\}px`/.test(sw) && /height: `\$\{thumbSize\}px`/.test(sw),
    '① 组件回到 AOSP 正圆 thumb 尺寸（无 var() 视口改写）');
  T(!/corner: isLensTarget \? 'capsule'/.test(cb) && /corner: 'round'/.test(cb)
    && !/const continuousCorner = g\.corner === 'capsule'/.test(k),
    '① 瞬态 drop 与场层不再消费 capsule 形制');
  T(/export type GlassProfile =[^\n]*'meniscus'/.test(k)
    && /profile === 'meniscus'/.test(k)
    && /0\.5 \* \(1 \+ Math\.cos\(Math\.PI \* t\)\)/.test(k),
    '② meniscus 剖面：0.5·(1+cos πt) 平滑弯月 LUT 落地');
  T(/const usesMeniscus = isSwitchThumb;/.test(cb)
    && /usesMeniscus \? 'meniscus' : EDGE_REFRACTION\.profile/.test(cb)
    && /isPlaybackThumb \? 0\.50 : usesMeniscus \? 0\.44 : 0\.42/.test(cb),
    '② 仅开关小球走 meniscus；竖柄 0.50 / 滑块 0.42 逐值未动');
  T(/Math\.max\(8, Math\.min\(26, Math\.round\(short \* 0\.64\)\)\)/.test(cb)
    && /Math\.max\(6, Math\.min\(22, Math\.round\(short \* 0\.42\)\)\)/.test(cb),
    '② 折射参数：开关 0.64·short（8~26），其余仍 0.42·short（6~22）');
  T(/d\.spec\.profile === 'meniscus'\s*\? Math\.max\(1, d\.spec\.radius \* 1\.40\)/.test(cb),
    '② cap=1.40·R（§73 校准）：补偿 0.5× 归一化且不过量，实际位移 <R');
  T(/'switch-circle'/.test(cb) && /'slider'/.test(cb) && /'playback'/.test(cb),
    '② 缓存键按 switch/slider/playback/liquid 分档，不相串');
  T(/function trackSurfaceFor/.test(cb) && /data-md3e-switch-track="1"/.test(sw)
    && /backdropFilter: 'none'/.test(sw) && /WebkitBackdropFilter: 'none'/.test(sw),
    '③ Backdrop Root 解除：宿主 transparent / none，轨道落兄弟层');
  T(/rebind\(oldId: string, newId: string, cap\?: number\)/.test(os)
    && /activeCaps\[newId\] = cap/.test(os)
    && /spring\.rebind\(prevId, drop\.id, dropCapFor\(t, drop\)\)/.test(cb),
    '③ 尺寸跃迁自动重绑 spring 句柄（含 cap 同步）');
  T(/mode === 'liquid' \? 0\.04 : 0\.08/.test(cb)
    && /isDessert \? 0\.08 : 0\.04/.test(gs),
    '③ §73 瞬态表面填充再降一档，白雾减半、下方纹理清透');
  /* §74：用户许可「修改一下限制，再次拓宽按下普通竖柄」，竖柄专属倍率
     1.50 → 1.62；EDGE 契约（centerRatio / activeFrac / pressOnly）与
     开关/滑块 1.38 一字未动。判据按真源诚实更正并加严：倍率必须为
     1.62，且顶边余量限制须在注释中登记为 bar-1（可审计，不是悄悄放宽）。 */
  T(/centerRatioLimit: 0\.10/.test(ec) && /activeFracLimit: 0\.80/.test(ec)
    && /pressOnly: true/.test(ec) && /PLAYBACK_THUMB_GLASS_SCALE = 1\.62/.test(mt)
    && /CONTROL_THUMB_GLASS_SCALE = 1\.38/.test(mt)
    && /h < bar-1/.test(mt),
    '④ EDGE 契约未放宽；§74 竖柄倍率按用户许可 1.50→1.62 且余量限制已登记');

  /* ---------------- ② 真 Chrome ---------------- */
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 });
  const jsErrors = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url().slice(-70)}`); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);
  const swLoc = page.locator('[role="switch"]').first();
  await swLoc.scrollIntoViewIfNeeded(); await page.waitForTimeout(350);

  const snap = () => page.evaluate(() => {
    const s = document.querySelector('[role="switch"]');
    const t = [...s.querySelectorAll('*')].find((x) => x.dataset.md3eTransientDropId);
    const r = t?.getBoundingClientRect();
    const cs = t ? getComputedStyle(t) : null;
    const f = t ? document.getElementById(t.dataset.md3eTransientDropId) : null;
    const dm = f?.querySelector('feDisplacementMap');
    const fi = f?.querySelector('feImage');
    return { hostBD: getComputedStyle(s).backdropFilter,
      track: !!s.querySelector('[data-md3e-switch-track="1"]'),
      w: r ? +r.width.toFixed(2) : 0, h: r ? +r.height.toFixed(2) : 0,
      ratio: r ? +(r.width / r.height).toFixed(4) : 0,
      backdrop: cs?.backdropFilter ?? '',
      lensW: t?.style.getPropertyValue('--md3e-lens-w') ?? '',
      shift: t?.style.getPropertyValue('--md3e-lens-shift') ?? '',
      scale: dm ? +dm.getAttribute('scale') : 0,
      feW: fi?.getAttribute('width') ?? '', feH: fi?.getAttribute('height') ?? '',
      filterW: f?.getAttribute('width') ?? '',
      lensNodes: document.querySelectorAll('[data-md3e-lens]').length };
  });

  const rest = await snap();
  T((rest.backdrop === 'none' || rest.backdrop === '') && rest.lensNodes === 0 && rest.hostBD === 'none'
    && rest.track === true,
    '⑤ 静止态：零折射 / 零透镜节点 / 宿主无 Backdrop Root / 轨道兄弟层在位', JSON.stringify(rest));

  const box = await swLoc.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down(); await page.waitForTimeout(450);
  /* §74 编排高负载采样时序加固：固定 450ms 曾采到 transform 过渡中间帧，
     按条件等待正圆稳定帧；阈值 40.6±1.2 一字未动，不是放宽。 */
  await page.waitForFunction(() => {
    const s = document.querySelector('[role="switch"]');
    const t = s && [...s.querySelectorAll('*')].find((x) => x.dataset.md3eTransientDropId);
    const r = t?.getBoundingClientRect();
    return !!r && r.width > 39 && r.width < 42;
  }, { timeout: 4000 }).catch(() => {});
  const down = await snap();
  T(down.ratio === 1 && Math.abs(down.w - 40.6) < 1.2 && Math.abs(down.h - 40.6) < 1.2,
    '⑥ 按下放大态仍是正圆（40.6×40.6，1.449×transform），非胶囊/超椭圆', JSON.stringify(down));
  T(!down.lensW && !down.shift && down.lensNodes === 0,
    '⑥ 无任何透镜视口变量 / 内容滑移残留', JSON.stringify({ w: down.lensW, s: down.shift }));
  T(/url\("#md3e-glass-/.test(down.backdrop) && !/blur\(0\.25px\)/.test(down.backdrop),
    '⑦ 折射挂在按下放大态，且无 0.25px 预模糊钝化', down.backdrop);
  T(down.feW === '28' && down.feH === '28' && down.filterW === '28',
    '⑦ feImage / filter userSpace 与 28×28 本地正圆盒逐值对齐', JSON.stringify(down));
  T(down.scale > 0 && down.scale * 0.5 <= 14 && down.scale <= 14 * 1.40,
    '⑦ 折射强度：0.5×scale ≤ 半径14 且 ≤cap=19.6（§73 校准档）',
    JSON.stringify({ scale: down.scale, half: down.scale * 0.5, cap: 14 * 1.40 }));
  T(down.hostBD === 'none' && down.track === true,
    '⑧ 按下期宿主仍不构成 Backdrop Root（小球可采到真实背景）');

  /* 注入条纹做 A/B：只摘 url(#) 看折射贡献 */
  await page.evaluate(() => {
    const s = document.querySelector('[role="switch"]');
    const st = document.createElement('div');
    st.id = 's71-stripes';
    st.style.cssText = 'position:fixed;inset:0;z-index:-1;background:repeating-linear-gradient(90deg,#000 0 3px,#fff 3px 6px)';
    s.parentElement.appendChild(st);
  });
  await page.waitForTimeout(160);
  const clip = { x: box.x - 30, y: box.y - 30, width: box.width + 60, height: box.height + 60 };
  await page.screenshot({ path: '/tmp/s71_on.png', clip });
  await page.evaluate(() => {
    const t = [...document.querySelectorAll('*')].find((x) => x.dataset.md3eTransientDropId);
    if (t) t.style.backdropFilter = 'none';
  });
  await page.waitForTimeout(160);
  await page.screenshot({ path: '/tmp/s71_off.png', clip });
  const { execFileSync } = require('node:child_process');
  const diff = execFileSync('python3', ['-c', `
from PIL import Image, ImageChops
import numpy as np
a=np.array(Image.open('/tmp/s71_on.png').convert('RGB')).astype(float)
b=np.array(Image.open('/tmp/s71_off.png').convert('RGB')).astype(float)
d=np.abs(a-b).mean(axis=2)
print(round(float(d.mean()),3), round(float(np.percentile(d,99)),3), int((d>8).sum()))
`], { encoding: 'utf8' }).trim().split(' ').map(Number);
  T(diff[1] >= 8 && diff[2] > 100,
    '⑨ 真截图 A/B：折射贡献可见（p99 ≥8，显著像素 >100）', JSON.stringify(diff));
  await page.evaluate(() => { const x = document.getElementById('s71-stripes'); if (x) x.remove(); });

  await page.mouse.up(); await page.waitForTimeout(500);
  /* §74：编排高负载下松手 500ms 偶发滤镜尚未撤销（实测 backdrop 仍带 url），
     按条件等待「回扁平」稳定帧再取样；⑩ 判据阈值一字未动。 */
  await page.waitForFunction(() => {
    const s = document.querySelector('[role="switch"]');
    const t = s && [...s.querySelectorAll('*')].find((x) => x.dataset.md3eTransientDropId);
    return !t || !/url\(/.test(getComputedStyle(t).backdropFilter);
  }, { timeout: 4000 }).catch(() => {});
  const up = await snap();
  T((up.backdrop === 'none' || up.backdrop === '') && up.lensNodes === 0 && !up.lensW && !up.shift,
    '⑩ 松手无条件回扁平，无滤镜 / 无透镜残留', JSON.stringify(up));
  T(jsErrors.length === 0, '⑪ 零 JS 错误', jsErrors.join(';'));
  T(bad.length === 0, '⑪ 零 HTTP≥400', bad.slice(0, 3).join(';'));

  console.log(`§71 开关按下放大：正圆形制 + 折射参数校准验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
