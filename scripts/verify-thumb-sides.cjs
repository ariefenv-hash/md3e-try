/**
 * §74 竖柄二次拓宽 · 两侧填充块折射 A/B 验收
 * ---------------------------------------------------------------------------
 * 用户：「再次拓宽按下普通竖柄，使它放大的程度能够让其更加明显地看到
 * 对于两侧的填充块的折射」。
 *
 * 做法：真 Chrome 加载 1.50（旧 bundle）与 1.62（当前真源）两版，注入静态
 * 条纹底纹压住实时波形动画，按下竖柄后对「有 url 折射 / 摘掉 url」做同帧
 * A/B 截图；以竖柄中心为界，分别量左右两侧轨道填充块 ROI 的差分强度。
 * 判据不靠单一绝对值（headless 软合成有相位抖动），用「新版两侧 ROI 均
 * 不低于旧版 + 至少一侧明显提升 + 静止态零折射」组合锁定。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const OUT = '/data/workspace/r74sides';
const PORT = 5812, BASE = '/liquid-glass-lab/';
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
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 300) : '')); };

async function run(page, tag) {
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1800);
  /* 静态条纹底纹：压住每帧滚动的实时波形，A/B 两帧之间只差 url 本身 */
  const q = await page.evaluate(() => {
    const host = document.querySelector('[data-md3e-wavy-playback="1"]');
    if (!host) return null;
    host.scrollIntoView({ block: 'center' });
    if (!host.querySelector('#s74-stripes')) {
      const d = document.createElement('div');
      d.id = 's74-stripes';
      d.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:0;border-radius:inherit;'
        + 'background:repeating-linear-gradient(90deg,#111 0 4px,#eee 4px 8px);';
      host.insertBefore(d, host.firstChild);
    }
    const t = document.querySelector('[data-md3e-playback-thumb]');
    const r = t.getBoundingClientRect();
    const hr = host.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2,
      w: r.width, h: r.height, hx: hr.x, hy: hr.y, hw: hr.width, hh: hr.height };
  });
  if (!q) return { tag, error: '播放条/竖柄未找到' };
  await page.waitForTimeout(500);
  await page.mouse.move(q.x, q.y); await page.mouse.down();
  await page.waitForFunction(() => {
    const t = document.querySelector('[data-md3e-playback-thumb]');
    const r = t?.getBoundingClientRect();
    return !!r && r.width > 20 && r.height < 34;
  }, { timeout: 4000 }).catch(() => {});
  await page.waitForTimeout(350);
  const st = await page.evaluate(() => {
    const t = document.querySelector('[data-md3e-playback-thumb]');
    const cs = getComputedStyle(t);
    const r = t.getBoundingClientRect();
    return { w: r.width, h: r.height, bf: cs.backdropFilter,
      scale: cs.getPropertyValue('--md3e-transient-drop-scale').trim() };
  });
  /* 截图区：以竖柄中心为中点，左右各 60px、上下播放条整高 + 余量 */
  const clip = { x: Math.max(0, q.x - 62), y: Math.max(0, q.hy - 4),
    width: 124, height: Math.min(60, q.hh + 8) };
  const on = `${OUT}/${tag}_有折射.png`;
  await page.screenshot({ path: on, clip });
  /* 只摘掉 url，保留 saturate，避免布局/合成层变化引入噪声 */
  await page.evaluate(() => {
    const t = document.querySelector('[data-md3e-playback-thumb]');
    const v = getComputedStyle(t).backdropFilter.replace(/\s*url\([^)]*\)/, '');
    t.style.setProperty('backdrop-filter', v || 'none');
    t.style.setProperty('-webkit-backdrop-filter', v || 'none');
  });
  await page.waitForTimeout(180);
  const off = `${OUT}/${tag}_无折射.png`;
  await page.screenshot({ path: off, clip });
  await page.mouse.up();
  return { tag, ...st, clip, on, off };
}

