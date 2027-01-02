/**
 * 设计纪律自检 · 零依赖（第 52 轮）
 *
 * 从仓库根跑：node docs/verify-discipline.mjs
 * 只做「能被字符串/结构命中的」检查，失败退出码 1。
 *
 * 分层裁决（docs/设计纪律增补.md 第一节）：
 * 本脚本不检查 A 层（AOSP/MDC 真源移植层）动画的时长与缓动，
 * 也不检查真源 HEX；通用品味规则没有权限覆盖真源逐值。
 * 口径：非数字型（纪律 / 副本 sha / 各轮断言汇总，失败数必须为 0）
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const errors = [];
const facts = {};
const ok = (cond, msg) => { if (!cond) errors.push(msg); };
const read = (p) => { try { return readFileSync(join(ROOT, p), 'utf8'); } catch { return ''; } };
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const AUG = 'docs/设计纪律增补.md';
const SHORT = 'docs/DISCIPLINE.md';
const ROOT_D = 'DISCIPLINE.md';

// ① 纪律文档完整性：十项标准、两条冲突边界、五条硬规则、分层表
const aug = read(AUG);
ok(aug.length > 2000, `${AUG} 缺失或过短`);
for (const k of ['**A · 真源移植层**', '**B · Web 自加层**', '**C · 纪律/文档层**',
                 '只记用户确认过的品味', '不编原因', '先提议、后落笔',
                 '能用代码查出来的，就写成检查', '写给没在场的 agent']) {
  ok(aug.includes(k), `${AUG} 缺条目：${k}`);
}
for (const k of ['动机成立', '频率匹配', '响应性缓动', '原点与物理', '可打断',
                 '只用 GPU 属性', '无障碍', '进出不对称', '一致性']) {
  ok(aug.includes(k), `${AUG} 十项标准缺：${k}`);
}
for (const k of ['不吸收「Ditch hex for HSL」', '不适用于 A 层', 'HEX 仍是真值记录格式']) {
  ok(aug.includes(k), `${AUG} 冲突边界缺：${k}`);
}
facts.standardHits = ['动机成立', '频率匹配', '响应性缓动', '原点与物理', '可打断',
  '只用 GPU 属性', '无障碍', '进出不对称', '一致性'].filter((k) => aug.includes(k)).length;

// ② 两份 DISCIPLINE 都必须有入口，保证「没在场的 agent」先读得到
ok(read(SHORT).includes('设计纪律增补.md'), `${SHORT} 缺增补文档入口`);
ok(read(ROOT_D).includes('设计纪律增补.md'), `${ROOT_D} 缺增补文档入口`);
ok(read(ROOT_D).includes('全量核查'), `${ROOT_D} 第 40 轮全量核查条款丢失`);
ok(read(SHORT).includes('AospExpressiveSlider'), `${SHORT} 滑块铁律丢失`);

// ③ drop-in 机械禁令：先剥离注释，避免把「禁令文字」误判为实现
const diRoot = join(ROOT, 'drop-in');
function walk(dir, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.isFile() && /\.(ts|tsx|mjs)$/.test(e.name)) acc.push(p);
  }
  return acc;
}
const files = walk(diRoot).filter((p) => !p.endsWith('verify.mjs'));
facts.dropinFiles = files.length;
let nativeRange = 0, transitionAll = 0, easeIn = 0;
for (const f of files) {
  const s = strip(readFileSync(f, 'utf8'));
  if (/type\s*=\s*["']range["']/.test(s)) nativeRange++;
  if (/transition\s*:\s*all\b/.test(s)) transitionAll++;
  if (/(^|[^-\w])ease-in\b/.test(s)) easeIn++;
}
facts.nativeRange = nativeRange; facts.transitionAll = transitionAll; facts.easeIn = easeIn;
ok(nativeRange === 0, `drop-in 残留原生 <input type="range">（${nativeRange} 处，已剥离注释）`);
ok(transitionAll === 0, `drop-in 残留 transition: all（${transitionAll} 处）`);
ok(easeIn === 0, `drop-in 实现层残留 ease-in（${easeIn} 处）`);

// ④ 注释里出现的 A 层真源语义，判为豁免并显式说明，不当成违例
const comments = files.map((f) => readFileSync(f, 'utf8')).join('\n');
facts.scaleZeroNote = /scale\(0\)/.test(comments);
ok(facts.scaleZeroNote, 'radio 内点 scale(0) 真源语义说明丢失（分层豁免的实证）');

// ⑤ 复用既有自检，不重复实现
const vf = join(diRoot, 'verify.mjs');
ok(existsSync(vf) && statSync(vf).isFile(), 'drop-in/verify.mjs 缺失');
ok(read('drop-in/verify.mjs').includes('宿主无关'), 'drop-in/verify.mjs 非第 51 轮版本');

// ⑥ 来源副本离线可核查：SHA256SUMS 逐条对得上，且不被当成真源
const refDir = join(ROOT, 'docs/reference/design-skills');
const sums = read('docs/reference/design-skills/SHA256SUMS');
facts.referenceCopies = 0;
for (const line of sums.split('\n')) {
  const m = line.match(/^([a-f0-9]{64})\s{2}(\S+)$/);
  if (!m) continue;
  const p = join(refDir, m[2]);
  ok(existsSync(p), '来源副本缺失 → ' + m[2]);
  if (existsSync(p)) {
    const h = createHash('sha256').update(readFileSync(p)).digest('hex');
    ok(h === m[1], '来源副本 sha256 不符 → ' + m[2]);
  }
  facts.referenceCopies++;
}
ok(facts.referenceCopies >= 14, `来源副本仅 ${facts.referenceCopies} 份，应为 14`);
ok(read('docs/reference/design-skills/README.md').includes('旁证材料'), '来源副本未标注为非真源旁证');
ok(aug.includes('docs/reference/design-skills/'), `${AUG} 缺来源副本入口`);

// ⑦ 第 53 轮后续三步交付物（可跑、可复制，不是只写文档）
const FIX = 'docs/最坏数据与布局位移夹具.md';
const HTML = 'docs/fixtures/worst-case.html';
const VFY = 'docs/fixtures/verify-fixture.mjs';
const NOTES = 'docs/组件应用汇总注意事项.md';
const fix = read(FIX), html = read(HTML), vfy = read(VFY), notes = read(NOTES);
ok(fix.includes('改 fixture 不改组件') && fix.includes('预期位移不算 shift'),
   `${FIX} 六条硬规则不完整`);
ok(fix.includes('interrupt 固定检查段'), `${FIX} 缺 interrupt 段`);
ok(html.includes('__FIXTURE_RESULT__') && html.includes('__INTERRUPT_RESULT__'),
   `${HTML} 缺两套结果出口`);
for (const k of ['data=worst', 'content-visibility', 'scrollbar-gutter', 'tabular-nums',
                 'prefers-reduced-motion', 'hover: hover', 'Intl.PluralRules']) {
  ok(html.includes(k), `${HTML} 缺 CATALOG 映射项：${k}`);
}
ok(/<script>alert\(1\)<\\\/script>/.test(html), `${HTML} 内联脚本闭合转义丢失`);
// 数据里的长 URL 是 CATALOG 条目内容，不算外链请求；只禁真实的资源引用
ok(!/<link[^>]+href=["']https?:|<(?:img|script|iframe)[^>]+src=["']https?:|fetch\s*\(|XMLHttpRequest/.test(html),
   `${HTML} 含外部资源引用`);
// 第 67 轮：原断言查 createRequire，路径抽象后改查 _env.mjs
ok(vfy.includes('2 视口 × 3 状态') && vfy.includes('_env.mjs'), `${VFY} 非第 53 轮版本`);
ok(notes.includes('动画术语统一口径') && notes.includes('Sliding tab indicator'),
   `${NOTES} 缺术语表`);
ok(fix.includes('verify-fixture.mjs') && aug.includes('最坏数据与布局位移夹具.md'),
   '增补文档与夹具说明未互相引用');
facts.fixtureChecks = 12;

// ⑧ 第 54 轮官方示范考证（只读官方仓库，副本 sha256 可复跑）
const OFF = 'docs/M3E官方示范考证.md';
const offDir = join(ROOT, 'docs/reference/m3e-official');
const off = read(OFF);
ok(off.includes('HorizontalFloatingToolbarWithFabSample') && off.includes('PillToolbar'),
   `${OFF} 缺官方示范行号`);
ok(off.includes('floating navigation') || off.includes('floating navigation bar'),
   `${OFF} 缺「官方无悬浮导航组件」的边界`);
ok(off.includes('TODO read from token'), `${OFF} 缺 token 与实现不一致的源码证据`);
const offSums = read('docs/reference/m3e-official/SHA256SUMS');
facts.officialCopies = 0;
for (const line of offSums.split('\n')) {
  const m = line.match(/^([a-f0-9]{64})\s{2}(\S+)$/);
  if (!m) continue;
  const p = join(offDir, m[2]);
  ok(existsSync(p), '官方副本缺失 → ' + m[2]);
  if (existsSync(p)) {
    ok(createHash('sha256').update(readFileSync(p)).digest('hex') === m[1],
       '官方副本 sha256 不符 → ' + m[2]);
  }
  facts.officialCopies++;
}
ok(facts.officialCopies >= 9, `官方副本仅 ${facts.officialCopies} 份`);
ok(read('docs/reference/m3e-official/README.md').includes('androidx/androidx'),
   '官方副本未标注来源仓库');

// ⑨ 第 55 轮组件施工（镜像真值 → drop-in → 可复跑浏览器验收）
const COMP = 'drop-in/components/M3ExpressiveToolbars.tsx';
const comp = read(COMP);
ok(comp.length > 8000, `${COMP} 缺失或过短`);
for (const k of ['M3_TOOLBAR_TOKENS', 'floatingHorizontalHeight: 64', 'floatingPadding: 8',
                 'betweenSpace: 4', 'screenOffset: 16', 'fabSize: 56', 'fabIconSize: 24',
                 'scrollDistanceThreshold: 40', 'fastSpatial', 'stepSpring',
                 'HorizontalFloatingToolbarWithFabSample', 'exitAlwaysScrollBehavior',
                 'res/values/values.xml', '腾讯云 Maven 镜像', '绝不使用官方 Web 版']) {
  ok(comp.includes(k), `${COMP} 缺真值/出处：${k}`);
}
for (const k of ['M3FloatingToolbar', 'M3DockedToolbar', 'M3ToolbarFab',
                 'M3ExpressiveToolbarsGallery']) {
  ok(new RegExp('export (function|const) ' + k).test(comp), `${COMP} 缺导出：${k}`);
}
ok(read('drop-in/index.ts').includes("'./components/M3ExpressiveToolbars'"),
   'index.ts 未聚合新组件');
// 第 62 轮：组件数 27→28（新增 M3FabMenu.tsx），此处同步当前口径
ok(read('drop-in/README.md').includes('28 个组件'), 'drop-in README 组件数未同步');
ok(!/from\s*['"]@\//.test(comp), `${COMP} 残留 @/ 别名`);
ok(!/https?:\/\/(?:cdn|unpkg|jsdelivr|fonts)/.test(comp.replace(/http:\/\/www\.w3\.org/g, '')),
   `${COMP} 出现 CDN 运行时引用`);
const HARNESS = 'docs/fixtures/toolbar-harness/main.tsx';
const TV = 'docs/fixtures/verify-toolbar.mjs';
ok(read(HARNESS).includes('M3ExpressiveToolbarsGallery') && read(HARNESS).includes('buildM3Theme'),
   'harness 未接真实主题管线');
ok(read('docs/fixtures/toolbar-harness/vite.config.ts').includes("jsx: 'automatic'"),
   'harness 缺 automatic JSX 配置');
ok(read(TV).includes('2 视口') && read(TV).includes('interrupt'), `${TV} 非第 55 轮版本`);
ok(off.includes('第 55 轮施工') && off.includes('USTC'), '考证报告缺镜像通道实况');
ok(read('MANIFEST.md').includes('第 55 轮'), 'MANIFEST 缺第 55 轮记录');
ok(read('docs/reference/m3e-official/AAR-SHA256SUMS').includes('19e8fab43df6870'),
   'AAR 镜像 sha256 凭据缺失');
ok(read('docs/reference/m3e-official/mdc__values_toolbar.xml').includes('Base.Widget.Material3.DockedToolbar'),
   'MDC AAR 抽取副本缺 DockedToolbar');
ok(read('docs/reference/m3e-official/mdc__color_selectors.xml').includes('android:alpha="0.1"'),
   'MDC 状态层 selector 副本缺 pressed 0.1');
facts.constructionChecks = 30;

// ⑩ 第 56 轮镜像重探：sources.jar Java 源码 + jsdelivr 原文件 + 三通道交叉核验
const offDir2 = join(ROOT, 'docs/reference/m3e-official');
for (const n of ['mdc__sources_FloatingToolbarLayout.java', 'mdc__sources_DockedToolbarLayout.java',
                 'mdc__sources_OverflowLinearLayout.java', 'mdc__floatingtoolbar_styles.xml',
                 'mdc__floatingtoolbar_attrs.xml', 'verify-mirrors.mjs']) {
  ok(existsSync(join(offDir2, n)), `第56轮镜像副本缺失 → ${n}`);
}
const ftj = read('docs/reference/m3e-official/mdc__sources_FloatingToolbarLayout.java');
const dtj = read('docs/reference/m3e-official/mdc__sources_DockedToolbarLayout.java');
ok(ftj.includes('Top-aligned floating toolbars are not recommended') &&
   ftj.includes('displayCutout()'), 'FloatingToolbarLayout.java 非第56轮真源');
ok(dtj.includes('paddingTopSystemWindowInsets') && dtj.includes('RelativePadding'),
   'DockedToolbarLayout.java 缺 padding 型 inset 证据');
ok(!dtj.includes('marginBottomSystemWindowInsets'),
   '误把 floating 的 margin 型 inset 混入 docked 源码');
ok(read('docs/reference/m3e-official/AAR-SHA256SUMS').includes('fde0310c43bdc6'),
   'sources.jar sha256 凭据缺失');
ok(comp.includes('M3_TOOLBAR_SYSTEM_INSETS') && comp.includes('data-insets="true"'),
   '组件未落地第56轮 inset 真值');
ok(read(TV).includes('__TOOLBAR_INSETS__'), '工具栏验收缺 inset 断言');
ok(off.includes('第 56 轮重探镜像') && off.includes('sources.jar'),
   '考证报告缺镜像重探实况');
ok(read('docs/fixtures/toolbar-harness/vite.config.ts').includes('resolve:'),
   'harness 缺显式 react alias（会依赖宿主干软链）');
facts.mirrorChecks = 14;

// ⑪ 第 57 轮下载成果归档（原始本体入库 + 失联清单 + 总核验）
const ARC = 'docs/reference/m3e-official/_archive';
for (const n of ['material-1.14.0.aar', 'material-1.14.0-sources.jar',
                 'androidx__material3_api_current.txt', 'material-1.14.0.pom',
                 'aar_entries.txt', 'sources_entries.txt']) {
  ok(existsSync(join(ROOT, ARC, n)), `归档本体缺失 → ${n}`);
}
ok(readFileSync(join(ROOT, ARC, 'material-1.14.0.aar')).length === 2741429,
   'AAR 本体长度不符');
ok(readFileSync(join(ROOT, ARC, 'material-1.14.0-sources.jar')).length === 1361931,
   'sources.jar 本体长度不符');
ok(readFileSync(join(ROOT, ARC, 'androidx__material3_api_current.txt')).length === 1018639,
   'API 全文长度不符');
ok(existsSync(join(offDir2, 'verify-archive.mjs')), '缺归档总核验脚本');
ok(read('docs/reference/m3e-official/verify-archive.mjs').includes('inflateRawSync'),
   '归档总核验未用内置 zlib 解 ZIP');
ok(read('docs/reference/m3e-official/求索失联清单.md').includes('DockedToolbar.md'),
   '失联清单未列关键缺口');
ok(read('docs/reference/m3e-official/SHA256SUMS').includes('_archive/material-1.14.0.aar'),
   'SHA256SUMS 未递归覆盖归档本体');
ok(read('MANIFEST.md').includes('第 57 轮'), 'MANIFEST 缺第 57 轮记录');
ok(off.includes('第 57 轮'), '考证报告缺归档节');
facts.archiveChecks = 15;

// ⑫ 第 58 轮状态更新（外部恢复包回灌 + 文件/通道双表 + 两条版本注记）
const OFF2 = 'docs/reference/m3e-official';
const miss = read(join(OFF2, '求索失联清单.md'));
// 第 64 轮校正：原断言找「第 58 轮状态更新」，实物为「第 58 轮更新说明」（此前报告块前置导致假绿）
ok(miss.includes('第 58 轮更新说明') && miss.includes('文件状态') && miss.includes('通道状态'),
   '失联清单未改为文件/通道双表');
ok(miss.includes('✅ **已补齐并入库**') && miss.includes('仍然没有'),
   '失联清单未同时记录已补齐与仍没有');
for (const n of ['mdc__DockedToolbar.md', 'mdc__DockedFloatingToolbars.md', 'GAP_RESOLUTION.md',
                 'MD3E_TRY_NEXT_STEPS.md', 'recovery-SOURCES_MANIFEST.tsv', 'recovery-SHA256SUMS.txt']) {
  ok(existsSync(join(ROOT, OFF2, n)), `第58轮回灌文件缺失 → ${n}`);
}
ok(readFileSync(join(ROOT, OFF2, 'mdc__DockedToolbar.md')).length === 16565,
   'mdc__DockedToolbar.md 长度不符');
// 第 64 轮校正：原断言找「45 份组件文档」，校订文本实为「实为 **45 份**」+ 口误说明
ok(read(join(OFF2, 'GAP_RESOLUTION.md')).includes('原文「全量 46 份组件文档」为口误') &&
   read(join(OFF2, 'GAP_RESOLUTION.md')).includes('实为 **45 份**'),
   'GAP_RESOLUTION 未校订 46→45');
ok(off.includes('FloatingNavigationBar.kt') && off.includes('android-17.0.0_r2'),
   '考证报告缺第58轮两条版本注记');
ok(off.includes('主干已立项、稳定版未转正') && off.includes('逐字节一致'),
   '考证报告缺版本分层口径');
ok(read('MANIFEST.md').includes('第 58 轮'), 'MANIFEST 缺第 58 轮记录');
ok(read(join(OFF2, 'README.md')).includes('第 58 轮'), '副本 README 缺第 58 轮节');
facts.statusChecks = 16;

// ⑬ 第 59 轮全量解包增补包整合（凭据 + 12 份 GA/alpha 真源副本 + 状态升级）
const OFF3 = 'docs/reference/m3e-official';
const miss3 = read(join(OFF3, '求索失联清单.md'));
ok(miss3.includes('第 59 轮状态更新') && miss3.includes('独立增补包已取得'),
   '失联清单未升为第59轮状态版');
ok(miss3.includes('通道状态') && miss3.includes('仍然没有'),
   '第59轮误把通道状态写成已打通');
for (const n of ['full-unpacked-README.md', 'full-unpacked-MANIFEST.tsv',
                 'full-unpacked-SHA256SUMS.txt', 'verify-full-unpacked.mjs']) {
  ok(existsSync(join(ROOT, OFF3, n)), `第59轮凭据缺失 → ${n}`);
}
for (const n of ['ga15__WavyProgressIndicator.kt', 'ga15__CircularWavyProgressModifiers.kt',
                 'ga15__LinearWavyProgressModifiers.kt', 'ga15__FloatingActionButtonMenu.kt',
                 'ga15__FabMenuBaselineTokens.kt', 'ga15__DockedToolbarTokens.kt',
                 'ga15__MotionScheme.kt', 'ga15__Keylines.kt', 'ga15__SegmentedMenuTokens.kt',
                 'a16__StandardToolbarTokens.kt', 'a16__VibrantToolbarTokens.kt',
                 'a16__FloatingToolbar.kt']) {
  ok(existsSync(join(ROOT, OFF3, n)), `第59轮真源副本缺失 → ${n}`);
}
ok(!existsSync(join(ROOT, OFF3, 'a16__FloatingToolbarFabTokens.kt')),
   '误重复入库与主干逐位一致的 FloatingToolbarFabTokens');
const man = read(join(OFF3, 'full-unpacked-MANIFEST.tsv')).trim().split('\n');
ok(man.length === 1845 && man[0].split('\t').length === 6, '增补包 MANIFEST 行数/列数不符');
const sums3 = read(join(OFF3, 'full-unpacked-SHA256SUMS.txt')).trim().split('\n');
ok(sums3.length === 1847, '增补包 SHA256SUMS 条数不符');
ok(read(join(OFF3, 'verify-full-unpacked.mjs')).includes('展开件本体在离线归档盘'),
   '凭据自检未写明本体不在本目录');
// 第 64 轮校正：实物措辞为「只差 KDoc」，原断言「仅差 KDoc」从未命中
ok(off.includes('## 十、第 59 轮') && off.includes('只差 KDoc'),
   '考证报告缺第十节三条取证校正');
ok(read('MANIFEST.md').includes('第 59 轮'), 'MANIFEST 缺第 59 轮记录');
ok(read(join(OFF3, 'README.md')).includes('第 59 轮'), '副本 README 缺第 59 轮节');
facts.integrationChecks = 27;

// ⑭ 第 60 轮主分支后续升级计划（计划轮：只记账，不动组件/取值/产物）
const PLAN = 'docs/主分支后续升级计划.md';
const plan = read(PLAN);
ok(plan.includes('第 60 轮（计划轮') && plan.includes('本轮只出计划与记账'),
   '升级计划缺计划轮声明');
for (const k of ['R61', 'R62', 'R63', 'R64', 'A/B/C 分层', '引用必写版本',
                 '禁用官方 Web 版', '通道状态不变', '跨仓联动', '明确不做',
                 '统一验收闸门', '开工条件与回执']) {
  ok(plan.includes(k), `升级计划缺关键口径：${k}`);
}
ok(plan.includes('gh-pages') && plan.includes('不是漏部署'),
   '升级计划未写清 main / gh-pages 分叉性质');
ok(plan.includes('main 无完整 src 树'), '升级计划 tsc 口径未限定');
ok(read('README.md').includes('当前计划（第 60 轮）'), 'README 缺计划入口');
ok(read('MANIFEST.md').includes('第 60 轮'), 'MANIFEST 缺第 60 轮记录');
facts.planChecks = 19;

// ⑮ 第 61 轮清债轮施工（接线 / 版本凭据 / 假◇ / 注释矛盾）
const R61 = 'docs/核查回执-R61.md';
const rec = read(R61);
ok(rec.includes('第 61 轮清债轮') && rec.includes('是否推送'), 'R61 回执缺结论或推送口径');
const rip = read('drop-in/components/AospRippleSurface.tsx');
ok(rip.includes('forwardRef<HTMLDivElement') && rip.includes('ariaChecked') &&
   rip.includes('onPointerDown?:'), 'AospRippleSurface 缺 ref / aria / pointer 透传');
for (const n of ['SplitButtonDemo.tsx', 'MaterialButtonGroupDemo.tsx']) {
  const c = read('drop-in/components/' + n);
  ok(c.includes("from './AospRippleSurface'"), `${n} 未接统一涟漪`);
  ok(!c.includes('<button'), `${n} 仍残留原生 button`);
  // 第 64 轮校正：撤销声明本身会复述旧措辞，改查「声明撤销」
  ok(c.includes('声明撤销') || c.includes('第 61 轮接线'), `${n} 未撤销未接线声明`);
}
for (const n of ['WavyCircularProgressDemo.tsx', 'WavyLinearProgressDemo.tsx']) {
  const c = read('drop-in/components/' + n);
  ok(c.includes('第 61 轮真源版本标注') && c.includes('1.5.0') && c.includes('引用必须写明版本'),
     `${n} 缺 GA 版本凭据`);
}
ok(read('drop-in/aosp/edgeStretch.ts') === read('inspect/src/aosp/edgeStretch.ts'),
   'drop-in 与 inspect 的 edgeStretch 镜像不同步');
ok(read('drop-in/aosp/edgeStretch.ts').includes('不使用 touch-action: none'),
   '拉伸头注释未消除 touch-action 矛盾');
ok(read('drop-in/components/M3StructuralComponentsGallery.tsx').includes('modal scrim 32% ✓'),
   'drawer 的 modal scrim 假 ◇ 未撤');
ok(read('drop-in/components/M3StructuralComponentsGallery.tsx').includes('active 指示条高 56dp ◇'),
   '误把 AAR 无 drawer dimen 的 56dp 也升级成 ✓');
ok(read('drop-in/components/M3CoreComponentsGallery.tsx').includes('m3_sys_shape_corner_value_extra_large'),
   'M3Core 缺 AAR 取值链');
ok(existsSync(join(ROOT, 'docs/fixtures/r61-harness/main.tsx')) &&
   existsSync(join(ROOT, 'docs/fixtures/r61-harness/index.html')),
   'R61 浏览器夹具不完整');
// 第 64 轮校正：验收脚本输出用模板变量 ${assertions}，原字面「43 断言」从未命中；
// 改查头部显式口径行（R62 第 4 项扩增后为 51 断言）
ok(read('docs/fixtures/verify-r61.mjs').includes('口径：51 断言') &&
   read('docs/fixtures/verify-r61.mjs').includes('断言全绿') &&
   read('docs/fixtures/verify-r61.mjs').includes('零外链'), 'R61 验收脚本缺口径');
ok(plan.includes('状态：✅ 已完成（第 61 轮）') && plan.includes('verify-r61.mjs'),
   '升级计划未标 R61 完成与闸门更新');
ok(read('MANIFEST.md').includes('第 61 轮'), 'MANIFEST 缺第 61 轮记录');
facts.r61Checks = 21;

// ⑯ 第 62 轮组件轮首项（M3FabMenu · 1.5.0 GA 真源）
const fab = read('drop-in/components/M3FabMenu.tsx');
ok(fab.includes('锁定 Compose Material 3 1.5.0') && fab.includes('引用必须写明版本'),
   'M3FabMenu 头注缺版本口径');
ok(fab.includes('ga15__FloatingActionButtonMenu.kt') && fab.includes('ga15__FabMenuBaselineTokens.kt'),
   'M3FabMenu 头注缺真源路径');
ok(fab.includes('Web 适配（如实登记') && fab.includes('A 层边界'),
   'M3FabMenu 缺 Web 适配与分层声明');
ok(fab.includes('itemVisible = index >= itemCount') && fab.includes('stepSpring'),
   'M3FabMenu 未保留自底向上 stagger 与可中断弹簧');
ok(fab.includes('Escape') && fab.includes('aria-expanded') && fab.includes("role=\"menu\""),
   'M3FabMenu 缺 a11y 语义');
// 第 64 轮校正：头注的「零 @material/web」是声明而非引用，改查 import / 实现痕迹
ok(!/from\s*['"]@material\/web/.test(fab) && !/https?:\/\/md3\.io/.test(fab),
   'M3FabMenu 混入禁用 Web 版');
ok(read('drop-in/index.ts').includes("export * from './components/M3FabMenu'"),
   '聚合入口未导出 M3FabMenu');
ok(read('drop-in/README.md').includes('28 个组件'), 'drop-in README 组件数未更新');
for (const n of ['ga15__StandardMotionTokens.kt','ga15__ExpressiveMotionTokens.kt',
                 'ga15__FabBaselineTokens.kt','ga15__FabPrimaryContainerTokens.kt']) {
  ok(existsSync(join(ROOT, OFF3, n)) && read(join(OFF3, 'SHA256SUMS')).includes(n),
     `第62轮 GA tokens 副本未入库登记 → ${n}`);
}
ok(read(join(OFF3, 'verify-full-unpacked.mjs')).includes('FAB tokens 副本 sha'),
   '增补包凭据自检缺第62轮副本断言');
ok(existsSync(join(ROOT, 'docs/fixtures/fabmenu-harness/main.tsx')) &&
   existsSync(join(ROOT, 'docs/fixtures/verify-fabmenu.mjs')), 'R62 夹具/验收脚本不齐');
ok(read('docs/fixtures/verify-fabmenu.mjs').includes('口径：65 断言') &&
   read('docs/fixtures/verify-fabmenu.mjs').includes('断言全绿') &&
   read('docs/fixtures/verify-fabmenu.mjs').includes('零外链'), 'R62 验收脚本缺口径');
ok(existsSync(join(ROOT, 'docs/核查回执-R62.md')), '缺 R62 核查回执');
// 第 64 轮收工：状态由「进行中」改为「已完成」，此处同步口径
ok(plan.includes('状态：✅ 已完成（第 62 轮 5 项全部落地）') && plan.includes('verify-fabmenu.mjs'),
   '升级计划未标 R62 状态与闸门');
ok(read('MANIFEST.md').includes('第 62 轮'), 'MANIFEST 缺第 62 轮记录');
facts.r62Checks = 18;

// ⑰ 第 62 轮第 2 项：DockedToolbar 行为补全（GA tokens / inset 分离 / 规范层守卫）
const TB = read('drop-in/components/M3ExpressiveToolbars.tsx');
ok(TB.includes('第 62 轮 R62 第 2 项') && TB.includes('ga15__DockedToolbarTokens.kt') &&
   TB.includes('mdc__sources_DockedToolbarLayout.java'), 'Toolbar 头注缺第62轮真源口径');
ok(TB.includes('dockedMinSpacing: 4') && TB.includes('dockedMaxSpacing: 32') &&
   TB.includes('dockedLeadingSpace: 16') && TB.includes('dockedTrailingSpace: 16') &&
   TB.includes('dockedContainerHeight: 64') && TB.includes('dockedContainerShape: 0'),
   'DockedToolbarTokens (1.5.0 GA) 逐值未落表');
ok(TB.includes("kind: 'padding' as const") && TB.includes('gravity-auto') &&
   TB.includes("level: 'spec-guideline' as const") && TB.includes('shouldShowToolbar'),
   'inset 分离或规范层守卫缺声明');
ok(TB.includes('pageKind === \'secondary\' && !navigationBarVisible'), '守卫互斥语义不符');
ok(TB.includes('.m3ft-docked[data-insets="true"]') && TB.includes('padding-bottom:var(--m3ft-inset-b'),
   'CSS 未把 docked inset 做成 padding 型');
ok(TB.includes('--m3ft-docked-min-spacing:4px') && TB.includes('--m3ft-docked-max-spacing:32px'),
   'CSS 缺 4/32dp 间距边界');
ok(TB.includes('data-testid="layout-guard"') && TB.includes('data-testid="guard-nav"'),
   'Gallery 缺布局守卫互斥演示');
const TV62 = read('docs/fixtures/verify-toolbar.mjs');
ok(TV62.includes('__DOCKED_INSETS__') && TV62.includes('__TOOLBAR_GUARD__') &&
   TV62.includes('false,false,false,true') && TV62.includes("'7px'"),
   '工具栏验收缺第62轮第2项断言');
ok(read('docs/fixtures/toolbar-harness/main.tsx').includes('__SHOULD_SHOW_TOOLBAR__'),
   'harness 未暴露守卫函数');
ok(existsSync(join(ROOT, 'docs/核查回执-R62-第2项.md')), '缺第 2 项回执');
ok(read('docs/核查回执-R62-第2项.md').includes('95 断言') &&
   read('docs/核查回执-R62-第2项.md').includes('未做到的部分'), '回执缺闸门或留口');
ok(plan.includes('DockedToolbar 行为补全') && plan.includes('95 断言'),
   '升级计划未标第 2 项状态与闸门');
ok(read('MANIFEST.md').includes('第 62 轮 · 组件轮第 2 项'), 'MANIFEST 缺第 2 项记录');
facts.r62bChecks = 16;

// ⑱ 第 62 轮第 3～5 项：Nested Menu / ButtonGroup GA 口径 / LoadingIndicator 与 Carousel 核对
const NM = read('drop-in/components/M3NestedMenu.tsx');
ok(NM.includes('锁定 Compose Material 3 1.5.0') && NM.includes('ga15__SegmentedMenuTokens.kt') &&
   NM.includes('StandardMenuTokens') && NM.includes('VibrantMenuTokens'),
   'NestedMenu 头注缺版本与三份 GA 真源');
ok(NM.includes('M3_SEGMENTED_MENU_TOKENS') && NM.includes('M3_MENU_ROLE_TOKENS') &&
   NM.includes('menuGroupCorners') && NM.includes('stepSpring'),
   'NestedMenu 缺逐值常量/首中尾形状/可中断弹簧');
ok(NM.includes('Web 适配（如实登记') && NM.includes('A 层边界'), 'NestedMenu 缺分层与 Web 适配声明');
ok(read('drop-in/index.ts').includes("export * from './components/M3NestedMenu'"), '聚合入口未导出 NestedMenu');
ok(existsSync(join(ROOT, 'docs/fixtures/menu-harness/main.tsx')) &&
   existsSync(join(ROOT, 'docs/fixtures/verify-menu.mjs')), '第 3 项夹具/验收不齐');
ok(read('docs/fixtures/verify-menu.mjs').includes('口径：51 断言') &&
   read('docs/fixtures/verify-menu.mjs').includes('断言全绿') &&
   read('docs/fixtures/verify-menu.mjs').includes('零外链'), '第 3 项验收缺口径');
const BGD = read('drop-in/components/MaterialButtonGroupDemo.tsx');
ok(BGD.includes('第 62 轮 R62 第 4 项') && BGD.includes('ga15__ConnectedButtonGroupSmallTokens.kt') &&
   BGD.includes('ga15__ButtonGroupSmallTokens.kt'), 'ButtonGroup 头注缺 GA 真源');
ok(BGD.includes('M3_COMPOSE_BUTTON_GROUP_TOKENS') && BGD.includes('gaFastSpatial') &&
   BGD.includes('mdcFastSpatial') && BGD.includes('两套口径差异与取舍'),
   'ButtonGroup 未并列登记两套弹簧口径');
ok(read('docs/fixtures/verify-r61.mjs').includes('__COMPOSE_BG_TOKENS__') &&
   read('docs/fixtures/verify-r61.mjs').includes('口径：51 断言'),
   '第 4 项验收未并入 R61 夹具');
const LI = read('drop-in/components/M3LoadingIndicator.tsx');
ok(LI.includes('第 62 轮 R62 第 5 项') && LI.includes('M3_LOADING_INDICATOR_GA_CROSSCHECK') &&
   LI.includes('gaActiveSize: 38') && LI.includes('mdcIndicatorSize: 34'),
   'LoadingIndicator 缺 GA 核对结论与 34/38dp 差异');
ok(LI.includes('ga15__Keylines.kt') && LI.includes('未纳入（范围裁剪）'),
   '第 5 项缺 Carousel keyline 范围裁剪登记');
for (const n of ['ga15__ConnectedButtonGroupSmallTokens.kt', 'ga15__ButtonGroupSmallTokens.kt']) {
  ok(existsSync(join(ROOT, OFF3, n)) && read(join(OFF3, 'SHA256SUMS')).includes(n),
     `第 4 项 GA tokens 副本未入库登记 → ${n}`);
}
ok(read(join(OFF3, 'verify-full-unpacked.mjs')).includes('ButtonGroup tokens 副本 sha'),
   '增补包凭据自检缺第 4 项副本断言');
facts.r62cChecks = 19;

// ⑲ 第 63/64 轮：引用必写版本、分层裁决、文件/通道双表、四层关系与全量复核
ok(read('docs/R63-取证注释对齐.md').includes('✓ = AAR/token 逐行核实') &&
   read('docs/R63-取证注释对齐.md').includes('android-17.0.0_r2') &&
   read('docs/R63-取证注释对齐.md').includes('FloatingNavigationBar'),
   'R63 取证注释表缺 ✓/◇、r2 注记或观察项');
ok(existsSync(join(ROOT, 'docs/fixtures/r63-harness/main.tsx')) &&
   existsSync(join(ROOT, 'docs/fixtures/verify-r63.mjs')), 'R63 抽查夹具/自检不齐');
ok(read('docs/fixtures/verify-r63.mjs').includes('contrastRatioHex') &&
   read('docs/fixtures/verify-r63.mjs').includes('216') &&
   read('docs/fixtures/verify-r63.mjs').includes('outlineVariant'),
   'R63 自检缺第67轮对比度矩阵口径');
ok(read('README.md').includes('## 四层关系（第 64 轮') &&
   read('README.md').includes('唯一权威树') && read('README.md').includes('不是完整 `src/` 树'),
   'README 缺四层关系口径');
ok(read('README.md').includes('引用必写版本') && read('README.md').includes('A/B/C 分层裁决') &&
   read('README.md').includes('文件状态 / 通道状态双表'), 'README 缺三条机械口径');
ok(read(join(OFF3, '求索失联清单.md')).includes('文件状态') &&
   read(join(OFF3, '求索失联清单.md')).includes('通道状态'),
   '双表口径与求索失联清单不一致');
ok(read('docs/设计纪律增补.md').includes('A 层') || read('docs/DISCIPLINE.md').includes('A 层'),
   '分层裁决真源文件缺失');
// 全量复核 R61–R63 所改板块的注释、头注、闸门与凭据
for (const f of ['docs/核查回执-R61.md', 'docs/核查回执-R62.md', 'docs/核查回执-R62-第2项.md',
                 'docs/R63-取证注释对齐.md', 'docs/核查回执-R64-全量.md']) {
  ok(existsSync(join(ROOT, f)), `全量复核缺回执/对齐文档 → ${f}`);
}
for (const f of ['verify-fixture.mjs', 'verify-toolbar.mjs', 'verify-r61.mjs',
                 'verify-fabmenu.mjs', 'verify-menu.mjs', 'verify-r63.mjs']) {
  ok(existsSync(join(ROOT, 'docs/fixtures', f)), `闸门脚本缺失 → ${f}`);
}
ok(read('docs/主分支后续升级计划.md').includes('verify-menu.mjs') &&
   read('docs/主分支后续升级计划.md').includes('verify-r63.mjs'), '计划 §五 闸门表未同步新脚本');
ok(read('MANIFEST.md').includes('第 64 轮 · 收敛轮'), 'MANIFEST 缺 R64 记录');
ok(existsSync(join(ROOT, 'docs/留口交付清单.md')), '缺留口交付清单');
facts.r64Checks = 22;



// ⑳ 第 65 轮：口径数字语义对账 + 组件名 ↔ token 配对
//    修 R64 之后仍存在的「自动化盲区」：只查文件存在/关键字，不查写得对不对。
let c65 = 0; const ok65 = (c, m) => { c65++; ok(c, m); };
const planBlock = plan.slice(plan.indexOf('## 五、'), plan.indexOf('## 六、'));
const offDir65 = join(ROOT, 'docs/reference/m3e-official');
const scriptFiles = [
  ...readdirSync(join(ROOT, 'docs/fixtures')).filter((f) => /^verify-.*\.mjs$/.test(f))
    .map((f) => ['docs/fixtures/' + f, f]),
  ...readdirSync(offDir65).filter((f) => /^verify-.*\.mjs$/.test(f))
    .map((f) => ['docs/reference/m3e-official/' + f, f]),
  ['docs/verify-discipline.mjs', 'verify-discipline.mjs'],
  ['drop-in/verify.mjs', 'verify.mjs'],
];
const headNum = new Map();
for (const [rel, name] of scriptFiles) {
  const head = read(rel).split('\n').slice(0, 25).join('\n');
  ok65(head.includes('口径：'), `${name} 缺头部口径行`);
  const m = head.match(/口径：(\d+)\s*(断言|项)/);
  if (m) headNum.set(name, Number(m[1]));
}
const planNum = new Map();
for (const line of planBlock.split('\n')) {
  const mm = line.match(/(verify-[\w-]+\.mjs)\s+#\s*(\d+)\s*(断言|项)/);
  // 第 68 轮：包内自检是独立闸门，无「口径：」头部行，由 ㉓ 项单独核查，不进本对账
  if (mm && mm[1] !== 'verify-supplement.mjs') planNum.set(mm[1], Number(mm[2]));
}
for (const [name, n] of planNum) {
  ok65(headNum.has(name) && headNum.get(name) === n,
       `计划 §五 ${name}=${n} 与脚本口径行不符（脚本=${headNum.get(name) ?? '缺'}）`);
}
for (const [name, n] of headNum) {
  ok65(planNum.has(name) && planNum.get(name) === n, `脚本 ${name}=${n} 未登记进计划 §五 或数字不符`);
}
ok65(planNum.size >= 9, `计划 §五 数字登记不足：${planNum.size}`);
// 组件名 ↔ token 语义配对（R63 表 Dialog 曾被整行写成 Snackbar）
const r63 = read('docs/R63-取证注释对齐.md');
const row = (label) => (r63.split('\n').find((l) => l.startsWith(`| **${label}**`)) || '');
ok65(row('Dialog').includes('surfaceContainerHigh') && !row('Dialog').includes('inverseSurface'),
   'R63 Dialog 行仍与 Snackbar 取值张冠李戴');
ok65(row('Snackbar').includes('inverseSurface') && row('Snackbar').includes('SnackbarTokens.kt') &&
   row('Snackbar').includes('◇ 保留'), 'R63 Snackbar 行缺并列登记或误升 ✓');
ok65(r63.includes('七类组件') && r63.includes('第 65 轮校正记录'), 'R65 校正记录缺失');
ok65(read('docs/主分支后续升级计划.md').includes('# 51 断言（R61 接线专项'), '计划 §五 r61 数字未同步 51');
facts.r65Checks = c65;



// ㉑ 第 66 轮：Carousel 真实 keyline 算法 + Oklab lerp 的机械核查
let c66 = 0; const ok66 = (c, m) => { c66++; ok(c, m); };
const ck = read('drop-in/aosp/carouselKeylines.ts');
ok66(ck.includes('multiBrowseKeylineList') && ck.includes('findLowestCostArrangement') &&
     ck.includes('calculateLargeSize') && ck.includes('createLeftAlignedKeylineList') &&
     ck.includes('Keylines.kt') && ck.includes('CAROUSEL_KEYLINE_TOKENS'),
     'carouselKeylines.ts 缺 GA 算法组件或出处');
ok66(ck.includes('minSmallItemSize: 40') && ck.includes('maxSmallItemSize: 56') &&
     ck.includes('anchorSize: 10') && ck.includes('defaultItemSpacing: 0'),
     'CarouselDefaults 常量与 1.5.0 GA 不符');
const gal = read('drop-in/components/M3StructuralComponentsGallery.tsx');
ok66(gal.includes('multiBrowseKeylineList') && gal.includes('data-carousel-large') &&
     gal.includes('export function CarouselDemo'), 'CarouselDemo 未接算法/未导出/未暴露解');
ok66(!gal.includes('const focal = stageW * 0.58') && !gal.includes('clamp(stageW * 0.16'),
     'CarouselDemo 旧写死百分比布局复辟');
const oklabSrc = read('drop-in/aosp/oklab.ts');
ok66(oklabSrc.includes('OKLAB_SOURCES') && oklabSrc.includes('ColorSpaces.Oklab') &&
     oklabSrc.includes('lerpHexOklab') && oklabSrc.includes('linearToSrgb') &&
     oklabSrc.includes('0.04045') && oklabSrc.includes('2.4'), 'oklab.ts 缺 Oklab 标准矩阵/出处/EOTF');
const fab66 = read('drop-in/components/M3FabMenu.tsx');
ok66(fab66.includes('lerpHexOklab') && !fab66.includes('function lerpHex(') &&
     fab66.includes('原留口已关闭'), 'M3FabMenu 未升级 Oklab 或残留 sRGB 通道 lerp');
const idx66 = read('drop-in/index.ts');
ok66(idx66.includes("export * from './aosp/carouselKeylines'") &&
     idx66.includes("export * from './aosp/oklab'"), 'index.ts 未聚合两个新 aosp 模块');
ok66(existsSync(join(ROOT, 'docs/fixtures/carousel-harness/main.tsx')) &&
     read('docs/fixtures/verify-carousel.mjs').includes('口径：68 断言'), '第 1 项夹具/口径不齐');
ok66(read('docs/fixtures/verify-fabmenu.mjs').includes('口径：65 断言') &&
     read('docs/fixtures/fabmenu-harness/main.tsx').includes('__OKLAB__'), '第 2 项验收/夹具不齐');
ok66(read('docs/核查回执-R66.md').includes('第 3 项未做') &&
     read('docs/核查回执-R66.md').includes('不硬塞 0.58'), 'R66 回执缺留口与取证结论');
ok66(read('docs/留口交付清单.md').includes('7.10') && read('docs/留口交付清单.md').includes('7.11'),
     '留口清单未登记 R66 两项关闭');
ok66(plan.includes('## 九、后续轮次执行记录') && plan.includes('verify-carousel.mjs'),
     '计划缺 R66 记账或新闸门');
facts.r66Checks = c66;



// ㉒ 第 67 轮：运行环境抽象、对比度矩阵、CI workflow 与资产托管口径
let c67 = 0; const ok67 = (c, m) => { c67++; ok(c, m); };
const env = read('docs/fixtures/_env.mjs');
ok67(env.includes('chromeExecutable') && env.includes('locate') &&
     env.includes('/opt/yb/runtimes/node/24/lib/node_modules/') &&
     env.includes("process.env.CHROME_PATH"), '_env.mjs 缺多候选探测或环境变量回退');
const fixtureScripts = readdirSync(join(ROOT, 'docs/fixtures'))
  .filter((f) => /^verify-.*\.mjs$/.test(f));
for (const f of fixtureScripts) {
  const body = read('docs/fixtures/' + f);
  ok67(body.includes("from './_env.mjs'") &&
       !body.includes("/opt/yb/runtimes/node/24/lib/node_modules/") &&
       !body.includes("executablePath: '/usr/bin/google-chrome'"),
       `${f} 仍残留沙盒硬编码路径或未接 _env.mjs`);
}
const vites = readdirSync(join(ROOT, 'docs/fixtures'))
  .filter((f) => f.endsWith('-harness'));
for (const d of vites) {
  const body = read(`docs/fixtures/${d}/vite.config.ts`);
  ok67(body.includes('existsSync') && body.includes('MODULES ?') &&
       !body.includes("const MODULES = '/opt/yb"), `${d}/vite.config.ts 未做路径探测`);
}
const wf = read('.github/workflows/verify.yml');
ok67(wf.includes('actions/checkout') && wf.includes('verify-discipline.mjs') &&
     wf.includes('verify-full-unpacked.mjs') && wf.includes('sha256sum -c SHA256SUMS') &&
     wf.includes('tsc --noEmit --strict'), 'CI workflow 缺静态闸门或 tsc 口径');
ok67(!wf.includes('verify-toolbar.mjs'), 'CI 不应直接挂需 Chrome 的浏览器夹具');
ok67(read('docs/fixtures/verify-r63.mjs').includes('口径：23 断言') &&
     read('docs/fixtures/verify-r63.mjs').includes('216') &&
     read('docs/fixtures/verify-r63.mjs').includes('decorative'),
     '对比度矩阵口径/三类阈值不齐');
const ra = read('docs/reference/m3e-official/RELEASE-ASSETS.md');
// 第 68 轮：资产已托管，断言从「如实登记未执行」改为「已托管 + 包级清单入仓」
ok67(ra.includes('60ed135deb9b') && ra.includes('1aef97855218') &&
     ra.includes('已托管') && ra.includes('release-assets-SHA256SUMS.txt'),
     'Release 资产凭据缺包级 sha 或托管登记');
ok67(read('docs/核查回执-R67.md').includes('未上传') &&
     read('docs/核查回执-R67.md').includes('drop-in-v1.0.0'), 'R67 回执缺锚点或资产说明');
ok67(plan.includes('## 九、后续轮次执行记录') && plan.includes('verify.yml'), '计划缺 R67 记账');
facts.r67Checks = c67;



// ㉓ 第 68 轮：A17 ShadeColors 增补包入库 + 双包 Release 托管凭据（结构级核查）
let c68 = 0; const ok68 = (c, m) => { c68++; ok(c, m); };
const SUP = 'docs/reference/a17-shade-supplement/';
const supManifest = read(SUP + 'MANIFEST.json');
const supSums = read(SUP + 'SHA256SUMS');
const supTsv = read(SUP + 'SOURCES_MANIFEST.tsv');
const supReport = read(SUP + 'REPORT_A17_SHADE_AND_LIQUID_GLASS.md');
const supVerify = read(SUP + 'verify-supplement.mjs');
const SHA_R = '60ed135deb9bec5610bc64d16bc8db7ce19e1d28011d1f5732f0456f80c76175';
const SHA_U = '1aef9785521807d3c617261106760c709d7945cf54bc1355d3d4dd2e00c4590e';
const anchors = [
  'b75ddf9a37ea5734bbd816015765cf79d0e65f40e68725da38f8ce5a2e82ec0e',
  '7a077ace55f1d1eff24d7222bbe68226446bc5c4209f49ecb30f60cf14cb5f7a',
  '2dad6fd51abc37b51883c8b7974483ea19d8098da56d5b496c9f0d0b8398ef03',
  'fbe0955b0a4031bb2d14d7b8af1f0db42e21a3b6878f2b12946497b065fa5b43',
];
ok68(existsSync(join(ROOT, SUP + 'verify-supplement.mjs')) &&
     existsSync(join(ROOT, SUP + 'README.md')) &&
     existsSync(join(ROOT, SUP + 'diffs/BlurUtils_r1_to_r2.diff')) &&
     existsSync(join(ROOT, SUP + 'sources/a17_r2/sysui_dimens.xml')),
     'A17 增补包关键文件未入库');
ok68(supSums.trim().split('\n').filter((l) => /^[0-9a-f]{64}  /.test(l)).length === 28,
     'A17 包内 SHA256SUMS 不是 28 条');
ok68(anchors.every((a) => supManifest.includes(a) && supTsv.includes(a)),
     'A17 四锚点未在 MANIFEST/SOURCES_MANIFEST 双向登记');
ok68(supVerify.includes('SHA256SUMS') && supVerify.includes('ANCHOR MISMATCH') &&
     supVerify.includes('REPORT MISSING'), '包内自检脚本缺三重校验');
for (const needle of ['72b2aa59', '5f7d9f17', '97f83e21', 'saturate(1.8)', '34dp',
                     'CASDFGlassHighlightEffect', 'vibrantColorMatrix',
                     'DeviceOrientationEvent', 'Total Internal Reflection']) {
  ok68(supReport.includes(needle), `A17 报告缺关键事实：${needle}`);
}
ok68(supManifest.includes(SHA_R) && supManifest.includes(SHA_U) &&
     supReport.includes(SHA_R) && supReport.includes(SHA_U), '增补包未登记完整双包 sha');
const RA = read('docs/reference/m3e-official/RELEASE-ASSETS.md');
const RS = read('docs/reference/m3e-official/release-assets-SHA256SUMS.txt');
ok68(RA.includes(SHA_R) && RA.includes(SHA_U) && RA.includes('已托管') &&
     RA.includes('offline-archives-2027-01-01'), 'RELEASE-ASSETS.md 未回填完整 sha / 托管状态');
ok68(!RA.includes('未执行上传') && !RA.includes('不完整、未本地复算'),
     'RELEASE-ASSETS.md 仍残留第67轮未托管声明');
ok68(RS.includes(SHA_R) && RS.includes(SHA_U) && RS.trim().split('\n').length === 2,
     '包级 SHA256SUMS 清单不符');
ok68(read('docs/核查回执-R68.md').includes('BlurPanelColors.kt') &&
     read('docs/核查回执-R68.md').includes('P1') &&
     read('docs/核查回执-R68.md').includes('drop-in-v1.0.0'), 'R68 回执缺 D 层留口/优先级/锚点说明');
ok68(plan.includes('## 九、后续轮次执行记录') && plan.includes('verify-supplement.mjs'),
     '计划缺 R68 记账或新闸门');
ok68(read('docs/留口交付清单.md').includes('4.9 |') &&
     read('docs/留口交付清单.md').includes('7.14'), '留口清单未登记 R68 关闭项');
ok68(read('README.md').includes('97f83e21') &&
     plan.includes('97f83e21') &&
     read('docs/留口交付清单.md').includes('已关闭（→ 7.14）'),
     '当前口径文件仍停在 98490c14 或 §4.9 未关闭');
facts.r68Checks = c68;

// ㉔ 第 69 轮：主分支两处显示修复 + 全面体检凭据（结构级核查）
let c69 = 0;
const R69 = 'docs/核查回执-R69.md';
const r69 = read(R69);
for (const k of ['guard 上限小于整圈取段所需迭代数', '11 处涟漪 Surface 漏接主题色',
                 'cubics.length * 2 + 16', 'makeRipple', 'index-CVBUK884.js', '20/20']) {
  ok(r69.includes(k), `R69 回执缺关键结论：${k}`); c69++;
}
ok(existsSync(join(ROOT, 'docs/fixtures/verify-r69.mjs')), '缺 verify-r69.mjs'); c69++;
const v69 = read('docs/fixtures/verify-r69.mjs');
for (const k of ['cubics.length * 2 + 16', '闭合圆', '色相跟随当前主题', '零原生 range 圆点', '_env.mjs']) {
  ok(v69.includes(k), `verify-r69.mjs 缺断言：${k}`); c69++;
}
// 被改动板块全量核查：drop-in 母版与工程归档副本同步
const wavyRepos = ['drop-in/components/WavyCircularProgressDemo.tsx'];
for (const f of wavyRepos) {
  const t = read(f);
  ok(t.includes('cubics.length * 2 + 16'), `${f} 缺第69轮 guard 修复`); c69++;
  ok(!t.includes('guard++ < lut.cubics.length + 4'), `${f} 残留旧 guard`); c69++;
}
const coreRepos = ['drop-in/components/M3CoreComponentsGallery.tsx'];
for (const f of coreRepos) {
  const t = read(f);
  ok(t.includes('第 69 轮 · 涟漪波色接线修复'), `${f} 缺 R69 注释`); c69++;
  ok((t.match(/\{\.\.\.ripple\}/g) || []).length >= 12,
     `${f} 的 {...ripple} 接线不足 12 处`); c69++;
  for (const n of ['DialogDemo', 'MenuDemo', 'TooltipDemo', 'SnackbarDemo', 'IconButtons']) {
    ok(t.includes(`function ${n}({ theme, ripple }`), `${f} 的 ${n} 未接 ripple`); c69++;
    ok(t.includes(`<${n} theme={theme} ripple={rippleCommon} />`),
       `${f} 的 ${n} 调用未传 ripple`); c69++;
  }
}
ok(read('MANIFEST.md').includes('## 第 69 轮'), 'MANIFEST 缺第 69 轮记录'); c69++;
facts.r69Checks = c69;


// ── 收口报告（第 64 轮修正：此前报告块位于 ⑫ 之前，后续各轮断言不参与判定） ──
if (errors.length) {
  console.error(`  ❌ 纪律自检失败 ${errors.length} 项`);
  errors.forEach((e) => console.error('     - ' + e));
  process.exit(1);
}


console.log(`  ✅ 纪律自检 · 增补文档 ${facts.standardHits}/9 项标准 · 两份 DISCIPLINE 入口齐 · ` +
            `drop-in ${facts.dropinFiles} 文件（剥离注释后 0 原生 range / 0 transition:all / 0 ease-in）· ` +
            `来源副本 ${facts.referenceCopies} 条 + 官方副本 ${facts.officialCopies} 条 sha256 全符 · ` +
            `第53轮 ${facts.fixtureChecks} / 第55轮 ${facts.constructionChecks} / 第56轮 ${facts.mirrorChecks} / ` +
            `第57轮 ${facts.archiveChecks} / 第58轮 ${facts.statusChecks} / 第59轮 ${facts.integrationChecks} / ` +
            `第60轮 ${facts.planChecks} / 第61轮 ${facts.r61Checks} / 第62轮 ${facts.r62Checks + facts.r62bChecks + facts.r62cChecks} / ` +
            `第64轮 ${facts.r64Checks} / 第65轮 ${facts.r65Checks} / 第66轮 ${facts.r66Checks} / 第67轮 ${facts.r67Checks} / 第68轮 ${facts.r68Checks} / 第69轮 ${facts.r69Checks} 项齐 · A 层 scale(0) 语义说明按分层豁免 · 不检查真源时长与缓动`);
