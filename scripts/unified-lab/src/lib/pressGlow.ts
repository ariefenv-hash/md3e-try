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
 *
 * 【§55 重新框定：适用范围 + 组件容器遮罩】
 * 用户指出两处越界：① burst 是固定视口层的大圆，无论什么场景都完整散开、
 *    跑出组件容器；② 涟漪被滥用到滑块上。核验结论：
 *   - A17 `RippleDrawable.java`：`isBounded()` = `getNumberOfLayers() > 0`；
 *     `drawSolid()` 里 `if (isBounded()) canvas.clipRect(bounds)`；
 *     `STYLE_PATTERNED` KDoc「noisy interior expands from the hotspot **to the bounds**」。
 *     即涟漪被裁剪到组件 bounds，形状由 mask/内容层决定，不是无条件整圆。
 *     唯一例外是无界 `selectableItemBackgroundBorderless`（由最近非空背景父 View 定界、
 *     走 `isProjected()`），本项目没有这类宿主。
 *   - 官方《自定义轻触反馈》：`?android:attr/selectableItemBackground` 为**有界**波纹、
 *     `...Borderless` 为越过边界的波纹，是可选的两个明确取值。
 *   - MDC 反编译资源有 `m3_selection_control_ripple.xml`、
 *     `m3_button_ripple_color_selector.xml`、`m3_card_ripple_color.xml`、
 *     `m3_chip_ripple_color.xml`、`m3_list_item_ripple_color_selector.xml` 等；
 *     **滑块只有 `material_slider_halo_color.xml` + `haloRadius/haloColor`**，
 *     `BaseSlider` 的 declare-styleable 里没有 `rippleColor` —— pressed 态是
 *     围绕 thumb 的圆形 halo，不是涟漪扩散。
 *   - Material《States》：ripple overlay 可作用于「entire component / elements
 *     within a component / circular shape over part of a component」，仍受组件范围约束。
 *
 * 修法：`isRippleHost()` 把 AOSP 涟漪宿主框定为有 pressed ripple 的交互组件，
 * 排除 `[role="slider"]` 与显式 `[data-md3e-no-ripple]`；
 * `burstGeometry()` 按控件 rect 与 computed 圆角生成 `clip-path: inset(... round ...)`，
 * 等价于 `canvas.clipRect(bounds)` 的 Web 实现；层尺寸按「触点到最远角距离×2」
 * 派生而非 clamp(160,340)，`in_maxRadius` 正好扩到最远角后被裁到组件形状。
 * iOS 跟随浮光（follow 相位）不属于 AOSP 涟漪，仍按 §52 保留。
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
/** §55：涟漪适用范围可观测标记（in / excluded） */
export const PRESS_GLOW_SCOPE_ATTR = 'data-md3e-press-glow-ripple-scope';
/** §55：burst 时宿主按压态视口 bounds（可观测，供验收核对裁剪口径） */
export const PRESS_GLOW_BOUNDS_ATTR = 'data-md3e-press-glow-bounds';
/** §59：follow 光斑是否已裁到宿主控件 bounds（可观测） */
export const PRESS_GLOW_CLIPPED_ATTR = 'data-md3e-press-glow-clipped';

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

/**
 * §55 AOSP 涟漪宿主判定。
 * 涟漪是 RippleDrawable（View 的 background/foreground），MDC 里由
 * `rippleColor` / `selectableItemBackground` 显式接线；滑块用 halo，不在此列。
 */
export function isRippleHost(el: HTMLElement | null): boolean {
  if (!el) return false;
  if (el.matches('[data-md3e-no-ripple="1"]') || el.closest('[data-md3e-no-ripple="1"]')) return false;
  /* closest 含自身：滑块容器、thumb、值标签等整棵子树都不承载 AOSP 涟漪。
     只排除 `[role="slider"]` 自身会漏掉带桥接标记的 thumb 子元素。 */
  if (el.closest('[role="slider"]')) return false;
  if (el.getAttribute('data-md3e-track-control') === '1') return false;
  /* 涟漪宿主必须是控件级（RippleDrawable 挂在 View 的 background/foreground），
     纯装饰玻璃层 / sticky header / 轨道半片不在此列。 */
  return el.matches(
    '[role="button"],[role="switch"],[role="radio"],[role="checkbox"],' +
    '[role="tab"],[role="menuitem"],[role="option"],button,a,[data-md3e-ripple-host="1"]',
  );
}

