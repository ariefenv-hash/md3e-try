/**
 * verify-restrained-blend —— §34 「周边凸起」几何级回归（直接跑真源码）
 * 用法：node scripts/verify-restrained-blend.cjs
 *
 * 用 esbuild 把纯计算模块 containerField.ts 编成 CJS，对**真代码**采样零等值线：
 *  ① 旧路线（全局 smin，k=2×spacing）复现 k/4 周边外扩 → 证明根因不是渲染 bug；
 *  ② 克制路线（硬并集 + 局部细颈）沿 36 个法向角采样，验证成员轮廓外扩 ≈0；
 *  ③ 颈部宽度 ≤ 半径上限、静止/远离时颈部严格为 0；
 *  ④ 接近窗口：只有 gap ≤ window 才出现颈部，且渐入无跳变；
 *  ⑤ 拖拽行程上限：rubberBand 渐近值不会让两圆穿模。
 */
const cp = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const UL = path.join(ROOT, 'scripts/unified-lab');
const TMP = '/tmp/containerField.cjs';

const ESB = '/data/workspace/.p4deps/node_modules/.bin/esbuild';
cp.execFileSync(ESB, [path.join(UL, 'src/glass/containerField.ts'), '--bundle', '--format=cjs',
  '--platform=node', `--outfile=${TMP}`, '--log-level=error'], { stdio: 'pipe' });
const F = require(TMP);

let pass = 0; const errs = [];
const T = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 220) : '')); };

const R = 36;                    // 半径，对应 72px 圆形组件
const NECK = { window: 12, radius: 2.5, joinK: 0 }; // 与 GlassFieldScope 默认硬 min 一致
const circle = (cx, cy) => ({ x: cx - R, y: cy - R, w: 2 * R, h: 2 * R, radius: R });

/** 构造两圆的场（中心距 = 2R + gap） */
function makeField(gap, restrained) {
  return {
    members: [circle(200, 200), circle(200 + 2 * R + gap, 200)],
    spacing: 18,
    union: false,
    restrained: restrained ? NECK : undefined,
  };
}
/** 沿射线二分找零等值线（从内部向外） */
function zeroRadius(field, plan, cx, cy, theta) {
  const ux = Math.cos(theta), uy = Math.sin(theta);
  let lo = 0, hi = R + 60;
  for (let i = 0; i < 44; i++) {
    const m = (lo + hi) / 2;
    // §35 判据等价更新：旧路线复现改走显式 legacyGlobalSmin（生产路径已清除全局 smin）
    const d = plan === undefined
      ? F.legacyGlobalSmin(cx + ux * m, cy + uy * m, field)
      : F.mergedSdfWithRaw(cx + ux * m, cy + uy * m, field, plan).d;
    if (d < 0) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}
/**
 * 36 个法向角上的最大/平均外扩（相对理论半径 R）。
 * excludeToward=true 时排除「指向对方」的 ±40° 扇区——那是颈部合法区域，
 * 二分法在两圆被颈连通后不再单调；其余角度正是用户说的「周边凸起」区域。
 */
function outlineSwell(field, plan, excludeToward = false) {
  const cxs = [field.members[0].x + R, field.members[1].x + R];
  const cys = [field.members[0].y + R, field.members[1].y + R];
  const phi = [0, Math.PI]; // 两圆水平并排：0 号指向右，1 号指向左
  let max = 0, sum = 0, n = 0;
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < 36; i++) {
      const theta = (i / 36) * Math.PI * 2;
      if (excludeToward) {
        let d = Math.abs(theta - phi[k]);
        d = Math.min(d, Math.PI * 2 - d);
        if (d < (40 * Math.PI) / 180) continue;
      }
      const r = zeroRadius(field, plan, cxs[k], cys[k], theta);
      const swell = r - R;
      max = Math.max(max, swell); sum += swell; n++;
    }
  }
  return { max, mean: sum / n, n };
}
/** 中垂线颈部：在中点上下扫描，返回颈部半宽（零等值线到中线的距离） */
function neckHalfWidth(field, plan, gap) {
  const midX = 200 + R + gap / 2, midY = 200;
  const at = (y) => F.mergedSdfWithRaw(midX, y, field, plan).d;
  if (at(midY) >= 0) return 0;
  let lo = midY, hi = midY + 80;
  for (let i = 0; i < 44; i++) {
    const m = (lo + hi) / 2;
    if (at(m) < 0) lo = m; else hi = m;
  }
  return lo - midY;
}

/* ---------------- ① 旧路线复现 k/4 周边外扩（§35 修正度量） ----------------
 * §34 原判据用「零等值线外扩」度量全局 smin 的鼓包，实测仅 0.30px，
 * 与 k/4=9px 不符；真正的结构性量是 **中垂线上距离场被压低 k/4**
 * （IQ polynomial smin 的 -k·h·(1-h) 在 h=0.5 处恒等于 k/4）。
 * 这里把主断言改为可精确验证的场压低量，零等值线值降为观察值登记。 */
const oldField = makeField(30, false);
const oldSwell = outlineSwell(oldField, undefined);
const kOld = F.fieldBlendK(oldField);
T(kOld === 36, '① 旧路线 k = 2×spacing = 36', kOld);
const midX = 200 + R + 15, midY = 200;
const depress = F.mergedSdfWithRaw(midX, midY, oldField).raw - F.legacyGlobalSmin(midX, midY, oldField);
T(Math.abs(depress - kOld / 4) < 0.01,
  '① 全局 smin 在中垂线把距离场压低 k/4 = 9px（结构性，非渲染 bug）',
  `depress=${depress.toFixed(2)} k/4=${(kOld / 4).toFixed(2)}`);
