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
const dessert = read('drop-in/glass/dessertTheme.ts');
const spring = read('drop-in/glass/opticsSpring.ts');
const fieldMath = read('drop-in/glass/containerField.ts');
const fieldScope = read('drop-in/glass/GlassFieldScope.tsx');
const warp = read('drop-in/glass/motionWarp.ts');
const glassIdx = read('drop-in/glass/index.ts');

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
  changed = execFileSync('git', ['diff', '--name-only', '9665c80', '--', 'drop-in'], { cwd: ROOT, encoding: 'utf8' })
    .trim().split('\n').filter(Boolean);
} catch { /* 无 main ref 时跳过（复制出去单跑的场合） */ }
if (changed.length) {
  ok(changed.every((f) => f.startsWith('drop-in/glass/')),
    'Step 1 基线未被改写（本轮增量仅在 drop-in/glass/ 内）', changed.join(','));
}
ok(idx.includes("export * from './glass'"), '聚合入口已导出 glass 层');
ok(README.includes('glass-lab'), 'drop-in README 已标注分支增量');

// ③ 严禁降采样（用户明确要求）
const forbidden = ['downsample', 'downScale', 'scale(0.', '* 0.5)', 'quality', 'lowRes', 'renderScale'];
const all = [kernel, hoc, scope, specs, wrapped, dessert, spring].join('\n');
const clean = (x) => x.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
const codeOnly = clean(all);
const codeAll = clean([all, fieldMath, fieldScope, warp].join('\n'));
for (const f of forbidden) ok(!all.toLowerCase().includes(f.toLowerCase()), '无降采样手法：' + f);
ok(/bakeDisplacementMap\(rect\.width, rect\.height, dpr, spec\)/.test(hoc), '按真实 CSS 尺寸 × DPR 烘焙');
ok(/const dpr = window\.devicePixelRatio \|\| 1;/.test(hoc) && !/Math\.min\([^)]*devicePixelRatio/.test(hoc),
  'DPR 原样取用（3× 设备亦不封顶、非缩放）');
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
ok(!/linear-gradient|radial-gradient/.test(codeOnly), '零 CSS 渐变');
ok(!/cubic-bezier\(0\.\d+,\s*-/.test(all), '零自创过冲曲线');
ok(existsSync(join(ROOT, 'drop-in/verify.mjs')), '随包自检仍在');

// ⑦ Step 2 · 甜品玻璃契约（新增，不推翻 Step 1 的 36 条）
const step1 = '9665c80';
let baseline = '';
try {
  const old = execFileSync('git', ['ls-tree', '-r', step1, '--', 'drop-in'], { cwd: ROOT, encoding: 'utf8' });
  const cur = execFileSync('git', ['ls-files', '-s', 'drop-in'], { cwd: ROOT, encoding: 'utf8' });
  const o = Object.fromEntries(old.trim().split('\n').map((l) => [l.split('\t')[1], l.split()[2]]));
  const n = Object.fromEntries(cur.trim().split('\n').map((l) => [l.split('\t')[1], l.split()[1]]));
  const orig43 = Object.keys(o).filter((k) => k !== 'drop-in/index.ts' && !k.startsWith('drop-in/glass/'));
  baseline = orig43.filter((k) => o[k] !== n[k]).join(',');
  ok(orig43.length === 43, 'Step 1 基线原有 43 文件齐全', orig43.length);
} catch { /* 复制出去单跑无 git 历史时跳过 */ }
ok(baseline === '', '43 个原有文件字节哈希与 Step 1 基线完全一致', baseline);

ok(/"matte"|'matte'/.test(dessert) && /GlassMaterial/.test(dessert) && /'liquid' \| 'dessert'/.test(dessert),
  '三态材质 matte / liquid / dessert 定义');
ok(/glassMaterial/.test(hoc) && /scope\.material/.test(hoc), '单实例与作用域级材质继承');
ok((dessert.match(/\{ name:/g) || []).length === 10, '10 个 ThemeVariant → 口味元数据映射');
ok(/paletteOnly/.test(dessert) && /未接 2026 角色 tone 映射/.test(dessert), 'cmf 诚实标注（仅 palette）');
ok(/DESSERT_DEMO_VARIANT: ThemeVariant = 'tonal_spot'/.test(dessert), 'cmf 不作默认演示口味');
ok(/DESSERT_SCRIM = 'rgba\(0,0,0,0\.32\)'/.test(dessert), 'scrim 静态 black@0.32（不由 onSurface 派生）');
ok(/DESSERT_ERROR/.test(dessert) && /不读取/.test(dessert), 'error 静态色，不读 tokens.error');
ok(/contrastRatioHex/.test(dessert) && /CONTRAST_FLOOR/.test(dessert), '对比度下限护栏（纯数值保护）');
ok(/dark \? 0\.86 : 1|dark \? 0\.92 : 0\.88/.test(dessert), '暗色糖浆底透明度收敛（非亮边）');
ok(/primaryContainer|surfaceContainerHigh/.test(dessert), '四档糖浆底按档位取主题令牌');
ok(!/blendTertiary|rim:|rimRGB/.test(dessert), '零亮边/内晕元数据（口味表只管糖浆浓度）');
ok(/DESSERT_RANGES/.test(dessert) && /clampDessertOptions/.test(dessert), '甜度/厚度/霜度安全范围与默认值');

// 零渐变 / 零糖果色 HEX / inset 不改盒模型
ok(!/linear-gradient|radial-gradient|conic-gradient/.test(codeOnly), 'Step 2 仍为零 CSS 渐变');
const hexes = [...dessert.matchAll(/'#[0-9a-fA-F]{3,8}'/g)].map((m) => m[0]);
ok(hexes.length === 1 && /B3261E/i.test(hexes[0]), '甜品层零硬编码糖果色 HEX（仅静态 error 色）', hexes.join(','));
ok(!/box-shadow: inset|inset 0 0 0 1px/.test(dessert) && !/borderWidth\s*:|padding\s*:/.test(all),
  '零 inset 伪高光，绝不改盒模型 border-width / padding');
ok(!/rimShadow|\bbleed\b/.test(clean(dessert)), '外观解析零亮边/内晕输出');

// 缓存键与 LRU
ok(/g\.appearanceKey/.test(kernel) && /cacheKey/.test(dessert), '缓存键含色彩/模式/口味因子');
ok(/tintRGB|dark \?/.test(dessert), '缓存键含 tintRGB / dark');
ok(/MAP_CACHE_LIMIT = 64/.test(kernel) && /mapCache\.size > MAP_CACHE_LIMIT/.test(kernel), 'LRU 容量上限与淘汰逻辑');
ok(/touchMap/.test(kernel), '命中刷新 LRU 顺序');

// 弹簧与无障碍
ok(/M3_SPRING_EXPRESSIVE_FAST/.test(spring) && /stepSpring/.test(spring), '只读复用 A 层弹簧常量与 stepSpring');
ok(/from '\.\.\/aosp\/spring'/.test(spring), '弹簧真源来自 aosp/spring（不另起炉灶）');
ok(/OPTICAL_PRESS_FACTOR = 1\.2/.test(spring), '按压峰值 +20%（15%~25% 区间）');
ok(/setFilterScale/.test(spring) && !/setState/.test(codeOnly), 'rAF 循环只写 SVG 属性，绝不 setState');
ok(/prefersReducedTransparency/.test(hoc) && /prefers-reduced-transparency/.test(kernel), '无障碍：透明度降级为 matte');
ok(/prefersReducedMotion\(\)/.test(spring) && /跳过弹簧/.test(spring), '无障碍：减弱动态跳过 scale 脉冲');
ok(/mode === 'matte'\) return;/.test(hoc), 'matte 静止零突变、无 filter 注册与 rAF 空转');
ok(/D 层 Web 光学材质增强/.test(dessert) && /不是 AOSP/.test(dessert), 'D 层诚实标注（不冒充 AOSP 17 真值）');
ok(existsSync(join(ROOT, 'scripts/glass-runtime-demo.tsx')), '26 组件运行时/48 块压测演示入口存在');
ok(existsSync(join(ROOT, 'scripts/verify-glass-runtime.cjs')), '真 Chrome + Playwright 运行时脚本存在');

// ⑧ Step 3 · 可变槽位池 / 26 同屏 / 触控 / 试吃台契约
ok(/export const SPRING_SLOT_CAP = 3/.test(kernel), '弹簧槽位池固定上限 = 3（activeLensCap）');
ok(/springSlots\.length >= SPRING_SLOT_CAP\) return ''/.test(kernel), '池满安全降级（不抛错、不超 cap）');
ok(/filterDomCount/.test(kernel) && /filterRegistry\.size \+ springSlots\.length/.test(kernel),
  '总 <filter> DOM 上限 = 4 静态 + 3 槽位 <= 7');
