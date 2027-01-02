/**
 * UnifiedFieldBench —— Route A P1 统一二维 SDF 场「线上对照展台」
 * ============================================================================
 * §74 Pages 整合：把消融四档从纯脚本变成 gh-pages 上可见、可切换的面板。
 *
 * 定位（重要）：这是**对照展台**，不是生产折射真源。全站开关/滑块/吸附态的
 * feDisplacementMap 仍走 liquidGlassKernel 的既有路径，未替换；本组件只把
 * unifiedField.ts 的四档场求值结果画到 Canvas 上，供肉眼核「盒体是否被削边、
 * 颈部法线是否连续」，对应已锁定的「不规整」定义。
 *
 * 数据层级：所有系数 [C] 工程量级，非 Apple / AOSP 官方数值。
 * 绘制用 Canvas 2D 逐像素，不引入 CSS 渐变、不引入新 DOM 描边层。
 */
import { useEffect, useRef, useState } from 'react';
import {
  buildBridges,
  noInvertLimit,
  unifiedGradient,
  type UFieldConfig,
  type UFieldShape,
} from '../glass/unifiedField';
import { fieldGradient, mergedSdfWithRaw, type GlassField } from '../glass/containerField';

const TIERS = [
  { id: 0, label: '档 0 · 补丁路线', note: 'mergedSdf：硬并集 + 事后细颈 + 挖腰补丁（现状）' },
  { id: 1, label: '档 1 · 硬 min', note: '统一二维场，无融合平滑' },
  { id: 2, label: '档 2 · 分组 smin', note: '相接对 union-find 成组，组内 smin 并入场值' },
  { id: 3, label: '档 3 · 全档', note: '+ noInvert 限幅 + 内凹腰写进 SDF，零 Math.pow' },
];

/** 三成员相接帧几何：与 verify-section74.cjs 完全一致，便于对照数值 */
const SHAPES: UFieldShape[] = [
  { x: 36.0, y: 36.0, w: 178.4, h: 178.0, radius: 88.98 },
  { x: 179.7, y: 44.9, w: 159.9, h: 160.1, radius: 79.93 },
  { x: 313.1, y: 56.9, w: 135.8, h: 136.1, radius: 67.94 },
];
const CFG: UFieldConfig = { window: 12, blend: 6, waist: 7.6 };
const BRIDGES = buildBridges(SHAPES, CFG);
const FIELD: GlassField = {
  members: SHAPES, spacing: 0, union: false,
  restrained: { window: 8, radius: 3.2, joinK: 3.2, merge: true,
    separation: 0, seam: 0, waist: 0.62 },
};

/** 档求值器：统一返回 (dist, nx, ny) */
function sample(tier: number, x: number, y: number) {
  if (tier === 0) {
    const q = fieldGradient(x, y, FIELD, 12);
    return { dist: mergedSdfWithRaw(x, y, FIELD).d, nx: q.nx, ny: q.ny };
  }
  const cfg = tier === 1 ? { ...CFG, blend: 0, waist: 0 }
    : tier === 2 ? { ...CFG, waist: 0 } : CFG;
  const br = tier === 1 ? undefined : BRIDGES;
  const g = unifiedGradient(x, y, SHAPES, cfg, br);
  return { dist: g.dist, nx: g.nx, ny: g.ny };
}

/** 沿融合带量法线角一阶导 p95（与验收脚本同口径） */
function bandP95(tier: number): number {
  const dd: number[] = [];
  let prev: number | null = null;
  const cfg = tier === 1 ? { ...CFG, blend: 0, waist: 0 }
    : tier === 2 ? { ...CFG, waist: 0 } : CFG;
  const br = tier === 1 ? undefined : BRIDGES;
  for (let i = 0; i < 400; i++) {
    const x = 150 + i * 0.9, y = 125;
    const g = tier === 0 ? fieldGradient(x, y, FIELD, 12)
      : unifiedGradient(x, y, SHAPES, cfg, br);
    const a = Math.atan2(g.ny, g.nx);
    if (prev !== null) {
      let d = Math.abs(a - prev);
      if (d > Math.PI) d = 2 * Math.PI - d;
      dd.push(d);
    }
    prev = a;
  }
  dd.sort((a, b) => a - b);
  return dd[Math.floor(dd.length * 0.95)] ?? 0;
}

const W = 460, H = 250, SCALE = 1.0;

/** 最小主题契约：与 App 的 resolveTheme 返回值同形，不耦合具体调色实现 */
interface BenchTheme { surface: string; onSurface: string; onSurfaceVariant: string; outline: string; }