function metrics(res) {
  const { execFileSync: ex } = require('node:child_process');
  const py = `
from PIL import Image
import numpy as np, json, sys
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int)
b=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(int)
d=np.abs(a-b).max(2)
h,w=d.shape
cx=w//2
# 竖柄本体带宽 (按放大后宽度/2 + 2px)，左右各取 26px 的填充块 ROI
half=int(__W__/2)+3
L=d[:, max(0,cx-half-26):max(0,cx-half)]
R=d[:, min(w,cx+half):min(w,cx+half+26)]
band=d[:, max(0,cx-half-26):min(w,cx+half+26)]
print(json.dumps({'shape':[h,w],'leftMean':float(L.mean()),'rightMean':float(R.mean()),
 'leftP99':float(np.percentile(L,99)),'rightP99':float(np.percentile(R,99)),
 'sideMean':float((L.mean()+R.mean())/2),'bandMean':float(band.mean()),
 'bandChanged':int((band>12).sum()),'bandP99':float(np.percentile(band,99))}))
`.replace('__W__', String(Math.round(res.w)));
  const out = ex('python3', ['-c', py, res.on, res.off], { encoding: 'utf8' });
  return JSON.parse(out.trim().split('\n').pop());
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  /* 旧 1.50 基线：从 git 历史 e1451a8 的部署 JS 导出，确保同源于线上曾发布版 */
  const old = `${OUT}/baseline_1.50.js`;
  if (!fs.existsSync(old)) {
    const buf = execFileSync('git', ['-c', 'safe.directory=' + ROOT, 'show',
      'e1451a8:scripts/unified-lab/assets/index-merged.js'], { cwd: ROOT, maxBuffer: 20 * 1024 * 1024 });
    fs.writeFileSync(old, buf);
  }
  const cur = path.join(ROOT, 'scripts/unified-lab/assets/index-merged.js');
  T(fs.existsSync(old) && fs.existsSync(cur), '① 新旧 bundle 均可取（1.50 / 1.62 A/B 基线）');

  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader',
      '--use-gl=angle', '--use-angle=swiftshader'] });
  const res = {};
  for (const [tag, file] of [['old', old], ['new', cur]]) {
    JS = file;
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const jsErrors = [], bad = [];
    page.on('pageerror', (e) => jsErrors.push(e.message));
    page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status()); });
    await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/,
      (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    res[tag] = await run(page, tag);
    res[tag].jsErrors = jsErrors.length; res[tag].bad = bad.length;
    await page.close();
  }
  console.log('  A/B 状态：' + JSON.stringify(res));
  T(!res.old.error && !res.new.error, '② 两版播放条竖柄都成功按下并截图');
  T(parseFloat(res.new.scale) === 1.62 && parseFloat(res.old.scale) === 1.50,
    '③ 放大倍率 1.50 → 1.62 在真 DOM 上生效', JSON.stringify([res.old.scale, res.new.scale]));
  T(res.new.w > res.old.w && res.new.h > res.old.h
    && res.new.w >= 22.2 && res.new.h < 34 - 1,
    '④ 新版按下 22.68×32.4，确比旧版宽高，且余量 ≥1px 不顶 34px 播放条',
    JSON.stringify({ old: [res.old.w, res.old.h], now: [res.new.w, res.new.h] }));
  T(res.new.bf.includes('url(') && res.new.jsErrors === 0 && res.new.bad === 0,
    '⑤ 新版真实挂折射滤镜，零 JS 错误 / 零 HTTP≥400');

  const mo = metrics(res.old), mn = metrics(res.new);
  console.log('  旧 1.50 两侧差分：' + JSON.stringify(mo));
  console.log('  新 1.62 两侧差分：' + JSON.stringify(mn));
  T(mo.bandMean > 1 && mn.bandMean > 1, '⑥ 两版在竖柄+两侧带内都有可测折射（不是空 A/B）');
  T(mn.leftMean >= mo.leftMean * 0.95 && mn.rightMean >= mo.rightMean * 0.95,
    '⑦ 拓宽后左右两侧填充块折射均不弱于旧版（无单侧退化）',
    JSON.stringify({ old: [+mo.leftMean.toFixed(2), +mo.rightMean.toFixed(2)],
      now: [+mn.leftMean.toFixed(2), +mn.rightMean.toFixed(2)] }));
  T(mn.sideMean > mo.sideMean,
    '⑧ 两侧填充块平均折射差分较 1.50 提升（放大程度带来更明显可见度）',
    JSON.stringify({ old: +mo.sideMean.toFixed(2), now: +mn.sideMean.toFixed(2),
      gain: +(mn.sideMean / (mo.sideMean || 1)).toFixed(3) }));
  T(mn.bandChanged >= mo.bandChanged * 0.9 && mn.bandP99 >= 12,
    '⑨ 折射带显著像素与峰值仍在（未靠降噪/模糊刷分）',
    JSON.stringify({ old: [mo.bandChanged, +mo.bandP99.toFixed(1)], now: [mn.bandChanged, +mn.bandP99.toFixed(1)] }));

  console.log(`§74 竖柄二次拓宽 · 两侧填充块折射 A/B：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
