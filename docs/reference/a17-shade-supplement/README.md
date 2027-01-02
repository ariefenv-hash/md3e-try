# MD3E A17 ShadeColors 补齐与 Liquid Glass 专题增补包

- 打包日期：2027-01-02 (UTC)
- 对齐远端：`ariefenv-hash/md3e-try`
  - `main` / `drop-in-v1.0.0`: `5f7d9f1732e0775fd9096a03910988a6412321d9`
  - `glass-lab`: `72b2aa59d32e3b4d8414dd9bfb02c518ed2361eb` (§73)
  - `gh-pages`: `97f83e210f03bf1be38d27244b1aca2528fc01e1` (§73)

## 目录结构

- `REPORT_A17_SHADE_AND_LIQUID_GLASS.md` — 完整考证与建议报告（含规则纠偏、陀螺仪高光、非色散边缘映色四大机制、r1→r2 变更裁决）
- `sources/a17_r1/` — Android 17 r1 原字节源码与 XML（ShadeColors.kt、BlurUtils.kt、shade_panel_*、sysui_colors/dimens）
- `sources/a17_r2/` — Android 17 r2 原字节源码与 XML（含 34dp 统一与 0.56 alpha / black scrim 变更）
- `diffs/` — r1 → r2 统一 diff
- `SOURCES_MANIFEST.tsv` — 逐文件来源、tag、字节数、SHA256 与 URL
- `SHA256SUMS` — 递归校验和
- `MANIFEST.json` — 结构化元数据
- `verify-supplement.mjs` — 零依赖 Node 离线自检脚本

## 离线校验

```bash
sha256sum -c SHA256SUMS && node verify-supplement.mjs
```

所有 AOSP 原文件按原字节保留，Apache-2.0 许可归属各官方上游。
既有两份归档总包（`md3e-google-recovery-master.zip` 与 `md3e-full-unpacked-sources.zip`）保持逐位不变。
