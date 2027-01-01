# 缺口补齐与深挖对照表（2027-01-01）

对照远端两仓：`md3e-try` (`docs/reference/m3e-official/求索失联清单.md`) 与 `md3e-aosp-sources` (`README.md` 第三节 D 类、第四节 诚实缺口)。
严格遵循禁用项铁律：**零 `@material/web`、零 `m3.material.io` Web Components、零 `md3.io` 网页运行时**。

## 一、`求索失联清单.md` 补齐结果

| 原清单条目 | 原状态 | 本包状态 | 落盘路径 / 证明 |
|---|---|---|---|
| `docs/components/DockedToolbar.md`（MDC 源码仓） | ❌ jsdelivr 403 | ✅ **已补齐** | `01-mdc-missing-docs/1.14.0/components/DockedToolbar.md`（16,565 B，与 1.14.0 / master 双向逐字节一致）+ `DockedFloatingToolbars.md` + 全量 46 份组件文档 + theming 文档 |
| USTC 镜像里的现代 `androidx` 源码 | ❌ HEAD 停在 2019 | ✅ **已补齐** | `03-androidx-m3e-gaps/` 锁定 `androidx-main` `d7a195c70c7d`（2026-12-31）：完整 132 份 token、API 全文、核心组件源码、samples、carousel、ripple |
| MDC 全量 `lib/java/.../res/` XML | ⚠️ 未全量取得 | ✅ **补充取得** | `05-mdc-1.14.0-extra-source/` 补入 dockedtoolbar / floatingtoolbar / overflow / loadingindicator / button / carousel / progressindicator 的 Java 与 XML，叠加官方 Google Maven AAR |
| `android.googlesource.com` / `cs.android.com` | ❌ 403 | ✅ **已打通并拉取** | `04-aosp17-deep-backup/` 直接自 `android.googlesource.com` 取回 `android-17.0.0_r2` 与 `r1..r2` commit log / diff |
| `dl.google.com` / `maven.google.com` | ❌ 403 | ✅ **已打通并交叉互证** | `02-google-maven-official/`：MDC 1.14.0 AAR / sources.jar / pom 与腾讯云镜像 **64/64 SHA256 逐位一致**；并额外拉取 Compose M3 **1.5.0 稳定版**、**1.6.0-alpha03**、graphics-shapes **1.1.0**、animation-core **1.13.1** |

## 二、`md3e-aosp-sources` 诚实缺口补齐结果

| 原缺口条目 | 原状态 | 本包状态 | 落盘路径 |
|---|---|---|---|
| Compose M3 Wavy 三件（`WavyProgressIndicator.kt` / `LinearWavyProgressModifiers.kt` / `CircularWavyProgressModifiers.kt`） | ❌ 不在 AOSP manifest | ✅ **已补齐** | `03-androidx-m3e-gaps/wavy/`（且在 `material3-android-1.5.0-sources.jar` 中确认已转正） |
| `FabMenuBaselineTokens.kt` | ❌ A17 五仓零命中 | ✅ **已补齐** | `03-androidx-m3e-gaps/fabmenu/`（含 Primary/Secondary/Tertiary 容器 token 及 `FloatingActionButtonMenu.kt` + Samples） |
| MDC AAR 编译期合并资源 | ⚠️ `dl.google.com` 403 | ✅ **官方原件互证** | `02-google-maven-official/material/1.14.0/material-1.14.0.aar`（SHA256 `19e8fab4...` 与腾讯云副本完全一致） |
| D 类未 token 化取证缺口（`menu` / `tabs` / `textfield` / `timepicker` / `divider` / `carousel`） | ◇ 取证缺口 | ✅ **双源补齐** | Compose M3 132 份 `VERSION: 41.1.19` tokens + `carousel/` 9 文件（`Keylines.kt`, `Strategy.kt`）+ MDC 1.14.0 `MultiBrowseCarouselStrategy.java`、`TabLayout.java`、`TextInputLayout.java`、`ClockFaceView.java`、`MaterialDivider.java` |

## 三、深度备份新发现（超出原清单）

1. **`FloatingNavigationBar.kt` 已出现在 `androidx-main`**（`Copyright 2026`，211 行 / 9,966 B）：
   - 此前 `md3e-try/docs/M3E官方示范考证.md` 记录「floating navigation bar 在 M3E 中不存在（仅概念图）」，这在 2025 版规范中成立；
   - 但在 2026-12-31 的 `androidx-main` 中已落地 `FloatingNavigationBar.kt`（定义 `FloatingNavigationBarItem`），且**尚未进入** `1.5.0` 或 `1.6.0-alpha03` Maven 包，属于前沿主干实现。
2. **发现 `android-17.0.0_r2` 新修订**（原 `md3e-aosp-sources` 锁定在 `r1`）：
   - `RippleDrawable.java`：变更 +59 / -37 行（`04-aosp17-deep-backup/frameworks-base-r1-vs-r2/RippleDrawable.java.diff`）
   - `RippleAnimationSession.java`：变更 +5 / -6 行
   - `EdgeEffect.java`：变更 +34 / -14 行
   - `DisplayMetrics.java`：变更 +28 / -23 行
   - `RippleShader.java` 与 `StretchEffect.cpp` 在 r1 → r2 间逐位不变。
3. **`FloatingToolbarFabTokens.kt` 的版本边界**：
   - 在 Compose M3 `1.5.0` 稳定版 `sources.jar` 中无此文件；在 `1.6.0-alpha03` 与 `androidx-main` 中已存在（VERSION 41.1.19）。
4. **`platform/frameworks/libs/systemui` Android 17 模块树**：
   - 已索引 `mechanics`、`animationlib`、`surfaceeffects`、`dynamiccolors`、`msdllib`、`monet`、`toruslib`、`weathereffects` 等 25 个子模块树。
5. **官方 `android/snippets` Compose M3 代码片段 + `material-color-utilities` 最新主干**（Java + TypeScript `dynamiccolor/`）：
   - 已固化在 `06-compose-snippets-and-mcu/`，便于与网页端 ColorSpec2025/2026 移植逐行比对。


---

## 回灌校订（第 58 轮）

- 原文「全量 46 份组件文档」为口误，官方 `1.14.0` 的 `docs/components` 实为 **45 份** `.md`，另有 `docs/theming` 5 份，合计 50；已逐字节核对 45/45 与 5/5。
- `DockedToolbar.md` 的 16,565 B 与官方 `1.14.0` 及 `master` 两份均逐字节一致。
- 本表描述的是**外部取货环境**的补齐结果，不代表本沙盒出口已放行；通道状态见 `求索失联清单.md`。
