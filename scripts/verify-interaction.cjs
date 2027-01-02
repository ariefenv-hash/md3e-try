/**
 * verify-interaction —— §37「整合真正更准确的交互逻辑」综合验收
 * 用法：node scripts/verify-interaction.cjs [siteDir]
 *
 * ① 静态红线：旧 M3 数值积分已退出按压链、153 基线、零原生层
 * ② 真源码计算单测：解析解与参考仓 flex.js 逐值对照 + 三分支 + 双套行为
 * ③ 真 Chrome 全组件实测：静止扁平 / 按压玻璃化 / 拖拽跟手 / 松手回原位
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
const REF = '/data/workspace/robin-lg';
const PORT = 5514;
const read = (f) => fs.readFileSync(path.join(G, f), 'utf8');
let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 240) : '')); };

/* ---------------- ① 静态红线 ---------------- */
const bridge = read('controlBridge.tsx'), opt = read('opticsSpring.ts');
const up = read('unionPulse.ts'), ec = read('engineCapabilities.ts'), idx = read('index.ts');
T(/from '\.\/interactionSpring'/.test(bridge) && /stepInteractionChannel/.test(bridge),
  '① 按压链改走 interactionSpring 解析弹簧');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
T(!/M3_SPRING_EXPRESSIVE_FAST|stepSpring/.test(strip(bridge)),
  '① controlBridge 已清除 AOSP 数值积分旧路线');
T(!/M3_SPRING_EXPRESSIVE_FAST|stepSpring/.test(strip(opt)) && /flexBehavior/.test(strip(opt)),
  '① opticsSpring 已换 Flex 双套行为');
T(/from '\.\/interactionSpring'/.test(up) && !/function springValue/.test(up),
  '① UnionPulse 不留第二份临界近似弹簧');
T(/retarget\(st\.sx, 1, release\)/.test(bridge) && /flexBehavior\(\[rect\.width, rect\.height\], true\)/.test(bridge),
  '① 按压 tracking / 松手 release 双套行为落地');
T(/chromeBaseline: 153/.test(ec) && /diagnosticsOnly: true/.test(ec),
  '① 兼容基线钉在 153、能力层纯诊断');
/* §38：旧 bug「只有点击才有折射」的结构性修复 */
T(/const isInteracting =/.test(bridge) && /const deactivateIfIdle =/.test(bridge),
  '① §38 交互态判定 + 条件式撤销落地');
