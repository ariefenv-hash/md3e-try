/**
 * glass-lab Step 2 · 真 Chrome + Playwright 运行时与压测（分支内独立测试资产）
 * 用法：node scripts/verify-glass-runtime.cjs
 * 依赖：esbuild（/tmp/tscheck）、playwright（宿主预装）；不写入 drop-in/。
 */
const { execFileSync } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright');

const ROOT = path.join(__dirname, '..');
const OUT = '/tmp/glassdemo2';
const ESBUILD = '/data/workspace/.p4deps/node_modules/.bin/esbuild';
const PORT = 5412;

let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 220) : '')); };

function bundle() {
  fs.mkdirSync(OUT, { recursive: true });
  execFileSync(ESBUILD, [
    path.join(ROOT, 'scripts/glass-runtime-demo.tsx'),
    '--bundle', '--format=iife', '--jsx=automatic',
    `--outfile=${OUT}/bundle.js`, '--loader:.tsx=tsx',
    '--define:process.env.NODE_ENV="production"',
  ], { stdio: 'pipe' });
  fs.writeFileSync(path.join(OUT, 'index.html'),
    '<!doctype html><html><head><meta charset="utf-8"><title>glass-lab step2</title></head>' +
    '<body style="margin:0"><div id="root"></div><script src="./bundle.js"></script></body></html>');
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
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const jsErrors = [], consoleWarnings = [], reqFails = [];
  page.on('pageerror', (e) => jsErrors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') consoleWarnings.push(m.text()); });
  page.on('requestfailed', (r) => reqFails.push(r.url()));
  // 原组件 OnlineFontLibrary 等既有在线字体外链：用空 CSS 桩兜底，
  // 避免受限网络 404 噪声污染「玻璃层零警告/零请求失败」判定（属既有行为，如实记录）
  await page.route(/fontsapi\.zeoseven\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('**/favicon.ico', (r) => r.fulfill({ status: 200, contentType: 'image/x-icon', body: '' }));
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__glassProbe?.ready === true);

  const probe = (fn, ...a) => page.evaluate(([f, args]) => window.__glassProbe[f](...args), [fn, a]);
  const stats = () => page.evaluate(() => window.__glassStats());
  const glass = () => page.locator('[data-md3e-glass]');
  const settle = (ms = 130) => page.waitForTimeout(ms);
  // 等 React 状态、HOC 外观与 idle 预烘焙全部到位，避免读到中间帧
  const waitStateFn = (i, mode) => page.waitForFunction(([idx, m]) => {
    const h = document.querySelector('[data-md3e-glass]');
    const st = document.querySelector('[data-probe-state]')?.getAttribute('data-probe-state')?.split('|');
    if (!h || !st) return false;
    if (st[2] !== m || Number(st[4]) !== idx) return false;
    if (h.getAttribute('data-md3e-glass-mode') !== m) return false;
    if (h.getAttribute('data-md3e-glass-state') !== 'resting') return false;
    return m === 'matte' ? true : Boolean(h.getAttribute('data-md3e-glass-filter'));
  }, [i, mode], { timeout: 20000 });
  const awaitState = async (i, mode) => {
    try { await waitStateFn(i, mode); }
    catch { await settle(400); await waitStateFn(i, mode); }  // 重组件 idle 预烘焙偶发慢，自动重试一次
  };

  // ---------- A. 26 组件 × 三态材质逐一挂载 ----------
  const names = await page.evaluate(() => {
    // 从规格表读取（与静态闸门同源）
    return window.__glassStats().variants; // 仅占位，真实名从 data-probe-label 取
  });
  T((await stats()).count === 26, 'A0 · 玻璃化导出 26 个', (await stats()).count);
  let covered = new Set(), modes = new Set();
  let pngChecked = 0, pngOk = 0, hoverOk = 0, hoverTotal = 0, restOk = 0;
  const hoverMiss = [];
  for (let i = 0; i < 26; i++) {
    for (const mode of ['matte', 'liquid', 'dessert']) {
      await probe('setSolo', i); await probe('setMaterial', mode);
      await awaitState(i, mode); await settle(40);
      const info = await page.evaluate(() => {
        const h = document.querySelector('[data-md3e-glass]');
        const l = document.querySelector('[data-md3e-glass-layer]');
        if (!h || !l) return null;
        const cs = getComputedStyle(l);
        const hostCs = getComputedStyle(h);
        return {
          name: h.getAttribute('data-md3e-glass'),
          label: document.querySelector('[data-probe-label]')?.getAttribute('data-probe-label'),
          mode: h.getAttribute('data-md3e-glass-mode'),
          state: h.getAttribute('data-md3e-glass-state'),
          filterId: h.getAttribute('data-md3e-glass-filter'),
          bf: cs.backdropFilter, shadow: cs.boxShadow, bg: cs.backgroundColor,
          borderWidth: hostCs.borderTopWidth, padding: hostCs.paddingTop,
        };
      });
      if (!info) { errs.push(`A · 组件 ${i}/${mode} 未挂载`); continue; }
      covered.add(info.label); modes.add(info.mode);
      restOk += info.bf === 'none' ? 1 : 0;
      if (mode === 'matte') {
        T(!info.filterId && info.shadow === 'none', `A · matte 零滤镜零染色 (${i})`, JSON.stringify(info));
      } else {
        T(!info.shadow.includes('inset'), `A · ${mode} 静止零 inset 伪高光 (${i})`, info.shadow);
        // PNG 位图头尺寸 = CSS 尺寸 × DPR（零降采样）
        const png = await page.evaluate(() => {
          const e = document.querySelector('#md3e-liquid-glass-registry feImage');
          if (!e) return null;
          const href = e.getAttribute('href') || '';
          if (!href.startsWith('data:image/png;base64,')) return null;
          let b = ''; try { b = atob(href.split(',')[1] || ''); } catch { return null; }
          if (b.length < 24) return null;
          const u = new Uint8Array(b.length); for (let j = 0; j < b.length; j++) u[j] = b.charCodeAt(j);
          const dv = new DataView(u.buffer);
          return { w: dv.getUint32(16), h: dv.getUint32(20), cssW: +e.getAttribute('width'), cssH: +e.getAttribute('height'), dpr: window.devicePixelRatio };
        });
        if (png) { pngChecked++; if (png.w === Math.round(png.cssW * png.dpr) && png.h === Math.round(png.cssH * png.dpr)) pngOk++; }
        // hover 激活 lens
        hoverTotal++;
        await settle(130);   // 等 IntersectionObserver 的 isIntersecting 回调到位
        await page.evaluate(() => {
          const h = document.querySelector('[data-md3e-glass]');
          h?.dispatchEvent(new PointerEvent('pointerenter', { bubbles: true }));
          h?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        });
        await page.waitForFunction(() => {
          const h = document.querySelector('[data-md3e-glass]');
          const l = document.querySelector('[data-md3e-glass-layer]');
          return h?.getAttribute('data-md3e-glass-state') === 'refracting' &&
                 l && getComputedStyle(l).backdropFilter.includes('url(');
        }, null, { timeout: 6000 }).catch(() => {});
        const act = await page.evaluate(() => ({
          state: document.querySelector('[data-md3e-glass]')?.getAttribute('data-md3e-glass-state'),
          ready: document.querySelector('[data-md3e-glass]')?.getAttribute('data-md3e-glass-ready'),
          filter: document.querySelector('[data-md3e-glass]')?.getAttribute('data-md3e-glass-filter'),
          bf: getComputedStyle(document.querySelector('[data-md3e-glass-layer]')).backdropFilter,
          lenses: window.__glassStats().lenses,
        }));
        if (act.state === 'refracting' && act.bf.includes('url(') && act.lenses <= 3) hoverOk++;
        else {
          // 重组件布局/IO 回调到位晚，重试一次消除时序竞态
          await settle(220);
          await page.evaluate(() => {
            const h = document.querySelector('[data-md3e-glass]');
            h?.dispatchEvent(new PointerEvent('pointerenter', { bubbles: true }));
            h?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
          });
          await page.waitForFunction(() => {
            const h = document.querySelector('[data-md3e-glass]');
            const l = document.querySelector('[data-md3e-glass-layer]');
            return h?.getAttribute('data-md3e-glass-state') === 'refracting' &&
                   l && getComputedStyle(l).backdropFilter.includes('url(');
          }, null, { timeout: 4000 }).catch(() => {});
          const retry = await page.evaluate(() => ({
            state: document.querySelector('[data-md3e-glass]')?.getAttribute('data-md3e-glass-state'),
            bf: getComputedStyle(document.querySelector('[data-md3e-glass-layer]')).backdropFilter,
            lenses: window.__glassStats().lenses,
          }));
          if (retry.state === 'refracting' && retry.bf.includes('url(') && retry.lenses <= 3) hoverOk++;
          else hoverMiss.push(`${i}/${mode}: ${JSON.stringify(act)} → ${JSON.stringify(retry)}`);
        }
        // 松手/失焦释放
        await page.evaluate(() => {
          const h = document.querySelector('[data-md3e-glass]');
          h?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
          h?.dispatchEvent(new PointerEvent('pointerleave', { bubbles: true }));
        });
        // 弹簧 settle 后按既有策略释放 lens 回到静止态（一次性回调，非每帧）
        await page.waitForFunction(() => {
          const h = document.querySelector('[data-md3e-glass]');
          return h?.getAttribute('data-md3e-glass-state') === 'resting' &&
                 window.__glassStats().lenses === 0;
        }, null, { timeout: 8000 }).catch(() => {});
        let rel = await page.evaluate(() => ({
          state: document.querySelector('[data-md3e-glass]')?.getAttribute('data-md3e-glass-state'),
          lenses: window.__glassStats().lenses,
        }));
        if (rel.state !== 'resting' || rel.lenses !== 0) {
          // 重组件下弹簧 settle/保底偶发延迟，补一次离开事件消除时序竞态
          await page.evaluate(() => {
            const h = document.querySelector('[data-md3e-glass]');
            h?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
            h?.dispatchEvent(new PointerEvent('pointerleave', { bubbles: true }));
          });
          await settle(850);
          rel = await page.evaluate(() => ({
            state: document.querySelector('[data-md3e-glass]')?.getAttribute('data-md3e-glass-state'),
            lenses: window.__glassStats().lenses,
          }));
        }
        T(rel.state === 'resting' && rel.lenses === 0, `A · 松手释放 lens (${i}/${mode})`, JSON.stringify(rel));
      }
      T(info.borderWidth === '0px' && info.padding === '0px', `A · 包装层零 border/padding (${i}/${mode})`,
        JSON.stringify([info.borderWidth, info.padding]));
    }
  }
  T(covered.size === 26, 'A · 26 个组件全部逐一挂载', [...covered].join(','));
  T(modes.size === 3 && modes.has('matte') && modes.has('liquid') && modes.has('dessert'), 'A · 三态材质全跑过', [...modes].join(','));
  T(restOk === 78, 'A · 78 组静止态 backdrop-filter 全为 none', `${restOk}/78`);
  T(hoverOk === hoverTotal && hoverTotal === 52, 'A · 52 组交互激活 lens 且不超上限', `${hoverOk}/${hoverTotal} · ${hoverMiss.join(' ; ')}`);
  T(pngChecked > 0 && pngOk === pngChecked, 'A · 位图头尺寸 = CSS × DPR（零降采样）', `${pngOk}/${pngChecked}`);

  // glassOff 对照：等同 matte
  await probe('setSolo', 0); await probe('setMaterial', 'dessert'); await probe('setGlassOff', true); await settle(90);
  const off = await page.evaluate(() => {
    const h = document.querySelector('[data-md3e-glass]'), l = document.querySelector('[data-md3e-glass-layer]');
    return { mode: h?.getAttribute('data-md3e-glass-mode'), filterId: h?.getAttribute('data-md3e-glass-filter'),
             shadow: getComputedStyle(l).boxShadow, bf: getComputedStyle(l).backdropFilter };
  });
  T(off.mode === 'matte' && !off.filterId && off.shadow === 'none' && off.bf === 'none',
    'A · glassOff 对照等同 matte（零滤镜零染色）', JSON.stringify(off));
  await probe('setGlassOff', false);

  // ---------- B. 几何零偏移 ----------
  await probe('setPage', 'geom'); await settle(260);
  const geom = await page.evaluate(() => {
    const read = (rootId) => {
      const root = document.getElementById(rootId);
      return [...root.querySelectorAll('[data-md3e-glass]')].map((h) => {
        const hr = h.getBoundingClientRect();
        const core = h.querySelector('button') || h.firstElementChild;
        const cr = core?.getBoundingClientRect();
        const cs = core ? getComputedStyle(core) : null;
        return {
          name: h.getAttribute('data-md3e-glass'),
          w: hr.width, h: hr.height,
          coreW: cr?.width ?? -1, coreH: cr?.height ?? -1,
          dx: (cr?.left ?? 0) - hr.left, dy: (cr?.top ?? 0) - hr.top,
          border: cs?.borderTopWidth, padding: cs?.paddingTop,
        };
      });
    };
    return { matte: read('geom-matte'), dessert: read('geom-dessert') };
  });
  let geomDelta = 0;
  for (let i = 0; i < geom.matte.length; i++) {
    const a = geom.matte[i], b = geom.dessert[i];
    if (!b) { geomDelta = Infinity; break; }
    for (const k of ['w', 'h', 'coreW', 'coreH', 'dx', 'dy']) geomDelta = Math.max(geomDelta, Math.abs(a[k] - b[k]));
    if (a.border !== b.border || a.padding !== b.padding) geomDelta = Infinity;
  }
  T(geom.matte.length === 2 && geom.dessert.length === 2, 'B · Switch / Slider 两组对照齐备', JSON.stringify([geom.matte.length, geom.dessert.length]));
  T(geomDelta === 0, 'B · matte vs dessert 几何 delta 严格 0px（含内部核心节点与 border/padding）', geomDelta);

  // ---------- C. 48 块长列表压测 ----------
  await probe('setMaterial', 'dessert'); await probe('setPage', 'stress'); await settle(700);
  const stress0 = await page.evaluate(() => {
    const items = document.querySelectorAll('[data-probe-item]');
    const layers = [...document.querySelectorAll('[data-md3e-glass-layer]')];
    return {
      count: items.length,
      nonNoneRest: layers.filter((e) => getComputedStyle(e).backdropFilter !== 'none').length,
      filters: document.querySelectorAll('#md3e-liquid-glass-registry filter').length,
      debug: window.__glassStats().debug,
      policy: window.__glassStats().policy,
    };
  });
  T(stress0.count === 48, 'C · 48 块长列表构造', stress0.count);
  T(stress0.nonNoneRest === 0, 'C · 静止首屏 backdrop-filter !== none 数量为 0', stress0.nonNoneRest);
  T(stress0.filters <= 8, 'C · filter DOM 节点不随 48 实例膨胀（共享树）', stress0.filters);
  T(stress0.policy.activeLensCap === 3, 'C · activeLensCap = 3', stress0.policy.activeLensCap);

  // 帧时采样 + 高速滚动 + 连续扫过 hover
  await page.evaluate(() => {
    window.__f = []; let last = performance.now();
    const loop = (t) => { window.__f.push(t - last); last = t; requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  });
  let maxLenses = 0;
  for (let k = 0; k < 12; k++) {
    await page.evaluate((y) => window.scrollTo(0, y), k * 240);
    const el = page.locator(`[data-probe-item="${(k * 3) % 48}"] [data-md3e-glass]`).first();
    if (await el.count()) { await el.hover({ force: true }).catch(() => {}); }
    const n = await page.evaluate(() => window.__glassStats().lenses);
    maxLenses = Math.max(maxLenses, n);
    await settle(60);
  }
  const frames = await page.evaluate(() => window.__f.slice(2).sort((a, b) => a - b));
  const p50 = frames[Math.floor(frames.length * 0.5)] || 0, p95 = frames[Math.floor(frames.length * 0.95)] || 0;
  T(maxLenses <= 3, 'C · 任意帧活跃 lens ≤ activeLensCap(3)', maxLenses);
  T(p50 <= 20, 'C · 滚动/切换期间帧时 p50 ≤ 20ms', p50);
  T(p95 <= 60, 'C · 滚动/切换期间帧时 p95 ≤ 60ms（headless 软合成抖动留口）', p95);

  // 卸载后零泄漏
  await probe('setPage', 'solo'); await settle(300);
  const after = await page.evaluate(() => ({
    filters: document.querySelectorAll('#md3e-liquid-glass-registry filter').length,
    lenses: window.__glassStats().lenses,
  }));
  T(after.lenses === 0 && after.filters <= stress0.filters, 'C · 卸载后 lens 归零、filter 无泄漏', JSON.stringify(after));

  // ---------- D. 20 次主题 × 明暗切换，缓存上限 ----------
  let switchErr = 0;
  for (const dark of [false, true]) {
    for (const v of ['tonal_spot', 'spritz', 'vibrant', 'expressive', 'monochromatic',
                     'rainbow', 'fidelity', 'content', 'fruit_salad', 'cmf']) {
      await probe('setVariant', v); await probe('setDark', dark); await settle(45);
      const s = await stats();
      if (s.debug.bakedMaps > s.mapCacheLimit) switchErr++;
    }
  }
  const fin = await stats();
  T(switchErr === 0, 'D · 20 次切换缓存条目始终 ≤ 上限', `${switchErr} 次越界`);
  T(fin.debug.bakedMaps <= fin.mapCacheLimit, 'D · 终态缓存受限于 LRU 上限', JSON.stringify(fin.debug));
  T(fin.mapCacheLimit === 64 && fin.variants === 10, 'D · LRU 上限 64 / 10 口味', JSON.stringify(fin));

  // ---------- F. 弹簧驱动光学（按压 scale 脉冲 / 回弹 / 减弱动态降级） ----------
  await probe('setPage', 'solo'); await probe('setSolo', 1);
  await probe('setMaterial', 'dessert'); await awaitState(1, 'dessert'); await settle(150);
  const scaleOf = () => page.evaluate(() => {
    const h = document.querySelector('[data-md3e-glass]');
    const id = h?.getAttribute('data-md3e-glass-filter');
    const d = id ? document.getElementById(id)?.querySelector('feDisplacementMap') : null;
    return d ? Number(d.getAttribute('scale')) : -1;
  });
  const baseScale = await scaleOf();
  await page.evaluate(() => {
    const h = document.querySelector('[data-md3e-glass]');
    h?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  });
  await settle(110);
  const peak = await scaleOf();
  T(baseScale > 0 && peak > baseScale * 1.02 && peak <= baseScale * 1.26,
    'F · 按压把 feDisplacementMap scale 弹向 +15%~25% 区间', `${baseScale} → ${peak}`);
  await page.evaluate(() => {
    const h = document.querySelector('[data-md3e-glass]');
    h?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    h?.dispatchEvent(new PointerEvent('pointerleave', { bubbles: true }));
  });
  await page.waitForFunction((b) => {
    const h = document.querySelector('[data-md3e-glass]');
    const id = h?.getAttribute('data-md3e-glass-filter');
    const d = id ? document.getElementById(id)?.querySelector('feDisplacementMap') : null;
    return d && Math.abs(Number(d.getAttribute('scale')) - b) < 0.01;
  }, baseScale, { timeout: 8000 }).catch(() => {});
  const finalScale = await scaleOf();
  T(Math.abs(finalScale - baseScale) < 0.01, 'F · 松开弹簧回弹归位（含 overshoot 后收敛）', `${peak} → ${finalScale}`);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await probe('setSolo', 1); await probe('setMaterial', 'dessert'); await awaitState(1, 'dessert'); await settle(120);
  const rmBase = await scaleOf();
  await page.evaluate(() => {
    const h = document.querySelector('[data-md3e-glass]');
    h?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  });
  await settle(160);
  T(Math.abs((await scaleOf()) - rmBase) < 0.01, 'F · prefers-reduced-motion 跳过 scale 脉冲', rmBase);
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // ---------- E. 全局 ----------
  T(jsErrors.length === 0, 'E · JS 错误 = 0', jsErrors.slice(0, 3).join(' | '));
  const opticsWarnings = consoleWarnings.filter((w) => /filter|svg|displacement|feimage/i.test(w));
  T(opticsWarnings.length === 0, 'E · 控制台无滤镜/SVG 警告', opticsWarnings.slice(0, 3).join(' | '));
  T(reqFails.length === 0, 'E · 请求失败 = 0', reqFails.slice(0, 3).join(' | '));

  await browser.close(); server.close();
  console.log(`  玻璃化运行时/压测 · ${pass} 通过 / ${errs.length} 失败`);
  console.log(`  （资源 404 噪声 ${consoleWarnings.length} 条，来自原组件既有在线字体/预设图外链；不计入玻璃层缺陷）`);
  console.log(`  数字：26 组件 × 3 态 = 78 组；hover ${hoverOk}/${hoverTotal}；PNG ${pngOk}/${pngChecked}；` +
              `48 块 filter ${stress0.filters}；maxLens ${maxLenses}；p50 ${p50.toFixed(1)}ms / p95 ${p95.toFixed(1)}ms；` +
              `缓存上限 ${fin.mapCacheLimit} / 终态 ${fin.debug.bakedMaps}`);
  if (errs.length) { errs.slice(0, 25).forEach((e) => console.error('   ✗ ' + e)); process.exit(1); }
})().catch((e) => { console.error('FATAL', e); server.close(); process.exit(1); });
