import { defineConfig } from 'vite';
import { existsSync } from 'node:fs';
// 第 67 轮：沙盒专有路径改为多候选探测；找不到时交给 Vite 常规 node_modules 解析。
const MODULES = [
  '/opt/yb/runtimes/node/24/lib/node_modules',
  '/usr/local/lib/node_modules',
  '/usr/lib/node_modules',
].find((p) => existsSync(p + '/react'));
export default defineConfig({
  base: './',
  resolve: {
    alias: MODULES ? [
      { find: /^react\/jsx-runtime$/, replacement: MODULES + '/react/jsx-runtime.js' },
      { find: /^react\/jsx-dev-runtime$/, replacement: MODULES + '/react/jsx-dev-runtime.js' },
      { find: /^react-dom\/client$/, replacement: MODULES + '/react-dom/client.js' },
      { find: /^react$/, replacement: MODULES + '/react/index.js' },
    ] : [],
  },
  // drop-in 目录没有自己的 tsconfig，显式统一为 automatic runtime，
  // 避免 esbuild 对部分 .tsx 回落经典 JSX 而报 React is not defined。
  esbuild: { jsx: 'automatic' },
  build: { outDir: 'dist', emptyOutDir: true },
});
