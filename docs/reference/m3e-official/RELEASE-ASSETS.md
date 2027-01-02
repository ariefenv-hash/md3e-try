# 双包 Release 托管凭据（第 68 轮 · 已托管）

> 依据《下一阶段演进建议书 R65+》§三 R67 第 3 项与第 68 轮
> `md3e-a17-shade-and-liquid-glass-supplement` 增补包 `MANIFEST.json` / 报告 §一。
> **第 67 轮状态**：只有解包目录、zip 本体不在沙盒，仅登记不完整 sha 前缀、尚未托管。
> **第 68 轮状态**：两份 `.zip` 本体到位，完整 sha 本地复算、Release 托管完成、包级凭据入仓。

## 一、托管结果（固定 Release）

- **Release tag**：`offline-archives-2027-01-01`
- **地址**：https://github.com/ariefenv-hash/md3e-try/releases/tag/offline-archives-2027-01-01
- **资产**（3 件，API 实传后列表核对）：

| 资产 | 登记体积 | 实传字节 | 包级 SHA256（完整 64 位，本地复算） |
|---|---|---|---|
| `md3e-google-recovery-master.zip` | 12.26 MB | 12,259,719 | `60ed135deb9bec5610bc64d16bc8db7ce19e1d28011d1f5732f0456f80c76175` |
| `md3e-full-unpacked-sources.zip` | 11.33 MB | 11,326,141 | `1aef9785521807d3c617261106760c709d7945cf54bc1355d3d4dd2e00c4590e` |
| `release-assets-SHA256SUMS.txt` | — | 195 | 上两行的 `sha256sum` 格式清单 |

两个包级 sha 与增补包 `MANIFEST.json::immutableLegacyZips`、报告 §一 逐位一致；
**第 67 轮的 `60ed135deb9b…` / `1aef97855218…` 不完整前缀已全面回填为完整值**，
`release-assets-SHA256SUMS.txt` 同步入仓（`docs/reference/m3e-official/`）。

## 二、机械检查（已随第 ㉓ 项上线，非人工声明）

1. `docs/reference/a17-shade-supplement/verify-supplement.mjs`：28 条包内 SHA256SUMS +
   4 个锚点 + 9 个报告事实串 = **41 项全绿**，零依赖、零外网。
2. `docs/verify-discipline.mjs` 第 ㉓ 项：结构核对两个完整 sha 同时出现在
   `RELEASE-ASSETS.md`、`release-assets-SHA256SUMS.txt`、增补包 `MANIFEST.json` 与报告，
   以及 4 个 A17 锚点、28 条清单、报告关键事实、R68 回执与计划记账。
3. `docs/reference/m3e-official/SHA256SUMS` 递归覆盖本文件与包级清单（62 条），
   `verify-archive.mjs` 162 项随之核对。

## 三、与既有凭据的关系（不互相替代）

- `recovery-SHA256SUMS.txt`（450 条）与 `full-unpacked-SHA256SUMS.txt`（1847 条）校验
  **解包后逐文件**；本文件与 `release-assets-SHA256SUMS.txt` 校验**包级 zip**，二者互补。
- `verify-archive.mjs`、`verify-full-unpacked.mjs`（1906 项）仍为仓内已有文件的凭据自检。
- `drop-in-v1.0.0` 是 **main 的代码基线 tag**（`5f7d9f17`），不含大二进制；
  `offline-archives-2027-01-01` 是**资产 Release tag**，二者职责不同、不合并。

## 四、未变与留口

- 两份大包**逐位不变**，Pages 展示壳（`gh-pages` `97f83e21`）不受影响；
  仓内继续只留轻量文本凭据与校验脚本，大二进制不进 main / Pages 展示树。
- 增补包 `MANIFEST.json::missingUnlocated` 的两个 D 层留口
  （`BlurPanelColors.kt` / `DwellRippleShader.kt` 未命中路径）按报告 §2.5「不强凑」，
  登记于 `docs/核查回执-R68.md`，不冒充已定位。
- `glass-lab` §五 P1/P2/P3 属另一分支的代码级建议，本轮不动线上展示壳，
  详见回执 §六。
