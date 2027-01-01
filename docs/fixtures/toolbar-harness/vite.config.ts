import { defineConfig } from 'vite';
// 夹具零新增 npm 依赖：显式指向沙盒全局已装的 react/react-dom，
// 不依赖仓库根的 node_modules 软链，任何宿主可直接复跑。
const MODULES = '/opt/yb/runtimes/node/24/lib/node_modules';
export default defineConfig({
  base: './',
  resolve: {
    alias: [
      { find: /^react\/jsx-runtime$/, replacement: MODULES + '/react/jsx-runtime.js' },
      { find: /^react\/jsx-dev-runtime$/, replacement: MODULES + '/react/jsx-dev-runtime.js' },
      { find: /^react-dom\/client$/, replacement: MODULES + '/react-dom/client.js' },
      { find: /^react$/, replacement: MODULES + '/react/index.js' },
    ],
  },
  // drop-in 目录没有自己的 tsconfig，显式统一为 automatic runtime，
  // 避免 esbuild 对部分 .tsx 回落经典 JSX 而报 React is not defined。
  esbuild: { jsx: 'automatic' },
  build: { outDir: 'dist', emptyOutDir: true },
});
