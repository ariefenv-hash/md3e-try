/**
 * containerField —— 容器级单一共享位移场（T0 / T4 的数学层）
 * ============================================================================
 * 【职责】纯计算，无 React / 无 DOM / 无 npm 依赖。容器把每个成员的形状注册进来，
 * 本模块在**采样之前**对全部成员的有符号距离场做平滑并集（smin），输出唯一一张
 * 位移图所用的法线与深度。融合颈部是合并后场的梯度副产品，**不手绘、不关键帧、
 * 不做吸附/引力状态机**（官方措辞为 paths start to blend / merge the shapes，
 * 不存在 pull / snap / attract / magnetic；几何位置不变）。
 *
 * 【择优整合 · 来源与证据层】
 *  - A 层：Apple `GlassEffectContainer(spacing:)` —— "As shapes near one another,
 *    their paths start to blend into one another. The higher the spacing, the sooner
 *    blending begins"；容器 spacing 大于内部布局 spacing 时静止即融合。
 *  - C 层：`iyinchao/liquid-glass-studio` (MIT) `src/shaders/lib/sdf.glsl` 的 IQ
 *    polynomial smin 与宽 epsilon 中心差分梯度；`liquid-glass-optical-spec`
 *    的 C1 连续性要求（与平坦内部相接处 smoothstep 淡出）；`k = 2 × spacing`
 *    与「融合组成员数和活动透镜数分开计数」属 C 层实现假设，不是官方数值。
 *  - 本文件把着色器/Skia 片元阶段的算法**等价翻译到 CPU 烘焙期光栅**，
 *    仅借数学与参数语义，不复制任何源码、不引入任何包。
 *
 * 【D 层诚实标注】这是 D 层 Web 光学材质增强（SVG feDisplacementMap 路线的
 * 烘焙期等价口径），不是 AOSP android-17.0.0_r1 源码真值，也不是 iOS 26 私有
 * API 的复刻。`spacing` 是「反应开始范围」，不是「合并距离阈值」。
 */
import type { GlassField, FieldShape } from './liquidGlassKernel';

/** IQ polynomial smooth minimum：C1 连续，颈部自然从间隙里长出来 */
export function smin(a: number, b: number, k: number): number {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - a) / k));
  return b + (a - b) * h - k * h * (1 - h);
}

/** 精确圆角矩形有符号距离场（内部为负）；坐标与位图同尺度（物理像素） */
export function sdfRoundedRect(px: number, py: number, s: FieldShape): number {
  const hx = s.w / 2, hy = s.h / 2;
  const qx = Math.abs(px - (s.x + hx)) - (hx - s.radius);
  const qy = Math.abs(py - (s.y + hy)) - (hy - s.radius);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
         Math.min(Math.max(qx, qy), 0) - s.radius;
}

/** 全部成员一次求并：采样前唯一一次合并 pass，不产生 N 棵 filter 树 */
export function mergedSdf(px: number, py: number, field: GlassField): number {
  const k = fieldBlendK(field);
  let d = sdfRoundedRect(px, py, field.members[0]);
  for (let i = 1; i < field.members.length; i++) {
    d = smin(d, sdfRoundedRect(px, py, field.members[i]), k);
  }
  return d;
}

/**
 * 融合系数：k = 2 × spacing（C 层推导）。union 语义对应 glassEffectUnion —— 无视
 * 距离把多个视图归入同一形状，这里只把 k 抬到足以让当前组合闭合，不做位移。
 */
export function fieldBlendK(field: GlassField): number {
  if (!field.members.length) return 0;
  const span = fieldSpan(field);
  return field.union ? Math.max(2, span) : Math.max(1, field.spacing * 2);
}

/** 组合包围盒对角线，作为 union 的尺度基准（纯几何，不读 DOM） */
function fieldSpan(field: GlassField): number {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of field.members) {
    x0 = Math.min(x0, m.x); y0 = Math.min(y0, m.y);
    x1 = Math.max(x1, m.x + m.w); y1 = Math.max(y1, m.y + m.h);
  }
  return Math.hypot(x1 - x0, y1 - y0);
}

/** 组合指纹：成员一动即变，纳入位移图与 filter 的缓存键（LRU 上限仍为 64） */
export function fieldFingerprint(field: GlassField | undefined): string {
  if (!field || !field.members.length) return '';
  const q = (n: number) => n.toFixed(2);
  return [
    field.members.length,
    field.spacing.toFixed(2),
    field.union ? 'u' : 's',
    ...field.members.map((m) => `${q(m.x)},${q(m.y)},${q(m.w)},${q(m.h)},${q(m.radius)}`),
  ].join(';');
}

/** smoothstep 的 C1 淡出：合并场与平坦内部相接处不撕出一圈可见环 */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)));
  return t * t * (3 - 2 * t);
}

/**
 * 宽 epsilon 中心差分梯度。精确圆角矩形 SDF 的梯度幅值会在中轴两侧两像素内
 * 出现 1→0→1，1px epsilon 会在每条胶囊中央留一条一像素零折射线；故 eps 取
 * clamp(bezel × 0.3, 1, 16)（C 层数值，与分辨率同尺度）。
 */
export function fieldGradient(
  px: number, py: number, field: GlassField, bezelPx: number,
): { nx: number; ny: number; dist: number } {
  const eps = Math.max(1, Math.min(16, bezelPx * 0.3));
  const dx = mergedSdf(px + eps, py, field) - mergedSdf(px - eps, py, field);
  const dy = mergedSdf(px, py + eps, field) - mergedSdf(px, py - eps, field);
  const len = Math.hypot(dx, dy) || 1;
  return { nx: dx / len, ny: dy / len, dist: mergedSdf(px, py, field) };
}

/** 融合组成员数与活动透镜数分开计数：成员上限属 C 层实现假设，不冒充官方约束 */
export const FIELD_MEMBER_CAP = 8;
