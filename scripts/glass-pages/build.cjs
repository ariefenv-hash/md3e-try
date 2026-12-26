/**
 * Glass Lab Pages 构建（零 npm 运行时依赖；构建期仅需 esbuild）
 * 用法：node scripts/glass-pages/build.cjs <outDir> <主站CSS路径>
 *   <outDir> 目标是 gh-pages 分支的 glass-lab/ 目录（只在 gh-pages 新增目录，不改原版文件）
 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const SRC = __dirname;
const OUT = path.resolve(process.argv[2] || '/tmp/glass-pages-dist');
const CSS = process.argv[3];
const ESBUILD = '/data/workspace/.p4deps/node_modules/.bin/esbuild';
const CSS_NAME = 'index-DQSsSasI.css'; // 原版 Tailwind 产物名（布局基底）

fs.mkdirSync(path.join(OUT, 'assets'), { recursive: true });
execFileSync(ESBUILD, [
  path.join(SRC, 'entry.tsx'), '--bundle', '--format=iife', '--jsx=automatic',
  `--outfile=${path.join(OUT, 'assets/glass-pages.js')}`, '--loader:.tsx=tsx',
  '--define:process.env.NODE_ENV="production"',
], { stdio: 'pipe' });
fs.copyFileSync(path.join(SRC, 'index.html'), path.join(OUT, 'index.html'));
if (CSS && fs.existsSync(CSS)) fs.copyFileSync(CSS, path.join(OUT, 'assets', CSS_NAME));
else if (!fs.existsSync(path.join(OUT, 'assets', CSS_NAME)))
  throw new Error('需提供主站 CSS 产物路径（第二参数）');
console.log(`  ✓ Glass Lab Pages 构建完成 → ${OUT}`);
