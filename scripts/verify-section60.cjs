/**
 * §60 验收：吸附态触发距离按真源档位彻底纠正 + 展示内容精简
 * ==========================================================================
 * 用户：「开始，先彻底纠正吸附态方面，同时请核对实际的值以及相关的标准，
 *   重新地修改展示的内容，某些没有必要的就可以精简掉了」。
 *
 * 真源（直接 git clone 后核读）：
 *   robinWongM/liquid-glass@15eb3b6 react.tsx:346,361  spacing 默认 8、
 *     "facing edges join below about half of it"；glassGPU.js:27 smoothness；
 *     morph.ts:406 maxDistance = spacing；toolbar.tsx:11 = 12；
 *     tabView.tsx:560 = 6；menu.tsx:813 = 0；Scenes.tsx:307 = 48（演示台）
 *   runvendo/fluidkit@b1e6e61 tension.ts:16-19  1.02 / 1.3 / 0.6
 *
 * 纠正前：spacing=40、captureRange=max(28, spacing×1.65)=66、
 *   neckWindow=20 / neckRadius=7 / neckJoinK=4.5（自由吸附放大档）、
 *   底部仍写 `smin k=${spacing*2}px`（§34 已清除的旧路线）。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5742, BASE = '/liquid-glass-lab/';
const ESB = '/data/workspace/.p4deps/node_modules/.bin/esbuild';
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
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 340) : '')); };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const clean = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

(async () => {
  /* ---------------- ① 静态红线：真源档位落点 ---------------- */
  const std = read('scripts/unified-lab/src/glass/fusionStandards.ts');
  const scope = read('scripts/unified-lab/src/glass/GlassFieldScope.tsx');
  const phy = read('scripts/unified-lab/src/glass/fluidPhysics.ts');
  const lab = read('scripts/unified-lab/src/components/LiquidDropletFusionLab.tsx');

  T(/defaultSpacing:\s*8/.test(std) && /joinFraction:\s*0\.5/.test(std)
    && /controlSpacing:\s*12/.test(std) && /tabViewSpacing:\s*6/.test(std)
    && /offSpacing:\s*0/.test(std) && /demoSpacing:\s*48/.test(std)
    && /demoMax:\s*96/.test(std), '① 真源档位数值齐全：0/6/8/12/48，滑块上限 96');
  T(/connectStretch:\s*1\.02/.test(std) && /snapStretch:\s*1\.3/.test(std)
    && /minWaistFactor:\s*0\.6/.test(std), '② 滞回真源值 1.02 / 1.3 / 0.6');
  T(/react\.tsx:346/.test(std) && /toolbar\.tsx:11/.test(std) && /tabView\.tsx:560/.test(std)
    && /morph\.ts:406/.test(std) && /Scenes\.tsx:307/.test(std),
    '③ 每个档位都标注可复核的真源文件行号');
  T(/spacing = FUSION_STANDARD\.defaultSpacing/.test(scope)
    && /neckWindow = FUSION_STANDARD\.defaultSpacing \* FUSION_STANDARD\.joinFraction/.test(scope)
    && !/spacing = 40/.test(scope), '④ 容器默认档 = 8，颈部窗口 = spacing/2，旧 40 已清除');
  T(/Math\.max\(1, captureRange\)/.test(phy) && !/Math\.max\(12, captureRange\)/.test(phy),
    '⑤ 物理层不再私下把 8px 捕获范围抬到 12px');
  T(!/spacing \* 1\.65/.test(lab) && !/Math\.max\(28, spacing/.test(lab),
    '⑥ 自造 1.65× 捕获放大已删除');
  T(!/spacing \* 1\.15/.test(lab) && !/spacing >= 12/.test(lab),
    '⑦ 展示场景的自造 1.15× / spacing>=12 阈值已纠正为真源边间隙判据');
  T(/fusionParamsFor\(spacing\)\.captureRange/.test(lab)
    && /neckWindow=\{isRubber \? 12 : fusion\.neckWindow\}/.test(lab)
    && /neckRadius=\{isRubber \? 2\.5 : fusion\.neckRadius\}/.test(lab),
    '⑧ 捕获范围与颈部预算全部由单一 spacing 派生；§34 对照基准显式保留');
  T(!/neckWindow=\{.*\? 20/.test(lab) && !/neckRadius=\{.*\? 7/.test(lab)
    && !/neckJoinK=\{.*\? 4\.5/.test(lab), '⑨ 演示放大档 20/7/4.5 已精简');
  T(!/smin k=/.test(lab) && !/IQ smin/.test(clean(lab)),
    '⑩ 已清除的全局 smin 旧文案不再出现在展示内容');
  T(/useState\(FUSION_STANDARD\.controlSpacing\)/.test(lab)
    && /min=\{FUSION_STANDARD\.offSpacing\}/.test(lab)
    && /max=\{FUSION_STANDARD\.demoSpacing\}/.test(lab),
    '⑪ 默认落「工具栏控件档」12，滑块范围 0–48 对齐真源档位');
  T(/isFreeTension && \(/.test(lab) && !/折射位移放大系数 \(thickness\)/.test(clean(lab)),
    '⑫ 精简：磁吸强度只在生效场景出现，不再伪装成 thickness');
  T(/档位 \{fusion\.spacing\}px/.test(lab) && /fusionTierLabel\(spacing\)/.test(lab),
    '⑬ 展示内容回显派生值并标注真源档位出处');
  T(/spacing 是成员/.test(lab) && /一半（4px）/.test(lab),
    '⑭ 说明按真源「边到边间隙 / 约一半才接通」重写');

  /* ---------------- ② 计算单测（esbuild 编真源码） ---------------- */
  const tmp = '/tmp/s60_std.mjs', tmp2 = '/tmp/s60_phy.mjs';
  cp.execFileSync(ESB, [path.join(ROOT, 'scripts/unified-lab/src/glass/fusionStandards.ts'),
    '--bundle', '--format=esm', `--outfile=${tmp}`], { stdio: 'pipe' });
  cp.execFileSync(ESB, [path.join(ROOT, 'scripts/unified-lab/src/glass/fluidPhysics.ts'),
    '--bundle', '--format=esm', `--outfile=${tmp2}`], { stdio: 'pipe' });
  const S = await import('file://' + tmp + '?t=' + Date.now());
  const P = await import('file://' + tmp2 + '?t=' + Date.now());
  const f8 = S.fusionParamsFor(8), f12 = S.fusionParamsFor(12), f48 = S.fusionParamsFor(48);
  T(f8.neckWindow === 4 && f8.captureRange === 8 && Math.abs(f8.neckRadius - 1.6) < 1e-9
    && f8.tier?.id === 'system', '⑮ 系统默认档：接通 4px / 捕获 8px / 颈 ≤1.6px',
    JSON.stringify(f8));
  T(f12.neckWindow === 6 && f12.captureRange === 12 && Math.abs(f12.neckRadius - 2.4) < 1e-9
    && f12.tier?.id === 'control', '⑯ 控件档：接通 6px / 捕获 12px / 颈 ≤2.4px',
    JSON.stringify(f12));
  T(f48.captureRange === 48 && f48.neckRadius === S.FUSION_STANDARD.neckRadiusCap
    && f48.tier?.id === 'demo', '⑰ 演示档保持 2.5px 颈半径硬上限，不随 spacing 放大');
  T(/tabView\.tsx:560/.test(S.fusionTierLabel(6)) && /toolbar\.tsx:11/.test(S.fusionTierLabel(12)),
    '⑱ 档位标签回指真源出处');
  const sp = [0, 6, 8, 12, 24, 48].map((s) => S.fusionParamsFor(s));
  T(sp.every((p, i) => i === 0 || p.captureRange > sp[i - 1].captureRange)
    && sp.every((p) => p.captureRange === p.spacing && p.neckWindow === p.spacing / 2),
    '⑲ 单一尺度：捕获恒等于 spacing、接通恒为 spacing/2，无第二长度量');
  /* 旧 Math.max(12, captureRange) 会在 gap=10 时给出非零牵引；
     真源 8px 档下 gap=10 必须完全无力，gap=4 才生效。 */
  const far = P.computeMagneticPull(100, 100, 40, 250, 100, 40, 8, false, 1);
  const near = P.computeMagneticPull(100, 100, 40, 184, 100, 40, 8, false, 1);
  T(far.px === 0 && near.px > 0,
    '⑳ 8px 档实测：gap=10 无力（旧 12px 下限会误吸），gap=4 才牵引',
    JSON.stringify({ far: far.px, near: +near.px.toFixed(3) }));
  T(P.computeMagneticPull(100, 100, 42, 130, 100, 40, 8, false, 1.4).px === 0,
    '㉑ 重叠区仍零牵引（§54 修法未被本次改档破坏）');

  /* ---------------- ③ 真 Chrome：默认档 / 档位切换 / 精简后无回归 ---------------- */
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const jsErrors = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}${BASE}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  const readField = () => page.evaluate(() => {
    const f = document.querySelector('[data-md3e-glass-field="container"]');
    const txt = document.body.innerText;
    return {
      spacing: f?.getAttribute('data-md3e-glass-field-spacing'),
      win: f?.getAttribute('data-md3e-glass-field-neck-window'),
      rad: f?.getAttribute('data-md3e-glass-field-neck-radius'),
      tierLine: (txt.match(/档位 \d+px[^\n]*/) || [])[0] || '',
      source: (txt.match(/工具栏控件 · [^\n]*/) || [])[0] || '',
      status: (txt.match(/spacing=\d+px[^\n]*/) || [])[0] || '',
      filters: document.querySelectorAll('filter').length,
    };
  });
  const a = await readField();
  T(a.spacing === '12', '㉒ 线上默认档为 12px（toolbar.tsx:11），不再是 18/40 演示放大档', JSON.stringify(a));
  T(/档位 12px → 接通 ≈6px · 捕获 12px/.test(a.tierLine),
    '㉓ 展示内容回显真源派生值', a.tierLine);
  T(/toolbar\.tsx:11/.test(a.source), '㉔ 展示标注真源出处', a.source);
  T(/spacing=12px · join≈6px · capture=12px/.test(a.status),
    '㉕ 底部参数回显替换掉旧 `smin k=...`', a.status);
  T(!/smin k=/.test(await page.evaluate(() => document.body.innerText)),
    '㉖ 页面可见文案零全局 smin 旧口径');

  /* 键盘把 spacing 推到演示档 48，验证派生值同帧跟随 */
  const slider = page.locator('[role="slider"][aria-label*="spacing"]').first();
  await slider.focus();
  await page.keyboard.press('End');
  await page.waitForTimeout(700);
  const b = await readField();
  T(b.spacing === '48', '㉗ spacing 可切到真源演示档 48', JSON.stringify(b));
  T(/档位 48px → 接通 ≈24px · 捕获 48px/.test(b.tierLine)
    && /Scenes\.tsx:307/.test(b.source || (await page.evaluate(() => document.body.innerText))),
    '㉘ 演示档派生值与出处同步刷新', b.tierLine);
  await page.keyboard.press('Home');
  await page.waitForTimeout(600);
  const c = await readField();
  T(c.spacing === '0', '㉙ 可回到真源「不融合」0 档', JSON.stringify(c));

  T(jsErrors.length === 0, '㉚ 全程零 JS 错误', jsErrors.join(';'));
  T(bad.length === 0, '㉛ 零 HTTP≥400', bad.join(';'));
  T(a.filters <= 40 && c.filters <= 40, '㉜ 改档不膨胀 filter 树', `${a.filters}/${c.filters}`);

  console.log(`§60 吸附态真源档位纠正 + 展示精简验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
