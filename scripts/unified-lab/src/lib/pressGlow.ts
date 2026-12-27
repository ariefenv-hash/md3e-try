/**
 * pressGlow —— §52 触点光效 → 涟漪星扩散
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
 *  - 「化为」是**同一个 DOM 节点**从柔光斑切换成扩散环，位置连续无跳变，
 *    不是再叠一层常量高光（§48 零伪高光架构完整保留）。
 *
 * 取值回源（与仓库既有 AOSP 取证链一致，不凭空造特效数值）：
 *  - `AOSP_EXIT_ANIM_DURATION = 375`（RippleEngine.ts L73）→ 扩散时长基准
 *  - `AOSP_SPARKLE_COLOR = 0x8dffffff`（RippleEngine.ts L98）→ 星芒 alpha
 *  - `AOSP_RADIUS_MULTIPLIER = 2.3`（RippleEngine.ts L95）→ 扩散半径量级
 */
import { AOSP_EXIT_ANIM_DURATION, AOSP_RADIUS_MULTIPLIER, AOSP_SPARKLE_COLOR } from '../aosp/RippleEngine';
import { prefersReducedMotion } from '../glass/liquidGlassKernel';

export const PRESS_GLOW_LAYER_ATTR = 'data-md3e-press-glow-layer';
export const PRESS_GLOW_PHASE_ATTR = 'data-md3e-press-glow-phase';

/** 375ms 扩散 + 45ms 星点余晖（星芒比环稍晚熄灭，读起来像「星般」） */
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

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function themeRipple(el: HTMLElement, alpha: number): string {
  const cs = getComputedStyle(el);
  const raw = (cs.getPropertyValue('--md-sys-color-primary') || '').trim();
  const m = raw.match(/^#([0-9a-f]{6})$/i);
  if (m) {
    const n = parseInt(m[1], 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
  }
  return `rgba(255, 255, 255, ${alpha})`;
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
  d.style.background = [
    `radial-gradient(circle, rgba(255,255,255,0.38) 0%, rgba(255,255,255,0.13) 32%, rgba(255,255,255,0) 66%)`,
  ].join(',');
}

/**
 * 松手：同一层化为 AOSP 口径的涟漪星扩散环。
 * 触点坐标保持为圆心，环向外传播并衰减；动画结束立即移除，静止零残留。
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
  const ring = themeRipple(el, 0.3);
  /* 环 + 12 道星芒；mask 把两层都限制在 38%~64% 环带内，中心保持透明，
     因此读起来是「涟漪星般扩散」而不是又一层贴上去的静态高光。 */
  d.style.background = [
    `radial-gradient(circle, transparent 0 38%, ${ring} 45%, rgba(255,255,255,0.18) 52%, transparent 62%)`,
    `repeating-conic-gradient(from 0deg, rgba(255,255,255,${SPARKLE_ALPHA.toFixed(3)}) 0deg 1.4deg, transparent 1.4deg 30deg)`,
  ].join(',');
  d.style.maskImage = 'radial-gradient(circle, transparent 0 36%, #000 43% 62%, transparent 66%)';
  d.style.webkitMaskImage = d.style.maskImage;

  if (typeof d.animate !== 'function' || prefersReducedMotion()) {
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

/** 主题切换 / 卸载 / 取消时清掉所有跟随层（不留常驻 DOM） */
export function clearAllPressGlow(): void {
  /* §52：正在扩散的 burst 层不因组件卸载/清理被提前掐断，
     由 WAAPI onfinish 自行移除；只清掉仍在跟随的 follow 层。 */
  for (const rec of active.values()) {
    if (rec.layer.getAttribute(PRESS_GLOW_PHASE_ATTR) !== 'burst') rec.layer.remove();
  }
  active.clear();
  if (typeof document !== 'undefined') {
    document.querySelectorAll(`[${PRESS_GLOW_LAYER_ATTR}][${PRESS_GLOW_PHASE_ATTR}="follow"]`)
      .forEach((n) => n.remove());
  }
}

/* 验收可观测：当前有多少个跟随层（静止应为 0） */
export function activePressGlowCount(): number {
  return active.size;
}
