/**
 * §54 验收：拖动期全面修复（内容叠压 + 直角模糊）与全场景回归
 * ==========================================================================
 * 用户在移动设备截图里指出的两类问题：
 *  A) 「橡皮擦」「铅笔」「参数核」重叠时图标与文字标签互相压住；
 *  B) 重叠时拖动的那个边缘有「直角模糊」。
 * 本脚本同时做静态红线、纯计算单测、真 Chrome 拖动实测。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const cp = require('node:child_process');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5664, OUT = '/data/workspace/r54';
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

/* 页面内审计：内容矩形相交 + feImage/feMerge 结构 */
const AUDIT = () => {
  const label = [...document.querySelectorAll('span')].find((s) => s.textContent === '橡皮擦');
  const stage = label?.closest('[data-md3e-skip-taffy="1"]');
  if (!stage) return { noStage: true };
  const nodes = [...stage.children].filter((n) => n.querySelector('span'));
  const info = nodes.map((n) => {
    const r = n.getBoundingClientRect();
    const sp = [...n.querySelectorAll('span')];
    return { cx: r.x + r.width / 2, cy: r.y + r.height / 2,
      icon: sp[0]?.getBoundingClientRect(), txt: sp[sp.length - 1]?.getBoundingClientRect() };
  });
  const crosses = [];
  for (let i = 0; i < info.length; i++) for (let j = i + 1; j < info.length; j++) {
    for (const k of ['icon', 'txt']) {
      const A = info[i][k], B = info[j][k];
      if (!A || !B) continue;
      const ow = Math.min(A.right, B.right) - Math.max(A.left, B.left);
      const oh = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
      if (ow > 0 && oh > 0) crosses.push(`${i}-${j}:${k}:${Math.round(ow)}x${Math.round(oh)}`);
    }
  }
  const f = document.querySelector('filter[data-md3e-field-members="1"]');
  return {
    n: info.length, cx: info.map((i) => Math.round(i.cx)), cy: info.map((i) => Math.round(i.cy)),
    crosses,
    feImgs: f ? [...f.querySelectorAll('feImage[data-md3e-field-member]')].map((n) => ({
      x: n.getAttribute('x'), w: n.getAttribute('width'), hrefLen: (n.getAttribute('href') || '').length,
    })) : [],
    flood: f ? !!f.querySelector('feFlood[result="field-neutral"]') : false,
    mergeIns: f ? [...f.querySelector('feMerge[result="dispmap"]')?.querySelectorAll('feMergeNode') || []]
      .map((n) => n.getAttribute('in')) : [],
    hrefs: f ? [...f.querySelectorAll('feImage[data-md3e-field-member]')]
      .map((n) => n.getAttribute('href')).filter(Boolean) : [],
    glowRest: !document.querySelector('[data-md3e-press-glow-layer]'),
  };
};

