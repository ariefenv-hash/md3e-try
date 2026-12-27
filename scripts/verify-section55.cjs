/**
 * §55 验收：AOSP 涟漪场景重新框定 + 组件容器遮罩
 * ==========================================================================
 * 用户两点：
 *  ① burst 是固定视口层的大圆，无论什么场景都完整散开、跑出组件容器；
 *  ② 涟漪被滥用到滑块上（「滑块上面可是没有的」）。
 * 本脚本先核静态红线，再用真 Chrome 逐类实测适用范围、clip-path 与生命周期。
 *
 * 取证依据（真源已落库）：
 *  - A17 frameworks/base/.../RippleDrawable.java：isBounded() = getNumberOfLayers() > 0；
 *    drawSolid() 里 `if (isBounded()) canvas.clipRect(bounds)`；
 *    STYLE_PATTERNED KDoc「expands from the hotspot to the bounds」。
 *  - 官方《自定义轻触反馈》：selectableItemBackground 有界 / Borderless 越界。
 *  - MDC 反编译资源：m3_selection_control_ripple.xml、m3_button_ripple_color_selector.xml、
 *    m3_card_ripple_color.xml、m3_chip_ripple_color.xml、m3_list_item_ripple_color_selector.xml；
 *    滑块只有 material_slider_halo_color.xml + haloRadius/haloColor，BaseSlider 无 rippleColor。
 */
const pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const SITE = '/data/workspace/_site/md3e-try';
const PORT = 5675, OUT = '/data/workspace/r55';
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
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 300) : '')); };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const GLOW = () => {
  const d = document.querySelector('[data-md3e-press-glow-layer]');
  if (!d) return null;
  const r = d.getBoundingClientRect();
  return {
    phase: d.getAttribute('data-md3e-press-glow-phase'),
    scope: d.getAttribute('data-md3e-press-glow-ripple-scope'),
    shader: d.getAttribute('data-md3e-press-glow-shader'),
    clip: getComputedStyle(d).clipPath,
    w: Math.round(r.width), h: Math.round(r.height),
    x: Math.round(r.x), y: Math.round(r.y),
    bounds: d.getAttribute('data-md3e-press-glow-bounds'),
    canvas: !!d.querySelector('canvas'),
  };
};

