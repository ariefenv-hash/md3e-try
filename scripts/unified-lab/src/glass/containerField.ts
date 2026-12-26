/**
 * containerField —— 容器级单一共享位移场（IQ polynomial smin 数学层）
 * ============================================================================
 * 纯计算模块，无 React / 无 DOM / 无 npm 依赖。
 * 对应 Apple `GlassEffectContainer(spacing:)` 与 `glassEffectUnion` 的语义：
 * 在采样之前对全部成员的有符号距离场做平滑并集（smin），融合颈部是合并场梯度的
 * 自然副产品——不做手绘关键帧，也不建邻居引力/吸附状态机。
 */
import type { GlassField, FieldShape } from './liquidGlassKernel';

/** IQ polynomial smooth minimum：C1 连续，间隙处自然生出液态融合颈部 */
export function smin(a: number, b: number, k: number): number {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k));
  return b + (a - b) * h - k * h * (1 - h);
}

/** 精确圆角矩形有符号距离场（内部为负）；坐标与位移图同尺度（物理像素） */
export function sdfRoundedRect(px: number, py: number, s: FieldShape): number {
  const hx = s.w / 2;
  const hy = s.h / 2;
  const r = Math.min(s.radius, hx, hy);
  const qx = Math.abs(px - (s.x + hx)) - (hx - r);
  const qy = Math.abs(py - (s.y + hy)) - (hy - r);
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
    Math.min(Math.max(qx, qy), 0) -
    r
  );
}

/** 全部成员一次求并：采样前唯一一次合并 pass；同时返回硬并集供融合区度量复用 */
export function mergedSdfWithRaw(
  px: number,
  py: number,
  field: GlassField,
): { d: number; raw: number } {
  const k = fieldBlendK(field);
  let sd = sdfRoundedRect(px, py, field.members[0]);
  let d = sd;
  let raw = sd;
  for (let i = 1; i < field.members.length; i++) {
    sd = sdfRoundedRect(px, py, field.members[i]);
    d = smin(d, sd, k);
    if (sd < raw) raw = sd;
  }
  return { d, raw };
}

export function mergedSdf(px: number, py: number, field: GlassField): number {
  return mergedSdfWithRaw(px, py, field).d;
}

/** 融合系数：k = 2 × spacing；union 模式下把 k 抬至包围盒对角线尺度 */
export function fieldBlendK(field: GlassField): number {
  if (!field.members.length) return 0;
  const span = fieldSpan(field);
  return field.union ? Math.max(2, span) : Math.max(1, field.spacing * 2);
}

/** 组合包围盒对角线，用作 union 模式的尺度基准 */
function fieldSpan(field: GlassField): number {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const m of field.members) {
    x0 = Math.min(x0, m.x);
    y0 = Math.min(y0, m.y);
    x1 = Math.max(x1, m.x + m.w);
    y1 = Math.max(y1, m.y + m.h);
  }
  return Math.hypot(x1 - x0, y1 - y0);
}

/** 组合指纹：成员移动或 spacing/union 切换即变，纳入 LRU 缓存键 */
export function fieldFingerprint(field: GlassField | undefined): string {
  if (!field || !field.members.length) return '';
  const q = (n: number) => n.toFixed(1);
  return [
    field.members.length,
    field.spacing.toFixed(1),
    field.union ? 'u' : 's',
    ...field.members.map(
      (m) => `${q(m.x)},${q(m.y)},${q(m.w)},${q(m.h)},${q(m.radius)}`,
    ),
  ].join(';');
}

/** smoothstep C1 淡出：与平坦内部相接处不撕出硬环 */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)));
  return t * t * (3 - 2 * t);
}

/** 宽 epsilon 中心差分梯度，避开中轴 1px 零折射线 */
export function fieldGradient(
  px: number,
  py: number,
  field: GlassField,
  bezelPx: number,
): { nx: number; ny: number; dist: number; raw: number } {
  const eps = Math.max(1, Math.min(16, bezelPx * 0.3));
  const c = mergedSdfWithRaw(px, py, field);
  const dx = mergedSdfWithRaw(px + eps, py, field).d - mergedSdfWithRaw(px - eps, py, field).d;
  const dy = mergedSdfWithRaw(px, py + eps, field).d - mergedSdfWithRaw(px, py - eps, field).d;
  const len = Math.hypot(dx, dy) || 1;
  return { nx: dx / len, ny: dy / len, dist: c.d, raw: c.raw };
}

/** 融合组成员上限（与活动透镜 cap 独立计数） */
export const FIELD_MEMBER_CAP = 8;
