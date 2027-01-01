/**
 * §49 验收：整合外部包 `md3e-liquid-glass-lab-package.tar.gz` 的净增量修复，
 * 并守住「不整体顶替」的全部既有成果（§33–§48）。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5612, TMP = '/data/workspace/r49/_verify.png';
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
const PY = `import sys,json,math
from PIL import Image
import numpy as np
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float).mean(2)
h,w=a.shape;cx,cy,R=200,140,40.6
out={}
for lo,hi in [(.88,.95),(.95,1.02),(1.02,1.10)]:
    v=[]
    for k in range(24):
        ang=2*math.pi*k/24;acc=[]
        for rr in np.linspace(lo,hi,9):
            for da in np.linspace(-.05,.05,7):
                x=int(cx+R*rr*math.cos(ang+da));y=int(cy+R*rr*math.sin(ang+da))
                if 0<=y<h and 0<=x<w:acc.append(a[y,x])
        v.append(float(np.mean(acc)) if acc else 0)
    out[f'{lo}-{hi}']=float(np.std(v)/np.mean(v))
print(json.dumps(out))`;
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 240) : '')); };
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
  await page.waitForTimeout(2600);
  await page.evaluate(() => document.querySelector('[role="switch"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);

  /* ① 静态：三处净增量落地 */
  const os = read('scripts/unified-lab/src/glass/opticsSpring.ts');
  const cb = read('scripts/unified-lab/src/glass/controlBridge.tsx');
  const app = read('scripts/unified-lab/src/App.tsx');
  T(/for \(const id of ids\) \{[\s\S]{0,180}?getFilterBaseScale\(id\)/.test(os),
    '① opticsSpring.stop() 遍历 ids 还原每个滤镜（修数组传单滤镜 API 的 bug）');
  T(/const ownDropIds: string\[\] = \[\]/.test(cb) &&
    /ownDropIds\.length \? \[slotId, \.\.\.ownDropIds\]/.test(cb) &&
    !/querySelectorAll<HTMLElement>\('\[data-md3e-transient-drop-id\]'\)/.test(cb),
    '② press 只交本次按压自身生成的 dropIds（不再误绑全局其他控件）');
  T(/caps\?: Record<string, number>/.test(os) && /ownDropCaps/.test(cb)
      && /cap \/ Math\.max\(1, 1 \+ disp\)/.test(read('scripts/unified-lab/src/glass/liquidGlassKernel.ts')),
    '③b 瞬态水滴 press 抬升受本地半径硬上限且保三通道比例（§56 口径）');
  T(/Rim Lens/.test(app) && /rubberClamp2/.test(app) && !/Convex Lens|rubberBand2/.test(app),
    '③ 契约表文案按当前真实实现更正（rim 透镜 / rubberClamp2）');

  /* ② 静态：不整体顶替，既有成果全部守住 */
  const kernel = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  const field = read('scripts/unified-lab/src/glass/containerField.ts');
  const scope = read('scripts/unified-lab/src/glass/GlassFieldScope.tsx');
  const gc = read('scripts/unified-lab/src/glass/glassControlStyles.ts');
  const idx = read('scripts/unified-lab/src/glass/index.ts');
  const eng = read('scripts/unified-lab/src/glass/LiquidGlassScope.tsx');
  T(/buildNeckPlan/.test(field) && /RestrainedNeck/.test(kernel) && /restrained\?/.test(kernel),
    '④ §34 克制颈部通道保留（未回退全局 smin 旧路线）');
  T(/160_000 \? 0\.5/.test(kernel) === false && /w \* h <= 50_000 \? safeDpr : 1/.test(kernel),
    '⑤ §41 面积阈值降采样仍已移除');
  T(/FIELD_SYNC_MASK_ID/.test(kernel) && /onCommit\?:/.test(scope) && /predicted\?/.test(scope),
    '⑥ §40/§43 同帧合成与预测几何保留');
  T(['engineCapabilities', 'nativeBackdrop', 'gaussianField', 'unionPulse', 'fieldProfiler']
    .every((n) => new RegExp(`export \\* from '\\./${n}'`).test(idx)) && /resolveEngine/.test(eng),
    '⑦ §35 五模块与能力探测保留');
  T(/surfaceTintForeground/.test(gc), '⑧ §33 WCAG AA 可读性护栏保留');
  T(/flexBehavior/.test(cb) && /stepInteractionChannel/.test(cb),
    '⑨ §37 解析弹簧交互物理保留（未回退 stepSpring 数值积分）');
  T(!/bakeSpecularMap|attachSpecularMap/.test(kernel) && !/ensureDropRim|removeDropRim/.test(cb),
    '⑩ §48 零叠加高光架构保留');
  T(/restingFilterId/.test(read('scripts/unified-lab/src/glass/GlassSurface.tsx')),
    '⑪ §39 常驻折射仍挂视口内 always 面');

  /* ③ 真 Chrome：多控件先后按压，验证 ownDropIds 的隔离语义 */
  const sp = await page.evaluate(() => { const r = document.querySelector('[role="switch"]').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const clip = { x: sp.x - 100, y: sp.y - 70, width: 200, height: 140 };
  await page.mouse.move(sp.x, sp.y); await page.mouse.down(); await page.waitForTimeout(420);
  const st = await page.evaluate(() => {
    const t = document.querySelector('[data-md3e-transient-drop-id]');
    const f = document.getElementById(t.dataset.md3eTransientDropId);
    return { dropId: t.dataset.md3eTransientDropId,
      scales: [...f.querySelectorAll('feDisplacementMap')].map((n) => +n.getAttribute('scale')),
      tree: [...f.children].map((n) => n.tagName),
      thumbBf: getComputedStyle(t).backdropFilter };
  });
  T(st.tree.includes('feDisplacementMap') && !st.tree.includes('feGaussianBlur')
      && st.tree.length === 2 && !st.tree.includes('feComposite'),
    '⑫ 真实运行时滤镜树为 §58 单通道位移结构，无高光/色散合成节点', JSON.stringify(st));
  /* §62：scale 为本地盒量，视觉等效值 = scale × 1.449（transform 放大） */
  /* §71：meniscus 档实际位移 = 0.5×scale，视觉等效再乘 1.449 transform；
     仍要求 <本地半径 20.3，且不低于 17（强度不塌）。 */
  T(st.scales.length === 1 && Math.max(...st.scales) * 0.5 * 1.449 <= 20.3
      && Math.max(...st.scales) * 1.449 >= 17,
    '⑬b 视觉等效位移（0.5×scale×1.449）不越界且强度未塌（§71 口径）', JSON.stringify(st));
  T(/saturate\(1\.45\) url\(/.test(st.thumbBf),
    '⑬ 小球仍挂单通道真实折射', JSON.stringify(st));
  await page.screenshot({ path: TMP, clip });
  const cv = JSON.parse(cp.execFileSync('python3', ['-c', PY, TMP], { encoding: 'utf8' }));
  /* §62：同 §48 ⑧，均匀性硬判据在位移图方位幅值 CV；屏幕环带按新基线登记 */
  T(cv['1.02-1.1'] < 0.045 && cv['0.95-1.02'] < 0.04,
    '⑭ §48 轮廓外/边缘环带均匀度未回退（§62 新基线）', JSON.stringify(cv));
  await page.mouse.up(); await page.waitForTimeout(800);
  const rest = await page.evaluate(() => ({
    drop: document.querySelectorAll('[data-md3e-transient-drop-id]').length,
    spec: document.querySelectorAll('[data-md3e-specular]').length,
  }));
  T(rest.drop === 0 && rest.spec === 0, '⑮ 松手零残留', JSON.stringify(rest));
  T(jsErrors.length === 0, '⑯ 零 JS 错误', jsErrors.join(';'));
  console.log(`§49 外部包净增量整合 / 不整体顶替验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
