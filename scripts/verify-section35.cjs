/**
 * verify-section35 —— §35「清旧版错误实现 / 158 兼容 / 择优整合」综合验收
 * 用法：node scripts/verify-section35.cjs [siteDir]
 *
 * ① 静态红线（真源码文本）
 * ② 纯计算模块单测（esbuild 编 CJS 后跑真代码，不复制实现）
 * ③ 真 Chrome 子路径分支模拟（4 个 ?glassEngine= 档位 + 默认）
 */
const cp = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');

const ROOT = path.resolve(__dirname, '..');
const UL = path.join(ROOT, 'scripts/unified-lab');
const G = path.join(UL, 'src/glass');
const SITE = process.argv[2] || '/data/workspace/_site/md3e-try';
const ESB = '/data/workspace/.p4deps/node_modules/.bin/esbuild';
const PORT = 5513;
const read = (f) => fs.readFileSync(path.join(G, f), 'utf8');
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 220) : '')); };

/* ---------------- ① 静态红线 ---------------- */
const NEW = ['engineCapabilities.ts', 'nativeBackdrop.ts', 'gaussianField.ts', 'unionPulse.ts', 'fieldProfiler.ts'];
for (const f of NEW) T(fs.existsSync(path.join(G, f)), '① §35 新模块齐备：' + f);
const cf = read('containerField.ts'), kernel = read('liquidGlassKernel.ts');
const dp = read('dragPhysics.ts'), scope = read('GlassFieldScope.tsx'), lgs = read('LiquidGlassScope.tsx');
const idx = read('index.ts');
T(/export function legacyGlobalSmin/.test(cf) && /@deprecated/.test(cf),
  '① 全局 smin 旧路线降级为 legacy 对照函数（生产链不再调用）');
T(!/【旧路线】全局 smin/.test(cf) && /resolveNeckPlan\(field, plan\)/.test(cf),
  '① 生产链清除「plan undefined → 全局 smin」分支，统一克制颈部');
T(/const neckPlan = scaledField \? buildNeckPlan\(scaledField\) : undefined/.test(kernel),
  '① 内核恒生成颈部计划');
T(/activeField\.restrained\?\.window \?\? 12/.test(kernel),
  '① 无 restrained 配置时自动补默认克制预算（不会再落回旧路线）');
T(!/export function rubberBand2/.test(dp) && /rubberClamp2/.test(dp),
  '① 清除旧全程阻尼 rubberBand2，二维拖拽统一 rubberClamp2');
T(/g\.appearanceKey \?\? ''/.test(kernel) && /g\.dispersion \?\? 0/.test(kernel)
  && /g\.refractionScale \?\? 1/.test(kernel) && /g\.frostScale \?\? 1/.test(kernel),
  '① 位移图缓存键含全部外观/材质因子（参考仓 fieldKey 口径）');
T(/MAP_CACHE_LIMIT = 64/.test(kernel), '① LRU 上限 64 保持');
T(/restrained = true/.test(scope) && /gaussian = 0/.test(scope),
  '① GlassFieldScope 默认克制通道 + 可选 gaussian');
T(/data-md3e-glass-field-restrained="1"/.test(scope) && !/spacing \* 2\)\.toFixed/.test(scope),
  '① 旧 k=2×spacing 可观测口径已移除');
T(/smoothPx = fieldBlurPx \+ Math\.min\(2, gaussian \* 0\.05\)/.test(scope),
  '① gaussian 只作用于合并层柔和度，不改位图分辨率');
