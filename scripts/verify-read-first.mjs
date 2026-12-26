/**
 * verify-read-first —— 「必读索引」入口覆盖闸门（零 npm 运行时依赖）
 * =================================================================
 * 沿用本仓既有方案：首页 ⛔ 块 → 相对 Markdown 链接 → 必读文档。
 * 针对「不是纪律没写全，而是有时候没有读」做三项改良：
 *   ① 单一短索引 docs/必读索引.md（按改动类型分派必读子集，不放长文在首页）
 *   ② 所有纪律文档与首页入口都挂回链，机器逐项查漏挂 / 断链 / 漏登记
 *   ③ 本闸门纳入 verify-fusion-suite.cjs 且排在第一步，让「没读」至少在入口层面报红
 * 【诚实口径】机器查不到人是否真读；语义匹配仍须人工判定（索引 §三）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));
let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' → ' + extra : '')); }
};

console.log('== 必读索引 / 读前入口闸门 ==');

/* ① 索引自身：短、可定位、有版本、不伪装成已读验证 */
const IDX = 'docs/必读索引.md';
ok(exists(IDX), '索引存在（放在 docs/，不占仓库首页）');
const idx = exists(IDX) ? read(IDX) : '';
const idxLines = idx.split('\n').length;
ok(idxLines <= 80, '索引保持短页（<= 80 行，避免又是长篇没人读）', idxLines);
ok(/必读索引（v\d+）/.test(idx), '索引带版本号');
ok(/唯一开工入口/.test(idx) && /不放长文/.test(idx), '索引声明唯一入口与不占首页');
ok(/诚实边界/.test(idx) && /查不到人是不是真的读了/.test(idx), '诚实声明：机器查不到是否真读');

/* ② 零断链：索引内所有相对 Markdown 链接目标必须存在 */
const links = [...idx.matchAll(/\]\(([^)#]+?)(?:#[^)]*)?\)/g)]
  .map((m) => m[1].trim())
  .filter((p) => !/^(https?:|mailto:|#)/.test(p));
const resolve = (base, rel) => path.normalize(path.join(path.dirname(base), rel));
const broken = links.filter((l) => !exists(resolve(IDX, l)));
ok(links.length >= 20, '索引链接数 >= 20', links.length);
ok(broken.length === 0, '索引零断链', broken.join(', '));

/* ③ 关键纪律文档全部登记（漏登记即红） */
// KEY 与 registered 统一为仓库根相对路径，避免 docs/ 与根目录口径混淆
const KEY = [
  'DISCIPLINE.md', 'docs/DISCIPLINE.md', '形状库与加载器滥用禁令.md',
  'docs/组件应用汇总注意事项.md', 'docs/FUSION-PLAN.md', 'docs/GLASS-LAB.md',
  'docs/UI排版与组件语义纪律.md', 'docs/AUTOMATION-REPORT.md',
  'MANIFEST.md', 'docs/DELIVERY-SYNC-SUMMARY.md', 'docs/PACKAGE-SYNC-SUMMARY.md',
];
const registered = new Set(links.map((l) => resolve(IDX, l)));
for (const k of KEY) ok(registered.has(path.normalize(k)), '索引已登记：' + k);

/* ④ 按改动类型分派表：>= 8 类，每类至少一条链接 */
const dispatch = idx.split('## 二、')[1]?.split('## 三、')[0] || '';
const rows = dispatch.split('\n').filter((l) => l.trim().startsWith('|') && !/^\|\s*:-|^\|\s*:?---|这次要动什么/.test(l));
ok(rows.length >= 8, '按改动类型分派 >= 8 类', rows.length);
ok(rows.every((r) => /\]\([^)]+\)/.test(r)), '每个改动类型都带可点链接');

/* ⑤ 入口回链：所有关键文件头部必须挂向索引 */
const ENTRY = [
  'README.md', 'DISCIPLINE.md', 'MANIFEST.md', '形状库与加载器滥用禁令.md',
  'docs/DISCIPLINE.md', 'docs/组件应用汇总注意事项.md', 'docs/FUSION-PLAN.md',
  'docs/GLASS-LAB.md', 'docs/UI排版与组件语义纪律.md', 'docs/必读索引.md',
];
const headHasIdx = (p) => {
  const h = read(p).split('\n').slice(0, 14).join('\n');
  return /\]\((?:\.\.\/)?(?:docs\/)?必读索引\.md\)/.test(h) || p === IDX;
};
for (const p of ENTRY) ok(headHasIdx(p), '头部挂必读索引回链：' + p);

/* ⑥ 两个首页 ⛔ 块仍保留原禁令直达链接（兼容历史链接方案，不推翻） */
for (const p of ['README.md', 'DISCIPLINE.md']) {
  const h = read(p).split('\n').slice(0, 14).join('\n');
  ok(/⛔/.test(h) && /形状库与加载器滥用禁令\.md\)/.test(h), '首页 ⛔ 块保留原禁令直达：' + p);
}

/* ⑦ 把「读」写进纪律条款，而不只是挂个链接 */
ok(/按索引读|必读索引/.test(read('DISCIPLINE.md')), '项目纪律含「开工前按索引读」条款');
ok(/已读索引/.test(idx), '每轮收尾「已读索引 vN」登记口径存在');
ok(/已读索引 v\d/.test(read('docs/GLASS-LAB.md')), '分支执行记录已有本轮已读登记');

/* ⑧ 总编排必经 + 报告留痕 */
ok(/verify-read-first\.mjs/.test(read('scripts/verify-fusion-suite.cjs')), '总编排纳入读前闸门');
ok(read('scripts/verify-fusion-suite.cjs').indexOf('verify-read-first.mjs') <
   read('scripts/verify-fusion-suite.cjs').indexOf('verify-fusion.mjs'), '读前闸门排在静态闸门之前');
ok(/必读索引/.test(read('docs/AUTOMATION-REPORT.md')), '自动化报告留痕读前闸门');

/* ⑨ 43 文件哈希锁未动（复用既有判定口径，不重复实现） */
try {
  const base = execFileSync('git', ['ls-tree', '-r', '9665c80', '--', 'drop-in'], { cwd: ROOT, encoding: 'utf8' });
  const bm = new Map(base.trim().split('\n').map((l) => { const [m, p] = l.split('\t'); return [p, m.split(' ')[2]]; }));
  const orig = [...bm.keys()].filter((p) => p !== 'drop-in/index.ts' && !p.startsWith('drop-in/glass/'));
  const now = execFileSync('git', ['ls-files', '-s', '--', 'drop-in'], { cwd: ROOT, encoding: 'utf8' });
  const nm = new Map(now.trim().split('\n').map((l) => { const m = l.match(/^\d+ ([0-9a-f]+) \d+\t(.+)$/); return m ? [m[2], m[1]] : ['', '']; }));
  ok(orig.length === 43, '基线原有文件 43 个', orig.length);
  ok(orig.every((p) => bm.get(p) === nm.get(p)), '43 个原有 drop-in 文件逐字节 0 差异');
} catch (e) { ok(false, '43 文件哈希锁可查', String(e.message).slice(0, 100)); }

console.log(`\n${pass} 通过 / ${fail} 失败`);
if (fail) process.exit(1);
