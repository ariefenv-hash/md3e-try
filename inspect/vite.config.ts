import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * 第 36 轮（用户裁决「迁回 Vite」）：Next.js App Router 壳整体退役，恢复项目
 * 原生 Vite + React + TS 形态。
 *  · base：GitHub Pages 子路径分发用（VITE_BASE_PATH=/md3e-try/ → dist 全量
 *    资源挂子路径；默认根路径分发）。替代原 next.config.ts 的
 *    basePath + assetPrefix + env.NEXT_PUBLIC_BASE_PATH 三件套；
 *  · '@' 别名与 tsconfig paths 对齐（历史组件层 '@/...' 导入零改动）；
 *  · preview 端口 3000 = 原 standalone 预览容器形态的等位替代。
 * 两种分发形态共用同一套源码与构建管线，切换只影响产物形态，不影响组件实现。
 */
export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
  },
  preview: {
    port: 3000,
    host: true,
  },
});