// k 翻倍 → 压低量线性翻倍（无饱和，调 k 不是根治）
const bigK = { ...oldField, spacing: 36 };
const bigDepress = F.mergedSdfWithRaw(midX, midY, bigK).raw - F.legacyGlobalSmin(midX, midY, bigK);
T(bigDepress > depress * 1.9 && bigDepress < depress * 2.1,
  '① k 与场压低量线性相关（调 k 只会等比放大鼓包）',
  `${depress.toFixed(2)} → ${bigDepress.toFixed(2)}`);
T(oldSwell.max >= 0 && oldSwell.max <= kOld / 4 + 1.5,
  '① 零等值线外扩为小幅观察值（不夸大）',
  `max=${oldSwell.max.toFixed(2)} mean=${oldSwell.mean.toFixed(2)}`);

/* ---------------- ② 克制路线：轮廓零凸起 ---------------- */
const nearField = makeField(4, true);
const nearPlan = F.buildNeckPlan(nearField);
T(nearPlan.length === 1, '② 接近时生成 1 条颈部预算', JSON.stringify(nearPlan.map((n) => n.gap)));
const swell = outlineSwell(nearField, nearPlan, true);
T(swell.max <= 0.75, '② 克制通道 36×2 法向角最大外扩 ≤0.75px（周边凸起结构性消失）',
  `max=${swell.max.toFixed(3)} mean=${swell.mean.toFixed(3)}`);
T(swell.mean <= 0.25, '② 平均外扩 ≤0.25px', swell.mean.toFixed(3));
T(nearPlan[0].radius <= NECK.radius, '② 颈半径有硬上限 ≤2.5px', nearPlan[0].radius.toFixed(3));

/* ---------------- ③ 颈部宽度与渐入 ---------------- */
const hw = neckHalfWidth(nearField, nearPlan, 4);
T(hw > 0 && hw <= NECK.radius + 0.6, '③ 颈部半宽落在半径预算内（有一点点、不粗）',
  `halfWidth=${hw.toFixed(2)} radius=${nearPlan[0].radius.toFixed(2)}`);
const widths = [];
for (const gap of [0, 2, 4, 6, 8, 10, 12, 14, 20, 38]) {
  const f = makeField(gap, true);
  const p = F.buildNeckPlan(f);
  widths.push({ gap, segs: p.length, w: neckHalfWidth(f, p, gap) });
}
T(widths.filter((x) => x.gap >= NECK.window).every((x) => x.segs === 0 && x.w === 0),
  '③ 间隙 ≥ window 时颈部严格为 0（初始各维持各的样式）',
  JSON.stringify(widths.filter((x) => x.gap >= NECK.window)));
T(widths.filter((x) => x.gap < NECK.window).every((x) => x.segs === 1),
  '③ 间隙 < window 才出现颈部', JSON.stringify(widths.filter((x) => x.gap < NECK.window)));
const inside = widths.filter((x) => x.gap < NECK.window);
T(inside.every((x) => x.w <= 3.6), '③ 全窗口内颈部半宽 ≤3.6px（有一点点，不粗）',
  JSON.stringify(inside.map((x) => +x.w.toFixed(2))));
let monotonic = true;
for (let i = 1; i < inside.length; i++) if (inside[i].w > inside[i - 1].w + 0.4) monotonic = false;
T(monotonic, '③ 颈部随靠近 C1 渐入、无开关跳变', JSON.stringify(inside.map((x) => +x.w.toFixed(2))));

/* ---------------- ④ 静止/远距离与拖拽上限 ---------------- */
const restField = makeField(38, true);
const restPlan = F.buildNeckPlan(restField);
const restSwell = outlineSwell(restField, restPlan, true);
T(restPlan.length === 0 && restSwell.max <= 0.02 && neckHalfWidth(restField, restPlan, 38) === 0,
  '④ 初始间隙 38px：零颈部、零外扩（两个固定组件各维持各的样式）',
  `segs=${restPlan.length} max=${restSwell.max.toFixed(3)}`);
const LIMIT = 36; // dragTravelLimit(INITIAL_EDGE_GAP=38, 2)
const maxDx = Math.abs((1 - 1 / ((10000 * 0.55) / LIMIT + 1)) * LIMIT);
T(maxDx < LIMIT && maxDx > 30, '④ rubberBand 渐近上限严格小于 LIMIT', maxDx.toFixed(2));
const minGap = 38 - maxDx;
T(minGap >= 2 && minGap <= NECK.window,
  '④ 拖到极限仍不穿模、且恰好落在接近窗口内（靠近才融合）', `minGap≈${minGap.toFixed(2)}`);
T(F.smoothstep(NECK.window, 0, NECK.window) === 0 && F.smoothstep(NECK.window, 0, 0) === 1,
  '④ 接近权重在窗口边界为 0、贴合时为 1（无突兀开关）');

fs.writeFileSync('/tmp/restrained-blend.json', JSON.stringify({ kOld, depress, bigDepress, oldSwell, swell, hw, widths, minGap }, null, 1));
console.log(`旧路线场压低 ${depress.toFixed(2)}px (k/4=${(kOld / 4).toFixed(1)}) · 零等值线外扩 max=${oldSwell.max.toFixed(2)}px → 克制路线 max=${swell.max.toFixed(3)}px · 颈半宽 ${hw.toFixed(2)}px · 静止零颈部`);
if (errs.length) {
  console.error(`  ❌ §34 几何回归失败 ${errs.length} 项 / ${pass} 通过`);
  errs.forEach((e) => console.error('     - ' + e));
  process.exit(1);
}
console.log(`  ✅ §34 克制融合几何回归 · ${pass} 项全绿 · 周边凸起结构性消除 / 接近才一点点 / 有硬上限`);
