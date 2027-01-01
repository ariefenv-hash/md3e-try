# M3E 官方示范真源副本（只读）

来源均为 **Google / AOSP 官方 GitHub 仓库**，非本人名下仓库，逐字节 base64 取回，未改写：

| 前缀 | 仓库 / 分支 | 许可 |
|---|---|---|
| `androidx__` | `androidx/androidx` · `androidx-main` | Apache-2.0 |
| `compose-samples__` | `android/compose-samples` · `main` | Apache-2.0 |
| `mdc__` | `material-components/material-components-android` · `master` | Apache-2.0 |

文件名把原路径压缩成 `仓库前缀__文件名`；原路径与关键行号见
[`../../M3E官方示范考证.md`](../../M3E官方示范考证.md) 第二节。

`androidx__material3_api_signatures.txt` 是**精简清单**：从 1 MB 的
`compose/material3/material3/api/current.txt` 中按 15 个关键组件名抽取前 6 条签名，
并标注命中数，便于离线核对「官方有没有这个 API」，不是全文副本。

`SHA256SUMS` 可由 `node docs/verify-discipline.mjs` 第 ⑧ 项复跑校验。
本目录属 A 层真源取证材料，优先级高于任何二手汇总或规范表；
注意 `androidx-main` 是开发主干，发布版取值请以对应 tag 复核。
