# 双包 Release 托管方案（第 67 轮 · 资产未上传，如实登记）

> 依据《下一阶段演进建议书 R65+》§三 R67 第 3 项。
> **本轮未执行上传**：当前沙盒只有两份解包目录
> （`/data/workspace/recovery/md3e-google-recovery-2027-01-01/` 与
> `/data/workspace/fullsrc/md3e-full-unpacked-sources-2027-01-01/`），
> **没有两个 `.zip` 本体**，不具备上传资产的条件。不编造 Release、不伪造校验值。

## 一、待托管资产与登记凭据

| 资产 | 登记体积 | 包级 sha256（建议书登记前缀） | 本沙盒状态 |
|---|---|---|---|
| `md3e-google-recovery-master.zip` | 12.26 MB | `60ed135deb9b…` | 仅解包目录，zip 本体不在；**未本地复算** |
| `md3e-full-unpacked-sources.zip` | 11.33 MB | `1aef97855218…` | 仅解包目录，zip 本体不在；**未本地复算** |

这两个包级 sha 此前**只散落在对话与建议书里**，仓内文本无机械登记
（第 66 轮全盘检索仅命中 `full-unpacked-README.md` 的「保持逐位不变」声明）。
本文件是它们的第一处仓内登记，但**前缀不完整、未复算**，不作为可信校验凭据使用。

## 二、执行方案（资产取回后照此办理）

1. 从离线归档盘取回两个 `.zip`，本地 `sha256sum` 得到**完整 64 位**值，
   回填本表并把完整值写进 `SHA256SUMS`（或独立 `release-assets-SHA256SUMS.txt`）。
2. 在 `md3e-try` 建固定 Release tag（建议 `offline-archives-2027-01-01`），
   附两个 `.zip` 与一份 `release-assets-SHA256SUMS.txt`；**Release 描述注明与 main 的凭据对应关系**。
3. 仓内继续只留轻量文本凭据与 `verify-archive.mjs` / `verify-full-unpacked.mjs` 校验脚本，
   **大二进制不进 Pages 展示壳**（沿用第 55 轮取舍）。
4. 加一条机械检查：Release 资产 sha 与本表、仓内 `SHA256SUMS` 三处一致，防止托管后漂移。

## 三、与现有凭据的关系

- `recovery-SHA256SUMS.txt`（450 条）与 `full-unpacked-SHA256SUMS.txt`（1847 条）校验的是
  **解包后逐文件**，不是包级 zip 的 sha；二者互补，不互相替代。
- `verify-archive.mjs` 158 项、`verify-full-unpacked.mjs` 1906 项、`SHA256SUMS` 60 条
  均为**仓内已有文件**的凭据，与本方案无关，本轮未改动。
- 两份大包 sha 未动、Pages 展示壳逐位不变。
