/**
 * §64 探针：展开式下拉小容器「点击后才有折射」的时机审计
 * ---------------------------------------------------------------------------
 * 用户反馈：折射标定背景展开的小容器，折射效果要「点击了之后」才出现。
 * 本探针用真 Chrome 逐阶段采集：
 *   ① 展开后静止态（不悬停不点击） ② 悬停态 ③ pointerdown 态
 * 对比 rest 层 backdropFilter / glass-state / filter def / 屏幕差分，
 * 判定常驻折射是否被 NestedGlassContext 误禁、是否只在 acquireLens 后出现。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const SITE = '/data/workspace/_site/md3e-try', OUT = '/data/workspace/r64', PORT = 5764;
fs.mkdirSync(OUT, { recursive: true });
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
const PYD = `import sys,json
import numpy as np
from PIL import Image
a=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(float)
b=np.asarray(Image.open(sys.argv[2]).convert('RGB')).astype(float)
d=np.abs(a-b).mean(2)
print(json.dumps({'mean':round(float(d.mean()),2),'max':round(float(d.max()),2),'changed3':int((d>3).sum())}))`;
const diff = (x, y) => JSON.parse(cp.execFileSync('python3', ['-c', PYD, x, y], { encoding: 'utf8' }));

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
  await page.waitForTimeout(2400);

  const snap = () => page.evaluate(() => {
    const box = document.querySelector('[role="listbox"]');
    if (!box) return { open: false };
    const host = box.closest('[data-md3e-glass="GlassSurface"]');
    const layer = host.querySelector('[data-md3e-glass-layer]');
    const restLayer = host.querySelector('[data-md3e-glass-resting-refraction]');
    const cs = (e) => e ? getComputedStyle(e) : null;
    const bf = cs(layer)?.backdropFilter || cs(restLayer)?.backdropFilter || '';
    const m = bf.match(/url\(["']?#([^"')]+)/);
    const f = m ? document.getElementById(m[1]) : null;
    const maps = f ? [...f.querySelectorAll('feDisplacementMap')] : [];
    const img = f?.querySelector('feImage');
    const r = host.getBoundingClientRect();
    return {
      open: true,
      state: host.getAttribute('data-md3e-glass-state'),
      tier: host.getAttribute('data-md3e-glass-tier'),
      filterId: host.getAttribute('data-md3e-glass-filter') || f?.id,
      restAttr: restLayer?.getAttribute('data-md3e-glass-resting-refraction') || null,
      layerBf: bf,
      hostBf: cs(host)?.backdropFilter,
      tree: f ? [...f.children].map((x) => x.tagName) : [],
      channels: maps.length, scales: maps.map((x) => +(+x.getAttribute('scale')).toFixed(2)),
      imgSize: img ? [+img.getAttribute('width'), +img.getAttribute('height')] : [],
      rect: { x: r.x, y: r.y, w: r.width, h: r.height },
      activeLenses: document.querySelectorAll('[data-md3e-glass-state="refracting"]').length,
    };
  });

  const report = { stages: [], jsErrors };
  const trigger = await page.evaluate(() => {
    const e = document.querySelector('[aria-label="折射标定背景"]');
    if (!e) return null;
    e.scrollIntoView({ block: 'center' });
    const r = e.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  if (!trigger) { console.log('trigger not found'); process.exit(1); }
  await page.mouse.click(trigger.x, trigger.y);
  await page.waitForTimeout(700);

  const stages = [
    { id: 'rest', label: '展开后静止（不悬停不点击）' },
    { id: 'hover', label: '悬停 popup' },
    { id: 'down', label: 'pointerdown 选项' },
  ];
  for (const s of stages) {
    if (s.id === 'hover') {
      const r = (await snap()).rect;
      await page.mouse.move(r.x + r.w / 2, r.y + r.h / 2);
      await page.waitForTimeout(420);
    }
    if (s.id === 'down') {
      const r = (await snap()).rect;
      await page.mouse.move(r.x + r.w * 0.5, r.y + 30);
      await page.mouse.down();
      await page.waitForTimeout(420);
    }
    const x = await snap();
    await page.screenshot({ path: `${OUT}/${s.id}.png`,
      clip: { x: x.rect.x - 10, y: x.rect.y - 10, width: x.rect.w + 20, height: x.rect.h + 20 } });
    report.stages.push({ ...s, ...x });
    console.log(`\n【${s.label}】`);
    console.log('  state:', x.state, 'restAttr:', x.restAttr, 'filterId:', x.filterId);
    console.log('  layerBf:', x.layerBf, '\n  tree:', JSON.stringify(x.tree),
      '\n  channels:', x.channels, 'scales:', JSON.stringify(x.scales),
      '\n  imgSize:', JSON.stringify(x.imgSize), 'activeLenses:', x.activeLenses);
  }
  try {
    report.diffRestHover = diff(`${OUT}/rest.png`, `${OUT}/hover.png`);
    report.diffRestDown = diff(`${OUT}/rest.png`, `${OUT}/down.png`);
    console.log('\ndiff rest→hover', JSON.stringify(report.diffRestHover));
    console.log('diff rest→down', JSON.stringify(report.diffRestDown));
  } catch (e) { console.log('diff err', e.message); }
  await page.mouse.up();
  console.log('\njsErrors', jsErrors.length);
  fs.writeFileSync(`${OUT}/audit.json`, JSON.stringify(report, null, 2));
  await browser.close(); await new Promise((r) => server.close(r));
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
