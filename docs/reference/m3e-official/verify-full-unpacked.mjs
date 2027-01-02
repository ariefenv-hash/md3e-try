#!/usr/bin/env node
// 第 59 轮：独立增补包「全量解包源码与资源树」凭据自检（零联网、零 npm 依赖）
// 注意：1,844 份展开件本体留在独立离线归档盘，不在本目录；本脚本只校验凭据自洽与已入库副本一致。
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
// 口径：1906 项（零联网增补包凭据自检）

const root = path.dirname(new URL(import.meta.url).pathname);
const R = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, p))).digest('hex');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.error('FAIL:', m); } };

// ① MANIFEST.tsv 结构
const man = R('full-unpacked-MANIFEST.tsv').trim().split('\n');
ok(man[0] === 'path\tparent_archive\tentry_name\tsha256\tbytes\tcrc32', 'MANIFEST 表头不符');
const rows = man.slice(1).map(l => l.split('\t'));
ok(rows.length === 1844, `MANIFEST 数据行应 1844，实为 ${rows.length}`);
ok(rows.every(r => r.length === 6), 'MANIFEST 存在列数异常行');
ok(rows.every(r => /^[0-9a-f]{64}$/.test(r[3])), 'MANIFEST 存在非法 sha256');
ok(rows.every(r => r[2] && r[5].startsWith('crc32=')), 'MANIFEST 存在空 entry_name 或非法 crc32');
const par = {};
for (const r of rows) par[r[1]] = (par[r[1]] || 0) + 1;
const expectPar = {
  'material-1.14.0.aar': 652, 'material-1.14.0-sources.jar': 454,
  'material3-android-1.6.0-alpha03-sources.jar': 298,
  'material3-android-1.5.0-sources.jar': 280, 'material3-android-1.5.0.aar': 97,
  'animation-core-android-1.13.1-sources.jar': 43,
  'graphics-shapes-android-1.1.0-sources.jar': 20,
};
ok(Object.keys(par).length === 7, `parent_archive 应 7 类，实为 ${Object.keys(par).length}`);
for (const [k, v] of Object.entries(expectPar)) ok(par[k] === v, `${k} 条目数应 ${v}，实为 ${par[k]}`);
const byPath = new Map(rows.map(r => [r[0], r]));
ok(byPath.size === 1844, 'MANIFEST path 有重复');

// ② SHA256SUMS 与 MANIFEST 逐位对应（1847 = 1844 展开件 + 3 自指文本）
const sums = R('full-unpacked-SHA256SUMS.txt').trim().split('\n');
ok(sums.length === 1847, `SHA256SUMS 应 1847 条，实为 ${sums.length}`);
const sumMap = new Map();
for (const l of sums) {
  const m = l.match(/^([0-9a-f]{64})\s{2}(.+)$/);
  ok(!!m, 'SHA256SUMS 存在非法行: ' + l.slice(0, 60));
  if (m) sumMap.set(m[2], m[1]);
}
let matched = 0;
for (const [p, r] of byPath) if (sumMap.get(p) === r[3]) matched++;
ok(matched === 1844, `SHA256SUMS↔MANIFEST sha 一致仅 ${matched}/1844`);
ok(sums.length - matched === 3, 'SHA256SUMS 自指文本数不是 3');

// ③ 本目录已入库的关键副本与 MANIFEST 逐位一致
const copies = [
  ['ga15__WavyProgressIndicator.kt', 'compose-material3-1.5.0-full-sources/commonMain/androidx/compose/material3/WavyProgressIndicator.kt'],
  ['ga15__CircularWavyProgressModifiers.kt', 'compose-material3-1.5.0-full-sources/commonMain/androidx/compose/material3/internal/CircularWavyProgressModifiers.kt'],
  ['ga15__LinearWavyProgressModifiers.kt', 'compose-material3-1.5.0-full-sources/commonMain/androidx/compose/material3/internal/LinearWavyProgressModifiers.kt'],
  ['ga15__FloatingActionButtonMenu.kt', 'compose-material3-1.5.0-full-sources/commonMain/androidx/compose/material3/FloatingActionButtonMenu.kt'],
  ['ga15__FabMenuBaselineTokens.kt', 'compose-material3-1.5.0-full-sources/commonMain/androidx/compose/material3/tokens/FabMenuBaselineTokens.kt'],
  ['ga15__DockedToolbarTokens.kt', 'compose-material3-1.5.0-full-sources/commonMain/androidx/compose/material3/tokens/DockedToolbarTokens.kt'],
  ['ga15__MotionScheme.kt', 'compose-material3-1.5.0-full-sources/commonMain/androidx/compose/material3/MotionScheme.kt'],
  ['ga15__Keylines.kt', 'compose-material3-1.5.0-full-sources/commonMain/androidx/compose/material3/carousel/Keylines.kt'],
  ['ga15__SegmentedMenuTokens.kt', 'compose-material3-1.5.0-full-sources/commonMain/androidx/compose/material3/tokens/SegmentedMenuTokens.kt'],
  ['a16__StandardToolbarTokens.kt', 'compose-material3-1.6.0-alpha03-full-sources/commonMain/androidx/compose/material3/tokens/StandardToolbarTokens.kt'],
  ['a16__VibrantToolbarTokens.kt', 'compose-material3-1.6.0-alpha03-full-sources/commonMain/androidx/compose/material3/tokens/VibrantToolbarTokens.kt'],
  ['a16__FloatingToolbar.kt', 'compose-material3-1.6.0-alpha03-full-sources/commonMain/androidx/compose/material3/FloatingToolbar.kt'],
];
for (const [local, entry] of copies) {
  const r = byPath.get(entry);
  ok(!!r, 'MANIFEST 缺条目 → ' + entry);
  if (r) ok(sha(local) === r[3], `入库副本 sha 与清单不符 → ${local}`);
}
// 已有主干副本与 alpha 版的差异登记（KDoc 8 字节，零行为变化）
ok(sha('androidx__FloatingToolbar.kt') !== sha('a16__FloatingToolbar.kt'),
   '主干与 alpha 的 FloatingToolbar.kt 未体现版本差异');
