/**
 * 共享运行环境探测 · 第 67 轮
 * ============================================================
 * 把所有 `docs/fixtures/verify-*.mjs` 里硬编码的沙盒专有路径收敛到一处：
 *  - `locate()`：优先按普通 node_modules 解析，再回退到本沙盒 / 常见全局安装位置；
 *  - `chromeExecutable()`：多候选查找；都不存在时返回 undefined，
 *    由 Playwright 自行解析 bundled / `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指定的浏览器。
 * 仅用 Node 内置模块，零 npm 依赖、零外网请求；`_env` 前缀不参与 verify-* 口径对账。
 */
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';

const req = createRequire(import.meta.url);

export function locate(name) {
  for (const p of [
    name,
    '/opt/yb/runtimes/node/24/lib/node_modules/' + name,
    '/usr/local/lib/node_modules/' + name,
    '/usr/lib/node_modules/' + name,
  ]) {
    try { return req(p); } catch { /* 继续找 */ }
  }
  return null;
}

export function chromeExecutable() {
  for (const p of [
    process.env.CHROME_PATH,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ]) {
    if (p && existsSync(p)) return p;
  }
  return undefined; // Playwright 自行解析 bundled Chromium
}