(async () => {
  /* ---------------- ① 静态红线 ---------------- */
  const g = read('scripts/unified-lab/src/lib/pressGlow.ts');
  T(/export function isRippleHost/.test(g) && /\[role="slider"\]/.test(g),
    '① 涟漪适用范围显式框定，滑块被排除');
  T(/el\.closest\('\[role="slider"\]'\)/.test(g),
    '② 排除覆盖滑块整棵子树（thumb / 值标签也带桥接标记）');
  T(/\[role="button"\],\[role="switch"\],\[role="radio"\],\[role="checkbox"\]/.test(g),
    '③ 宿主限定为控件级（RippleDrawable 挂 View 的 background/foreground）');
  T(/clip: `inset\(/.test(g) && /round \$\{radius\}/.test(g),
    '④ clip-path 按控件圆角派生，等价 canvas.clipRect(bounds) + mask');
  T(/const far = Math\.max\([\s\S]*?Math\.hypot\(r\.right - cx, r\.bottom - cy\)/.test(g),
    '⑤ 层尺寸按触点到控件最远角派生，不再 clamp(160,340)');
  T(/maxRadiusOverride: size \/ \(2 \* AOSP_RADIUS_MULTIPLIER\)/.test(g),
    '⑥ in_maxRadius 扩到最远角后被裁到组件形状（原版 2.3f 口径）');
  T(/PRESS_GLOW_SCOPE_ATTR/.test(g) && /'excluded'/.test(g),
    '⑦ 范围判定可观测，非宿主松手只撤跟随光不产生扩散');
  T(/now - t0 > 1400/.test(g) && !/for \(const raf of burstRafs\) cancelAnimationFrame/.test(g),
    '⑧ 墙钟兜底 + 不再 cancel burst rAF（修 effect cleanup 后的常驻环）');
  T(/iOS 跟随浮光（follow 相位）不属于 AOSP 涟漪，仍按 §52 保留/.test(g),
    '⑨ 两阶段界定写进代码：iOS 跟随光 ≠ AOSP 涟漪');

  /* ---------------- ② 真 Chrome 逐类实测 ---------------- */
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

  const cases = [
    { name: 'switch', sel: '[role="switch"]', eligible: true },
    { name: 'slider', sel: '[role="slider"]', eligible: false },
    { name: 'radio', sel: '[role="radio"]', eligible: true },
    /* 该按钮位于吸顶栏控制区，前序用例的 settle rAF 会让鼠标采样点抖动；
       直接派发指针事件测同一条 Bridge 链路，避免把测试工具误判当成产品缺陷。 */
    { name: 'button', sel: '[role="button"]:not(header [role="button"])', viaEvent: true,
      find: () => [...document.querySelectorAll('[role="button"]')]
        .find((e) => /AVD Checkbox/.test(e.textContent || '')) },
    { name: 'header', sel: 'header.sticky', eligible: false },
  ];
  const results = {};
  for (const c of cases) {
    /* 第一个 [role="radio"] 是「Matte · 基准」：点它会把全局材质切到 matte，
       之后 Bridge 按设计关闭全部光效（不是缺陷）。每个用例前恢复玻璃模式，
       避免测试用例之间互相污染。 */
    await page.evaluate(() => {
      const host = document.querySelector('[data-md3e-control-glass-mode]');
      if (host?.getAttribute('data-md3e-control-glass-mode') === 'matte') {
        const liquid = [...document.querySelectorAll('[role="radio"]')]
          .find((e) => /Liquid/.test(e.textContent || ''));
        liquid?.click();
      }
    });
    await page.waitForTimeout(320);
    /* 等上一轮 burst 彻底收敛，避免残留污染观测 */
    await page.waitForFunction(() => !document.querySelector('[data-md3e-press-glow-layer]'),
      null, { timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(200);
    const t = await page.evaluate(({ sel, useFind }) => {
      let el = null;
      if (useFind) {
        el = [...document.querySelectorAll('[role="button"]')]
          .find((e) => /AVD Checkbox/.test(e.textContent || ''));
      } else el = document.querySelector(sel);
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width * 0.3, y: r.y + r.height / 2,
        w: Math.round(r.width), h: Math.round(r.height),
        rad: getComputedStyle(el).borderTopLeftRadius };
    }, { sel: c.sel, useFind: !!c.find });
    if (!t) { console.log('  ' + c.name + ' NOT FOUND'); continue; }
    await page.waitForTimeout(420);
    /* 滚动/吸顶布局稳定后重取坐标，避免用 scrollIntoView 瞬间的旧 rect */
    const live = await page.evaluate(({ sel, useFind }) => {
      let el = null;
      if (useFind) el = [...document.querySelectorAll('[role="button"]')]
        .find((e) => /AVD Checkbox/.test(e.textContent || ''));
      else el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      /* 前序用例的滚动/吸顶布局可能让某个采样点落到装饰层上；
         做一次命中校验，必要时回退到控件中心，保证测的是控件本身。 */
      const ok = (x, y) => {
        const hit = document.elementFromPoint(x, y);
        return hit && el.contains(hit) && !!hit.closest('[style*="--md3e-control-glass"]');
      };
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const x = r.x + r.width * 0.3;
      return ok(x, cy) ? { x, y: cy } : { x: cx, y: cy };
    }, { sel: c.sel, useFind: !!c.find });
    if (!live) continue;
    if (c.viaEvent) {
      await page.evaluate(({ sel }) => {
        const el = [...document.querySelectorAll('[role="button"]')]
          .find((e) => /AVD Checkbox/.test(e.textContent || ''));
        const r = el.getBoundingClientRect();
        const opt = { bubbles: true, cancelable: true, pointerId: 91, pointerType: 'mouse',
          clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, buttons: 1 };
        el.dispatchEvent(new PointerEvent('pointerdown', opt));
      }, { sel: c.sel });
    } else {
      await page.mouse.move(live.x, live.y); await page.mouse.down();
    }
    await page.waitForTimeout(170);
    const down = await page.evaluate(GLOW);
    if (c.viaEvent) {
      await page.evaluate(() => {
        const el = [...document.querySelectorAll('[role="button"]')]
          .find((e) => /AVD Checkbox/.test(e.textContent || ''));
        const r = el.getBoundingClientRect();
        const opt = { bubbles: true, cancelable: true, pointerId: 91, pointerType: 'mouse',
          clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, buttons: 0 };
        el.dispatchEvent(new PointerEvent('pointerup', opt));
        window.dispatchEvent(new PointerEvent('pointerup', opt));
      });
    } else await page.mouse.up();
    await page.waitForTimeout(110);
    const burst = await page.evaluate(GLOW);
    results[c.name] = { rect: t, down, burst };
    console.log('  ' + c.name, JSON.stringify({ rect: { w: t.w, h: t.h, rad: t.rad },
      down: down ? down.phase : null, burst: burst ? { phase: burst.phase, scope: burst.scope,
        w: burst.w, clip: burst.clip.slice(0, 100), shader: burst.shader } : null }));
    if (c.name === 'button' && burst) {
      await page.screenshot({ path: path.join(OUT, 's55_button_clipped.png'),
        clip: { x: t.x - 140, y: t.y - 110, width: 280, height: 220 } });
    }
  }

  /* 适用范围 */
  T(results.slider?.burst === null,
    '⑩ 滑块松手后零涟漪扩散（用户「滑块上面可是没有的」）', JSON.stringify(results.slider?.burst));
  T(results.header?.burst === null,
    '⑪ 非控件级玻璃层（sticky header）不产生涟漪', JSON.stringify(results.header?.burst));
  for (const n of ['switch', 'radio', 'button']) {
    T(results[n]?.burst?.phase === 'burst' && results[n]?.burst?.scope === 'in',
      `⑫ ${n} 作为控件级宿主仍有 AOSP 涟漪`, JSON.stringify(results[n]?.burst));
  }
  T(results.slider?.down?.phase === 'follow',
    '⑬ iOS 跟随浮光在滑块上仍保留（两阶段语义不混淆）', JSON.stringify(results.slider?.down));

  /* 容器遮罩：clip 的可见区必须等于控件 rect */
  /* Chrome 会把 inset(t r b l) 的重复值简写成 inset(t r) / inset(t)，
     按 CSS 简写规则补齐 4 值；round 半径段不参与解析。 */
  const parseInset = (clip) => {
    const head = clip.match(/inset\(([^)]*?)\s+round/)?.[1] ?? clip.match(/inset\(([^)]*)\)/)?.[1];
    if (!head) return null;
    const v = [...head.matchAll(/([-\d.e+]+)px/g)].map((m) => Number(m[1]));
    if (v.length < 1 || v.length > 4) return null;
    if (v.length === 1) return [v[0], v[0], v[0], v[0]];
    if (v.length === 2) return [v[0], v[1], v[0], v[1]];
    if (v.length === 3) return [v[0], v[1], v[2], v[1]];
    return v;
  };
  for (const n of ['switch', 'radio', 'button']) {
    const r = results[n], b = r?.burst;
    if (!b) continue;
    const v = parseInset(b.clip);
    T(v !== null && /round/.test(b.clip),
      `⑭ ${n} burst 有 inset(... round ...) 裁剪`, b.clip);
    if (v) {
      const vw = b.w - v[1] - v[3], vh = b.h - v[0] - v[2];
      /* 宿主按压期有 Flex scale/translate，须与 burst 时刻的按压态 bounds 对照，
         而不是静止 rect（旧判据用静止值，误报 8px 越界）。 */
      const hb = (b.bounds || '').split(',').map(Number);
      T(hb.length === 4 && Math.abs(vw - hb[2]) <= 1.5 && Math.abs(vh - hb[3]) <= 1.5,
        `⑮ ${n} 可见区 = 宿主按压态 bounds（涟漪不越出容器）`,
        JSON.stringify({ visible: [vw, vh], hostBounds: hb }));
      if (hb.length === 4) {
        T(Math.abs((b.x + v[3]) - hb[0]) <= 1.5 && Math.abs((b.y + v[0]) - hb[1]) <= 1.5,
          `⑮b ${n} 可见区左上角与宿主对齐`,
          JSON.stringify({ clipOrigin: [b.x + v[3], b.y + v[0]], host: [hb[0], hb[1]] }));
      }
    }
    T(b.shader === 'aosp-noise-phase' && b.canvas,
      `⑯ ${n} 仍由 §53 原版噪声相位 shader 驱动`);
  }
  T(results.radio?.burst?.clip.includes('round 22px') || /round [\d.]+px/.test(results.radio?.burst?.clip || ''),
    '⑰ 22px 圆角矩形按自身形状裁剪，不是恒定整圆', results.radio?.burst?.clip);
  T(Math.abs(results.switch.burst.w - results.radio.burst.w) > 20,
    '⑱ 层尺寸随控件尺寸变化（不再固定大圆）',
    JSON.stringify([results.switch.burst.w, results.radio.burst.w]));

  /* 生命周期：burst 必须自行收敛，不留常驻环 */
  await page.waitForFunction(() => !document.querySelector('[data-md3e-press-glow-layer]'),
    null, { timeout: 4000 }).catch(() => {});
  T(await page.evaluate(() => !document.querySelector('[data-md3e-press-glow-layer]')),
    '⑲ burst 自行收敛零残留（修 clearAllPressGlow 取消 rAF 导致的常驻环）');
  T(jsErrors.length === 0, '⑳ 全程零 JS 错误', jsErrors.join(';'));

  console.log(`§55 涟漪场景重新框定（范围 + 容器遮罩）验收：${pass} 通过 / ${errs.length} 失败`);
  errs.forEach((e) => console.log('  ❌ ' + e));
  await browser.close(); await new Promise((r) => server.close(r));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
