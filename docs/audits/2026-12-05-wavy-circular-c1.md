# Wavy CircularProgressIndicator 尖角跳变终态修复（2026-12-05）

## 问题
线上 `md3e-try` 的 Wavy Circular 活动弧仍使用 `M ... L ...` 折线连接 Morph LUT 采样点。真实 Chrome + Playwright 连续 100 帧检查：
- C1 join 折角 `55.36° ~ 84.47°`，平均 `74.98°`
- 帧间 >6° 跳变 `65/99`
- `L=84 / C=0`
- 离散曲率复核帧间 >6° 跳变 `75/99`

旧修复仅把折线二次拟合成 Hermite C，仍保留重采样点；采样点相对花形圆角滑动，峰值仍会跳动（中间态离散曲率 >6° 跳变 `29/99`）。

## 终态实现
`WavyCircularProgressDemo.tsx` 不再把轮廓离散成折线：
- `buildFlowerLut()` 保存 `Morph.asCubics(amp)` 的**原生 Cubic[]**
- 每条 Cubic 建等 t 弧长累计表，仅用于弧长 → 参数 t 反解
- `flowerSegmentD()` 定位 `startArc/stopArc` 所在 Cubic，用 `Cubic.split()` 裁切 `[t0,t1]` 子段，直接输出 `C` 命令
- 输出坐标改为 6 位小数，避免极短切片控制点被量化成伪尖角
- WavyLinear 同板块同步改为 C 命令，全量核查无 L 命令残留

## 真浏览器验证（Chrome 153 + Playwright）
终态产物连续 100 帧：

| 检查 | 旧线上 | 终态 |
|---|---:|---:|
| WavyCircular C1 maxJoin | 55.36°~84.47° | **0.00°~0.01°** |
| WavyCircular 帧间 >6° 跳变 | 65/99 | **0/99** |
| WavyCircular L / C 命令 | 84 / 0 | **0 / 41** |
| 离散曲率帧间 >6° 跳变 | 75/99 | **0/99** |
| WavyLinear L 命令 | 512 | **0** |
| pageerror | 0 | **0** |

证据：`docs/evidence/wavy-c1-native-final.json`、`docs/evidence/wavy-curvature-native-final.json`。

## 构建
`tsc --noEmit 0`、`eslint --max-warnings=0 0`、`Vite build 0`。部署产物入口 `index-DexrLuoE.js` / `index-DQSsSasI.css`。