T(/onPointerUpCapture=\{[\s\S]{0,400}?deactivateIfIdle\(el\)/.test(bridge)
  && /onPointerCancelCapture=\{[\s\S]{0,400}?deactivateIfIdle\(el\)/.test(bridge)
  && /onBlurCapture=\{\(e\) => deactivateIfIdle/.test(bridge),
  '① 抬手 / 取消 / blur 三处均改条件撤销');
T(/isInteracting\(el\)\)/.test(bridge) && /activateRef\.current\(el\)/.test(bridge),
  '① 异步 finish 带 hover 恢复 + 幂等重激活兜底');
T(!/onPointerUpCapture=\{[\s\S]{0,400}?[^I]deactivate\(el\)/.test(bridge),
  '① 抬手路径已无无条件 deactivate（回归根因清除）');
T(/export \* from '\.\/interactionSpring'/.test(idx), '① 聚合导出 interactionSpring');
T(!/linear-gradient|radial-gradient|conic-gradient/.test(read('interactionSpring.ts').replace(/\/\*[\s\S]*?\*\//g, '')),
  '① 新模块零 CSS 渐变');
T(!/from '[^.]/.test(read('interactionSpring.ts')), '① 新模块零 npm 运行时依赖');
T(cp.execSync('git diff --name-only -- drop-in/components drop-in/aosp', { cwd: ROOT, encoding: 'utf8' }).trim() === '',
  '① 43 文件哈希锁 0 差异');

/* ---------------- ② 真源码计算单测 ---------------- */
const TMP = '/tmp/interaction-verify';
fs.mkdirSync(TMP, { recursive: true });
function load(f, out) {
  const o = path.join(TMP, out);
  cp.execFileSync(ESB, [path.join(G, f), '--bundle', '--format=cjs', '--platform=node',
    `--outfile=${o}`, '--log-level=error'], { stdio: 'pipe' });
  return require(o);
}
const IS = load('interactionSpring.ts', 'is.cjs');
const UP = load('unionPulse.ts', 'up.cjs');
const OS = load('opticsSpring.ts', 'os.cjs');

/* 用参考仓 flex.js 独立打包成对照组，真·逐值比对，不复制实现 */
const refWrap = path.join(TMP, 'refwrap.js');
fs.writeFileSync(refWrap, `export {Flex} from '${REF}/src/glass/motion/flex.js';\n`);
const refBundle = path.join(TMP, 'ref.cjs');
cp.execFileSync(ESB, [refWrap, '--bundle', '--format=cjs', '--platform=node',
  `--outfile=${refBundle}`, '--log-level=error'], { stdio: 'pipe' });
const { Flex } = require(refBundle);

const size = [48, 48];
const f = new Flex(size, 3);
f.down([24, 24], 0);
f.frame(0.016, [24, 24]); // 首帧 time=null → dt=0
const b = IS.flexBehavior(size, true), target = IS.flexPressScale(size);
const c = IS.makeChannel(1, b.response, b.damping);
IS.retarget(c, target, b);
let maxDiff = 0;
for (const dt of [0.016, 0.016, 0.032, 0.05, 0.1]) {
  const r = f.frame(f.time + dt, [24, 24]);
  IS.stepInteractionChannel(c, dt);
  maxDiff = Math.max(maxDiff, Math.abs(r.scale[0] - c.value));
}
T(maxDiff < 1e-9, '② 解析弹簧与参考仓 flex.js 逐值一致（5 个 dt）', maxDiff.toExponential(2));

/* 三分支行为 */
const branch = (damping) => {
  const s = IS.makeChannel(1, 0.3, damping);
  s.target = 2;
  const vals = [];
  for (let i = 0; i < 120; i++) { IS.stepInteractionChannel(s, 0.016); vals.push(s.value); }
  return { max: Math.max(...vals), settled: s.value, moving: s.velocity !== 0 };
};
const under = branch(0.5), critical = branch(1), over = branch(1.6);
T(under.max > 2.01, '② 欠阻尼分支会过冲（旧临界近似做不到）', String(under.max.toFixed(4)));
T(critical.max <= 2.000001 && !critical.moving, '② 临界分支不过冲且收敛', String(critical.max.toFixed(6)));
T(over.max <= 2.000001 && !over.moving, '② 过阻尼双实根分支收敛', String(over.max.toFixed(6)));
T(Math.abs(critical.settled - 2) < 1e-9 && Math.abs(over.settled - 2) < 1e-9,
  '② 两分支精确落在 target');

const bt = IS.flexBehavior(size, true), br = IS.flexBehavior(size, false);
T(bt.response !== br.response || bt.damping !== br.damping,
  '② 按压 tracking 与松手 release 参数不同（旧单套弹簧无此区分）',
  `${JSON.stringify(bt)} vs ${JSON.stringify(br)}`);
T(JSON.stringify([...IS.FLEX_REST_TARGETS]) === '[1,1,0,0]' && IS.interactionSpringContract().flatAtRest === true
  && IS.interactionSpringContract().restGlow === 0,
  '② Flex 静止契约：扁平 [1,1,0,0] + glow 0');
T(Math.abs(IS.flexPressScale(size) - 4 / 3) < 1e-9
  && Math.abs(OS.OPTICAL_PRESS_FACTOR - IS.flexPressScale(size)) < 1e-9,
  '② 按压抬升倍率由 Flex 尺寸自适应派生（非旧写死 1.28）', String(OS.OPTICAL_PRESS_FACTOR));
T(IS.flexSoftLimit(5, 0, 10) === 5 && IS.flexSoftLimit(1e6, 0, 10) > 10 && IS.flexSoftLimit(-1e6, 0, 10) < 0,
  '② flexSoftLimit 界内 1:1、界外渐近');
T(IS.interactionSpringContract().numericalIntegration === false
  && IS.interactionSpringContract().chromeBaseline === 153,
  '② 契约登记：解析解 + 153 基线');

const pulse = new UP.UnionPulse();
pulse.go(true, 0);
const rising = pulse.value(60), peakish = pulse.value(140), falling = pulse.value(900);
T(rising > 0 && peakish > rising && falling < peakish && pulse.value(3000) < 0.02
  && UP.unionPulseContract().restingCost === 0,
  '② 统一解析弹簧后菜单液滴脉冲仍快开慢收、静止零开销',
  `${rising.toFixed(2)}/${peakish.toFixed(2)}/${falling.toFixed(2)}`);

/* ---------------- ③ 真 Chrome 全组件实测 ---------------- */
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  let fp = path.join(SITE, u === '/' ? 'index.html' : u);
  if (fs.existsSync(fp) && fs.statSync(fp).isDirectory()) fp = path.join(fp, 'index.html');
  if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
  res.end(fs.readFileSync(fp));
});

(async () => {
  await new Promise((r) => server.listen(PORT, r));
  const browser = await pw.chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const jsErrors = [], fails = [], bad = [];
    page.on('pageerror', (e) => jsErrors.push(e.message));
    page.on('requestfailed', (r) => fails.push(r.url().slice(-90)));
    page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url().slice(-90)); });
    await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/,
      (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await page.goto(`http://127.0.0.1:${PORT}/liquid-glass-lab/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);

    const kinds = await page.evaluate(() => ({
      switches: document.querySelectorAll('[role="switch"]').length,
      sliders: document.querySelectorAll('[role="slider"]').length,
      radios: document.querySelectorAll('[role="radio"]').length,
      buttons: document.querySelectorAll('button,[role="button"]').length,
      nativeRange: document.querySelectorAll('input[type=range]').length,
      nativeSelect: document.querySelectorAll('select').length,
      sections: document.querySelectorAll('section').length,
      text: (document.body.innerText || '').length,
    }));
    /* §59 净增量 #optics；§74 Pages 整合新增 #field-lab 展台，8 → 9。
       按真源诚实更正，并加严：展台 canvas 与 4 档按钮必须在线。 */
    T(kinds.sections === 9 && kinds.text > 5000
      && await page.evaluate(() => document.querySelectorAll('#field-lab canvas').length === 1
        && document.querySelectorAll('#field-lab button').length === 4),
    '③ 子路径页面完整渲染（含 #optics / #field-lab 9 section）', JSON.stringify(kinds));
    T(kinds.nativeRange === 0 && kinds.nativeSelect === 0, '③ 零原生 range/select，全站组件填充', JSON.stringify(kinds));
    T(kinds.switches >= 2 && kinds.sliders >= 10 && kinds.buttons >= 50,
      '③ 组件清单齐备（switch/slider/button）', JSON.stringify(kinds));

    const snap = (sel, i) => page.evaluate(([s, j]) => {
      const e = document.querySelectorAll(s)[j];
      const fld = document.querySelector('[data-md3e-control-glass-field]');
      return {
        pressed: e.hasAttribute('data-md3e-pressed'), glow: e.hasAttribute('data-md3e-press-glow'),
        hovered: e.matches(':hover'), focus: e.matches(':focus'),
        warp: e.hasAttribute('data-md3e-warping'), sx: e.style.getPropertyValue('--md3e-warp-sx'),
        pull: e.style.getPropertyValue('--md3e-pull-x'),
        /* §71：开关宿主保持 backdrop-filter:none 以解除 Backdrop Root，
           轨道级滤镜（含 hover 的 url(#)）落在 [data-md3e-switch-track="1"]
           兄弟层；此处按结构读取，阈值一字未动。 */
        bf: getComputedStyle(e.getAttribute('role') === 'switch'
          ? (e.querySelector('[data-md3e-switch-track="1"]') || e) : e).backdropFilter,
        active: fld?.getAttribute('data-md3e-control-glass-active'),
        spring: fld?.getAttribute('data-md3e-control-glass-spring'),
        urlCount: [...document.querySelectorAll('*')].filter((x) => getComputedStyle(x).backdropFilter.includes('url(')).length,
        nativeCanvas: document.querySelectorAll('[data-md3e-native-backdrop]').length,
        dropCount: document.querySelectorAll('[data-md3e-transient-drop-id]').length,
        dropBf: (() => { const t = document.querySelector('[data-md3e-transient-drop-id]');
          return t ? getComputedStyle(t).backdropFilter : ''; })(),
      };
    }, [sel, i]);

    const probe = async (sel, i, label) => {
      const pt = await page.evaluate(([s, j]) => {
        const e = document.querySelectorAll(s)[j]; if (!e) return null;
        e.scrollIntoView({ block: 'center' });
        const r = e.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height };
      }, [sel, i]);
      T(Boolean(pt) && pt.w > 5 && pt.h > 5, `③ ${label} 可定位`, JSON.stringify(pt));
      if (!pt) return;
      const rest = await snap(sel, i);
      T(rest.active === '0' && rest.spring === '0' && !/url\(/.test(rest.bf),
        `③ ${label} 静止扁平：无 url(#) 折射、弹簧槽 0`, JSON.stringify(rest));

      /* §38：hover 本身就必须有折射 —— 证明不是「只有点击才有」 */
      await page.mouse.move(pt.x, pt.y); await page.waitForTimeout(450);
      const hover = await snap(sel, i);
      T(hover.active === '1' && /url\(/.test(hover.bf) && hover.hovered === true,
        `③ ${label} 悬停即有折射（不依赖点击）`, JSON.stringify(hover));

      await page.mouse.down(); await page.waitForTimeout(320);
      const down = await snap(sel, i);
      /* §45：轨道类控件按压时根层扁平（无 blur/url），玻璃化交给小球 drop 层；
         按钮仍走弹簧槽折射。两类都是「按压才玻璃化」，但不共用同一条断言。 */
      const isTrack = /switch|slider|轨道/i.test(label);
      T(down.active === '1' && down.spring === '1' && (isTrack
          ? down.dropCount > 0 && /url\(/.test(down.dropBf)
            && !/blur\(/.test(down.bf) && !/url\(/.test(down.bf)
          : /url\(/.test(down.bf) && down.urlCount > rest.urlCount),
        `③ ${label} 按压玻璃化（轨道扁平单层 / 按钮弹簧槽折射）`, JSON.stringify(down));
      await page.mouse.move(pt.x + 18, pt.y + 6); await page.waitForTimeout(180);
      const drag = await snap(sel, i);
      T(drag.active === '1' && drag.spring === '1', `③ ${label} 拖拽保持玻璃态`, JSON.stringify(drag));

      /* §38 回归红线：松手后指针仍在控件上 → hover 折射必须保留 */
      await page.mouse.up(); await page.waitForTimeout(1000);
      const rel = await snap(sel, i);
      T(rel.hovered === true && rel.spring === '0' && /url\(/.test(rel.bf),
        `③ ${label} 松手后仍 hover：折射保留、弹簧槽释放（旧 bug 回归红线）`, JSON.stringify(rel));
      await page.evaluate(([s, j]) => document.querySelectorAll(s)[j].focus(), [sel, i]);
      await page.waitForTimeout(400);
      const focused = await snap(sel, i);
      T(/url\(/.test(focused.bf) && focused.focus === true,
        `③ ${label} 松手后 focus 保持折射（不靠再点一次）`, JSON.stringify(focused));

      /* 真正移开才允许回落 */
      await page.mouse.move(1400, 880); await page.waitForTimeout(900);
      const away = await snap(sel, i);
      T(away.hovered === false && away.spring === '0' && !/url\(/.test(away.bf),
        `③ ${label} 真正移开才回扁平`, JSON.stringify(away));

      /* 移回来能自行恢复，无需点击 */
      await page.mouse.move(pt.x, pt.y); await page.waitForTimeout(600);
      const back = await snap(sel, i);
      T(/url\(/.test(back.bf) && back.spring === '0',
        `③ ${label} 移回即恢复折射，无需点击`, JSON.stringify(back));
      await page.mouse.move(1400, 880); await page.waitForTimeout(500);

      T(down.nativeCanvas === 0 && rel.nativeCanvas === 0, `③ ${label} 零原生快照层`);
      return { rest, hover, down, drag, rel, focused, away, back };
    };

    const sw = await probe('[role="switch"]', 0, 'Switch 开关小球');
    const sl = await probe('[role="slider"]', 0, 'Slider 轨道滑块');
    const bt = await probe('button,[role="button"]', 3, 'Button 悬浮按钮');
    T(bt && bt.down.warp === true && Number(bt.down.sx) > 1,
      '③ Button 按压期 Flex 抬升形变可见', JSON.stringify(bt?.down));
    T(bt && Number(bt.drag.sx) > Number(bt.down.sx) && Math.abs(Number.parseFloat(bt.drag.pull)) > 0,
      '③ Button 拖拽跟手（sx 渐增 + 位移），非图标先动底板后动', JSON.stringify(bt?.drag));
    T(bt && bt.rel.warp === false && bt.rel.sx === '' && bt.rel.pull === '',
      '③ Button 松手 release 行为回原位、变量清空', JSON.stringify(bt?.rel));

    /* 组件实现方式全量扫描：静止态不应有常驻 url(#) 折射泛滥 */
    const scan = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll('[role="switch"],[role="slider"],button,[role="button"]')];
      const withUrl = nodes.filter((e) => getComputedStyle(e).backdropFilter.includes('url('));
      const withWarp = nodes.filter((e) => e.hasAttribute('data-md3e-warping'));
      const nativeCanvas = document.querySelectorAll('[data-md3e-native-backdrop]').length;
      return { total: nodes.length, withUrl: withUrl.length, withWarp: withWarp.length, nativeCanvas };
    });
    T(scan.total >= 60 && scan.withUrl === 0 && scan.withWarp === 0 && scan.nativeCanvas === 0,
      '③ 全组件静止态零常驻折射 / 零形变残留 / 零原生层', JSON.stringify(scan));
    T(jsErrors.length === 0 && fails.length === 0 && bad.length === 0,
      '③ 全程零 JS 错误 / 零请求失败 / 零 HTTP≥400',
      `${jsErrors.slice(0, 2).join('|')} ${bad.slice(0, 3).join('|')}`);
    await ctx.close();
  } finally { await browser.close(); await new Promise((r) => server.close(r)); }
  console.log(`§37 交互逻辑验收：${pass} 通过 / ${errs.length} 失败`);
  if (errs.length) { errs.forEach((e) => console.error('  ❌ ' + e)); process.exit(1); }
  console.log('  ✅ 静态红线 + 参考仓逐值对照 + 真 Chrome 全组件三态实测全绿');
})().catch((e) => { console.error(e); process.exit(1); });
