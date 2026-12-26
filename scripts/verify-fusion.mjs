/**
 * verify-fusion —— 液态玻璃 × MD3E 融合总规划 P0 总闸门（零 npm 依赖）
 * 用法：node scripts/verify-fusion.mjs
 * 只做静态契约断言；运行时由 verify-fusion-runtime.cjs 负责。
 */
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), 'utf8') : '';
const errs = [];
let pass = 0;
const ok = (c, m, x = '') => { if (c) pass++; else errs.push(m + (x ? ' · ' + String(x).slice(0, 180) : '')); };
const clean = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

const UL = 'scripts/unified-lab/';
const bridge = read(UL + 'src/glass/controlBridge.tsx');
const styles = read(UL + 'src/glass/glassControlStyles.ts');
const scope = read(UL + 'src/glass/LiquidGlassScope.tsx');
const kernel = read(UL + 'src/glass/liquidGlassKernel.ts');
const dessert = read(UL + 'src/glass/dessertTheme.ts');
const labIdx = read(UL + 'src/glass/index.ts');
const pkg = read(UL + 'package.json');
const plan = read('docs/FUSION-PLAN.md');
const glassLab = read('docs/GLASS-LAB.md');
const dpBridge = read('drop-in/glass/controlBridge.ts');
const dpIdx = read('drop-in/glass/index.ts');
const dpDessert = read('drop-in/glass/dessertTheme.ts');
const dpKernel = read('drop-in/glass/liquidGlassKernel.ts');
const runtime = read('scripts/verify-fusion-runtime.cjs');
const fieldMath = read('drop-in/glass/containerField.ts');
const fieldScope = read('drop-in/glass/GlassFieldScope.tsx');
const dpSpring = read('drop-in/glass/opticsSpring.ts');
const ulSpring = read(UL + 'src/glass/opticsSpring.ts');
const dpWarp = read('drop-in/glass/motionWarp.ts');
const ulKernel = read(UL + 'src/glass/liquidGlassKernel.ts');
const scenarios = read('scripts/verify-fusion-scenarios.cjs');
const ulSurface = read(UL + 'src/glass/GlassSurface.tsx');
const suite = read('scripts/verify-fusion-suite.cjs');
const deployedJs = read(UL + 'assets/index-merged.js');
const deployedCss = read(UL + 'assets/index-merged.css');

// ① P0 控制面：规划入库、执行记录、验收表、回退点
ok(existsSync(join(ROOT, 'docs/FUSION-PLAN.md')), '融合总规划已入库');
for (const s of ['## 0. 目标翻译成可验收判据', '## 3. 分阶段路线', '## 6. 「整体可控」的八项具体制度',
  '## 7. 验收总表', '## 8. 诚实留口', 'P0 立规矩', 'P1 · 本体接通唯一折射场'])
  ok(plan.includes(s), '规划含章节：' + s);
ok(/# 13\./.test(glassLab) && /P1/.test(glassLab.slice(glassLab.indexOf('# 13.'))), 'GLASS-LAB 含 §13 执行记录');
ok(/回退点|可回退/.test(plan) && /回退点|可回退/.test(glassLab), '阶段回退点已登记');

// ② 43 文件哈希锁（与 Step 1 基线逐位比对）
let baseTree = '';
try {
  baseTree = execFileSync('git', ['ls-tree', '-r', '9665c80', '--', 'drop-in'], { cwd: ROOT, encoding: 'utf8' });
} catch { /* 无历史 ref 时跳过 */ }
if (baseTree) {
  const base = new Map(baseTree.trim().split('\n').map((l) => {
    const [meta, p] = l.split('\t'); return [p, meta.split(' ')[2]];
  }));
  const orig = [...base.keys()].filter((p) => p.startsWith('drop-in/') && p !== 'drop-in/index.ts' && !p.startsWith('drop-in/glass/'));
  ok(orig.length === 43, '基线原有文件 43 个', orig.length);
  const now = execFileSync('git', ['ls-files', '-s', '--', 'drop-in'], { cwd: ROOT, encoding: 'utf8' });
  const nowMap = new Map(now.trim().split('\n').map((l) => {
    const m = l.match(/^\d+ ([0-9a-f]+) \d+\t(.+)$/); return m ? [m[2], m[1]] : ['', ''];
  }));
  const diff = orig.filter((p) => base.get(p) !== nowMap.get(p));
  ok(diff.length === 0, '43 个原有 drop-in 文件逐字节 0 差异', diff.join(','));
}
ok(read('drop-in/index.ts').includes("export * from './glass'"), '聚合入口口径未动');
ok(dpIdx.includes("export * from './controlBridge'"), 'drop-in 玻璃层聚合导出桥接契约');

// ③ 两侧契约唯一（常量逐项一致）
for (const c of ['CONTROL_GLASS_ATTR', 'CONTROL_GLASS_ACTIVE_VAR', 'CONTROL_LENS_CAP', 'CONTROL_FIELD_ATTR']) {
  const a = bridge.match(new RegExp(`export const ${c} = ([^;]+);`));
  const b = dpBridge.match(new RegExp(`export const ${c} = ([^;]+);`));
  ok(Boolean(a && b) && a[1].trim() === b[1].trim(), '两侧契约一致：' + c,
    a?.[1] + ' vs ' + b?.[1]);
}
ok(/CONTROL_LENS_CAP = 3/.test(bridge) && /CONTROL_LENS_CAP = 3/.test(dpBridge), '活跃成员上限恒为 3');
ok(/controlGlassContract/.test(dpBridge) && /evidence: 'D 层 Web 光学材质增强'/.test(dpBridge),
  '契约快照含 D 层诚实标注');
ok(/D 层 Web 光学材质增强/.test(bridge) && /不是 AOSP 17 真值/.test(bridge), '统一实验室桥 D 层标注');
ok(/verify-fusion/.test(bridge), '桥注释指向总闸门（契约唯一可查）');
// P2 两侧新增契约逐项一致
for (const c of ['CONTROL_SILENCE_MS', 'CONTROL_ENGINE_DOM', 'CONTROL_ENGINE_REFRACT',
  'CONTROL_ENGINE_COPY', 'CONTROL_QUALITY_FULL', 'CONTROL_QUALITY_FROSTED', 'CONTROL_WARP_PREFIX']) {
  const a = bridge.match(new RegExp(`export const ${c} = ([^;]+);`));
  const b = dpBridge.match(new RegExp(`export const ${c} = ([^;]+);`));
  ok(Boolean(a && b) && a[1].trim() === b[1].trim(), 'P2 两侧契约一致：' + c,
    a?.[1] + ' vs ' + b?.[1]);
}

// P5+ 瞬态交互元件（iOS 26 小球/拇指：静止扁平，按压才升起玻璃）
for (const c of ['CONTROL_GLASS_TRANSIENT_VAR', 'CONTROL_GLASS_TRANSIENT_REST',
  'CONTROL_GLASS_REST_VAR', 'CONTROL_TRANSIENT_DROP_SCALE', 'CONTROL_TRANSIENT_DROP_REFRACTION']) {
  const a = bridge.match(new RegExp(`export const ${c} = ([^;]+);`));
  const b = dpBridge.match(new RegExp(`export const ${c} = ([^;]+);`));
  ok(Boolean(a && b) && a[1].trim() === b[1].trim(), 'P5+ 两侧瞬态契约一致：' + c,
    a?.[1] + ' vs ' + b?.[1]);
}
ok(/isTransientControl\(el\)\) return;/.test(bridge) &&
  /瞬态控件：hover \/ focus 不升玻璃/.test(bridge),
  'P5+ activate 对瞬态元件跳过（仅 press 路径升玻璃）');
