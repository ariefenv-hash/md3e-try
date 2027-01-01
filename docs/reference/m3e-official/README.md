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

第 55 轮从腾讯云 Maven 镜像的 `material-1.14.0.aar`（`AAR-SHA256SUMS` 记其 sha256 与来源）
解出的**抽取件**：
- `mdc__values_toolbar.xml`：`res/values/values.xml` 中 58 个 name 含 Toolbar 的 style 块 +
  92 个 toolbar 相关 dimen/item/macro，按原顺序拼接；XML 合并产物本身有块内嵌套，
  抽取件**不是逐字节全文**，全文以 AAR 的 sha256 为准。
- `mdc__color_selectors.xml`：10 份 `res/color/m3_*toolbar*_selector.xml` 原样拼接
  （含 `android:alpha="0.1"` pressed 状态层真值）。

第 56 轮重探镜像后的**新增真源**（此前只到 AAR 资源层，现补 Java 实现层与 MDC 源码仓原文件）：
- `mdc__sources_*.java`：4 份从腾讯镜像 `material-1.14.0-sources.jar` 逐字节解出的源码
  （`FloatingToolbarLayout` / `DockedToolbarLayout` / `OverflowLinearLayout` / `MaterialToolbar`），
  jar 的 sha256 见 `AAR-SHA256SUMS` 第二行。
- `mdc__floatingtoolbar_styles.xml` / `_attrs.xml` / `_public.xml`、
  `mdc__themes_base.xml`、`mdc__overflow_attrs.xml`、`mdc__cat_floating_toolbar_content.xml`：
  jsdelivr 源码镜像 `gh/material-components/material-components-android@master/` 的**原文件**，
  与 AAR 抽取件互为独立通道互证。
- `verify-mirrors.mjs`：零联网交叉核验，比对三通道真值；从仓库根跑
  `node docs/reference/m3e-official/verify-mirrors.mjs`。

`SHA256SUMS` 可由 `node docs/verify-discipline.mjs` 第 ⑧ 项复跑校验。
本目录属 A 层真源取证材料，优先级高于任何二手汇总或规范表；
注意 `androidx-main` 是开发主干，发布版取值请以对应 tag 复核。