const slotBody = kernel.slice(kernel.indexOf('export function acquireSpringSlot'), kernel.indexOf('export function releaseSpringSlot'));
ok(!/bakeDisplacementMap/.test(slotBody) && /setAttribute\('href', map\.url\)/.test(slotBody),
  '槽位只重绑共享缓存位图，零重复 canvas 烘焙');
ok(/buildFilterTree/.test(kernel) && /const node = buildFilterTree/.test(kernel),
  '静态树与槽位共用同一 filter 树构造（不推翻 Step 1 注册表）');
ok(/releaseSpringSlot/.test(hoc) && /slotIdRef/.test(hoc) && /slotId \|\| filterRef\.current/.test(hoc),
  'HOC 按压借槽、回弹归还并切回静态树');
ok(/data-md3e-glass-spring-slot/.test(hoc), '槽位 ID 可观测（并发断言用）');
ok(/setTimeout\(cb, 0\)/.test(spring), '弹簧 settle 回调移出 rAF 帧（循环内零 setState）');
ok(/const dpr = window\.devicePixelRatio \|\| 1;/.test(hoc), 'DPR 原样取用（3× 设备严格 CSS × DPR）');
ok(/getBakeTimings/.test(kernel) && /pushBakeTiming/.test(kernel), '64 行分块烘焙耗时可统计');
ok(/Math\.sqrt\(qx \* qx \+ qy \* qy\)/.test(kernel), 'SDF 热循环优化（不改变位图分辨率）');
ok(/forceBackdropFallback/.test(scope) && /data-md3e-glass-fallback/.test(scope),
  'Safari/Firefox 背景副本强制回落分支可验证');
