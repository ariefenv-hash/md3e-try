/**
 * pressGlow —— §52 触点光效 → 涟漪星扩散；§53 burst 改用 AOSP 原版噪声相位
 * ============================================================================
 * 用户观察到的两件事：
 *  1) iOS Liquid Glass 按下后「手指对应的地方有光效」且随手指移动；
 *  2) 它与 AOSP 的涟漪扩散在语义上有小的重合。
 * 采纳的组合：**按下保持 iOS 动态光效跟随，松手再化为涟漪星般扩散开来**。
 *
 * 为什么用固定定位的单一层，而不是元素伪元素：
 *  - 旧 `updatePointerGlow` 把触点归一化成 `--md3e-lg-x/y` 百分比写到
 *    `[data-md3e-press-glow]::after`。按压期控件自身有 taffy 的
 *    translate/scale，`::after` 随父元素一起被变换，而百分比是按下瞬间
 *    用变换前的 rect 算的 → 真 Chrome 实测光斑中心与指针偏 -2.0px，
 *    拖动时又用变换后 rect 重算，口径不一致。这就是「一处偏移」。
 *  - 固定层直接用 `clientX/clientY` 作圆心，不受形变 / overflow / 圆角 /
 *    z-index 栈影响，结构上不可能偏移。
 *  - 「化为」是**同一个 DOM 节点**从柔光斑切换成扩散，位置连续无跳变，
 *    不是再叠一层常量高光（§48 零伪高光架构完整保留）。
 *
 * §53：burst 不再用自造的 CSS conic 星芒 + WAAPI 相位，改为直接驱动仓库既有的
 * `RippleSession` + `WebGL2RippleRenderer.renderSessions()`。噪声相位完全来自
 * `RippleSession.computeState()` 的原版算式：
 *     noisePhase = startPhaseSeed + AOSP_MAX_NOISE_PHASE * (elapsedMs / 7000)
 * uniform 再由 renderSessions 按 RippleShader.java 原版口径写入
 * `in_noisePhase = noisePhase * 0.001` / `in_turbulencePhase = noisePhase` /
 * `in_tCircle1..3` / `in_tRotation1..3`，shader 用 `triangleNoise` + `sparkles`
 * 逐像素出星芒与 `turbulence` 湍流。**零自造相位、零新 WebGL 上下文**
 * （复用 `getSharedRippleRenderer()` 的离屏上下文，与 AospRippleSurface 同款）。
 *
 * 取值回源（仓库既有 AOSP 取证链，不凭空造特效数值）：
 *  - `AOSP_ENTER_ANIM_DURATION = 450` / `AOSP_EXIT_ANIM_DURATION = 375`（L72-73）
 *  - `AOSP_NOISE_ANIMATION_DURATION = 7000` / `AOSP_MAX_NOISE_PHASE = 32`（L74-75）
 *  - `AOSP_SPARKLE_COLOR = 0x8dffffff`（L98）→ 星芒 alpha 0.553
 *  - `AOSP_RADIUS_MULTIPLIER = 2.3`（L95）→ 最大半径量级
 *  - `AOSP_DENSITY_SCALE = 2.1`（L96）→ 噪声颗粒尺度
 */
import {
  AOSP_DENSITY_SCALE,
  AOSP_EXIT_ANIM_DURATION,
  AOSP_RADIUS_MULTIPLIER,
  AOSP_SPARKLE_COLOR,
  effectiveRasterDpr,
  getSharedRippleRenderer,
  RippleSession,
  type RippleColorRGBA,
} from '../aosp/RippleEngine';
import { prefersReducedMotion } from '../glass/liquidGlassKernel';

export const PRESS_GLOW_LAYER_ATTR = 'data-md3e-press-glow-layer';
export const PRESS_GLOW_PHASE_ATTR = 'data-md3e-press-glow-phase';
/** §53：burst 由 AOSP shader 驱动时打上此标记，便于验收观测 */
export const PRESS_GLOW_SHADER_ATTR = 'data-md3e-press-glow-shader';

/** CSS 降级路径用：375ms 扩散 + 45ms 星点余晖 */
const BURST_MS = AOSP_EXIT_ANIM_DURATION + 45;
/** 0x8dffffff → 0.553 */
const SPARKLE_ALPHA = ((AOSP_SPARKLE_COLOR >>> 24) & 0xff) / 255;

interface GlowRec {
  layer: HTMLElement;
  x: number;
  y: number;
  diameter: number;
}

const active = new Map<HTMLElement, GlowRec>();
/** §53：正在跑 shader burst 的 rAF，卸载时 cancel（不掐断渲染中途的层由它自己结束） */
const burstRafs = new Set<number>();

