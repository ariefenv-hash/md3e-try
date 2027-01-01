# 设计资料来源副本（只读）

来源：`https://github.com/emilkowalski/skills` main `3ee2f065beba5b627beba0217d79d17b9c2a8423`（MIT）。
另一份参考资料《Refactoring UI》（Adam Wathan、Steve Schoger）为受版权保护的 PDF，
**只做本地全文提取用于判断，不入库、不复制原文**；其结论已概括进
[`../../设计纪律增补.md`](../../设计纪律增补.md)。

## 收录口径

原仓 40 份文档全部读取过，这里只留**会被增补文档直接引用、且下一实例需要离线核查**的 14 份：

| 文件 | 用途 |
|---|---|
| `upstream__README.md` | 原仓 README：18 个 skill 的定位、合并说明、「Agents don't have great taste」 |
| `ui-cheatsheet.md` / `performance-cheatsheet.md` | 可直接升为静态断言的条目 |
| `skills_improve-animations__SKILL.md` | 六种用法与「是否改代码」边界 |
| `skills_improve-animations__RULES.md` | 八类规则与精确数值 |
| `skills_improve-animations__REVIEW.md` | 十项不可谈判标准、Block/Approve |
| `skills_improve-animations__INTERRUPT.md` / `__PERFORMANCE.md` | 打断检查、掉帧诊断 |
| `skills_learn-taste__SKILL.md` | 五条硬规则 |
| `skills_break-ui__CATALOG.md` / `skills_fix-layout-shift__CATALOG.md` | 最坏数据 / 布局位移用例（后续步骤用） |
| `skills_animation-vocabulary__SKILL.md` / `skills_choreograph__SKILL.md` | 术语表 / 编排（后续步骤用） |
| `skills_emil-design-eng__SKILL.md` | 主 skill 的构建序列与 Never Ship |

文件名把原路径的 `/` 平铺成 `_`（`skills/improve-animations/RULES.md` → `skills_improve-animations__RULES.md`），
避免子目录层级；内容逐字节等于原仓对应 blob，未改写。

`SHA256SUMS` 与 `docs/verify-discipline.mjs` 的第 ⑥ 项联动，可复跑校验。
本目录属**旁证材料**，不是 AOSP/MDC 真源，裁决优先级低于 `docs/reference/` 下的源码副本。