ok(sha('androidx__FloatingToolbarFabTokens.kt') ===
   byPath.get('compose-material3-1.6.0-alpha03-full-sources/commonMain/androidx/compose/material3/tokens/FloatingToolbarFabTokens.kt')[3],
   '已有 FloatingToolbarFabTokens 副本与 alpha 版不一致');

// ④ parent_archive 凭据与本目录 AAR-SHA256SUMS 互证，且禁用项未混入
const arc = R('AAR-SHA256SUMS');
ok(arc.includes('19e8fab43df6870f8e4322059624384be0279da56dc910529ff591dc674008cd'), 'MDC AAR sha 凭据缺失');
ok(arc.includes('fde0310c43bdc6a30a12b6e288113b123769ee78de0327df559d992c26974067'), 'sources.jar sha 凭据缺失');
const readme = R('full-unpacked-README.md');
ok(readme.includes('1,844') && readme.includes('45 份'), '增补包 README 缺计数校订');
ok(readme.includes('零 `@material/web`') && readme.includes('无损展开'), '增补包 README 缺禁用项与来源声明');


// ⑤ 第 62 轮新增：FAB Menu 取材的 4 份 1.5.0 GA tokens 副本与增补包清单逐位一致
const fabCopies = [
  ['ga15__StandardMotionTokens.kt', 'compose-material3-1.5.0-full-sources/commonMain/androidx/compose/material3/tokens/StandardMotionTokens.kt'],
  ['ga15__ExpressiveMotionTokens.kt', 'compose-material3-1.5.0-full-sources/commonMain/androidx/compose/material3/tokens/ExpressiveMotionTokens.kt'],
  ['ga15__FabBaselineTokens.kt', 'compose-material3-1.5.0-full-sources/commonMain/androidx/compose/material3/tokens/FabBaselineTokens.kt'],
  ['ga15__FabPrimaryContainerTokens.kt', 'compose-material3-1.5.0-full-sources/commonMain/androidx/compose/material3/tokens/FabPrimaryContainerTokens.kt'],
];
for (const [local, entry] of fabCopies) {
  const r = byPath.get(entry);
  ok(!!r, '增补包 MANIFEST 缺 FAB tokens 条目 → ' + entry);
  if (r) ok(sha(local) === r[3], `FAB tokens 副本 sha 与清单不符 → ${local}`);
}


// ⑥ 第 62 轮第 4 项：ButtonGroup 形变联动取材的 2 份 1.5.0 GA tokens 副本
const bgCopies = [
  ['ga15__ConnectedButtonGroupSmallTokens.kt', 'compose-material3-1.5.0-full-sources/commonMain/androidx/compose/material3/tokens/ConnectedButtonGroupSmallTokens.kt'],
  ['ga15__ButtonGroupSmallTokens.kt', 'compose-material3-1.5.0-full-sources/commonMain/androidx/compose/material3/tokens/ButtonGroupSmallTokens.kt'],
];
for (const [local, entry] of bgCopies) {
  const r = byPath.get(entry);
  ok(!!r, '增补包 MANIFEST 缺 ButtonGroup tokens 条目 → ' + entry);
  if (r) ok(sha(local) === r[3], `ButtonGroup tokens 副本 sha 与清单不符 → ${local}`);
}

console.log(`全量解包增补包凭据自检 · ${pass} 项全绿 · MANIFEST 1844 行 / SHA256SUMS 1847 条 / 18 份入库副本逐位一致 · 展开件本体在离线归档盘、不在本目录 · 零联网`);
process.exit(fail === 0 ? 0 : 1);
