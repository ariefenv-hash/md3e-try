import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  // drop-in 目录没有自己的 tsconfig，显式统一为 automatic runtime，
  // 避免 esbuild 对部分 .tsx 回落经典 JSX 而报 React is not defined。
  esbuild: { jsx: 'automatic' },
  build: { outDir: 'dist', emptyOutDir: true },
});