interface BurstGeometry {
  /** 层边长（CSS px）：恰好容纳触点到控件最远角 */
  size: number;
  /** clip-path，等价 AOSP canvas.clipRect(bounds) + mask 圆角 */
  clip: string;
  radius: string;
  /** 宿主按压态视口 bounds；控件在按压期有 Flex scale/translate，
      必须取此刻真值而非静止值，否则裁剪会比宿主小、看起来「越界」。 */
  bounds: { x: number; y: number; w: number; h: number };
}

/**
 * §55 按组件容器派生涟漪可见域。
 * 层仍以触点为圆心（§52 零偏移契约不变），但 clip-path 把可见部分裁到
 * 控件 rect 的圆角形状内 —— 圆角矩形 / 胶囊 / 圆形各自成立，不再恒为整圆。
 */
function burstGeometry(el: HTMLElement, cx: number, cy: number): BurstGeometry | null {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  const cs = getComputedStyle(el);
  /* §61：必须按**四个角各自的半径**裁剪。旧版只取 borderTopLeftRadius
     套到 inset 的 `round` 上，分体按钮的左半片（TL/BL=999px、TR/BR=inner）
     会被整圈 999px 圆角切出右侧一个半圆，多出的半圆正是「已经交给展开
     按钮」的区域；右半片反过来 TL=inner 被当成整圈小圆角，圆形涟漪
     没被裁到真实形状。CSS `inset(... round tl tr br bl)` 支持四值半径。 */
  const radius = [
    cs.borderTopLeftRadius, cs.borderTopRightRadius,
    cs.borderBottomRightRadius, cs.borderBottomLeftRadius,
  ].map((v) => v || '0px').join(' ');
  const far = Math.max(
    Math.hypot(cx - r.left, cy - r.top),
    Math.hypot(r.right - cx, cy - r.top),
    Math.hypot(cx - r.left, r.bottom - cy),
    Math.hypot(r.right - cx, r.bottom - cy),
  );
  /* +4px 抗锯齿余量；shader 的 in_maxRadius = size/2，环正好扩到最远角 */
  const size = Math.ceil(2 * far + 4);
  const layerLeft = cx - size / 2;
  const layerTop = cy - size / 2;
  const top = Math.max(0, r.top - layerTop);
  const left = Math.max(0, r.left - layerLeft);
  const right = Math.max(0, layerLeft + size - r.right);
  const bottom = Math.max(0, layerTop + size - r.bottom);
  return {
    size,
    radius,
    clip: `inset(${top.toFixed(2)}px ${right.toFixed(2)}px ${bottom.toFixed(2)}px ${left.toFixed(2)}px round ${radius})`,
    bounds: { x: r.left, y: r.top, w: r.width, h: r.height },
  };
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
  /* §59：指尖柔光必须留在组件容器里。旧版层挂在 body、position:fixed
     且完全不裁剪，拖拽幅度大时中心随指针跑出控件，光斑就「直接出这个
     容器离开这个组件」。与 §55 burst 的 isBounded()/clipRect(bounds) 同口径，
     按宿主此刻真值（Flex 形变后）逐帧重算 inset，并留 12px 柔光余量。
     层带 translate(-50%,-50%)，故把宿主 rect 平移 +直径/2 回 layout 系。 */
  const half = diameter / 2;
  const bleed = 12;
  const visLeft = clientX - half, visRight = clientX + half;
  const visTop = clientY - half, visBottom = clientY + half;
  const boundLeft = r.left - bleed, boundRight = r.right + bleed;
  const boundTop = r.top - bleed, boundBottom = r.bottom + bleed;
  /* 指针拖到宿主之外、光斑与允许域完全不相交时，inset 只能裁出元素左上角
     一小块（仍会「出容器」）。直接隐藏整层，等指针回到组件附近再淡回。 */
  const disjoint = visRight < boundLeft || visLeft > boundRight
    || visBottom < boundTop || visTop > boundBottom;
  d.style.opacity = disjoint ? '0' : '1';
  const top = Math.max(0, boundTop - visTop);
  const left = Math.max(0, boundLeft - visLeft);
  const right = Math.max(0, visRight - boundRight);
  const bottom = Math.max(0, visBottom - boundBottom);
  /* §61：与 burstGeometry 同口径，四角独立半径，避免分体按钮的半圆被抹平
     或被误扩成整圈圆角。超大半径（999px）按短边一半钳住，等价 CSS 圆角钳制。 */
  const cs = getComputedStyle(el);
  const cap = Math.min(r.width, r.height) / 2;
  const radius = ['borderTopLeftRadius', 'borderTopRightRadius',
    'borderBottomRightRadius', 'borderBottomLeftRadius']
    .map((k) => `${Math.min(parseFloat((cs as unknown as Record<string, string>)[k] || '0') || 0, cap).toFixed(2)}px`)
    .join(' ');
  const clip = `inset(${top.toFixed(2)}px ${right.toFixed(2)}px ${bottom.toFixed(2)}px ${left.toFixed(2)}px round ${radius})`;
  d.style.clipPath = clip;
  (d.style as unknown as Record<string, string>).webkitClipPath = clip;
  d.setAttribute(PRESS_GLOW_CLIPPED_ATTR, '1');
  d.style.maskImage = 'none';
  d.style.webkitMaskImage = 'none';
  d.style.opacity = '1';
  /* §57 可读性：中心从 0.38 降到 0.12。旧值把控件本体与其外侧背景
     一起提亮，实测浅色开关「边框↔外侧背景」亮度差 15.95→9.02、
     「小球↔轨道」24.11→12.86，正是用户说的「跟背景融为一体」。
     中心仍亮、外圈柔光仍在（§52 指尖跟随光语义不变），只是不再压平对比。 */
  d.style.background =
    'radial-gradient(circle, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.08) 32%, rgba(255,255,255,0) 66%)';
}

