"use client";
/**
 * OpticalMediumBench —— 真实物理介质光谱色散台、长虹玻璃样品与 ScrollEdgeEffect
 * ============================================================================
 * 1. 基于 Schott / refractiveindex.info 数据的 5 种光学介质（H₂O / N-BK7 / 蓝宝石 / SF11 / 金刚石）；
 * 2. 实时 DPR 感知 Canvas2D 光路追踪：绘制真实剖面、Schlick Fresnel 反射射线、
 *    Cauchy 方程 7 色光谱扇面（656nm → 405nm）及全反射临界角 θ_c 提示；
 * 3. 三联实时折射样品窗：Fluted 长虹条纹玻璃 / Cauchy 非对称色散棱镜条 / Dome 抛物放大圆顶；
 * 4. iOS 26 ScrollEdgeEffect（.soft / .hard）× MD3e 滚动列表联动预览。
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { hexToRgbaWave, hexWithAlpha, type M3ThemeTokens } from '../aosp/dynamicColor';
import type { DessertOptions, GlassMaterial } from '../glass/dessertTheme';
import { GlassSurface } from '../glass/GlassSurface';
import { prefersReducedMotion, type GlassProfile } from '../glass/liquidGlassKernel';
import {
  computeChannelScales,
  computeSpectralRays,
  criticalAngleDeg,
  fresnelR0,
  OPTICAL_MEDIA_LIST,
  OPTICAL_PROFILES,
  schlickFresnel,
  type OpticalMediumId,
  type OpticalMediumPreset,
} from '../glass/opticalMedia';
import { Bookmark, Heart, Mail, Share2, Star } from '../icons';
import { AospExpressiveSlider } from './AospExpressiveSlider';
import type { LabConfigState } from './InteractiveLab';
import { M3SegmentedGroup } from './m3/M3Primitives';
import { SHADOW, SHAPE } from './m3GalleryShared';

export interface OpticalMediumBenchProps {
  theme: M3ThemeTokens;
  config: LabConfigState;
  material: GlassMaterial;
  dessert: DessertOptions;
  medium: OpticalMediumPreset;
  onMediumChange: (id: OpticalMediumId) => void;
  lensProfile: GlassProfile;
  onLensProfileChange: (p: GlassProfile) => void;
  backdropVisual: React.ReactNode;
}

const MEDIUM_OPTIONS = OPTICAL_MEDIA_LIST.map((m) => ({
  value: m.id,
  label: `${m.name} (${m.formula})`,
}));

const PROFILE_OPTIONS = OPTICAL_PROFILES.map((p) => ({
  value: p.id,
  label: p.label,
}));

const SCROLL_EDGE_OPTIONS: { value: 'soft' | 'hard'; label: string }[] = [
  { value: 'soft', label: '.soft 柔边渐进' },
  { value: 'hard', label: '.hard 清晰切界' },
];

const EDGE_DEMO_ITEMS = [
  { title: 'N-BK7 冕牌光学玻璃', meta: 'nd 1.5168 · Vd 64.17', icon: Star },
  { title: 'SF11 高色散重火石', meta: 'nd 1.7847 · Vd 25.76', icon: Bookmark },
  { title: 'Al₂O₃ 蓝宝石晶体', meta: 'nd 1.7680 · Vd 72.20', icon: Heart },
  { title: 'C 金刚石八面体', meta: 'nd 2.4170 · θc 24.4°', icon: Star },
  { title: 'Fluted 建筑长虹条纹', meta: 'Sinusoidal Rib · 16px', icon: Share2 },
  { title: 'M3E FastSpatial 弹簧', meta: 'k=800 · ζ=0.60', icon: Mail },
  { title: 'ScrollEdgeEffect 渐进', meta: 'Layer 1 Glass · Layer 3 Crisp', icon: Bookmark },
];

/** 实时 Snell / Cauchy / Fresnel 2D 光路与光谱色散 Canvas */
function RayTraceCanvas({
  medium,
  profile,
  thetaIDeg,
  theme,
}: {
  medium: OpticalMediumPreset;
  profile: GlassProfile;
  thetaIDeg: number;
  theme: M3ThemeTokens;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const snapshotRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    const snapshot = snapshotRef.current;
    if (!canvas || !host || !snapshot) return;
    let raf = 0;
    let phase = 0;
    const reduced = prefersReducedMotion();

    const draw = () => {
      const rect = host.getBoundingClientRect();
      const w = Math.max(280, Math.round(rect.width));
      const h = Math.max(220, Math.round(rect.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // 背景：低噪光学暗室底板（在浅色主题下采用深靛光学台以突出 7 色真实光谱）
      ctx.fillStyle = theme.isDark ? '#0b0e17' : '#121726';
      ctx.fillRect(0, 0, w, h);

      // 精细毫米参考网格
      ctx.strokeStyle = 'rgba(255,255,255,0.055)';
      ctx.lineWidth = 1;
      for (let gx = 24; gx < w; gx += 24) {
        ctx.beginPath();
        ctx.moveTo(gx + 0.5, 0);
        ctx.lineTo(gx + 0.5, h);
        ctx.stroke();
      }
      for (let gy = 24; gy < h; gy += 24) {
        ctx.beginPath();
        ctx.moveTo(0, gy + 0.5);
        ctx.lineTo(w, gy + 0.5);
        ctx.stroke();
      }

      // 玻璃截面几何（居中于下半区）
      const cx = w * 0.5;
      const topY = h * 0.44;
      const slabW = Math.min(w * 0.72, 460);
      const slabH = h * 0.42;
      const leftX = cx - slabW / 2;
      const rightX = cx + slabW / 2;
      const botY = topY + slabH;

      // 依据当前 profile 绘制真实截面轮廓
      ctx.beginPath();
      if (profile === 'fluted') {
        ctx.moveTo(leftX, topY + 6);
        const ribs = 14;
        const step = slabW / ribs;
        for (let i = 0; i < ribs; i++) {
          const sx = leftX + i * step;
          ctx.quadraticCurveTo(sx + step * 0.5, topY - 12, sx + step, topY + 6);
        }
        ctx.lineTo(rightX, botY);
        ctx.lineTo(leftX, botY);
      } else if (profile === 'dome') {
        ctx.moveTo(leftX, topY + 18);
        ctx.quadraticCurveTo(cx, topY - 30, rightX, topY + 18);
        ctx.lineTo(rightX, botY);
        ctx.lineTo(leftX, botY);
      } else if (profile === 'convex') {
        ctx.moveTo(leftX, topY + 12);
        ctx.bezierCurveTo(leftX + slabW * 0.25, topY - 18, rightX - slabW * 0.25, topY - 18, rightX, topY + 12);
        ctx.lineTo(rightX, botY);
        ctx.lineTo(leftX, botY);
      } else if (profile === 'rim') {
        ctx.moveTo(leftX, topY + 14);
        ctx.quadraticCurveTo(leftX + 26, topY, leftX + 68, topY);
        ctx.lineTo(rightX - 68, topY);
        ctx.quadraticCurveTo(rightX - 26, topY, rightX, topY + 14);
        ctx.lineTo(rightX, botY);
        ctx.lineTo(leftX, botY);
      } else {
        // squircle 平顶超椭圆
        ctx.moveTo(leftX, topY + 16);
        ctx.bezierCurveTo(leftX + 6, topY + 2, leftX + 22, topY, leftX + 46, topY);
        ctx.lineTo(rightX - 46, topY);
        ctx.bezierCurveTo(rightX - 22, topY, rightX - 6, topY + 2, rightX, topY + 16);
        ctx.lineTo(rightX, botY);
        ctx.lineTo(leftX, botY);
      }
      ctx.closePath();

      // 填充真实玻璃光学介质底色（基于介质折射率调节通透微光）
      const fillAlpha = Math.min(0.24, 0.08 + (medium.nd - 1.2) * 0.09);
      ctx.fillStyle = `rgba(180, 215, 255, ${fillAlpha.toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(220, 238, 255, 0.48)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // 法线虚线
      ctx.save();
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, topY - 82);
      ctx.lineTo(cx, botY + 18);
      ctx.stroke();
      ctx.restore();

      // 计算入射线（左上入射至 (cx, hitY)）
      const hitY = profile === 'dome' ? topY - 6 : profile === 'convex' ? topY - 4 : topY;
      const thetaRad = (thetaIDeg * Math.PI) / 180;
      const rayLenIn = Math.min(w * 0.42, 165);
      const inX = cx - Math.sin(thetaRad) * rayLenIn;
      const inY = hitY - Math.cos(thetaRad) * rayLenIn;

      // 白色入射光束 + 光子流动虚线
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 2.6;
      ctx.shadowColor = 'rgba(255,255,255,0.65)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(inX, inY);
      ctx.lineTo(cx, hitY);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.setLineDash([6, 16]);
      ctx.lineDashOffset = -phase;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(inX, inY);
      ctx.lineTo(cx, hitY);
      ctx.stroke();
      ctx.restore();

      // Fresnel 反射射线（透明度严格由 Schlick R(θ) 驱动）
      const refl = schlickFresnel(medium.nd, thetaRad);
      const refX = cx + Math.sin(thetaRad) * (rayLenIn * 0.85);
      const refY = hitY - Math.cos(thetaRad) * (rayLenIn * 0.85);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${Math.max(0.1, refl * 0.98).toFixed(3)})`;
      ctx.lineWidth = 1 + refl * 2.2;
      ctx.beginPath();
      ctx.moveTo(cx, hitY);
      ctx.lineTo(refX, refY);
      ctx.stroke();
      ctx.restore();

      // 真实 Cauchy 7 色光谱折射扇面（在玻璃内部以 4.5× 视觉扇角呈现清晰分色差异）
      const rays = computeSpectralRays(medium, thetaIDeg);
      const dRay = rays[2]; // d 黄绿基准线
      const exitY = botY;
      const travelY = exitY - hitY;
      const cAngle = criticalAngleDeg(medium.nd);

      rays.forEach((r) => {
        // 放大相对于 d 线的色散角差，确保真实阿贝数差异（SF11 vs 蓝宝石）一目了然
        const delta = r.thetaTRad - dRay.thetaTRad;
        const visualAngle = r.thetaTRad + delta * 18;
        const exX = cx + Math.tan(visualAngle) * travelY;

        ctx.save();
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = 0.88;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(cx, hitY);
        ctx.lineTo(exX, exitY);
        ctx.stroke();

        // 若入射角大于临界角则在底面发生内全反射示意（否则继续穿出）
        if (thetaIDeg > cAngle * 1.15 && r.wavelengthNm < 560) {
          const bounceX = exX + Math.tan(visualAngle) * (travelY * 0.52);
          ctx.globalAlpha = 0.46;
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.moveTo(exX, exitY);
          ctx.lineTo(bounceX, exitY - travelY * 0.52);
          ctx.stroke();
        } else {
          const outX = exX + Math.sin(thetaRad + delta * 26) * 44;
          const outY = exitY + Math.cos(thetaRad + delta * 26) * 44;
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          ctx.moveTo(exX, exitY);
          ctx.lineTo(outX, outY);
          ctx.stroke();
        }
        ctx.restore();
      });

      // 入射点聚光亮点
      ctx.beginPath();
      ctx.arc(cx, hitY, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      // 角标文字（克制极简，仅标注真实光学读数）
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.font = '500 11px "Recursive", ui-monospace, monospace';
      ctx.fillText(`AIR n=1.000`, 14, 22);
      ctx.fillText(`${medium.formula} nd=${medium.nd.toFixed(4)} · Vd=${medium.abbeVd}`, 14, h - 14);
      ctx.textAlign = 'right';
      ctx.fillText(`θi=${thetaIDeg.toFixed(0)}°  θt=${dRay.thetaTDeg.toFixed(1)}°`, w - 14, 22);
      ctx.fillText(`Fresnel R=${(refl * 100).toFixed(1)}% · θc=${cAngle.toFixed(1)}°`, w - 14, h - 14);
      ctx.textAlign = 'left';

      ctx.restore();
    };

    /* §59 净增量适配：光路动画只在视口内、且页面正在交互时流动。
       实测：785×419 的光路 canvas 每帧上屏会把静止 rAF 从 16.7ms 拖到 66.7ms
       （P1 运行时 F 项「静止不拖帧」契约）。静止后把最后一帧固化为静态快照
       <img> 顶替 canvas 上屏（画面完全一致、零闪烁），canvas 停绘且退出合成；
       任何滚动/指针/键盘/参数变化立即恢复流动，符合「静止不空转」口径。 */
    const IDLE_MS = 400;
    let visible = true;
    let frozen = false;
    let lastActivity = performance.now();
    const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };
    const freeze = () => {
      stop();
      if (frozen) return;
      frozen = true;
      try { snapshot.src = canvas.toDataURL('image/png'); } catch { /* 画布已绘制，忽略编码异常 */ }
      canvas.style.display = 'none';
      snapshot.style.display = 'block';
      canvas.dataset.md3eRayIdle = '1';
    };
    const thaw = () => {
      if (frozen) {
        frozen = false;
        snapshot.style.display = 'none';
        canvas.style.display = '';
        delete canvas.dataset.md3eRayIdle;
      }
    };
    const tick = () => {
      phase = (phase + 0.55) % 22;
      draw();
      if (!reduced && visible && performance.now() - lastActivity < IDLE_MS) {
        raf = requestAnimationFrame(tick);
      } else {
        freeze();
      }
    };
    const start = () => {
      if (!reduced && visible && !raf) { thaw(); raf = requestAnimationFrame(tick); }
    };
    const bump = () => {
      const now = performance.now();
      if (now - lastActivity < MIN_BUMP_GAP_MS) return;
      lastActivity = now;
      if (frozen) thaw();
      start();
    };
    /* 不监听 scroll：Chromium scroll anchoring 在 canvas 冻结/解冻切换时会
       补偿布局、自己派发 scroll 事件，若拿它续命会形成「冻结→锚定→解冻」死循环。
       只认真实输入（滚轮/指针/触摸/键盘），并设最短刷新间隔防事件洪泛。 */
    const MIN_BUMP_GAP_MS = 120;
    const ACTIVITY = ['pointermove', 'pointerdown', 'wheel', 'touchstart', 'keydown'] as const;
    ACTIVITY.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    thaw();
    draw();
    start();

    const ro = new ResizeObserver(() => { if (!frozen) draw(); });
    ro.observe(host);
    const io = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => {
          visible = entry.isIntersecting;
          if (visible) bump(); else freeze();
        }, { rootMargin: '120px' })
      : null;
    io?.observe(host);
    return () => {
      stop();
      thaw();
      ACTIVITY.forEach((e) => window.removeEventListener(e, bump));
      io?.disconnect();
      ro.disconnect();
    };
  }, [medium, profile, thetaIDeg, theme.isDark]);

  return (
    <div ref={hostRef} className="relative h-[260px] w-full overflow-hidden rounded-2xl border border-white/10">
      <canvas ref={canvasRef} className="block h-full w-full" aria-label="实时 Snell 与 Cauchy 光谱色散光路图" />
      <img ref={snapshotRef} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full" style={{ display: 'none' }} />
    </div>
  );
}

