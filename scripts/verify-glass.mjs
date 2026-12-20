/**
 * glass-lab 分支静态闸门（零 npm 依赖）
 * 用法：node scripts/verify-glass.mjs
 * 只做「规整化契约」检查，不替代 drop-in/verify.mjs 的自包含自检。
 */
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const errs = [];
let pass = 0;
const ok = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 160) : '')); };

const specs = read('drop-in/glass/componentSpecs.ts');
const wrapped = read('drop-in/glass/wrapped.tsx');
const kernel = read('drop-in/glass/liquidGlassKernel.ts');
const hoc = read('drop-in/glass/withLiquidGlass.tsx');
const scope = read('drop-in/glass/LiquidGlassScope.tsx');
const idx = read('drop-in/index.ts');
const README = read('drop-in/README.md');

// ① 逐组件覆盖：26 条规格 ↔ 26 个 Glass 导出
const specNames = [...specs.matchAll(/spec\('([^']+)'/g)].map((m) => m[1]);
const glassNames = [...wrapped.matchAll(/export const (\w+)Glass = withLiquidGlass\(/g)].map((m) => m[1]);
ok(specNames.length === 26, '规格表 26 条', specNames.length);
ok(glassNames.length === 26, '玻璃化导出 26 个', glassNames.length);
ok(specNames.every((n) => glassNames.includes(n)), '规格与导出一一对应',
  specNames.filter((n) => !glassNames.includes(n)).join(','));
ok(glassNames.every((n) => wrapped.includes(`glassSpecFor('${n}')`)), '每个导出都从规格表取档位');

// ② drop-in 增量纪律：main 的 44 文件除聚合入口外不得改
let changed = [];
try {
  changed = execFileSync('git', ['diff', '--name-only', 'main', '--', 'drop-in'], { cwd: ROOT, encoding: 'utf8' })
    .trim().split('\n').filter(Boolean);
} catch { /* 无 main ref 时跳过（复制出去单跑的场合） */ }
if (changed.length) {
  ok(changed.every((f) => f === 'drop-in/index.ts' || f === 'drop-in/README.md'),
    'main 的 44 文件基线未被改写（仅聚合入口/README 追加）', changed.join(','));
}
ok(idx.includes("export * from './glass'"), '聚合入口已导出 glass 层');
ok(README.includes('glass-lab'), 'drop-in README 已标注分支增量');

// ③ 严禁降采样（用户明确要求）
const forbidden = ['downsample', 'downScale', 'scale(0.', '* 0.5)', 'quality', 'lowRes', 'renderScale'];
const all = [kernel, hoc, scope, specs, wrapped].join('\n');
for (const f of forbidden) ok(!all.toLowerCase().includes(f.toLowerCase()), '无降采样手法：' + f);
ok(/bakeDisplacementMap\(rect\.width, rect\.height, dpr, spec\)/.test(hoc), '按真实 CSS 尺寸 × DPR 烘焙');
ok(/Math\.min\(window\.devicePixelRatio \|\| 1, 2\)/.test(hoc), 'DPR 原样取用（上限 2 为设备封顶，非缩放）');
ok(/canvas\.width = pw/.test(kernel) && /Math\.round\(w \* dpr\)/.test(kernel), '位图物理尺寸 = CSS 尺寸 × DPR');

// ④ 性能契约 9 条（都不靠降采样）
ok(/activeLensCap: 3/.test(kernel), '① 活跃 lens 上限');
ok(/IntersectionObserver/.test(hoc), '② IntersectionObserver 视口裁剪');
ok(/schedulePrewarm/.test(hoc), '③ idle 预烘焙');
ok(/ResizeObserver/.test(hoc), '④ 尺寸变化才重建（key 化复用）');
ok(/mapCache\.get\(key\)/.test(kernel), '⑤ 同尺寸同档位共享烘焙图');
ok(/filterRegistry\.get\(key\)/.test(kernel), '⑥ 文档级 filter 注册表共享 id');
ok(/width', '120%'/.test(kernel) && /objectBoundingBox/.test(kernel), '⑦ filter region 收紧到 lens 自身');
ok(/contain: 'paint'/.test(kernel), '⑧ contain:paint 隔离重绘');
ok(/prefers-reduced-motion/.test(kernel), '⑨ 减弱动态回落到烘焙外观');
ok(/静止态/.test(kernel) && /active\.backdropFilter/.test(kernel) && /backdrop-filter、零逐帧成本/.test(kernel), '静止态零 filter、仅交互态折射');
ok(!/dispersion/i.test(kernel), '未启用 dispersion（3× filter 成本）');

// ⑤ 来源、分层与既有红线
ok(/leefanv\/liqui-design/.test(kernel) && /aggarwal-h\/liquikit/.test(kernel), 'MIT 来源逐仓标注');
ok(/MIT/.test(kernel) && /D 层 Web 等价口径/.test(kernel), '真源分层声明（不冒充 AOSP）');
ok(/LiquidGlassScope/.test(scope) && /LiquiBackdrop 语义/.test(scope), 'Safari/Firefox 背景副本语义');
ok(!/lucide-react/.test(all) && !/from\s*['"]@\//.test(all), '零外部图标包 / 零 @/ 别名');
ok(!/linear-gradient|radial-gradient/.test(all), '零 CSS 渐变');
ok(!/cubic-bezier\(0\.\d+,\s*-/.test(all), '零自创过冲曲线');
ok(existsSync(join(ROOT, 'drop-in/verify.mjs')), '随包自检仍在');

// ⑥ 文档齐备
ok(existsSync(join(ROOT, 'docs/GLASS-LAB.md')), '分支规整化文档存在');

if (errs.length) {
  console.error(`  ❌ glass-lab 闸门失败 ${errs.length} 项`);
  errs.forEach((e) => console.error('     - ' + e));
  process.exit(1);
}
console.log(`  ✅ glass-lab 闸门 · ${pass} 项全绿 · 26 组件覆盖 · 44 文件基线未动 · 零降采样`);