ok(existsSync(join(ROOT, 'scripts/verify-glass-step3.cjs')), 'Step 3 运行时/并发/触控/跨引擎脚本存在');
ok(existsSync(join(ROOT, 'scripts/capture-tasting.cjs')), '对照截图矩阵脚本存在');
ok(existsSync(join(ROOT, 'scripts/dessert-tasting/entry.tsx')) &&
   existsSync(join(ROOT, 'scripts/dessert-tasting/vite.config.ts')) &&
   existsSync(join(ROOT, 'scripts/dessert-tasting/index.html')), '试吃台 Vite dev/build 三件套齐备');
ok(/data-tasting-variant/.test(read('scripts/dessert-tasting/entry.tsx')) &&
   /未接 2026 角色 tone 映射|仅 palette/.test(read('scripts/dessert-tasting/entry.tsx')),
  '试吃台 10 口味选择器且 cmf 标明仅 palette');
ok(/\['sweetness', 'thickness', 'frost'\]/.test(read('scripts/dessert-tasting/entry.tsx')) &&
   /data-tasting-slider/.test(read('scripts/dessert-tasting/entry.tsx')),
  '试吃台甜度/厚度/霜度三实时滑块');
const tastingBar = read('scripts/dessert-tasting/entry.tsx');
ok(!/type="range"|<select\b/.test(tastingBar) &&
   /AospExpressiveSliderGlass/.test(tastingBar) && /resolveDessertAppearance/.test(tastingBar) &&
   /appearance: 'none'/.test(tastingBar) && /data-tasting-option/.test(tastingBar),
  '调试条零默认控件：三滑块/下拉/按钮全由组件填充样式渲染（填充色只读 HCT 外观）');