/**
 * §53 shader burst：用 AOSP 原版噪声相位驱动涟漪星扩散。
 *
 * 唯一的适配参数是 `maxRadiusOverride` —— 让原版 `radius * 2.3f` 收敛到
 * 画布内切半径；其余（时序、噪声相位、湍流圆、旋转角、sparkles/densityUv）
 * 全部由 RippleSession + FRAMEWORK_FRAGMENT_SHADER_GLSL 原样提供。
 */
function startShaderBurst(d: HTMLElement, el: HTMLElement, size: number): boolean {
  const renderer = getSharedRippleRenderer();
  if (!renderer.isSupported()) return false;
  const ctx2d = document.createElement('canvas');
  ctx2d.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  const ctx = ctx2d.getContext('2d');
  if (!ctx) return false;

  const dpr = effectiveRasterDpr(4);
  const pw = Math.max(1, Math.round(size * dpr));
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
      touchX: size * 0.5,
      touchY: size * 0.5,
      originX: size * 0.5,
      originY: size * 0.5,
      width: size,
      height: size,
      dpr,
      /* renderSessions: in_maxRadius = maxRadiusOverride * dpr * 2.3
         令其等于画布内切半径 (size/2)*dpr，环正好扩散到边缘不越界。 */
      maxRadiusOverride: size / (2 * AOSP_RADIUS_MULTIPLIER),
      color: themeRippleRGBA(el, 0.22),
      sparkleColor: sparkle,
      sparkleStrength: 0.3,
      distortionStrength: 1,
      systemUiShape: 'circle',
      hasMask: false,
      maskRadius: size * 0.5,
      densityScale: AOSP_DENSITY_SCALE,
      speedMultiplier: 1,
    },
    performance.now(),
  );
  /* 松手即进 EXIT：不经历 HOLD，对应「松手才化为涟漪」 */
  session.release(performance.now());

  const t0 = performance.now();
  const tick = () => {
    const now = performance.now();
    /* 共享离屏 renderer 每帧 clear + 绘制；JS 单线程保证与 AospRippleSurface
       的不同 rAF 回调不会交错（renderSessions → drawImage 同步完成）。 */
    renderer.renderSessions([session], size, size, dpr, now);
    ctx.clearRect(0, 0, pw, pw);
    if (!session.finished) ctx.drawImage(renderer.canvas, 0, 0, pw, pw, 0, 0, pw, pw);
    /* §55：即便 rAF 被外部清理打断，也不能留下常驻扩散环。
       session 正常 825ms 收敛；1400ms 是墙钟兜底（真 Chrome 实测
       旧版在 effect cleanup 后层会永久挂在 body 上）。 */
    if (session.finished || now - t0 > 1400) {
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
function startCssBurst(d: HTMLElement, el: HTMLElement, size: number): void {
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
/**
 * §59 孤儿 follow 层回收。
 * 松手路径可能给出与按下时不同的 el（pointerup 落在别的控件上 →
 * findControl 命中另一个节点；pointercancel / 长按守卫抢走 pointer；
 * press 未成功但 updatePressGlow 已建层），此时 releasePressGlow(el)
 * 的 active.get 落空，层会永久挂在 body 上 —— 用户说的「按下时的高光
 * 松手之后有的时候并没有消失」。只清 follow 相位，绝不掐断正在扩散的 burst。
 */
export function clearOrphanFollowGlow(except?: HTMLElement | null): void {
  if (typeof document === 'undefined') return;
  document.querySelectorAll(`[${PRESS_GLOW_LAYER_ATTR}][${PRESS_GLOW_PHASE_ATTR}="follow"]`)
    .forEach((n) => { if (n !== except) n.remove(); });
  for (const [k, v] of active) {
    if (v.layer !== except && v.layer.getAttribute(PRESS_GLOW_PHASE_ATTR) === 'follow') active.delete(k);
  }
}

export function releasePressGlow(el: HTMLElement | null, cancel = false): void {
  /* 本次要转成涟漪的层必须豁免，否则会被当成孤儿删掉（§52/§53 松手扩散） */
  const rec = el ? active.get(el) : null;
  clearOrphanFollowGlow(rec?.layer ?? null);
  if (!el || typeof document === 'undefined') return;
  if (!rec) return;
  active.delete(el);
  const d = rec.layer;
  /* §59：pointercancel 是系统手势打断，不是「松手」，不该化为涟漪扩散 */
  if (cancel) {
    d.setAttribute(PRESS_GLOW_SCOPE_ATTR, 'excluded');
    d.remove();
    return;
  }

  /* §55：先框定适用范围。滑块等无 AOSP 涟漪的宿主，松手只撤掉 iOS 跟随浮光，
     绝不产生扩散环（用户「滑块上面可是没有的」）。 */
  if (!isRippleHost(el)) {
    d.setAttribute(PRESS_GLOW_SCOPE_ATTR, 'excluded');
    d.remove();
    return;
  }
  const geo = burstGeometry(el, rec.x, rec.y);
  if (!geo || prefersReducedMotion()) {
    d.remove();
    return;
  }
  d.setAttribute(PRESS_GLOW_SCOPE_ATTR, 'in');
  const b = geo.bounds;
  d.setAttribute(PRESS_GLOW_BOUNDS_ATTR,
    `${b.x.toFixed(2)},${b.y.toFixed(2)},${b.w.toFixed(2)},${b.h.toFixed(2)}`);
  d.setAttribute(PRESS_GLOW_PHASE_ATTR, 'burst');
  d.style.width = `${geo.size}px`;
  d.style.height = `${geo.size}px`;
  d.style.opacity = '1';
  /* §61：makeLayer 给跟随层挂了 `border-radius:50%`。若 burst 期不撤，
     可见域是「圆 ∩ clip-path 圆角矩形」，分体按钮右半片仍读作圆形扩散。
     让 clip-path 成为唯一形状来源。 */
  d.style.borderRadius = '0px';
  /* Web 等价的 isBounded() → canvas.clipRect(bounds)：涟漪不越出组件容器，
     且形状跟随控件圆角（胶囊 / 圆角矩形 / 圆形），不是恒定整圆。 */
  d.style.clipPath = geo.clip;
  (d.style as unknown as Record<string, string>).webkitClipPath = geo.clip;

  if (!startShaderBurst(d, el, geo.size)) startCssBurst(d, el, geo.size);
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
  /* §55：不再 cancel 正在扩散的 burst rAF。旧实现一边 cancel rAF、
     一边指望「由 session.finished 自行移除」，两者矛盾：effect cleanup
     触发后 tick 永不再跑，扩散环变成 body 上的常驻层（真 Chrome 实测
     >1600ms 不消失）。层挂在 body、不依赖组件存在，让它自己收敛；
     上面的 1400ms 墙钟兜底负责极端情况。 */
  burstRafs.clear();
}

/* 验收可观测：当前有多少个跟随层（静止应为 0） */
export function activePressGlowCount(): number {
  return active.size;
}
