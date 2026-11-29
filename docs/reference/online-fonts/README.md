# 在线字体馆 · 来源存档

- `gallery-source.html`：用户提供的单页「全集收录 · Google 系统字体 & 中文艺术/可变字体展示馆」数据清单存档版。
  42 项字体（Google 系统 6 / 中文非黑体可变 6 / 优雅宋韵 16 / 潮流创意 14），
  4 组分类、41 个去重 CDN URL（含 1 个直连 woff2）。交互脚本已精简为数据 + 函数占位，
  逐卡渲染逻辑移植到 `src/components/ripple/OnlineFontLibrary.tsx`。
- 字体二进制不入库：Google Fonts 为在线 CSS、ZeoSeven Fonts 为公益中文分片 CDN，
  页面按当前分组懒注入字体 CSS。
- 移植时为渲染分类补了 `type` 字段，其余字段逐项照录；见组件文件头注释。