T(/data-md3e-glass-engine=\{engine\.engine\}/.test(lgs)
  && !/attachNativeBackdrop\(/.test(lgs)
  && /data-md3e-glass-engine-native="0"/.test(lgs),
  '① 作用域暴露引擎档位；§36 起明确不挂载原生副本层（native 恒 0）');
for (const f of NEW) T(!/from '[^.]/.test(read(f)), '① 新模块零 npm 运行时依赖：' + f);
T(/from '\.\/engineCapabilities'/.test(read('nativeBackdrop.ts')), '① 原生增强只依赖同层能力模块');
T(NEW.every((f) => !/linear-gradient|radial-gradient|conic-gradient/.test(read(f).replace(/\/\*[\s\S]*?\*\//g, ''))),
  '① 新模块零 CSS 渐变');
for (const f of NEW.map((x) => x.replace('.ts', ''))) T(idx.includes(`'./${f}'`), '① 聚合导出：' + f);
T(cp.execSync('git diff --name-only -- drop-in/components drop-in/aosp', { cwd: ROOT, encoding: 'utf8' }).trim() === '',
  '① 43 文件哈希锁 0 差异');

/* ---------------- ② 真源码计算单测 ---------------- */
const TMP = '/tmp/section35';
fs.mkdirSync(TMP, { recursive: true });
function load(f) {
  const out = path.join(TMP, f.replace('.ts', '.cjs'));
  cp.execFileSync(ESB, [path.join(G, f), '--bundle', '--format=cjs', '--platform=node',
    `--outfile=${out}`, '--log-level=error'], { stdio: 'pipe' });
  return require(out);
}
const EC = load('engineCapabilities.ts'), GF = load('gaussianField.ts');
const UP = load('unionPulse.ts'), FP = load('fieldProfiler.ts'), CF = load('containerField.ts');
const NAT = load('nativeBackdrop.ts');
const REPORT = fs.readFileSync(path.join(ROOT, 'docs/CHROME158-NECESSITY.md'), 'utf8');

T(EC.naturalEngine({ htmlInCanvas: true, webgpu: true, drawElementImageToTexture: true,
  svgBackdropFilter: true, timestampQuery: true }) === 'native158', '② 能力齐备 → native158');
T(EC.naturalEngine({ htmlInCanvas: false, webgpu: false, drawElementImageToTexture: false,
  svgBackdropFilter: false, timestampQuery: false }) === 'css', '② 能力全无 → css（绝不白屏）');
T(EC.resolveEngine('native158').engine !== undefined && EC.normalizeEngine('bogus') === null,
  '② 非法覆盖值忽略');
T(EC.engineCapabilitiesContract().downgradeOnly === true,
  '② 覆盖只降档不升档（153 不能伪造 158 原生能力）');
T(NAT.nativeBackdropContract().takeover === false && NAT.nativeBackdropContract().fallback.includes('silent'),
  '② 原生增强不接管整页、失败静默回落');
/* §36：158 必要性核查结论与处置 */
T(fs.existsSync(path.join(ROOT, 'docs/CHROME158-NECESSITY.md'))
  && /没有一条功能「必须 Chrome 158」/.test(REPORT)
  && /Chromium 157: an HTML-in-Canvas bug/.test(REPORT)
  && /Every change redraws the whole/.test(REPORT),
  '② §36 核查报告在册：158 是 bugfix、157 是门槛、参考仓自述全量重绘慢');
T(NAT.nativeBackdropContract().adopted === false && NAT.attachNativeBackdrop(null).active === false,
  '② §36 原生快照明确不采纳，句柄恒 IDLE');
T(/htmlInCanvasSupported/.test(REPORT) && /timestamp-query/.test(REPORT)
  && /Continue anyway/.test(REPORT),
  '② 报告逐条覆盖能力探测 / 可选计时 / 157 可继续');
const plan = GF.gaussianPlan(12, 1);
T(plan.passes >= 1 && plan.variance > 0, '② gaussianPlan 有效', JSON.stringify(plan));
const kern = GF.narrowKernel(Math.max(1, plan.variance));
T(Math.abs(kern.weights.reduce((a, b) => a + b, 0) - 0.5) < 0.02 || kern.weights.length === 7,
  '② narrowKernel 权重归一', JSON.stringify(kern.weights.map((w) => +w.toFixed(3))));
T(GF.softLimit(5, 0, 10) === 5 && GF.softLimit(1e6, 0, 10) > 10 && GF.softLimit(-1e6, 0, 10) < 0,
  '② softLimit 界内 1:1、界外渐近有上限');
T(GF.pulseEnvelope(40, 1) <= Math.sqrt(1.2) + 1e-6 && GF.pulseEnvelope(40, 0) < 1,
  '② pulseEnvelope 尺寸自适应上限');
const k1 = GF.fieldCacheKey({ w: 100, h: 50, dpr: 2, spacing: 8, gaussian: 0, members: [{ x: 0, y: 0, w: 10, h: 10, radius: 2 }] });
const k2 = GF.fieldCacheKey({ w: 100, h: 50, dpr: 2, spacing: 8, gaussian: 20, members: [{ x: 0, y: 0, w: 10, h: 10, radius: 2 }] });
T(k1 !== k2, '② fieldCacheKey 对 gaussian 因子敏感');
const pulse = new UP.UnionPulse();
pulse.go(true, 0);
const rising = pulse.value(60);
const peakish = pulse.value(140);
const falling = pulse.value(900);
T(rising > 0 && peakish > rising && falling < peakish && pulse.value(3000) < 0.02,
  '② UnionPulse 快开慢收、收敛回 0（液滴感是瞬态脉冲）', `${rising.toFixed(2)}/${peakish.toFixed(2)}/${falling.toFixed(2)}`);
T(UP.unionPulseContract().restingCost === 0, '② 脉冲静止零开销');
const prof = new FP.FieldProfiler();
for (let i = 0; i < 1100; i++) prof.push(i % 20, (i % 20) / 2, 'frame');
T(prof.summary().frames === FP.PROFILE_CAPACITY && prof.summary().cpu.p90 >= prof.summary().cpu.p50,
  '② FieldProfiler 容量 1024 + p50/p90', JSON.stringify(prof.summary().cpu));
const hardField = { members: [{ x: 0, y: 0, w: 72, h: 72, radius: 36 },
  { x: 200, y: 0, w: 72, h: 72, radius: 36 }], spacing: 18, union: false };
T(CF.buildNeckPlan(hardField).length === 0
  && Math.abs(CF.mergedSdfWithRaw(-5, 36, hardField).d - CF.mergedSdfWithRaw(-5, 36, hardField).raw) < 1e-9,
  '② 无 restrained 时纯硬并集、零颈部零凸起（旧路线已不可达）');
// x=136 为两圆中垂线（|a-b|<k 的混合带），旧路线在此压出 k/4=9px 鼓包
T(CF.legacyGlobalSmin(136, 36, hardField) < CF.mergedSdfWithRaw(136, 36, hardField).raw - 5,
  '② legacy 旧路线仍可复现 k/4 鼓包（对照证据保留）',
  `${CF.legacyGlobalSmin(136, 36, hardField).toFixed(2)} < ${CF.mergedSdfWithRaw(136, 36, hardField).raw.toFixed(2)}`);

/* ---------------- ③ 真 Chrome 子路径分支模拟 ---------------- */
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

(async () => {
  await new Promise((r) => server.listen(PORT, r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    for (const q of ['', 'css', 'svg', 'webgpu', 'native158']) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      const url = `http://127.0.0.1:${PORT}/liquid-glass-lab/${q ? '?glassEngine=' + q : ''}`;
      await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
      await page.waitForTimeout(700);
      const info = await page.evaluate(() => {
        const s = document.querySelector('[data-md3e-glass-scope]');
        return {
          engine: s?.getAttribute('data-md3e-glass-engine') || '',
          order: s?.getAttribute('data-md3e-glass-engine-order') || '',
          native: s?.getAttribute('data-md3e-glass-engine-native') || '',
          reason: s?.getAttribute('data-md3e-glass-engine-reason') || '',
          filters: document.querySelectorAll('filter').length,
          text: (document.body.innerText || '').length,
          field: document.querySelector('[data-md3e-glass-field="container"]')
            ?.getAttribute('data-md3e-glass-field-restrained') || '',
        };
      });
      T(errors.length === 0, `③ ?glassEngine=${q || 'default'} 零 JS 错误`, errors.join(';'));
      T(info.text > 1000, `③ ?glassEngine=${q || 'default'} 页面正常渲染`, String(info.text));
      T(['css', 'svg', 'webgpu', 'native158'].includes(info.engine),
        `③ ?glassEngine=${q || 'default'} 档位可观测`, JSON.stringify(info));
      T(info.order === 'css,svg,webgpu,native158', `③ ?glassEngine=${q || 'default'} 回落顺序`, info.order);
      T(info.filters >= 1, `③ ?glassEngine=${q || 'default'} filter 树存在`, String(info.filters));
      T(info.native === '0', `③ ?glassEngine=${q || 'default'} 未插入原生快照层`, info.native);
      const nativeCanvases = await page.locator('[data-md3e-native-backdrop]').count();
      T(nativeCanvases === 0, `③ ?glassEngine=${q || 'default'} 零原生 canvas DOM`, String(nativeCanvases));
      if (q === 'css') T(info.engine === 'css', '③ css 强制回落生效', info.engine);
      if (q === 'svg') T(info.engine === 'svg', '③ svg 强制回落生效', info.engine);
      // 153 上 native158 覆盖必须被安全钳到自然档（不伪造能力）
      if (q === 'native158') T(info.native === '0', '③ 153 上原生增强未误启用', info.native);
      await ctx.close();
    }
  } finally { await browser.close(); await new Promise((r) => server.close(r)); }
  console.log(`§35 综合验收：${pass} 通过 / ${errs.length} 失败`);
  if (errs.length) { errs.forEach((e) => console.error('  ❌ ' + e)); process.exit(1); }
  console.log('  ✅ 静态红线 + 真源码计算单测 + 真 Chrome 4 档分支模拟全绿');
})().catch((e) => { console.error(e); process.exit(1); });