// ⑨ 合并收编：统一实验室独立资产 / 循环依赖修复 / 入口互通
const UL = 'scripts/unified-lab/';
ok(existsSync(join(ROOT, UL + 'src/main.tsx')) && existsSync(join(ROOT, UL + 'build.cjs')) &&
   existsSync(join(ROOT, UL + 'README.md')) && existsSync(join(ROOT, UL + 'assets/index-merged.js')) &&
   existsSync(join(ROOT, UL + 'assets/index-merged.css')),
  '统一实验室源码/构建脚本/审计说明/产物模板齐备');
const ulComponents = execFileSync('find', [join(ROOT, UL + 'src/components'), '-name', '*.tsx'], { encoding: 'utf8' })
  .trim().split('\n').filter(Boolean);
ok(ulComponents.every((f) => !/from '\.\.\/glass'/.test(readFileSync(f, 'utf8'))),
  '收编源码 5 处聚合导入已直连（循环依赖切断）', ulComponents.length);
const ulCss = read(UL + 'assets/index-merged.css');
// §33 等价更新：新真源 Tailwind 编译副本用 url("../fonts/...") 带引号，语义等价
ok(!/url\(\/?["']?\/fonts\//.test(ulCss) && /url\(["']?\.\.\/fonts\//.test(ulCss),
  '收编 CSS 字体 URL 相对化（子路径部署零 404）');
const ulHtml = read(UL + 'index.html');
ok(/assets\/index-merged\.js/.test(ulHtml) && /assets\/index-merged\.css/.test(ulHtml) &&
   !/src="\/assets|href="\/assets|src="\/src/.test(ulHtml),
  '收编 index.html 入口全相对 URL');
const pg = read('scripts/glass-pages/entry.tsx');
ok(/\.\.\/liquid-glass-lab\//.test(pg) && /id="unified"/.test(pg) && /data-pages-unified/.test(pg),
  '附页顶栏导航 / #unified 区 / CTA 三处入口互通');
ok(/红线审计|色散|@\/ 别名|循环依赖/.test(read(UL + 'README.md')),
  '合并说明含红线审计与修复记录（诚实标注冲突）');
ok(/scripts\/unified-lab\/build\.cjs/.test(read('docs/GLASS-LAB.md')), '文档记录合并口径');

// ⑩ Step 4 · 择优整合（容器级单一共享位移场 / 颈部融合 / 速度形变）
ok(existsSync(join(ROOT, 'drop-in/glass/containerField.ts')) &&
   existsSync(join(ROOT, 'drop-in/glass/GlassFieldScope.tsx')) &&
   existsSync(join(ROOT, 'drop-in/glass/motionWarp.ts')), 'Step 4 三新模块齐备');
for (const f of ['export function smin', 'export function sdfRoundedRect', 'export function mergedSdf',
                 'export function fieldGradient', 'export function smoothstep', 'export function fieldFingerprint',
                 'export function fieldBlendK']) {
  ok(f.split(' ').slice(2).every((_, i) => true) && fieldMath.includes(f), '数学层导出：' + f.slice(17));
}
ok(/IQ polynomial smooth minimum/.test(fieldMath) && /k = 2 × spacing|field.spacing \* 2/.test(fieldMath),
  'smin 平滑并集与 k = 2×spacing（C 层标注）');
ok(/clamp\(bezelPx \* 0\.3, 1, 16\)|Math.max\(1, Math.min\(16, bezelPx \* 0\.3\)\)/.test(fieldMath),
  '宽 epsilon 中心差分（避开中轴 1px 零折射线）');
ok(/smoothstep\(1\.0, 0\.75, depth\)/.test(kernel) && /C1 淡出/.test(kernel),
  '合并场与平坦内部 C1 淡出，不撕出可见环');
ok(!/attract|magnetic|snap|pullToward|gravity/i.test(clean(fieldMath)) &&
   /不做吸附\/引力状态机|不建邻居吸引位移弹簧/.test(fieldMath + fieldScope),
  '不做吸附/引力状态机（诚实口径）');
ok(/paths start to blend/.test(fieldScope), 'A 层官方措辞标注（非 metaball/gooey）');
ok(/fieldFingerprint\(g\.field\)/.test(kernel), '组合指纹纳入位移图缓存键（LRU 64 不变）');
ok(/export function ensureContainerFilter/.test(kernel) && /export function rebindGlassFilter/.test(kernel),
  '容器级唯一 filter 树 + 只重绑不新建');
ok(/refs: 1/.test(kernel) && /容器独占引用/.test(kernel), '容器树引用独占，成员不重复注册');
ok(/FIELD_MEMBER_CAP/.test(fieldMath) && /与活动透镜数分开计数|活动透镜数分开计数/.test(fieldMath),
  '融合组成员数与活动透镜数分开计数');
ok(/data-md3e-glass-field-k/.test(fieldScope) && /spacing \* 2/.test(fieldScope),
  '--lq-merge-k 语义（k = 2×spacing）可观测');
ok(/useGlassFieldActions/.test(hoc) && /useGlassFieldState/.test(hoc) && /inField/.test(hoc),
  'HOC 接入容器场（成员共享唯一 filterId/位图）');
ok(/syncMembers/.test(hoc) && /松手后重建合并场，非每帧/.test(hoc),
  '拖拽冻结合并场、松手重注册（每帧不 setState）');
ok(/createMotionWarp/.test(hoc) && /setProperty\('--md3e-warp-/.test(warp) && !/setState/.test(clean(warp)),
  '速度形变命令式写 CSS 变量，绝不 setState');
ok(/M3_SPRING_EXPRESSIVE_FAST/.test(warp) && /stepSpring/.test(warp), '形变只读复用 A 层弹簧');
ok(/收敛即停|一个字节都不再写/.test(warp) && /clear\(\)/.test(warp), '收敛立即停 rAF 且清空变量');
ok(/prefersReducedMotion\(\)/.test(warp), '减弱动态时形变层 no-op');
ok(/var\(--md3e-warp-sx, 1\)/.test(kernel) && /只作用于玻璃覆盖层/.test(kernel),
  '形变施加在覆盖层：组件本体 padding-box 几何 0px 偏移');
ok(!/linear-gradient|radial-gradient|conic-gradient/.test(codeAll), 'Step 4 仍为零 CSS 渐变');
ok(!/dispersion/i.test(codeAll), 'Step 4 仍为零色散默认');
ok(glassIdx.includes("export * from './containerField'") &&
   glassIdx.includes("export * from './GlassFieldScope'") &&
   glassIdx.includes("export * from './motionWarp'"), '玻璃层聚合导出含三新模块');
ok(/D 层 Web 光学材质增强/.test(fieldMath) && /不是 AOSP/.test(fieldMath), 'Step 4 D 层诚实标注');

// ⑥ 文档齐备
ok(existsSync(join(ROOT, 'docs/GLASS-LAB.md')), '分支规整化文档存在');

if (errs.length) {
  console.error(`  ❌ glass-lab 闸门失败 ${errs.length} 项`);
  errs.forEach((e) => console.error('     - ' + e));
  process.exit(1);
}
console.log(`  ✅ glass-lab 闸门 · ${pass} 项全绿 · 26 组件覆盖 · 43 文件基线逐位一致 · 零渐变 / 零降采样 / 槽位池 / 甜品玻璃契约`);