export default function UnifiedFieldBench({ theme }: { theme: BenchTheme }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tier, setTier] = useState(3);
  const [p95, setP95] = useState(0);

  useEffect(() => {
    const cv = canvasRef.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // 背景：细网格（Canvas 线条，非 CSS 渐变）
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < W; gx += 24) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
    for (let gy = 0; gy < H; gy += 24) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

    const img = ctx.createImageData(Math.round(W * SCALE), Math.round(H * SCALE));
    const data = img.data;
    const bezel = 12;
    for (let py = 0; py < H * SCALE; py += 1) {
      for (let px = 0; px < W * SCALE; px += 1) {
        // 场坐标：把几何整体平移到画布中央偏左
        const fx = px / SCALE + 10, fy = py / SCALE + 6;
        const q = sample(tier, fx, fy);
        const i = (Math.round(py) * Math.round(W * SCALE) + Math.round(px)) * 4;
        const depth = -q.dist;
        if (depth > bezel) {
          // 内部：按深度淡蓝，越深越沉
          const v = Math.min(1, depth / 90);
          data[i] = Math.round(28 + 18 * (1 - v));
          data[i + 1] = Math.round(48 + 26 * (1 - v));
          data[i + 2] = Math.round(72 + 34 * (1 - v));
        } else if (depth >= 0) {
          // 轮廓折射带：用位移法线着色（对应 feDisplacementMap 的 R/G 通道）
          const d = depth / bezel;
          const mag = (1 - d) * (1 - d);
          const lim = noInvertLimit(depth, 20);
          const m = tier === 3 ? Math.min(mag, lim / 20) : mag;
          data[i] = Math.round(128 - q.nx * m * 127);
          data[i + 1] = Math.round(128 - q.ny * m * 127);
          data[i + 2] = Math.round(178 + 40 * m);
        } else {
          data[i] = 13; data[i + 1] = 17; data[i + 2] = 23;
        }
        data[i + 3] = 255;
      }
    }
    // 用临时 canvas 把 ImageData 贴回（避免 putImageData 覆盖 dpr 变换）
    const tmp = document.createElement('canvas');
    tmp.width = Math.round(W * SCALE); tmp.height = Math.round(H * SCALE);
    tmp.getContext('2d')!.putImageData(img, 0, 0);
    ctx.drawImage(tmp, 0, 0, W, H);

    // 稀疏法线箭头：只在轮廓带内画，直观显示「颈部法线是否连续」
    ctx.strokeStyle = 'rgba(255,238,170,0.72)';
    ctx.lineWidth = 1;
    for (let fy = 14; fy < H; fy += 18) {
      for (let fx = 14; fx < W; fx += 18) {
        const q = sample(tier, fx + 10, fy + 6);
        const depth = -q.dist;
        if (depth < 0 || depth > bezel * 0.9) continue;
        const x = fx, y = fy;
        ctx.beginPath();
        ctx.moveTo(x - q.nx * 5, y - q.ny * 5);
        ctx.lineTo(x + q.nx * 5, y + q.ny * 5);
        ctx.stroke();
      }
    }
    // 成员几何框（真实边界参照，Canvas 描边而非玻璃层）
    ctx.strokeStyle = 'rgba(120,220,255,0.22)';
    ctx.setLineDash([4, 4]);
    for (const s of SHAPES) {
      ctx.strokeRect(s.x - 10, s.y - 6, s.w, s.h);
    }
    ctx.setLineDash([]);
    setP95(bandP95(tier));
  }, [tier]);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <h2 className="font-display text-2xl font-bold tracking-tight"
          style={{ color: theme.onSurface }}>
          Route A · 统一二维 SDF 场消融对照
        </h2>
        <p className="text-sm leading-relaxed"
          style={{ color: theme.onSurfaceVariant }}>
          把「一维轮廓 + SDF 补丁」双真源逐档消融为单一 2D 场。暖色环带是折射边缘，
          淡黄短线是法线方向；虚线框是成员真实几何，用来核「盒体周边是否被削边、扁平化」。
          <span style={{ color: theme.outline }}>（[C] 工程量级参数，非官方渲染数值）</span>
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {TIERS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTier(t.id)}
            className="rounded-full px-4 py-1.5 text-xs font-medium transition-colors"
            style={{
              background: tier === t.id ? theme.onSurface : 'rgba(128,128,128,0.12)',
              color: tier === t.id ? theme.surface : theme.onSurfaceVariant,
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl"
        style={{ border: `1px solid ${theme.outline}` }}>
        <canvas
          ref={canvasRef}
          style={{ width: '100%', height: 'auto', display: 'block' }}
          aria-label="统一二维 SDF 场四档消融可视化"
        />
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-xs"
        style={{ color: theme.onSurfaceVariant }}>
        <span>{TIERS[tier].note}</span>
        <span>融合带法线角一阶导 p95：<b style={{ color: theme.onSurface }}>{p95.toFixed(4)} rad</b></span>
        <span>相接对：{BRIDGES.length} · noInvert 限幅 {tier === 3 ? '开' : '关'}</span>
        <span>全程零 Math.pow · 零 CSS 渐变</span>
      </div>

      <p className="text-xs leading-relaxed"
        style={{ color: theme.outline }}>
        诚实留口：四档实测融合带一阶导 p95 约 0.0024–0.0041 rad，收益量级极小；
        只换场求值函数不足以解决「不规整」，真因仍在轮廓压成圆 / mask 与场两套零等值线 / filter 无外扩。
        本展台仅为对照，全站组件折射仍走既有生产路径。
      </p>
    </div>
  );
}