let burstSeq = 0;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** 主题主色 → 0..1 RGBA（供 shader in_color） */
function themeRippleRGBA(el: HTMLElement, alpha: number): RippleColorRGBA {
  const raw = (getComputedStyle(el).getPropertyValue('--md-sys-color-primary') || '').trim();
  const m = raw.match(/^#([0-9a-f]{6})$/i);
  if (m) {
    const n = parseInt(m[1], 16);
    return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255, a: alpha };
  }
  return { r: 1, g: 1, b: 1, a: alpha };
}

function makeLayer(x: number, y: number, diameter: number): HTMLElement {
  const d = document.createElement('div');
  d.setAttribute(PRESS_GLOW_LAYER_ATTR, '1');
  d.setAttribute(PRESS_GLOW_PHASE_ATTR, 'follow');
  d.style.cssText = [
    'position:fixed',
    `left:${x}px`,
    `top:${y}px`,
    `width:${diameter}px`,
    `height:${diameter}px`,
    'border-radius:50%',
    'pointer-events:none',
    'z-index:9999',
    'transform:translate(-50%,-50%)',
    'will-change:transform,opacity',
    'contain:layout style paint',
  ].join(';');
  document.body.appendChild(d);
  return d;
}

/**
 * 按下 / 拖动：指尖跟随柔光。
 * 直径按控件短边派生，让小开关与宽按钮的光斑大小有合理比例。
 */
export function updatePressGlow(el: HTMLElement | null, clientX: number, clientY: number): void {
  if (!el || typeof document === 'undefined' || prefersReducedMotion()) return;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return;
  const short = Math.min(r.width, r.height);
  const diameter = clamp(short * 2.6, 88, 168);

  let rec = active.get(el);
  if (!rec) {
    rec = { layer: makeLayer(clientX, clientY, diameter), x: clientX, y: clientY, diameter };
    active.set(el, rec);
  }
  rec.x = clientX;
  rec.y = clientY;
  const d = rec.layer;
  /* 同帧命令式直写，不进 React 渲染周期（与 taffy / opticsSpring 同口径） */
  d.style.left = `${clientX}px`;
  d.style.top = `${clientY}px`;
  d.style.width = `${diameter}px`;
  d.style.height = `${diameter}px`;
  if (d.getAttribute(PRESS_GLOW_PHASE_ATTR) !== 'follow') return;
  d.style.maskImage = 'none';
  d.style.webkitMaskImage = 'none';
  d.style.opacity = '1';
  /* 玻璃内部被点亮的一小片：中心亮、边缘完全透明，无轮廓、无高光环 */
  d.style.background =
    'radial-gradient(circle, rgba(255,255,255,0.38) 0%, rgba(255,255,255,0.13) 32%, rgba(255,255,255,0) 66%)';
}

/**
 * §53 shader burst：用 AOSP 原版噪声相位驱动涟漪星扩散。
 *
 * 唯一的适配参数是 `maxRadiusOverride` —— 让原版 `radius * 2.3f` 收敛到
 * 画布内切半径；其余（时序、噪声相位、湍流圆、旋转角、sparkles/densityUv）
 * 全部由 RippleSession + FRAMEWORK_FRAGMENT_SHADER_GLSL 原样提供。
 */
function startShaderBurst(d: HTMLElement, el: HTMLElement, target: number): boolean {
  const renderer = getSharedRippleRenderer();
  if (!renderer.isSupported()) return false;
  const ctx2d = document.createElement('canvas');
  ctx2d.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  const ctx = ctx2d.getContext('2d');
  if (!ctx) return false;

  const dpr = effectiveRasterDpr(4);
  const pw = Math.max(1, Math.round(target * dpr));
  ctx2d.width = pw;
  ctx2d.height = pw;
  d.style.background = 'none';
  d.style.maskImage = 'none';
  d.style.webkitMaskImage = 'none';
  d.appendChild(ctx2d);
  d.setAttribute(PRESS_GLOW_SHADER_ATTR, 'aosp-noise-phase');

  const sparkle: RippleColorRGBA = {
    r: ((AOSP_SPARKLE_COLOR >>> 16) & 0xff) / 255,
    g: ((AOSP_SPARKLE_COLOR >>> 8) & 0xff) / 255,
    b: (AOSP_SPARKLE_COLOR & 0xff) / 255,
    a: SPARKLE_ALPHA,
  };
  const session = new RippleSession(
    ++burstSeq,
    {
      mode: 'framework',
      touchX: target * 0.5,
      touchY: target * 0.5,
      originX: target * 0.5,
      originY: target * 0.5,
      width: target,
      height: target,
      dpr,
      /* renderSessions: in_maxRadius = maxRadiusOverride * dpr * 2.3
         令其等于画布内切半径 (target/2)*dpr，环正好扩散到边缘不越界。 */
      maxRadiusOverride: target / (2 * AOSP_RADIUS_MULTIPLIER),
      color: themeRippleRGBA(el, 0.22),
      sparkleColor: sparkle,
      sparkleStrength: 0.3,
      distortionStrength: 1,
      systemUiShape: 'circle',
      hasMask: false,
      maskRadius: target * 0.5,
      densityScale: AOSP_DENSITY_SCALE,
      speedMultiplier: 1,
    },
    performance.now(),
  );
  /* 松手即进 EXIT：不经历 HOLD，对应「松手才化为涟漪」 */
  session.release(performance.now());

  const tick = () => {
    const now = performance.now();
    /* 共享离屏 renderer 每帧 clear + 绘制；JS 单线程保证与 AospRippleSurface
       的不同 rAF 回调不会交错（renderSessions → drawImage 同步完成）。 */
    renderer.renderSessions([session], target, target, dpr, now);
    ctx.clearRect(0, 0, pw, pw);
    if (!session.finished) ctx.drawImage(renderer.canvas, 0, 0, pw, pw, 0, 0, pw, pw);
    if (session.finished) {
      burstRafs.delete(raf);
      d.remove();
      return;
    }
    burstRafs.add(raf);
    raf = requestAnimationFrame(tick);
  };
  let raf = requestAnimationFrame(tick);
  burstRafs.add(raf);
  return true;
}