export const OpticalMediumBench: React.FC<OpticalMediumBenchProps> = ({
  theme,
  config,
  material,
  dessert,
  medium,
  onMediumChange,
  lensProfile,
  onLensProfileChange,
  backdropVisual,
}) => {
  const [thetaIDeg, setThetaIDeg] = useState(48);
  const [edgeStyle, setEdgeStyle] = useState<'soft' | 'hard'>('soft');
  const [scrolled, setScrolled] = useState(true);

  const wave = hexToRgbaWave(theme.primary, 0.24);
  const sparkle = { r: 1, g: 1, b: 1, a: config.sparkleAlpha };

  const activeDispersion = Math.max(0.06, dessert.dispersion * medium.dispersionBoost);
  const channelScales = useMemo(
    () => computeChannelScales(medium, activeDispersion),
    [medium, activeDispersion],
  );
  const r0 = fresnelR0(medium.nd);
  const cAngle = criticalAngleDeg(medium.nd);
  const refl = schlickFresnel(medium.nd, (thetaIDeg * Math.PI) / 180);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl space-y-2">
          <h2
            className="font-display text-2xl font-bold tracking-tight"
            style={{ color: theme.onSurface }}
          >
            真实光学介质光谱台 · 长虹玻璃与 ScrollEdgeEffect
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: theme.onSurfaceVariant }}>
            基于 Schott 光学玻璃与 Cauchy 色散方程{' '}
            <code className="font-mono text-xs">n(λ)=A+B/λ²+C/λ⁴</code>{' '}
            计算非对称 R/G/B 通道折射比，切换介质即可同步改变本区样品及上方光学透镜圆盘的真实色散与弯曲力度。
          </p>
        </div>
      </div>

      {/* 主光路与实时介质调控台（Layer 3 容器，内部无嵌套模糊） */}
      <GlassSurface
        tier="card"
        material={material}
        theme={theme}
        dessert={dessert}
        radius={SHAPE.extraLarge}
        refraction="never"
        className="p-5 sm:p-6 space-y-5"
        style={{ boxShadow: SHADOW.level1 }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <M3SegmentedGroup
            theme={theme}
            ariaLabel="真实光学介质预设"
            options={MEDIUM_OPTIONS}
            value={medium.id}
            onChange={onMediumChange}
            rippleMode={config.mode}
            compact
          />
          <M3SegmentedGroup
            theme={theme}
            ariaLabel="透镜截面剖面"
            options={PROFILE_OPTIONS}
            value={lensProfile}
            onChange={onLensProfileChange}
            rippleMode={config.mode}
            compact
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-8">
            <RayTraceCanvas
              medium={medium}
              profile={lensProfile}
              thetaIDeg={thetaIDeg}
              theme={theme}
            />
          </div>

          <div className="lg:col-span-4 space-y-4">
            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-lg font-semibold" style={{ color: theme.onSurface }}>
                  {medium.name} · {medium.formula}
                </h3>
                <span className="font-mono text-xs tabular-nums" style={{ color: theme.primary }}>
                  Vd {medium.abbeVd.toFixed(1)}
                </span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: theme.onSurfaceVariant }}>
                {medium.note}
              </p>
            </div>

            <AospExpressiveSlider
              size="xs"
              compact
              emphasis
              label="入射角 θi (Snell / Fresnel)"
              value={thetaIDeg}
              min={0}
              max={82}
              step={1}
              unit="°"
              accentHex={theme.primary}
              theme={theme}
              mode={config.mode}
              waveColor={wave}
              sparkleColor={sparkle}
              onChange={setThetaIDeg}
            />

            <div
              className="grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-3.5 text-[11px]"
              style={{ borderColor: hexWithAlpha(theme.outlineVariant, 0.55) }}
            >
              <div>
                <div style={{ color: theme.onSurfaceVariant }}>正入射 R₀ / 当前 R(θ)</div>
                <div className="font-mono tabular-nums font-semibold mt-0.5" style={{ color: theme.onSurface }}>
                  {(r0 * 100).toFixed(1)}% / {(refl * 100).toFixed(1)}%
                </div>
              </div>
              <div>
                <div style={{ color: theme.onSurfaceVariant }}>全反射临界角 θc</div>
                <div className="font-mono tabular-nums font-semibold mt-0.5" style={{ color: theme.onSurface }}>
                  {cAngle.toFixed(1)}°
                </div>
              </div>
              <div className="col-span-2">
                <div style={{ color: theme.onSurfaceVariant }}>Cauchy 非对称 R / G / B 位移比</div>
                <div className="font-mono tabular-nums font-semibold mt-0.5" style={{ color: theme.onSurface }}>
                  [{channelScales[0].toFixed(3)}, {channelScales[1].toFixed(3)}, {channelScales[2].toFixed(3)}]
                </div>
              </div>
            </div>
          </div>
        </div>
      </GlassSurface>

      {/* 三联创意折射样品 + ScrollEdgeEffect 渐进光学滚动边 */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* 左 8 列：Fluted / Cauchy Prism / Dome 实时折射样品窗（Layer 1 置于壁纸之上） */}
        <div
          className="lg:col-span-8 relative overflow-hidden rounded-[28px] border p-5 sm:p-6 min-h-[280px] flex flex-col justify-between gap-5"
          style={{ borderColor: theme.outlineVariant, boxShadow: SHADOW.level2 }}
        >
          <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
            {backdropVisual}
          </div>
          {/* 细腻排版标尺叠加，让长虹玻璃竖纹切割与球面放大畸变直观可辨 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 flex justify-between px-6 font-serif text-4xl sm:text-5xl font-bold tracking-tight select-none opacity-45"
            style={{ color: theme.isDark ? '#ffffff' : '#0f172a' }}
          >
            <span>OPTICS</span>
            <span>{medium.formula}</span>
            <span>MD3E</span>
          </div>

          <div className="relative z-10 grid gap-4 sm:grid-cols-3 h-full items-stretch">
            {/* 1. 长虹条纹玻璃 */}
            <GlassSurface
              tier="control"
              material={material === 'matte' ? 'liquid' : material}
              theme={theme}
              dessert={dessert}
              profile="fluted"
              ior={medium.nd}
              channelScales={channelScales}
              dispersion={activeDispersion * 0.75}
              radius={24}
              bezel={18}
              refractionStrength={Math.round(28 * medium.refractionMultiplier)}
              frost={0.05}
              refraction="always"
              surfaceTint={hexWithAlpha(theme.surface, theme.isDark ? 0.14 : 0.2)}
              className="p-4 flex flex-col justify-between min-h-[210px]"
            >
              <div
                className="text-xs font-semibold"
                style={{
                  color: theme.isDark ? '#fff' : '#0f172a',
                  textShadow: theme.isDark ? '0 1px 3px rgba(0,0,0,0.65)' : '0 1px 2px rgba(255,255,255,0.8)',
                }}
              >
                Fluted · 长虹条纹
              </div>
              <div
                className="font-mono text-[10px] tabular-nums"
                style={{
                  color: theme.isDark ? 'rgba(255,255,255,0.85)' : 'rgba(15,23,42,0.85)',
                }}
              >
                周期竖向柱面波纹 · 16px
              </div>
            </GlassSurface>

            {/* 2. 高色散棱镜条 */}
            <GlassSurface
              tier="control"
              material={material === 'matte' ? 'liquid' : material}
              theme={theme}
              dessert={dessert}
              profile="squircle"
              ior={medium.nd}
              channelScales={channelScales}
              dispersion={activeDispersion}
              finish="prism"
              radius={24}
              bezel={28}
              refractionStrength={Math.round(36 * medium.refractionMultiplier)}
              frost={0.02}
              refraction="always"
              surfaceTint={hexWithAlpha(theme.surface, theme.isDark ? 0.1 : 0.16)}
              className="p-4 flex flex-col justify-between min-h-[210px]"
            >
              <div
                className="text-xs font-semibold"
                style={{
                  color: theme.isDark ? '#fff' : '#0f172a',
                  textShadow: theme.isDark ? '0 1px 3px rgba(0,0,0,0.65)' : '0 1px 2px rgba(255,255,255,0.8)',
                }}
              >
                Cauchy Prism · 棱镜条
              </div>
              <div
                className="font-mono text-[10px] tabular-nums"
                style={{
                  color: theme.isDark ? 'rgba(255,255,255,0.85)' : 'rgba(15,23,42,0.85)',
                }}
              >
                {medium.formula} · Vd {medium.abbeVd.toFixed(1)}
              </div>
            </GlassSurface>

            {/* 3. 抛物圆顶放大镜 */}
            <GlassSurface
              tier="control"
              material={material === 'matte' ? 'liquid' : material}
              theme={theme}
              dessert={dessert}
              profile="dome"
              corner="round"
              ior={medium.nd}
              channelScales={channelScales}
              dispersion={activeDispersion * 0.85}
              radius={999}
              bezel={36}
              refractionStrength={Math.round(42 * medium.refractionMultiplier)}
              frost={0.01}
              refraction="always"
              surfaceTint={hexWithAlpha(theme.surface, theme.isDark ? 0.08 : 0.14)}
              className="p-4 flex flex-col items-center justify-center text-center min-h-[210px]"
            >
              <div
                className="space-y-1 pointer-events-none"
                style={{
                  color: theme.isDark ? '#fff' : '#0f172a',
                  textShadow: theme.isDark ? '0 1px 4px rgba(0,0,0,0.7)' : '0 1px 3px rgba(255,255,255,0.85)',
                }}
              >
                <div className="text-xs font-semibold">Dome Loupe</div>
                <div className="font-mono text-[10px] tabular-nums opacity-85">
                  T=0.82 · n={medium.nd.toFixed(2)}
                </div>
              </div>
            </GlassSurface>
          </div>
        </div>

        {/* 右 4 列：iOS 26 ScrollEdgeEffect (.soft / .hard) × MD3e 滚动清单 */}
        <GlassSurface
          tier="card"
          material={material}
          theme={theme}
          dessert={dessert}
          radius={SHAPE.extraLarge}
          refraction="never"
          className="lg:col-span-4 relative overflow-hidden flex flex-col h-[280px]"
          style={{ boxShadow: SHADOW.level1 }}
        >
          {/* 顶部浮动液态玻璃滚动边栏 */}
          <div
            className="absolute inset-x-0 top-0 z-20 px-4 pt-3 pb-3 flex items-center justify-between gap-2 transition-all"
            style={{
              backgroundColor:
                edgeStyle === 'hard'
                  ? hexWithAlpha(theme.surface, theme.isDark ? 0.72 : 0.78)
                  : hexWithAlpha(theme.surface, theme.isDark ? 0.34 : 0.42),
              backdropFilter: scrolled
                ? edgeStyle === 'hard'
                  ? 'blur(12px) saturate(1.25)'
                  : 'blur(18px) saturate(1.38)'
                : 'none',
              WebkitBackdropFilter: scrolled
                ? edgeStyle === 'hard'
                  ? 'blur(12px) saturate(1.25)'
                  : 'blur(18px) saturate(1.38)'
                : 'none',
              borderBottom:
                edgeStyle === 'hard'
                  ? `1px solid ${hexWithAlpha(theme.outlineVariant, 0.9)}`
                  : '1px solid transparent',
              maskImage:
                edgeStyle === 'soft'
                  ? 'linear-gradient(to bottom, black 62%, transparent 100%)'
                  : 'none',
              WebkitMaskImage:
                edgeStyle === 'soft'
                  ? 'linear-gradient(to bottom, black 62%, transparent 100%)'
                  : 'none',
            }}
          >
            <span className="text-xs font-semibold whitespace-nowrap" style={{ color: theme.onSurface }}>
              ScrollEdgeEffect
            </span>
            <M3SegmentedGroup
              theme={theme}
              ariaLabel="滚动边缘模式"
              options={SCROLL_EDGE_OPTIONS}
              value={edgeStyle}
              onChange={setEdgeStyle}
              rippleMode={config.mode}
              compact
            />
          </div>

          {/* 内部 Crisp MD3e 滚动列表（Layer 3 零叠加滤镜） */}
          <div
            className="flex-1 overflow-y-auto px-3.5 pt-16 pb-4 space-y-2 [scrollbar-width:thin]"
            onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 4)}
          >
            {EDGE_DEMO_ITEMS.map(({ title, meta, icon: Icon }) => (
              <div
                key={title}
                className="flex items-center gap-3 rounded-2xl px-3 py-2.5 border"
                style={{
                  backgroundColor: hexWithAlpha(theme.surfaceContainerHigh, 0.72),
                  borderColor: hexWithAlpha(theme.outlineVariant, 0.45),
                }}
              >
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: theme.primaryContainer,
                    color: theme.onPrimaryContainer,
                  }}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate" style={{ color: theme.onSurface }}>
                    {title}
                  </div>
                  <div className="font-mono text-[10px] truncate" style={{ color: theme.onSurfaceVariant }}>
                    {meta}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </GlassSurface>
      </div>
    </div>
  );
};