(async () => {
  /* ---------------- ① 静态红线 ---------------- */
  const k = read('scripts/unified-lab/src/glass/liquidGlassKernel.ts');
  const fp = read('scripts/unified-lab/src/glass/fluidPhysics.ts');
  const lab = read('scripts/unified-lab/src/components/LiquidDropletFusionLab.tsx');
  T(/transparentOutside\?: boolean/.test(k) && /g\.transparentOutside \? 'T' : ''/.test(k),
    '① transparentOutside 纳入位移图缓存键（成员图与整场图不撞 key）');
  T(/dev >= 1 \? 255 : 0/.test(k) && /if \(g\.transparentOutside\)/.test(k),
    '② 成员位图非边缘带写 alpha=0，边缘带不透明');
  T((k.match(/transparentOutside: true/g) || []).length === 2,
    '③ 仅成员与颈部两处烘焙启用透明化，整场位图不受影响');
  T(/data\[i \+ 3\] = 255;/.test(k), '④ 普通烘焙仍保持全不透明（静止期像素口径不变）');
  T(/MIN_CONTENT_STRETCH = 0\.82/.test(fp) && /export function resolveContentSeparation/.test(fp),
    '⑤ 内容分离约束是物理层纯函数，阈值 0.82 < CONNECT_STRETCH 1.02');
  T(/gap >= range \|\| gap <= 0/.test(fp),
    '⑥ 磁吸只在有边缘间隙时向心拉，重叠区不再推挤（旧下限 -sumR*0.35 已移除）');
  T(/resolveContentSeparation\(bodies, activeId, \{ w: maxW, h: maxH \}\)/.test(lab)
      && /actions\.syncNow\(true, \(\) => \{/.test(lab),
    '⑦ 分离投影在 predicted 几何 / syncNow 之前，图标、场、内容同帧');
  T(/sp\.x\.target = bodies\[i\]\.x/.test(lab),
    '⑧ 被挤开的液滴停在新 home，杜绝弹簧拉回重叠的逐帧拉锯');

  /* ---------------- ② 纯计算单测（esbuild → node） ---------------- */
  const ESB = '/data/workspace/.p4deps/node_modules/.bin/esbuild';
  const tmp = '/tmp/verify-s54-physics.mjs';
  cp.execFileSync(ESB, [path.join(ROOT, 'scripts/unified-lab/src/glass/fluidPhysics.ts'),
    '--bundle', '--format=esm', `--outfile=${tmp}`], { stdio: 'pipe' });
  const phy = await import('file://' + tmp + '?t=' + Date.now());
  const { resolveContentSeparation, contentMinDistance, computeMagneticPull, MIN_CONTENT_STRETCH } = phy;
  const bodies = [
    { id: 'a', x: 100, y: 100, radius: 42 },
    { id: 'b', x: 105, y: 100, radius: 40 },
    { id: 'c', x: 180, y: 100, radius: 34 },
  ];
  const changed = resolveContentSeparation(bodies, 'a', { w: 520, h: 224 });
  const dAB = Math.hypot(bodies[1].x - bodies[0].x, bodies[1].y - bodies[0].y);
  const dBC = Math.hypot(bodies[2].x - bodies[1].x, bodies[2].y - bodies[1].y);
  T(changed && bodies[0].x === 100 && bodies[0].y === 100,
    '⑨ 活动液滴严格不动（1:1 跟手）', JSON.stringify(bodies[0]));
  T(dAB >= contentMinDistance(42, 40) - 0.01 && dBC >= contentMinDistance(40, 34) - 0.01,
    '⑩ 三体链迭代收敛，所有中心距 ≥ 0.82×半径和', JSON.stringify({ dAB, dBC }));
  const dup = [{ id: 'a', x: 50, y: 50, radius: 40 }, { id: 'b', x: 50, y: 50, radius: 40 }];
  resolveContentSeparation(dup, 'a', { w: 520, h: 224 });
  T(Number.isFinite(dup[1].x) && dup[1].x > 50,
    '⑪ 完全重合时有确定方向（无除零 NaN）', JSON.stringify(dup[1]));
  T(computeMagneticPull(100, 100, 42, 130, 100, 40, 30, false, 1.4).px === 0,
    '⑫ 重叠区磁吸力为 0（gap = -52）');
  T(computeMagneticPull(100, 100, 42, 190, 100, 40, 30, false, 1.4).px > 0,
    '⑬ 有间隙时磁吸仍生效（未误伤原功能）');
  T(MIN_CONTENT_STRETCH < 1.02, '⑭ 分离阈值仍允许融合颈部与滞回连接');

  /* ---------------- ③ 真 Chrome 拖动实测 ---------------- */
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const jsErrors = [], fails = [], bad = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('requestfailed', (r) => fails.push(r.url().slice(-60)));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status()); });
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/liquid-glass-lab/`, { waitUntil: 'load' });
  await page.waitForTimeout(2800);
  await page.evaluate(() => {
    const l = [...document.querySelectorAll('span')].find((s) => s.textContent === '橡皮擦');
    l.closest('[data-md3e-skip-taffy="1"]').scrollIntoView({ block: 'center' });
  });
  await page.waitForTimeout(600);
  const rest = await page.evaluate(AUDIT);
  T(rest.n === 3 && rest.crosses.length === 0, '⑮ 静止态三液滴内容零叠压', JSON.stringify(rest.crosses));
  T(rest.glowRest, '⑯ 静止态零跟随光效层');

  const from = { x: rest.cx[0], y: rest.cy[0] };
  const to = { x: rest.cx[1] + 6, y: rest.cy[1] + 12 };
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.waitForTimeout(100);
  const samples = [];
  for (let i = 1; i <= 14; i++) {
    await page.mouse.move(from.x + (to.x - from.x) * i / 14, from.y + (to.y - from.y) * i / 14);
    await page.waitForTimeout(60);
    if (i % 3 === 0) samples.push(await page.evaluate(AUDIT));
  }
  T(samples.every((s) => s.crosses.length === 0),
    '⑰ 拖动全程图标/文字零叠压（旧版实测 icon 11x9 / txt 18x5 相交）',
    JSON.stringify(samples.map((s) => s.crosses)));
  const last = samples[samples.length - 1];
  /* §59：相接成员合并成 1 张局部合并场位图，feImage 数 = 分组数（1~3） */
  /* §74 诚实更正并加严：Chromium 对 backdrop-filter 的 SVG filter 中
     feFlood 打底会让整份 feMerge 位移输入失效（真 Chrome 同帧 scale
     32→0 逐像素差 0.0；去掉后差 3.465 / 10696 显著像素，条纹在球内
     被明显弯折）。故成员快路径为「N feImage + feMerge(仅成员节点)」，
     中性灰打底退役；mask 把可见区裁到成员轮廓，位图外不可见。
     真渲染 A/B 证据另见 verify-chromatic-bleed.cjs。 */
  T(!last.flood
      && last.mergeIns.length >= 1 && last.mergeIns.length <= 3
      && last.mergeIns.every((v, i) => v === `field-m${i}`),
    '⑱ 成员快路径 = 无 feFlood（Chromium 限制）+ feMerge 仅成员节点（§74）',
    JSON.stringify({ flood: last.flood, mergeIns: last.mergeIns }));
  T(last.feImgs.length >= 1 && last.feImgs.length <= 3
      && last.hrefs.length === last.feImgs.length,
    '⑲ 每个分组位移图均绑定 href', JSON.stringify([last.feImgs.length, last.hrefs.length]));

  /* 成员位图 alpha 实测：必须是「透明 + 不透明」二值，而非整张不透明灰 */
  fs.writeFileSync(path.join(OUT, '_s54_member.png'), Buffer.from(last.hrefs[0].split(',')[1], 'base64'));
  /* §59：该帧可能是「局部合并场位图」（整张不透明，含连续边缘梯度），
     也可能是独立成员静图（非边缘带 alpha=0）。两者都必须有真实折射位移，
     且成员静图的 transparentOutside 红线由上方静态断言 ①②③ 守住。 */
  const alpha = JSON.parse(cp.execFileSync('python3', ['-c',
    `from PIL import Image\nimport numpy as np,json\na=np.asarray(Image.open('${path.join(OUT, '_s54_member.png')}').convert('RGBA'))\nt=a.shape[0]*a.shape[1]\ndev=(np.abs(a[:,:,:3].astype(int)-128).max(2)>1).sum()\nprint(json.dumps({'total':int(t),'zero':int((a[:,:,3]==0).sum()),'full':int((a[:,:,3]==255).sum()),'dev':int(dev)}))`],
    { encoding: 'utf8' }));
  T(alpha.dev > alpha.total * 0.03 && alpha.full > 0
      && (alpha.zero > alpha.total * 0.25 || alpha.zero === 0),
    '⑳ 位移图含真实边缘折射且非直角模糊（成员静图透明 / 合并场全不透明）',
    JSON.stringify(alpha));

  await page.screenshot({ path: path.join(OUT, 's54_fixed.png'),
    clip: { x: 126, y: 337, width: 1188, height: 224 } });
  await page.mouse.up();
  try { await page.waitForFunction(() => !document.querySelector('[data-md3e-press-glow-layer]'),
    null, { timeout: 2500 }); } catch { /* 由下方断言如实报出 */ }
  /* §55：总编排里前置步骤多、settle 的 idle 收尾可能晚于固定 700ms。
     等待「成员快路径还原为整场位图」这一真实终态，而不是赌延时；
     超时后仍按实测值断言，不放宽口径。 */
  await page.waitForFunction(() => {
    const f = document.querySelector('filter[data-md3e-field-members="1"]');
    return !f && !document.querySelector('[data-md3e-press-glow-layer]');
  }, null, { timeout: 3500 }).catch(() => {});
  const up = await page.evaluate(AUDIT);
  T(up.crosses.length === 0,
    '㉑ 松手（已融合滞留）后内容仍零叠压', JSON.stringify(up.crosses));
  T(up.feImgs.length === 0 && up.glowRest,
    '㉒ 静止期还原整场位图、零跟随层残留', JSON.stringify({ fe: up.feImgs.length, glow: up.glowRest }));
  T(jsErrors.length === 0 && fails.length === 0 && bad.length === 0,
    '㉓ 全程零 JS 错误 / 零请求失败 / 零 HTTP≥400', JSON.stringify({ jsErrors, fails, bad }));
  console.log(`§54 拖动全面修复（内容分离 + 直角模糊）验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