/** 无 WebGL2 时的 CSS 降级：环 + 星芒 + WAAPI（相位非原版，仅保底） */
function startCssBurst(d: HTMLElement, el: HTMLElement, target: number): void {
  const rgb = themeRippleRGBA(el, 0.3);
  const ring = `rgba(${Math.round(rgb.r * 255)}, ${Math.round(rgb.g * 255)}, ${Math.round(rgb.b * 255)}, 0.3)`;
  d.style.background = [
    `radial-gradient(circle, transparent 0 38%, ${ring} 45%, rgba(255,255,255,0.18) 52%, transparent 62%)`,
    `repeating-conic-gradient(from 0deg, rgba(255,255,255,${SPARKLE_ALPHA.toFixed(3)}) 0deg 1.4deg, transparent 1.4deg 30deg)`,
  ].join(',');
  d.style.maskImage = 'radial-gradient(circle, transparent 0 36%, #000 43% 62%, transparent 66%)';
  d.style.webkitMaskImage = d.style.maskImage;
  if (typeof d.animate !== 'function') {
    d.remove();
    return;
  }
  const anim = d.animate(
    [
      { transform: 'translate(-50%,-50%) scale(0.34)', opacity: 0.96, offset: 0 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 0, offset: 1 },
    ],
    { duration: BURST_MS, easing: 'cubic-bezier(0.2, 0, 0, 1)', fill: 'forwards' },
  );
  anim.onfinish = () => d.remove();
  anim.oncancel = () => d.remove();
}

/**
 * 松手：同一层化为涟漪星扩散。
 * 触点坐标保持为圆心，优先用 AOSP 原版噪声相位 shader；
 * 动画结束立即移除，静止零残留。
 */
export function releasePressGlow(el: HTMLElement | null): void {
  if (!el || typeof document === 'undefined') return;
  const rec = active.get(el);
  if (!rec) return;
  active.delete(el);
  const d = rec.layer;
  const r = el.getBoundingClientRect();
  /* 2.3 是 RippleShader.java setRadius 的 radius * 2.3f；此处用对角线量级，
     再钳到 340 防止小控件上的一次点击照亮半屏。 */
  const target = clamp(Math.hypot(Math.max(1, r.width), Math.max(1, r.height)) * AOSP_RADIUS_MULTIPLIER, 160, 340);
  d.setAttribute(PRESS_GLOW_PHASE_ATTR, 'burst');
  d.style.width = `${target}px`;
  d.style.height = `${target}px`;
  d.style.opacity = '1';

  if (prefersReducedMotion()) {
    d.remove();
    return;
  }
  if (!startShaderBurst(d, el, target)) startCssBurst(d, el, target);
}

/** 主题切换 / 卸载 / 取消时清掉所有跟随层（不留常驻 DOM） */
export function clearAllPressGlow(): void {
  /* §52：正在扩散的 burst 层不因组件卸载/清理被提前掐断，
     由动画 onfinish / shader session.finished 自行移除；只清 follow 层。 */
  for (const rec of active.values()) {
    if (rec.layer.getAttribute(PRESS_GLOW_PHASE_ATTR) !== 'burst') rec.layer.remove();
  }
  active.clear();
  if (typeof document !== 'undefined') {
    document.querySelectorAll(`[${PRESS_GLOW_LAYER_ATTR}][${PRESS_GLOW_PHASE_ATTR}="follow"]`)
      .forEach((n) => n.remove());
  }
  for (const raf of burstRafs) cancelAnimationFrame(raf);
  burstRafs.clear();
}

/* 验收可观测：当前有多少个跟随层（静止应为 0） */
export function activePressGlowCount(): number {
  return active.size;
}
