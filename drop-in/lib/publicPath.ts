/**
 * 公共资源路径助手（第 36 轮 Vite 迁移版）。
 *
 * 背景：本项目有两种分发形态——
 *  · 默认（根路径）：Vite base='/'，公共资源前缀为 ''；
 *  · VITE_BASE_PATH=/md3e-try/ 的构建：GitHub Pages 把站点挂在 /md3e-try/ 子路径。
 *
 * 取值链：vite.config.ts base → import.meta.env.BASE_URL（'/md3e-try/'，根路径为
 * '/'）在构建期内联进 bundle。历史组件层（iframe、zip 链接、SW 注册）全部经
 * withBasePath() 取值，签名与原 Next 版完全一致，调用点零改动。
 */
export const PUBLIC_BASE_PATH: string = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');

export function withBasePath(path: string): string {
  if (!PUBLIC_BASE_PATH) return path;
  if (!path.startsWith('/')) return `${PUBLIC_BASE_PATH}/${path}`;
  return `${PUBLIC_BASE_PATH}${path}`;
}
