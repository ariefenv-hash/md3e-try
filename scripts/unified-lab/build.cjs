/**
 * 统一实验室（MD3e × Liquid Glass Lab）重建脚本 —— 分支内独立资产
 * ============================================================================
 * 用法：node scripts/unified-lab/build.cjs <outDir> <siteRoot> [esbuildPath]
 *   <outDir>  目标目录（gh-pages 的 liquid-glass-lab/）
 *   <siteRoot> gh-pages 站点根（提供 fonts/ icons/ wallpapers/ 同站资源）
 *
 * 背景：原包 dist/assets/index-Cl9M1GZ9.js 有循环依赖求值顺序 bug，页面白屏。
 * 这里用 esbuild 从修复后的 src/main.tsx 重打包（IIFE），CSS 用收编的 Tailwind v4
 * 编译副本，index.html 与字体 url 全部相对化，保证 /md3e-try/<子路径>/ 下零 404。
 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const SRC = __dirname;
const OUT = path.resolve(process.argv[2] || '/tmp/liquid-glass-lab-dist');
const SITE_ROOT = path.resolve(process.argv[3] || '/tmp/md3e_pages');
const ESBUILD = (process.argv[4] && !process.argv[4].startsWith('--'))
  ? process.argv[4]
  : '/data/workspace/.p4deps/node_modules/.bin/esbuild';

fs.mkdirSync(path.join(OUT, 'assets'), { recursive: true });

// ① JS：默认复制收编的已部署产物（逐字节可复现）；--rebuild 时从修复后源码
// 用 esbuild IIFE 重打包（功能等价，仅 node_modules 相对路径注释随 cwd 变化）。
// --loader:.css=empty 跳过源码 CSS，避免生成第二份样式。
const jsOut = path.join(OUT, 'assets/index-merged.js');
if (process.argv.includes('--rebuild')) {
  execFileSync(ESBUILD, [
    'src/main.tsx', '--bundle', '--format=iife', '--jsx=automatic',
    '--loader:.css=empty', `--outfile=${jsOut}`,
    '--define:process.env.NODE_ENV="production"',
    '--log-level=error',
  ], { cwd: SRC, stdio: 'pipe' });
} else {
  fs.copyFileSync(path.join(SRC, 'assets/index-merged.js'), jsOut);
}

// ② CSS：Tailwind v4 编译副本（字体 url 已相对化为 ../fonts/，相对 assets/ 解析）
fs.copyFileSync(path.join(SRC, 'assets/index-merged.css'), path.join(OUT, 'assets/index-merged.css'));

// ③ index.html：收编的部署模板已是相对 URL，直接复制并复核
let html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
if (!html.includes('assets/index-merged.js') || !html.includes('assets/index-merged.css'))
  throw new Error('index.html 入口缺失');
if (/src="\/assets|href="\/assets|src="\/src/.test(html)) throw new Error('仍有根绝对路径');
fs.writeFileSync(path.join(OUT, 'index.html'), html);

// ④ 同站静态资源：从 gh-pages 站点根复制，零新增二进制资产
for (const d of ['fonts', 'icons', 'wallpapers']) {
  const from = path.join(SITE_ROOT, d);
  if (!fs.existsSync(from)) throw new Error(`缺少站点资源目录：${from}`);
  fs.cpSync(from, path.join(OUT, d), { recursive: true });
}
console.log(`  ✓ 统一实验室重建完成 → ${OUT}`);
