/**
 * Oklab 颜色插值 · 与 Compose `androidx.compose.ui.graphics.lerp` 同源
 * ============================================================
 * 第 66 轮 R66 第 2 项：把 `M3FabMenu.tsx` 的 sRGB 通道 lerp 升级为 Oklab lerp
 * （关闭 `docs/留口交付清单.md` §2.1）。**纯数学、零依赖、零 npm 包、零 CDN。**
 *
 * 【真源】Compose Material 3 **1.5.0 GA**
 *  `FloatingActionButtonMenu.kt` L65 `import androidx.compose.ui.graphics.lerp`、
 *  L582-584 `containerColor()`（`lerp(initialColor, finalColor, progress)`，
 *  默认 `primaryContainer → primary`）、L613-615 `iconColor()`
 *  （`onPrimaryContainer → onPrimary`）、L544 `color = containerColor(checkedProgress())`、
 *  L651 `ColorFilter.tint(color(checkedProgress()))`。
 *  `androidx.compose.ui.graphics.lerp` 在 **Oklab** 色彩空间做线性插值
 *  （Compose `ColorSpaces.Oklab`，Björn Ottosson Oklab 标准矩阵）。
 *
 * 【与仓内既有插值口径的区别（并列登记，不互相替换）】
 *  `dynamicColor.ts::linearized/delinearized` 用 **2.2 幂**，服务于
 *  `ArgbEvaluatorCompat`(MDC-Android 1.14.0) 的颜色过渡，本文件**不复用**；
 *  Oklab 转换采用标准 sRGB EOTF 分段曲线（0.04045 / 0.0031308、2.4 幂），
 *  与 Compose `ColorSpaces` 的 sRGB↔Oklab 变换一致。
 *
 * 【Web 适配】输入/输出沿用项目既有 `#rrggbb` HEX 记录格式（HEX 仍是真值格式，
 *  HSL 只作讲解辅助）；中间计算按 IEEE 754 双精度，末步四舍五入到 8bit。
 */

/** sRGB 分段 EOTF（标准 2.4 幂，非 ArgbEvaluatorCompat 的 2.2 近似） */
const srgbToLinear = (c: number) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
const linearToSrgb = (c: number) => c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;

export type Oklab = { L: number; a: number; b: number };

/** #rrggbb → 线性 sRGB → LMS' → Oklab（Oklab 标准正向矩阵） */
export function srgbHexToOklab(hex: string): Oklab {
  const h = hex.replace('#', '');
  const n = parseInt(h.slice(0, 6), 16);
  const r = srgbToLinear(((n >> 16) & 255) / 255);
  const g = srgbToLinear(((n >> 8) & 255) / 255);
  const b = srgbToLinear((n & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  };
}

/** Oklab → LMS' → 线性 sRGB → #rrggbb（Oklab 标准逆向矩阵） */
export function oklabToSrgbHex(c: Oklab): string {
  const l_ = c.L + 0.3963377774 * c.a + 0.2158037573 * c.b;
  const m_ = c.L - 0.1055613458 * c.a - 0.0638541728 * c.b;
  const s_ = c.L - 0.0894841775 * c.a - 1.2914855480 * c.b;
  const l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
  const ch = (v: number) => Math.round(Math.min(1, Math.max(0, linearToSrgb(v))) * 255);
  return '#' + [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
                -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
                -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s]
    .map(ch).map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** Compose `lerp(start, stop, fraction)` 的 Oklab 语义：在 Oklab 三轴上线性插值 */
export function lerpHexOklab(startHex: string, stopHex: string, fraction: number): string {
  const t = Math.min(1, Math.max(0, fraction));
  const x = srgbHexToOklab(startHex), y = srgbHexToOklab(stopHex);
  return oklabToSrgbHex({
    L: x.L + (y.L - x.L) * t,
    a: x.a + (y.a - x.a) * t,
    b: x.b + (y.b - x.b) * t,
  });
}

export const OKLAB_SOURCES = [
  'compose-material3-1.5.0-full-sources/.../FloatingActionButtonMenu.kt L65/L582-584/L613-615/L544/L651',
  'androidx.compose.ui.graphics.lerp · ColorSpaces.Oklab（Oklab 标准矩阵）',
] as const;
