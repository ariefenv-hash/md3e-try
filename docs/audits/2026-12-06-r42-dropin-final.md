# 第 42 轮 · drop-in 全量核查收口（2026-12-06）

> 用户指令：「把一代、二代设计以及三代设计这两个仓库的 drop-in 工作都做好」。
> 本仓 `drop-in/` 自第 40 轮建立、第 41 轮修过别名回潮，本轮按「只需创建一个
> 子目录、复制文件过去就能直接调用」的标准做**全量核查 + 剩余摩擦清零**，
> 并与 MD1/MD2 仓第 51 轮同链验证。

## 一、核查结论（先答后改）

对 `drop-in/` 43 文件逐项扫描：

| 检查 | 结果 |
|---|---|
| 相对 import 解析 | 149 个，悬空 **0** ✅ |
| `@/` 别名残留 | **0** ✅ |
| `lucide-react` / 外部图标包 | **0**（只依赖 `react` / `react-dom`）✅ |
| `index.ts` 聚合导出 | 39 条，目标全部存在 ✅ |
| 孤岛文件 | 0 ✅ |
| `example.tsx` / `README.md` | 齐 ✅ |

**唯一未达标的是 `lib/publicPath.ts`**：它直接读 `import.meta.env.BASE_URL`，
裸宿主（无 `vite/client` 类型）编译报 `TS2339`。README 原先把它当成
「非 Vite 宿主请手工替换成 `''`」的边界写下来——但这**不是网页端极限**，
只是可以用运行时探测消掉的摩擦。按「取舍必须真到极限才可标注」的纪律，本轮修掉。

## 二、改动（零 AOSP 取值变化）

`lib/publicPath.ts` 改为宿主无关：

```
Vite 构建期 BASE_URL  →  无则读 <base href>  →  再无则空前缀
```

- 主仓 Vite 部署（`/md3e-try/`）下取值与旧版**逐值一致**；
- 非 Vite 宿主（webpack / esbuild / tsc 裸编译 / `file://`）零改动；
- `withBasePath()` 签名与全部调用点不变。

**修复前 / 修复后对照实证**（裸 tsconfig，无 `types`、无 Tailwind、无 alias）：

```
修复前：TS2339: Property 'env' does not exist on type 'ImportMeta'.   RC=1
修复后：tsc --noEmit RC=0 · vite build RC=0
```

三份逐字一致：`drop-in/lib/publicPath.ts`（仓库根）、
`src.zip → drop-in/lib/publicPath.ts`、`src.zip → aosp-ripple-port-web-src/src/lib/publicPath.ts`
（双份纪律，sha `88cf46f46aae…`）。

## 三、随包自检

新增 `drop-in/verify.mjs`：**零依赖** Node 脚本，复制到新项目后

```bash
node src/drop-in/verify.mjs
```

检查 43 文件齐备、149 个相对 import 闭合、0 别名、0 图标包、39 条聚合导出
目标存在、0 孤岛、publicPath 宿主无关。失败退出码 1。
脚本本身也进 `src.zip` 的 `drop-in/`，所以 `drop-in/` 从 43 → **44 文件**。

README 边界段同步改写：删去「非 Vite 宿主手工替换」，补自检命令；
Tailwind 仍如实列为**唯一剩余条件**（组件用原子类表达布局，宿主不装则无样式，
但编译与运行不受影响）。

## 四、八段验证链

1. **取值**：无改动；AOSP `android-17.0.0_r1` 唯一真源基准不动 ✅
2. **依赖闭合**：`verify.mjs` 工作区版 + 从 `src.zip` 解出的副本**双跑全绿** ✅
3. **双份一致**：publicPath 三份、verify.mjs 两份、README 两份逐字一致 ✅
4. **裸宿主类型**：修复前 1 错 → 修复后 `tsc --noEmit` RC=0 ✅
5. **裸宿主构建**：`vite build` RC=0（379.43 KB JS）✅
6. **浏览器**（Chrome 153 + Playwright）：挂点渲染、`withBasePath('x')==='x'`、
   `M3LoadingIndicator` SVG、`AospExpressiveSlider` 自定义 `role=slider`、
   **零原生 range**、键盘 `ArrowRight` 触发 `34%→35%` 联动、
   零外链 / 零请求失败 / 零 JS 错误 ✅
7. **归档**：`aosp-ripple-port-web-src.zip` 重打包，2813 → **2814 条目**，
   只换 3 处（2× publicPath + README）+ 加 1 处（verify.mjs），
   其余 2810 条目逐字节未动，`testzip()` 通过 ✅
8. **部署**：gh-pages 页脚 `aosp-ripple-port-src.zip` 同步至新 src.zip，
   `PACKAGE-INFO.txt` 同源，逐位核验 + Pages built ✅

两仓合并证据：`docs/verify-r51-browser.json`（MD1 仓）、
截图 `r51-md3e-bare.png`。

## 五、如实留口

- **Tailwind 是唯一剩余条件**，属有意保留的边界而非平台极限：
  958 处 `className` 原子类若改成内联 CSS 会形成第二份样式实现，
  与「单一真源」纪律冲突，故不强行消除，README 明确写出。
- **浏览器覆盖**为裸宿主典型路径 8 项断言，未遍历 26 个组件全部状态；
  线上主站的 157 按钮状态同样不在本轮范围。
- 本轮**未改 `dist/` 静态产物**：`publicPath.ts` 在 Vite 部署形态下取值逐值等价，
  线上 bundle 行为不变；若未来要求 bundle 与源码逐字同源，需整包重建 dist.zip。
- `inspect/src/aosp/*` 仍是第 36 轮历史定位快照，不在本轮双份口径内（沿用第 41 轮观察项）。