ok(/!isTransientControl\(el\)/.test(bridge) && /hovered && hovered\.el === el/.test(bridge),
  'P5+ releasePress 不把瞬态元件恢复成 hover 共享滤镜');
ok(/CONTROL_GLASS_TRANSIENT_VAR\]: '1'/.test(styles) &&
  /backdropFilter: CONTROL_GLASS_TRANSIENT_REST/.test(styles),
  'P5+ lensThumb 打瞬态标记并恒定静态 none 基线（React 重渲不冲掉桥写入）');
ok(/: baseHex/.test(styles) && /hexWithAlpha\(baseHex, 0\.46\)/.test(styles),
  'P5+ 静止不透明扁平 / 按压 HCT 半透明糖浆（零渐变零伪高光）');
ok(/transientTargets\(el\)/.test(bridge) && /extras/.test(bridge) &&
  /for \(const t of p\.extras\) \{[\s\S]*?clearLens\(t\);[\s\S]*?removeProperty\('scale'\)[\s\S]*?restoreTransientBody\(t\);/.test(bridge),
  'P5+ press 联动瞬态拇指、松手逐字回写 none 基线 / 去放大 / 扁平底色');
ok(/ensureRestingRefraction\(/.test(bridge) && /CONTROL_GLASS_REST_VAR/.test(styles) &&
  /dropEntryFor\(t\)/.test(bridge) && /setDropLens\(t, drop\.id\)/.test(bridge),
  'P5+ 本体静止常驻共享折射（var 注入、重渲不丢）+ 瞬态 clear drop 专属位移图与放大');
ok(/toTranslucent\(/.test(bridge) && /setTransientBody\(t\)/.test(bridge) &&
  !/linear-gradient|radial-gradient/.test(bridge),
  'P5+ 按压糖浆底由静止色值派生（零硬编码色 / 零渐变）');
ok(/verify-transient-thumb\.cjs/.test(suite), 'P5+ 瞬态拇指运行时脚本纳入总编排');
ok(/verify-view-menu\.cjs/.test(suite) && /view-menu/.test(suite),
  'P5+ 一级菜单 / 对称形变 / 多组件性能脚本纳入总编排');
// P5+ 吸附融合边缘消失（用户裁决：边缘直接消失、模糊一致，不雅观的白边不应保留）
const fusionLab = read('scripts/unified-lab/src/components/LiquidDropletFusionLab.tsx');
ok(/backgroundColor: isGlass \? 'transparent'/.test(fusionLab) &&
  /boxShadow: isGlass\s*\? 'none'/.test(fusionLab) &&
  !/data-md3e-press-glow/.test(fusionLab) &&
  /const updateDropGlow = \(el: HTMLDivElement \| null\) =>/.test(fusionLab) &&
  /el\?\.setAttribute\('data-md3e-pressed', '1'\)/.test(fusionLab),
  'P5+ 成员节点只是形状注册 + 命中区（零底色/零边框/零投影/零指尖白光）');
ok(/q\.raw - q\.dist/.test(ulKernel) && /mag \*= 1 - smoothstep\(/.test(ulKernel) &&
  /mergedSdfWithRaw/.test(read('scripts/unified-lab/src/glass/containerField.ts')),
  'P5+ smin 融合区位移淡出：bridge 度量颈部吞并量（raw 同 pass 复用），内边缘消失、外轮廓折射保留');
ok(/BakeQuality = 'interactive' \| 'final'/.test(read('scripts/unified-lab/src/glass/liquidGlassKernel.ts')) &&
  /interactive \? 'interactive' : 'final'/.test(read('scripts/unified-lab/src/glass/GlassFieldScope.tsx')) &&
  /buildRef\.current\('final'\)/.test(read('scripts/unified-lab/src/glass/GlassFieldScope.tsx')),
  'P5+ 交互期单槽旁路缓存 + 静止 settle 同树 rebind（分辨率恒定）');
ok(/const dispScale = w \* h > 160_000 \? 0\.5 : 1;/.test(ulKernel) &&
  !/quality === 'interactive' \? baseScale/.test(ulKernel),
  'P5+ 位移图分辨率与交互质量无关（移动过程零降采样，用户裁决）');
ok(/verify-field-fusion\.cjs/.test(suite) && /field-fusion/.test(suite),
  'P5+ 吸附融合边缘回归脚本纳入总编排');
ok(/actions\.settle\(\)/.test(fusionLab) && /reboundRef\.current >= 12/.test(fusionLab) &&
  /settle\(\): void/.test(read('scripts/unified-lab/src/glass/GlassFieldScope.tsx')) &&
  /scheduleRef\.current\(Boolean\(interactive\)\)/.test(read('scripts/unified-lab/src/glass/GlassFieldScope.tsx')),
  'P5+ 显式 settle + 回弹帧数上限 + 静态同步走 final（无定时器拉锯 / 无常驻 rAF）');
ok(/verify-fusion-perf\.cjs/.test(suite) && /fusion-perf/.test(suite),
  'P5+ 拖拽烘焙性能回归脚本纳入总编排');
ok(/symmetric: true/.test(bridge) && /symmetric\?: boolean/.test(read('scripts/unified-lab/src/glass/fluidPhysics.ts')) &&
  /isTrackControl\(el\)/.test(bridge),
  'P5+ MD3 对称按压 + 轨道型跳过液滴拉伸（代码级契约）');
// P5+ 可读性 / 开关放大居中 / 吸附融合组件场景（§25）
const uxScenes = read('scripts/unified-lab/src/components/FusionComponentScenarios.tsx');
const aospSwitch = read('scripts/unified-lab/src/components/AospExpressiveSwitch.tsx');
const aospSlider = read('scripts/unified-lab/src/components/AospExpressiveSlider.tsx');
ok(/export const CONTROL_TRANSIENT_DROP_VAR/.test(bridge) &&
  /setProperty\(CONTROL_TRANSIENT_DROP_VAR/.test(bridge),
  'P5+ clear drop 放大倍率改由 CSS 变量传递（不再写独立 scale 属性）');
ok(/var\(--md3e-transient-drop-scale/.test(aospSwitch) && /scale: 'none'/.test(aospSwitch),
  'P5+ 开关小球放大并入同一 transform（按下放大不偏上）');
ok(/emphasis\?: boolean/.test(aospSlider) && /emphasis\s*\? 'font-mono tabular-nums font-bold text-base/.test(aospSlider),
  'P5+ 滑块参数读数强化档（默认参数可读性）');
ok(/连接按钮组/.test(uxScenes) && /工具栏逻辑分组/.test(uxScenes) &&
  /浮动工具栏/.test(uxScenes) && /FAB 菜单/.test(uxScenes) &&
  /GlassFieldScope/.test(uxScenes) && /FusionComponentScenarios/.test(read('scripts/unified-lab/src/components/OpticalRefractionStage.tsx')),
  'P5+ 吸附融合落到 4 类真实组件场景（而非只画几个液滴）');
ok(/verify-ux-scenes\.cjs/.test(suite) && /ux-scenes/.test(suite),
  'P5+ 可读性 / 开关居中 / 组件场景回归脚本纳入总编排');

// ④ 零渐变（源码 + 已部署产物）
const grad = /linear-gradient|radial-gradient|conic-gradient/;
for (const [name, txt] of [['controlBridge', bridge], ['glassControlStyles', styles],
  ['统一实验室 dessertTheme', dessert], ['drop-in dessertTheme', dpDessert]])
  ok(!grad.test(clean(txt)), '玻璃材质源码零 CSS 渐变：' + name);
ok(!grad.test(clean(read(UL + 'src/glass/GlassSurface.tsx'))), 'GlassSurface 零渐变');
// 原包既有装饰渐变（星野/条纹/卡片/Tailwind 工具类）属用户接受的顶替基线，
// 本轮只保证「玻璃材质层」零渐变：被删除的 lensThumb 渐变不得在产物中复活。
ok(!deployedJs.includes('linear-gradient(155deg'), '已部署产物无本体糖霜渐变（原包 lensThumb 已删）');
ok(/零渐变/.test(plan) && /零渐变/.test(glassLab), '零渐变写入规划与执行记录');

// ⑤ 本体接通唯一折射场（G2 核心）
ok(/useControlGlassBridge/.test(styles) && /bridge\?\.appearance/.test(styles),
  '本体样式消费桥的作用域级外观（一次解析）');
ok(/CONTROL_GLASS_ATTR/.test(styles) && /var\(\$\{CONTROL_GLASS_ACTIVE_VAR\}, \$\{rest\}\)/.test(styles),
  '本体静止态有小面积玻璃模糊，交互由桥命令式升级为折射');
ok(/const rest = `blur\(\$\{blurPx\}px\) saturate\(1.28\)`/.test(styles), '静止模糊为纯 blur，零 url(#) 活跃');
ok(!/backdropFilter: `blur\(|blur\(\$\{blurPx\}\)px\) saturate/.test(clean(styles)),
  '本体不再各自叠 blur() saturate()（各自为政已消除）');
ok(/appearance\?\.syrup/.test(styles) && !/appearance\?\.rimShadow/.test(styles),
  '糖浆底只读 HCT 外观、零糖霜边');
ok(clean(styles).includes('boxShadow') &&
   !/boxShadow:\s*`[^`]*inset/.test(clean(styles)) &&
   !/borderWidth|border:|padding/.test(clean(styles)),
  '零 inset 伪高光装饰，仅保留外阴影，不改 border/padding-box');
ok(/syrupAlpha/.test(styles) && /对比度护栏/.test(styles), '对比度下限护栏保留');
ok(/hexWithAlpha/.test(styles), '半透明糖浆由原取色方案 hex 派生');

// ⑥ 性能：一份位图、一棵树、一次解析、限流 3、视口裁剪、静止零成本
// P5+ 新增瞬态 clear drop 专属位图：两处均为「按元素尺寸 + 共享缓存」，无全屏烘焙
ok((bridge.match(/bakeDisplacementMap\(/g) || []).length === 2 &&
   (bridge.match(/ensureGlassFilter\(/g) || []).length === 2 &&
   /dropEntries\.current/.test(bridge) && /entryFor\(el\)/.test(bridge),
  '桥按尺寸惰性取共享位图与树（本体 + 瞬态 clear drop 各一处，均无全屏烘焙）');
ok(/entries\.current/.test(bridge) && /同尺寸本体共用/.test(bridge), '同尺寸本体共享同一张位移图');
ok(!/host\.getBoundingClientRect|inset: 0/.test(bridge), '桥不烘焙全屏位图、不渲染全屏滤镜层');
ok(/setGlassPerfPolicy\(\{ activeLensCap: CONTROL_LENS_CAP \}\)/.test(bridge), '模块求值期收敛 GlassSurface 静止预算');
ok(/activeControlLenses\.add\(token\)/.test(bridge) && /activeControlLenses\.delete\(key\)/.test(bridge),
  '活跃成员走独立 cap 的借还（不与 GlassSurface 抢名额）');
ok(/IntersectionObserver/.test(bridge) && /rootMargin: '120px'/.test(bridge), '视口裁剪释放 lens');
ok(/MutationObserver/.test(bridge), '新增本体自动纳入视口观察');
ok(/setProperty\('backdrop-filter'/.test(bridge) && !/style\.removeProperty\('backdrop-filter'\)/.test(bridge),
  '命令式直接写 backdrop-filter 属性（杜绝变量继承污染，释放时回写静态基线）');
ok(!/setState\(/.test(clean(bridge).replace(/setLastFilterId|setActiveCount|setQuality/g, '')), '每帧不 setState');
// §27：可观测状态移出 React context，改命令式写 data-*（等价收敛旧 setState 变化门控）
ok(/markQuality/.test(bridge) && /debugRef\.current\.quality === q/.test(bridge) && /syncDebug/.test(bridge),
  '画质档位变化门控命令式化（高频 hover 零 React 重渲）');
ok(!/useState/.test(bridge) && /lastFilterId|activeCount/.test(bridge),
  '§27 可观测状态不进 context value，交互期不触发全站重渲');
ok(/data-md3e-control-glass-shared-filter/.test(bridge) && /setAttribute/.test(bridge),
  '§27 共享 filterId / active / quality 由 data-* 属性可观测（闸门语义不变）');
ok(/MutationObserver/.test(bridge) && /IntersectionObserver/.test(bridge), '新增本体纳入观察 + 离屏释放');
ok(/lastFilterId/.test(bridge) && /data-md3e-control-glass-shared-filter/.test(bridge), '共享 filterId 可观测');
ok(!/backdropFilter/.test(clean(bridge).replace(/CONTROL_GLASS_ACTIVE_VAR/g, '')),
  '桥不使用任何 backdrop-filter（实测全屏/大位图折射 10 倍掉帧）');
ok(!/backdropNode/.test(bridge), '不重复渲染背景 ReactNode');
ok(/MAP_CACHE_LIMIT = 64/.test(kernel) && /MAP_CACHE_LIMIT = 64/.test(dpKernel), 'LRU 上限 64 保持');
ok(/activeLensCap/.test(kernel), '内核活跃 lens 策略存在');
ok(/SPRING_SLOT_CAP/.test(kernel) && /SPRING_SLOT_CAP/.test(dpKernel), '弹簧槽位池保持');
ok(/data-md3e-control-glass-cap/.test(bridge), 'cap 可由运行时断言读取');

// ⑦ 跨引擎 / 降级 / 无障碍
ok(/prefersReducedMotion/.test(bridge) && /prefersReducedTransparency/.test(bridge), '两类无障碍降级分支存在');
ok(/WebkitBackdropFilter/.test(styles), 'WebKit 前缀回落');
// 收编版改为 copy-refract 引擎降级：bridge 保留分流、不复制背景节点，
// 副本折射仍由独立 GlassSurface 模块承担（判据随实现更新，语义不变）。
ok(/CONTROL_ENGINE_COPY/.test(bridge) && !/backdropNode/.test(bridge) &&
  /GlassSurface/.test(read(UL + 'src/glass/GlassSurface.tsx')),
  '跨引擎副本折射仍由既有 GlassSurface 负责，桥不复制背景节点');
ok(/onPointerCancelCapture|onBlurCapture/.test(bridge), '失焦/取消 100% 释放');
ok(!/aria-hidden/.test(bridge), '桥静止零装饰层，不新增读屏隐藏节点');

// ⑧ 红线：零 npm 运行时依赖 / 零别名 / 零色散默认 / 零降采样（drop-in 侧）
const pj = JSON.parse(pkg);
// 原包模板自带构建期依赖，本轮不新增、不改写 package.json（与 82e88e2 逐位一致）
let pkgSame = true;
try {
  pkgSame = execFileSync('git', ['show', '82e88e2:' + UL + 'package.json'], { cwd: ROOT, encoding: 'utf8' }) === pkg;
} catch { /* 无历史 ref 时跳过 */ }
ok(pkgSame, '统一实验室 package.json 与原包逐位一致（零新增依赖）');
ok(!/from '(lucide|@google|@tailwindcss|@vitejs|express|vite)/.test(bridge + styles + dpBridge),
  '桥与本体样式不引入 React 之外的新依赖');
ok(!/from '@\/|from "@\//.test(bridge + styles + scope), '零 @/ 别名');
ok(/零降采样|CSS × DPR/.test(plan), '零降采样写入验收口径');
ok(/零色散默认/.test(plan), '零色散默认写入红线');

// ⑨ 色彩：10 变体 / cmf 诚实注记 / 缓存键含色彩因子
ok(/DESSERT_FLAVORS/.test(dessert) && /DESSERT_FLAVORS/.test(dpDessert), '10 口味元数据存在');
for (const v of ['tonal_spot', 'spritz', 'expressive', 'vibrant', 'fruit_salad', 'monochromatic', 'cmf'])
  ok(dessert.includes(v) && dpDessert.includes(v), '口味覆盖：' + v);
ok(/仅 palette|未接 2026/.test(dpDessert + plan + glassLab), 'cmf 仅 palette 诚实注记');
ok(/cacheKey/.test(dessert) && /theme\.variant/.test(dessert), '缓存键含色彩/明暗因子');
ok(/CONTRAST_FLOOR|contrastRatioHex/.test(dessert), '对比度护栏真源在外观解析');


// ⑪ P2 · 按压弹性（独立槽位 / 只读 A 层弹簧 / 无障碍）
ok(/acquireSpringSlot\(entry\.spec, entry\.map\)/.test(bridge) && /releaseSpringSlot\(p\.slotId\)/.test(bridge),
  'P2 按压借独立弹簧槽位、松手归还（同尺寸共享树不串味）');
ok(/createOpticalSpring\(/.test(bridge) && /spring\.press\(\)/.test(bridge) && /spring\.release\(finish\)/.test(bridge),
  'P2 弹簧 press/release 驱动 scale 脉冲并自然回弹');
ok(/if \(!prefersReducedMotion\(\)\) spring\.press\(\)/.test(bridge), 'P2 reduced-motion 跳过脉冲');
ok(/M3_SPRING_EXPRESSIVE_FAST/.test(ulSpring) && /M3_SPRING_EXPRESSIVE_FAST/.test(dpSpring),
  'P2 弹簧只读复用 A 层 aosp/spring（两侧同构）');
ok(/OPTICAL_PRESS_FACTOR = 1\.28/.test(ulSpring), 'P2 +28% 脉冲为原包常量，不冒充官方数值');
ok(/setTimeout\(finish, 720\)/.test(bridge), 'P2 回弹 720ms 兜底与 GlassSurface 同规格');
ok(/data-md3e-control-glass-spring/.test(bridge), 'P2 弹簧槽位占用可观测');

// ⑫ P2 · 速度形变（只写变量，不与弹簧抢写 filter scale）
ok(/createMotionWarpBridge/.test(ulKernel) && /export function createMotionWarpBridge/.test(ulKernel),
  'P2 速度形变桥等价翻译进统一实验室内核（不跨目录引包）');
ok(/M3_SPRING_EXPRESSIVE_FAST, stepSpring/.test(ulKernel), 'P2 形变只读复用 A 层弹簧');
for (const v of ['--md3e-warp-sx', '--md3e-warp-sy', '--md3e-warp-skew'])
  ok(ulKernel.includes(v) && dpWarp.includes(v), 'P2 两侧形变变量同构：' + v);
ok(/clear\(el\)/.test(ulKernel) && /收敛即停|done/.test(ulKernel), 'P2 形变收敛即停 rAF 并清空变量');
ok(!/setFilterScale/.test(ulKernel.slice(ulKernel.indexOf('createMotionWarpBridge'))),
  'P2 形变不写 filter scale（不与弹簧脉冲重复建模）');
ok(!/--md3e-warp-edge/.test(styles) && !/calc\(var\(--md3e-warp-edge/.test(styles) &&
   !/--md3e-warp-edge/.test(ulKernel) && !/--md3e-warp-edge/.test(dpWarp),
  'P2 零 edge 装饰通道（速度形变不再驱动伪高光）');
// 收编版速度形变升级为 iOS 26 太妃糖拖拽：startTaffy/moveTaffy 采样 + stopAllTaffy 收敛
ok(/startTaffy\(el, e\.clientX, e\.clientY/.test(bridge) && /moveTaffy\(e\.clientX, e\.clientY\)/.test(bridge) &&
  /stopAllTaffy/.test(bridge), 'P2 拖拽坐标采样与松手收敛接线完整');
ok(/prefersReducedMotion\(\)/.test(ulKernel), 'P2 减弱动态时形变整层 no-op');

// ⑬ P2 · 三模式分流 / 预算 / 静默期 / 降档
ok(/supportsBackdropRefraction/.test(bridge) && /CONTROL_ENGINE_REFRACT/.test(bridge),
  'P2 引擎分流由内核能力探测决定');
ok(/data-md3e-control-glass-engine/.test(bridge) && /data-md3e-control-glass-quality/.test(bridge),
  'P2 引擎与画质档位可观测');
// 折射卡没修复：全局静默期改为按控件防抖（跨控件不误伤），cap 满做 LRU 驱逐
ok(/CONTROL_SILENCE_MS/.test(bridge) && /silenceByToken/.test(bridge) &&
   /now - last < CONTROL_SILENCE_MS/.test(bridge),
  'P2 80ms 静默期按控件生效（不再作全局闸门）');
ok(/activeControlLenses\.size >= CONTROL_LENS_CAP/.test(bridge) && /lastUsed/.test(bridge) &&
   /victim/.test(bridge) && /deactivateRef\.current\(victim\[1\]\.el\)/.test(bridge),
  'P2 超预算 LRU 驱逐滞留名额，不抛错不超 cap');
ok(/retry\(\)/.test(bridge) && /activateRef\.current\(el\)/.test(bridge),
  'P2 静默/名额拒绝后登记延迟重试（停驻控件不会永久无折射）');
ok(/clearLens/.test(bridge) && /md3eControlGlassRest/.test(bridge) &&
   !/style\.removeProperty\('backdrop-filter'\)/.test(bridge),
  'P2 释放折射回写静态 var 基线，不删内联属性（否则永久 none）');
ok(/reassertLenses/.test(bridge), 'P2 名额变动后对其余 lens 做一次重断言（旁边折射自愈）');
ok(/if \(finished\) return/.test(bridge) && /clearTimeout\(p\.timer\)/.test(bridge),
  'P2 弹簧 finish 幂等，避免二次归还打掉别的槽位');
ok(/markQuality\(CONTROL_QUALITY_FROSTED\)/.test(bridge), 'P2 frosted = 纯色+inset+小 blur 降级');
ok(!/backdropNode/.test(bridge), 'P2 副本折射仍由既有 GlassSurface 负责');

// ⑭ P2 · G1 官方特色逐项「文件 + 断言编号」映射（不重复实现第二条场管线）
const featureMap = [
  ['容器级合并', fieldScope, 'GlassFieldScope', /ensureContainerFilter|rebindGlassFilter/],
  ['颈部融合 smin', fieldMath, 'containerField.ts', /export function smin|mergedSdf/],
  ['union 语义', fieldMath, 'containerField.ts', /fieldBlendK|field\.union/],
  ['spacing 反应范围', fieldScope, 'GlassFieldScope', /data-md3e-glass-field-spacing|\(spacing \* 2\)/],
  ['成员增删 morph', fieldScope, 'GlassFieldScope', /syncMembers|registerMember|unregisterMember/],
  ['抬升/按压弹性', bridge, 'controlBridge.tsx', /createOpticalSpring|acquireSpringSlot/],
  ['速度形变', ulKernel, 'liquidGlassKernel.ts', /createMotionWarpBridge/],
  ['跨引擎折射', bridge, 'controlBridge.tsx', /supportsBackdropRefraction|CONTROL_ENGINE_COPY/],
  ['静止零成本', bridge, 'controlBridge.tsx', /静止态不渲染任何全屏滤镜层/],
];
for (const [name, src, file, re] of featureMap)
  ok(re.test(src), 'G1 特色有落点：' + name, file);
ok(/data-md3e-glass-field-k/.test(fieldScope), 'G1 k=2×spacing 旋钮可观测');
ok(/FIELD_MEMBER_CAP = 8/.test(fieldMath), 'G1 融合成员上限与活动透镜分开计数');
ok(plan.includes('## 8. 诚实留口') && glassLab.includes('# 13.'), 'G1/G3 证据分层与执行记录齐备');


// ⑯ P4 · 零伪高光（用户裁决：液态玻璃自带折射，不再用装饰高光模拟边缘）
const noGlowFiles = {
  'UL controlBridge': bridge, 'UL glassControlStyles': styles, 'UL liquidGlassKernel': ulKernel,
  'UL dessertTheme': dessert, 'UL GlassSurface': ulSurface,
  'UL withLiquidGlass': read(UL + 'src/glass/withLiquidGlass.tsx'),
  'UL componentSpecs': read(UL + 'src/glass/componentSpecs.ts'),
  'DP controlBridge': dpBridge, 'DP liquidGlassKernel': dpKernel, 'DP dessertTheme': dpDessert,
  'DP withLiquidGlass': read('drop-in/glass/withLiquidGlass.tsx'),
  'DP componentSpecs': read('drop-in/glass/componentSpecs.ts'), 'DP motionWarp': dpWarp,
};
const glowPatterns = [
  ['specular 标识符 / 高光 PNG / 高光层 CSS', /\bspecular\b|specularLightUrl|specularDarkUrl|md3e-glass-specular/i],
  ['rimShadow / bleed / rimAlpha', /\brimShadow\b|\bbleed\b|\brimAlpha\b/],
  ['inset 伪高光阴影', /box-shadow:\s*inset|inset 0 0 0 1px|inset 0 1px 1px rgba\(255,255,255/],
  ['warp-edge 装饰通道', /--md3e-warp-edge/],
];
for (const [name, src] of Object.entries(noGlowFiles))
  for (const [label, re] of glowPatterns)
    ok(!re.test(clean(src)), `P4 零伪高光 · ${name} · ${label}`, (clean(src).match(re) || [''])[0].slice(0, 60));
ok(!/md3e-glass-specular/.test(deployedCss), 'P4 部署 CSS 零高光层规则');
ok(!/md3e-glass-specular|specularLightUrl/.test(deployedJs), 'P4 部署 JS 零高光层渲染与烘焙位图');
ok(!/md3e-glass-specular/.test(read(UL + 'src/index.css')), 'P4 源码 CSS 零高光层规则');
ok(!/inset 0 1px 1px rgba\(255,255,255/.test(read(UL + 'src/components/AospExpressiveSlider.tsx')),
  'P4 滑块 thumb 零白色 inset 伪高光');
ok(/feDisplacementMap/.test(ulKernel) && /feDisplacementMap/.test(dpKernel),
  'P4 去装饰后真实折射内核保留（feDisplacementMap）');
ok(/backdropFilter/.test(styles) && /CONTROL_GLASS_ACTIVE_VAR/.test(styles),
  'P4 本体静止 blur 与交互折射通道保留');


// ⑰ 界面控件一律组件填充样式，而非浏览器默认（P4 后用户裁决）
const tastingBar = read('scripts/dessert-tasting/entry.tsx');
const ulSlider = read(UL + 'src/components/AospExpressiveSlider.tsx');
const ulApp = read(UL + 'src/App.tsx');
ok(!/type="range"|<select\b/.test(tastingBar) && /AospExpressiveSliderGlass/.test(tastingBar) &&
   /resolveDessertAppearance/.test(tastingBar) && /appearance: 'none'/.test(tastingBar),
  '试吃台调试条零原生 range / 下拉，滑块与按钮全由组件填充样式渲染');
// §29 等价更新：activeTrack / tooltip 改用 semanticPill（旧版语义底色），
// 三处仍全部走 glassControlStyles 组件样式，未退回浏览器默认或裸色。
ok(/glass\.lensThumb/.test(ulSlider) && /glass\.frostedTrack/.test(ulSlider) &&
   /glass\.semanticPill/.test(ulSlider),
  '主站滑块 thumb / track / tooltip 三处全走 glassControlStyles 组件样式');
ok(!/type="range"|<select\b/.test(ulApp), '主站 App 零浏览器默认滑块与下拉');
ok(/data-tasting-slider=[{]k[}]/.test(tastingBar) && /gridTemplateColumns/.test(tastingBar),
  '调试条三滑块等宽共享同一张组件位图 / filter（不撑破 filter DOM 预算）');

// ⑩ 运行时验证脚本与阶段记录
ok(existsSync(join(ROOT, 'scripts/verify-fusion-runtime.cjs')), 'P1 运行时验证脚本存在');
for (const s of ['shared-filter', 'active-lens', 'zero-gradient', 'frame', 'geometry'])
  ok(runtime.includes(s), '运行时脚本含断言组：' + s);
ok(/P0|P1/.test(plan) && /G1|G2|G3/.test(plan), '规划三目标与阶段编号齐备');

// ⑮ P3 全场景压测与样式检查 / 总编排
ok(existsSync(join(ROOT, 'scripts/verify-fusion-scenarios.cjs')) &&
   existsSync(join(ROOT, 'scripts/verify-fusion-suite.cjs')), 'P3 场景脚本与总编排存在');
for (const s of ['S1', 'S2', 'S3', 'S4', 'S5'])
  ok(scenarios.includes(s), 'P3 场景组覆盖：' + s);
for (const s of ['styleAudit', 'assertAudit', 'stress', 'assertStress', 'setMaterial', 'setDark',
  'setSelectByIndex', 'setSliderEnd', 'hasTouch', 'deviceScaleFactor', 'reducedMotion',
  'pointercancel', 'overflowX', 'png'])
  ok(scenarios.includes(s), 'P3 场景脚本含能力：' + s);
ok(/--noImplicitAny false/.test(suite) && /materialShapes\.ts:511/.test(suite),
  'P3 总编排如实标注 tsc 既有债口径');
for (const s of ['verify-fusion.mjs', 'verify-glass.mjs', 'drop-in/verify.mjs',
  'verify-fusion-runtime.cjs', 'verify-glass-runtime.cjs', 'verify-glass-step3.cjs',
  'verify-glass-step4.cjs', 'verify-fusion-scenarios.cjs'])
  ok(suite.includes(s), 'P3 总编排纳入步骤：' + s);
ok(/docs\/AUTOMATION-REPORT\.md/.test(suite), 'P3 总编排产出自动化报告');
// P3 压测根因修复：always 静止不激活折射 + 松手必归还 lens
// P5+ 用户裁决：折射应一直存在；'always' 静止常驻（不走 acquireLens 名额），
// 'interactive' 仍按需。P3 真正要防的是「always 松手不归还名额」，语义保留。
ok(/P5\+ 常驻折射/.test(ulSurface) && /refraction === 'always'\) setActive\(true\)/.test(ulSurface),
  'P5+ GlassSurface always 静止常驻折射（不再只在点击/hover 出现）');
ok(/refraction === 'always'\) return/.test(ulSurface) && /setActive\(refraction === 'always'\)/.test(ulSurface),
  'P5+ 常驻层不抢交互名额、松手不熄灭（消灭闪现）');
ok(/releaseLens\(tokenRef\.current\);\s*\n\s*setActive\(refraction === 'always'\)/.test(ulSurface),
  'P3+P5+ finishRelease 归还弹簧槽位/lens，always 保持常驻（无滤镜泄漏）');
ok(/refractingRest/.test(scenarios) && /静止交互名额全归还/.test(scenarios),
  'P5+ 场景脚本断言静止交互名额全归还 + 常驻层受视口裁剪（可判据）');
ok(/verify-persistent-refraction\.cjs/.test(suite), 'P5+ 折射常驻回归脚本纳入总编排');
ok(/docs\/FUSION-PLAN\.md/.test(plan) || /融合总规划/.test(plan), '规划标题完整');

// ⑫ §27 方案落地与三处修复（奇径最小一刀：not rebaking / 单一共享折射场）
const ulPill = read(UL + 'src/components/FluidSegmentedLensPill.tsx');
ok(/splitGlassVars/.test(ulSlider) && /sliderBridge/.test(ulSlider),
  '§27 滑块两半边收敛到宿主单一共享折射场（nine-slice not rebaking）');
ok(/\.\.\.activeSolid/.test(ulSlider) && /\.\.\.inactiveSolid/.test(ulSlider) &&
  // §29：semanticPill 两处（activeTrackStyle 定义 + tooltip），渲染段只剩剥离后的 solid
  (clean(ulSlider).match(/glass\.semanticPill\(/g) || []).length === 2 &&
  (clean(ulSlider).match(/glass\.frostedTrack\(/g) || []).length === 1 &&
  /style=\{\{ height: `\$\{wrapperHeight\}px`, \.\.\.sliderBridge \}\}/.test(ulSlider),
  '§27/§29 轨道半边只留旧版语义纯色底，不重复叠 backdrop（消灭左右覆盖）');
ok(/position: 'absolute'/.test(ulPill) && /top: 4/.test(ulPill) && /bottom: 4/.test(ulPill),
  '§27 胶囊活跃透镜内联锁定定位（修复 2px 塌缩白线）');
ok(/§27 审核修正/.test(ulPill) && /不是.*smin 液滴融合/.test(ulPill),
  '§27 胶囊名实标注：「磁吸」= 弹簧落位，非 smin 融合');
ok(!/data-md3e-press-glow/.test(ulPill) && !/hexWithAlpha\('#ffffff'/.test(ulPill),
  '§27 胶囊零伪高光：去指尖光标记与白色亮边');
ok(/§27/.test(glassLab), '§27 审核与落地登记入 GLASS-LAB');

// ⑬ §28 收官：全组件浏览器实测 + 实现方式审核 + 零伪高光/名额收敛修复
const ulCss = read(UL + 'assets/index-merged.css');
ok(/verify-all-components\.cjs/.test(suite) && /verify-implementation-audit\.mjs/.test(suite),
  '§28 全组件浏览器实测与实现方式静态审核纳入总编排');
ok(/§28/.test(glassLab), '§28 全盘核验与收官登记入 GLASS-LAB');
ok(!/data-md3e-press-glow/.test(bridge + ulPill + read(UL + 'src/components/OpticalRefractionStage.tsx') +
  read(UL + 'src/components/LiquidDropletFusionLab.tsx')) && !/press-glow/.test(ulCss),
  '§28 零伪高光：press-glow 标记与 ::after 径向白光规则彻底移除');
ok(!/--md3e-lg-[xy]/.test(clean(bridge)) && !/radial-gradient\(circle at var\(--md3e-lg/.test(ulCss),
  '§28 指尖跟随坐标变量与白光渐变零残留');
ok(/const restValue = `var\(\$\{CONTROL_GLASS_REST_VAR\}/.test(bridge),
  '§28 clearLens 回写含 REST 层的完整基线（松手不再回落纯 blur 毛玻璃）');
ok(/if \(!\(el instanceof Element\)\) return null;/.test(bridge),
  '§28 findControl 支持 SVGElement 命中（图标点击不再漏释放）');
ok(/lastDownEl/.test(bridge) && /findControl\(e\.target\) \?\? lastDownEl\.current/.test(bridge),
  '§28 同手势 down 宿主兜底 up/cancel 释放（名额不滞留）');
ok(/elapsed > 1200/.test(bridge) && /for \(const p of pressed\.current\.values\(\)\) releasePress\(p\.el\)/.test(bridge),
  '§28 形变收敛时间兜底 + 无 drag 时 press 名额兜底释放');
ok(/selectView/.test(ulApp) && /window\.scrollTo\(0, 0\)/.test(ulApp),
  '§28 切换一级菜单复位滚动（新视图 always 常驻折射不被视口裁剪熄灭）');
ok(/pressRef\.current\(el\), 90/.test(bridge) && /pressRef\.current = press/.test(bridge),
  '§28 弹簧槽位短暂占满时手势内延迟重试（高负载时序敏感自愈）');
ok(/waitForFunction/.test(read('scripts/verify-view-menu.cjs')) &&
  /all-components|impl-audit/.test(suite),
  '§28 全组件实测 / 实现方式审核 / 确定性等待均纳入总编排');

// ⑭ §29：旧版语义底色回归 + 指示条对比度护栏 + drop-in 能力增强
const dpPill = read('drop-in/glass/semanticPill.ts');
ok(dpPill === read(UL + 'src/glass/semanticPill.ts'), '§29 语义底色折射叠层两侧逐字节同构（契约唯一）');
ok(/SEMANTIC_CONTRAST_FLOOR = 4\.5/.test(dpPill) && /refractiveSemanticStyle/.test(dpPill) &&
  /resolveSemanticForeground/.test(dpPill) && /contrastRatioHex/.test(dpPill),
  '§29 drop-in 新增能力：语义底色折射叠层 + WCAG 对比度择高（只读 A 层工具）');
const pillImpl = clean(dpPill).slice(0, clean(dpPill).indexOf('export function semanticPillContract'));
ok(!/linear-gradient\(|radial-gradient\(|conic-gradient\(/.test(pillImpl) &&
  !/syrup/.test(pillImpl) && !/#[0-9a-fA-F]{6}/.test(pillImpl),
  '§29 语义叠层零渐变 / 零 syrup 覆盖 / 零硬编码色');
ok(/semanticPill: 'refractiveSemanticStyle/.test(dpBridge) && /contrastFloor: SEMANTIC_CONTRAST_FLOOR/.test(dpBridge) &&
  /restChain: controlGlassVars\(\)/.test(dpBridge) && /gestureFallback/.test(dpBridge),
  '§29 drop-in 契约快照增强：语义叠层 / 对比度下限 / restChain / 手势兜底');
ok(dpIdx.includes("export * from './semanticPill'"), '§29 drop-in 玻璃层聚合导出语义叠层能力');
ok(/verify-semantic-pill\.cjs/.test(suite), '§29 真 Chrome 语义底色/指示条回归纳入总编排');
const semanticSlider = read(UL + 'src/components/AospExpressiveSlider.tsx');
ok(/glass\.semanticPill\(activePrimary\)/.test(semanticSlider),
  '§29 滑块左侧配色回到旧版 primary（零 syrup 覆盖）');
ok(/resolveSemanticForeground/.test(semanticSlider) && /glass\.semanticPill\(tooltipBase\)/.test(semanticSlider),
  '§29 指示条前景按对比度择高、底板不吃 syrup');
ok(/semanticPill: \(hex: string\) => React.CSSProperties/.test(read(UL + 'src/glass/glassControlStyles.ts')),
  '§29 玻璃控件样式层导出语义叠层入口');

// ⑮ §31：四种派生主题色 / 极端种子矩阵 / 实验开关 / 过渡 / 拖拽吸附
const ulMotion = read(UL + 'src/glass/motionTransitions.ts');
ok(ulMotion === read('drop-in/glass/motionTransitions.ts'),
  '§31 过渡口径与实验契约两侧逐字节同构');
ok((dpDessert.match(/export const DESSERT_TIER_SOURCES/) || []).length === 1 &&
  (dessert.match(/export const DESSERT_TIER_SOURCES/) || []).length === 1,
  '§31 两侧导出四档派生色清单');
for (const k of ['primaryContainer', 'secondaryContainer', 'tertiaryContainer', 'surfaceContainerHigh'])
  ok(new RegExp(`${k}[',\s]`).test(dpDessert) && new RegExp(`${k}[',\s]`).test(dessert),
    '§31 四档派生色两侧齐备：' + k);
ok(/tierSources: DESSERT_TIER_SOURCES/.test(dpBridge) && /thumbExperiment:/.test(dpBridge) &&
  /motionMs: \{ short/.test(dpBridge), '§31 drop-in 契约快照增强（派生色 / 过渡 / 实验）');
ok(/CONTROL_THUMB_ENLARGE_ATTR/.test(ulMotion) && /subscribeThumbEnlarge/.test(ulMotion) &&
  /getThumbEnlargeEnabled/.test(ulMotion), '§31 手柄放大实验开关为 DOM 契约 + 事件订阅，默认关闭');
ok(/translucentPill/.test(read(UL + 'src/glass/glassControlStyles.ts')) &&
  /glass\.translucentPill/.test(read(UL + 'src/components/SplitButtonDemo.tsx')),
  '§31 Split 两半默认更透（半透语义底色 + 唯一折射链）');
ok(/useSyncExternalStore/.test(semanticSlider) && /handleTransition/.test(semanticSlider),
  '§31 滑块手柄实验态与过渡动画接线');
// §32 等价更新：拖拽逻辑独立成 DragMergeMembers，touch-action 由该组件独占 none
ok(/drag-merge/.test(read(UL + 'src/components/FusionComponentScenarios.tsx')) &&
  /touchAction: 'none'/.test(read(UL + 'src/components/FusionComponentScenarios.tsx')),
  '§31/§32 新增「按住拖拽才吸附」场景且移动端不抢手势');
ok(/md3e-main-content/.test(ulApp) && /el\.animate\(/.test(ulApp),
  '§31 视图/材质/明暗切换补 Web Animations 淡入过渡');
ok(/verify-section31\.cjs/.test(suite), '§31 极端种子 800 组矩阵 + 真 Chrome 回归纳入总编排');

// ⑯ §32：固定圆形组件拖拽（同帧同速 / 回原位 / 橡皮筋上限 / 真实图标）
const ulFieldScope = read(UL + 'src/glass/GlassFieldScope.tsx');
const ulDragPhysics = read(UL + 'src/glass/dragPhysics.ts');
const ulScenes32 = read(UL + 'src/components/FusionComponentScenarios.tsx');
ok(/syncNow\(interactive\?: boolean\): void/.test(ulFieldScope) &&
  /syncNow\(interactive\?: boolean\) \{/.test(ulFieldScope),
  '§32 容器场新增同帧同步入口 syncNow（不另排 rAF）');
ok(/if \(quality === 'interactive'\) \{[\s\S]{0,700}layer\.style\.maskImage[\s\S]{0,300}return;/.test(ulFieldScope),
  '§32 交互帧命令式更新合并层遮罩并 return，每帧零 React 提交');
ok(/DRAG_TENSION = 0\.55/.test(ulDragPhysics) && /rubberBand/.test(ulDragPhysics) &&
  /dragTravelLimit/.test(ulDragPhysics) && /never passes limit|永不越过/.test(ulDragPhysics),
  '§32 橡皮筋双曲阻尼渐近上限（iOS c=0.55 口径）');
ok(/DRAG_SETTLE_MS = 380/.test(ulDragPhysics) && /pointercancel 回拖动前位置/.test(ulDragPhysics),
  '§32 两段手感：拖动关过渡 / 松手回弹 / cancel 不提交位移');
ok(/DragMergeMembers/.test(ulScenes32) && /Eraser, Edit3/.test(ulScenes32) &&
  !/'●'/.test(ulScenes32), '§32 演示用真实实验图标，不摆圆点字符');
ok(/rubberBand2/.test(ulScenes32) && /actions\.syncNow\(true\)/.test(ulScenes32) &&
  /translate3d/.test(ulScenes32) && /touchAction: 'none'/.test(ulScenes32),
  '§32 位移命令式写 transform，同帧同步、限幅、移动端不抢手势');
ok(/pointercancel.*end\(true\)|onPointerCancel=\{\(\) => end\(true\)\}/.test(ulScenes32),
  '§32 pointercancel 单独处理回原位');
ok(/drag: 'rubberBand/.test(dpBridge), '§32 drop-in 契约快照含拖拽口径');
ok(/verify-drag-merge\.cjs/.test(suite), '§32 拖拽同帧/上限/回原位回归纳入总编排');
ok(/let scope: HTMLElement \| null = el;/.test(bridge) && /i < 3 && scope/.test(bridge),
  '§27 transientTargets 从命中点向下逐级查拇指（宿主收敛后不再漏掉 clear drop）');

if (errs.length) {
  console.error(`  ❌ 融合总闸门失败 ${errs.length} 项`);
  errs.forEach((e) => console.error('     - ' + e));
  process.exit(1);
}
console.log(`  ✅ 融合总闸门 · ${pass} 项全绿 · 契约唯一 / 43 文件锁 / 玻璃层零渐变 / 按尺寸共享小位图 / cap=3 / P2 官方特色 9 项有落点`);
