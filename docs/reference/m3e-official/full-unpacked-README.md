# M3E / Compose / MDC 官方包全量解包源码与资源树（独立增补包）

> 生成日期：2027-01-01 · 承接 `md3e-try` 第 58 轮（`a460ab0`）已同步成果，**专门补齐「`05-...extra-source` 只是关键展开件而非全量，全量需解 AAR / sources.jar」的留口**。
> 原有 `md3e-google-recovery-master.zip` 保持**逐位不变**，不破坏 `md3e-try` 已登记的 `recovery-SHA256SUMS.txt`；本包为独立增补归档。

## 已纠正的历史计数口误

- MDC `1.14.0` `docs/components/` 实为 **45 份**组件文档（非先前 README 口误的 46 份），外加 theming 文档 **5 份**（与 `md3e-try` 第 58 轮复核结论完全一致）。

## 解包目录总览（共 1,844 个原始条目 / 26,279,608 字节）

| 目录 | 源压缩包与 SHA256 前缀 | 文件数 | 原始体积 | 类型分布 |
|---|---|---:|---:|---|
| `mdc-android-1.14.0-full-java/` | `material-1.14.0-sources.jar` (`fde0310c43bd…`) | 454 | 5,136,906 B | java 453 / kt 0 / xml 0 |
| `mdc-android-1.14.0-full-aar/` | `material-1.14.0.aar` (`19e8fab43df6…`) | 652 | 5,078,142 B | java 0 / kt 0 / xml 646 |
| `compose-material3-1.5.0-full-sources/` | `material3-android-1.5.0-sources.jar` (`0766621e44a1…`) | 280 | 4,819,513 B | java 0 / kt 277 / xml 0 |
| `compose-material3-1.5.0-full-aar/` | `material3-android-1.5.0.aar` (`dd1754064381…`) | 97 | 5,573,298 B | java 0 / kt 0 / xml 90 |
| `compose-material3-1.6.0-alpha03-full-sources/` | `material3-android-1.6.0-alpha03-sources.jar` (`eaf722b50b26…`) | 298 | 5,009,986 B | java 0 / kt 295 / xml 0 |
| `graphics-shapes-1.1.0-full-sources/` | `graphics-shapes-android-1.1.0-sources.jar` (`18a867b1cf68…`) | 20 | 195,204 B | java 0 / kt 18 / xml 0 |
| `animation-core-1.13.1-full-sources/` | `animation-core-android-1.13.1-sources.jar` (`10361e98e451…`) | 43 | 466,559 B | java 0 / kt 40 / xml 0 |

## 包含的关键全量产物

- `mdc-android-1.14.0-full-java/`：全部 **453 份** MDC Java 源码（无需再解 jar，直接检索引用）
- `mdc-android-1.14.0-full-aar/res/`：合并后的 `values/values.xml`（974 KB）与全部 color / drawable / layout / anim XML
- `compose-material3-1.5.0-full-sources/`：Compose Material 3 `1.5.0` 稳定版完整 Kotlin 源码（直接核对 GA 与 `androidx-main` 的差异）
- `compose-material3-1.6.0-alpha03-full-sources/`：Compose Material 3 `1.6.0-alpha03` 完整源码（含 `FloatingToolbarFabTokens.kt`）
- `graphics-shapes-1.1.0-full-sources/` & `animation-core-1.13.1-full-sources/`：形状库与弹簧物理官方稳定源码

## 严守禁用规则

- 零 `@material/web`、零 `m3.material.io` Web Components、零 `md3.io` 网页版运行时。
- 全部文件均直接自官方 `dl.google.com` Maven AAR/JAR 无损展开，未修改、未格式化。

## 零联网校验方式

```bash
sha256sum -c SHA256SUMS
node verify-unpacked.mjs
```
