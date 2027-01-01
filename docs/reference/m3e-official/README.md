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

## 第 57 轮 · 原始下载物固化（防镜像再次抽风）

`_archive/` 存放**原始二进制本体与全文**，不再只留抽取件和 sha 凭据：
`material-1.14.0.aar`(2,741,429 B) · `material-1.14.0-sources.jar`(1,361,931 B) ·
`androidx__material3_api_current.txt`(1,018,639 B，此前只有精简清单) ·
`material-1.14.0.pom` · `aar_entries.txt` / `sources_entries.txt` 两份完整条目索引。
镜像若再不可用，从这两个包可离线解出全部 toolbar 资源与 Java 实现层。

- `verify-archive.mjs`：零联网归档总核验（Node 内置 zlib 解 ZIP，逐条目 CRC32 /
  解压长度、4 份 Java 与副本逐字节比对、全文↔精简清单派生关系、递归 SHA256SUMS）。
- `求索失联清单.md`：**明确写出「没有」的文件与通道**（`DockedToolbar.md`、
  USTC 现代 androidx 源码、各 403 代理与 Maven 镜像等），避免后续重复试探或误认已取得。
- `SHA256SUMS` 改为**递归**覆盖（含 `_archive/` 相对路径），32 条，
  可由 `verify-archive.mjs` 或 `node docs/verify-discipline.mjs` 第 ⑪ 项复跑。

本目录属 A 层真源取证材料，优先级高于任何二手汇总或规范表；
注意 `androidx-main` 是开发主干，发布版取值请以对应 tag 复核。

## 第 58 轮 · 外部恢复包状态回灌（2027-01-02）

外部离线恢复包 `md3e-google-recovery-2027-01-01`（451 文件）经独立解包复核后，把**状态列与文本凭据**回灌本目录，大型 `.aar` / `.jar` 仍不混入展示壳：
- `mdc__DockedToolbar.md`(16,565 B) / `mdc__DockedFloatingToolbars.md`(2,781 B)：第 57 轮失联清单第一项现已入库，与官方 `1.14.0` 及 `master` 双向逐字节一致。
- `GAP_RESOLUTION.md`：与失联清单、`md3e-aosp-sources` 诚实缺口的逐项对照（已校订 46→45 份）。
- `MD3E_TRY_NEXT_STEPS.md`：面向本仓 main 的下一步指南与验收闸门，含 P0/P1 分级。
- `recovery-SOURCES_MANIFEST.tsv`：外部包 445 行清单（路径/来源/ref/sha256/字节/url/说明）。
- `recovery-SHA256SUMS.txt`：外部包 450 条自校验表，**不是本目录文件清单**，勿与本目录 `SHA256SUMS` 混淆。

`求索失联清单.md` 改为「文件状态 / 通道状态」双表：文件已补齐，但本沙盒出口仍 403；考证报告第九节补 `FloatingNavigationBar.kt` 主干版本边界与 `android-17.0.0_r2` 修订注记。

## 第 59 轮 · 全量解包增补包整合（2027-01-02）

独立增补包 `md3e-full-unpacked-sources-2027-01-01`（1,844 展开条目 / 26,279,608 B）
补齐第 58 轮「关键实现展开件而非全量」的留口。原恢复包逐位不变，
`recovery-SHA256SUMS.txt` 未被破坏。**展开树本体留在离线归档盘**，本目录只收凭据与
当前工作直接可用的文本副本：

- `full-unpacked-README.md` / `full-unpacked-MANIFEST.tsv`(1,844 行，含 entry_name /
  sha256 / bytes / crc32 / parent_archive) / `full-unpacked-SHA256SUMS.txt`(1,847 条)：
  **后者是增补包自校验表，不是本目录文件清单**，勿与本目录 `SHA256SUMS` 混淆。
- `verify-full-unpacked.mjs`：1,894 项零联网凭据自检（清单自洽、sha 逐位对应、
  12 份入库副本一致、官方包 sha 与 `AAR-SHA256SUMS` 互证），**不检查展开件本体是否在此目录**。
- 12 份 `ga15__`（Compose M3 `1.5.0` 稳定版）与 `a16__`（`1.6.0-alpha03`）副本，
  按 `MD3E_TRY_NEXT_STEPS.md` 的 P0/P1 取材：Wavy 三件、FloatingActionButtonMenu、
  FabMenu/DockedToolbar/SegmentedMenu tokens、MotionScheme、Keylines、
  Standard/VibrantToolbarTokens、主干↔alpha 的 `FloatingToolbar.kt` 差异件。
  `FloatingToolbarFabTokens.kt` 与已有主干副本逐位一致，故不重复入库。

考证报告第十节记了三条取证校正：主干↔alpha 的 `FloatingToolbar.kt` 仅差 8 字节 KDoc、
`1.5.0` GA 版 Wavy/FAB Menu 与 `androidx-main` 字节数不同、**引用必须写明版本**。
`求索失联清单.md` 升为第 59 轮状态版，通道状态仍原样保留。
