import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

/** 试吃台独立 Vite 配置：root 指向本目录，仓库根资源通过相对 import 直接解析 */
export default defineConfig({
  root: __dirname,
  base: './',
  plugins: [react()],
  build: {
    outDir: resolve(__dirname, '../../.tasting-dist'),
    emptyOutDir: true,
  },
  server: { port: 5199, host: '127.0.0.1' },
});
