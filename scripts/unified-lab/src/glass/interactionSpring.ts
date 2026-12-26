/**
 * interactionSpring —— Liquid Glass 交互态的「准确」物理层
 * ============================================================================
 * 逐值移植 `robinWongM/liquid-glass@src/glass/motion/flex.js` 的 `step()`
 * 与 `src/glass/platform/ios26_5.ts:163-173` 的 `flex` 规格；
 * 对照 `src/glass/menuMorph.ts:step()` 与 `motion/spring.ts:springCoefficients`。
 *
 * 与「之前那一套」的根本差别：
 *  旧  = AOSP `M3_SPRING_EXPRESSIVE_FAST` (k=800, ζ=0.6) 半隐式欧拉数值积分，
 *        一套参数从按下用到松手，且 dt 截断 0.032 会引入积分误差。
 *  新  = 二阶阻尼振子的**解析解**（欠阻尼 / 临界 / 过阻尼双实根三分支），
 *        按压用 tracking 参数、松手用 release 参数（Flex 的核心语义），
 *        静止目标恒 [1,1,0,0] —— 平时扁平，按压才「抬起成一滴玻璃」，
 *        松手由 releaseDamping 收敛回原位、glow 归零。
 *
 * 纯计算模块：零 React / 零 DOM / 零 npm / 零 CSS 渐变。
 */

export interface InteractionChannel {
  value: number;
  velocity: number;
  target: number;
  /** 弹簧响应周期（秒），越小越快 */
  response: number;
  /** 阻尼比，>=1 临界/过阻尼，<1 欠阻尼 */
  damping: number;
}

export const makeChannel = (
  value: number, response = 0.5, damping = 1,
): InteractionChannel => ({ value, velocity: 0, target: value, response, damping });

export interface SpringBehavior {
  response: number;
  damping: number;
}

/** 参考仓 flex.js:springCoefficients 的 ω 口径（与 menuMorph.step 同源） */
export function springOmega(response: number): number {
  return (2 * Math.PI) / Math.max(Number.MIN_VALUE, response);
}

/**
 * 参考仓 `flex.js:step()` 的完整解析解。
 *  - damping >= 1 且 r = sqrt(a²-ω²) < 1e-9 → 临界阻尼重根
 *  - damping >  1 → 双实根 c1/c2（旧 unionPulse 的临界公式在此分支是错的）
 *  - damping <  1 → 欠阻尼振荡（旧 AOSP 数值积分会随 dt 漂移）
 * 收敛判据亦照抄：d² + w² <= 1e-6，w = velocity·(2·damping)/ω。
 */
/** 返回 true = 仍在运行（与项目 aosp/spring.ts:stepSpring 一致） */
export function stepInteractionChannel(s: InteractionChannel, dt: number): boolean {
  if (dt <= 0 || (s.value === s.target && s.velocity === 0)) return false;
  const omega = springOmega(s.response);
  const a = omega * s.damping;
  const u = s.value - s.target;
  const e = Math.exp(-a * dt);
  if (s.damping >= 1) {
    const r = Math.sqrt(Math.max(0, a * a - omega * omega));
    if (r < 1e-9) {
      const c = s.velocity + a * u;
      s.value = s.target + (u + c * dt) * e;
      s.velocity = (s.velocity - a * c * dt) * e;
    } else {
      const r1 = -a + r, r2 = -a - r;
      const c2 = (s.velocity - r1 * u) / (r2 - r1), c1 = u - c2;
      s.value = s.target + c1 * Math.exp(r1 * dt) + c2 * Math.exp(r2 * dt);
      s.velocity = c1 * r1 * Math.exp(r1 * dt) + c2 * r2 * Math.exp(r2 * dt);
    }
  } else {
    const b = Math.sqrt(omega * omega - a * a);
    const sin = Math.sin(dt * b), cos = Math.cos(dt * b);
    const v = (s.velocity + a * u) / b;
    const f = cos * u + sin * v;
    s.value = s.target + e * f;
    s.velocity = e * (b * (cos * v) - b * (u * sin)) - e * (f * a);
  }
  const d = s.target - s.value, w = s.velocity * ((2 * s.damping) / omega);
  if (d * d + w * w <= 1e-6) { s.value = s.target; s.velocity = 0; return false; }
  return true;
}

/** 重设目标与行为参数（参考仓 flex.js:retarget / menuMorph.to） */
export function retarget(s: InteractionChannel, target: number, behavior: SpringBehavior): void {
  s.target = target;
  s.response = behavior.response;
  s.damping = behavior.damping;
}

/* --------------------------------------------------------------------------
 * Flex 规格真值（ios26_5.ts:163-173，第三方逆向 iOS 26.5 / build 23F77）
 * 口径诚实：官方只给语义，以下常数均为参考仓逆向值，未经真机标定。
 * -------------------------------------------------------------------------- */
export const FLEX_SPEC = {
  regular: {
    edges: [44, 160] as const,
    ultraSmall: 120,
    lift: { small: 16, range: [16, 4] as const },
    scaleDistance: { small: 2000, range: [6000, 24000] as const },
    movement: { points: 10, min: 0.9, max: 1.1, normalization: 10000 },
    behavior: {
      trackingResponse: [0.262, 0.314] as const,
      trackingDamping: 0.625,
      releaseResponse: [0.4, 0.36] as const,
      releaseDamping: [0.375, 0.6] as const,
    },
    glow: { small: { big: 1, little: 1 }, big: [1, 0] as const, little: [0.3, 0.2] as const },
  },
  menu: {
    lift: 0, scaleDistance: 6000, movement: 5,
    glow: { big: 0, little: 0.5 },
    behavior: { trackingResponse: 0.15, trackingDamping: 0.5,
      releaseResponse: 0.6, releaseDamping: 0.5 },
  },
  lens: {
    edges: [37, 70] as const,
    movement: [10, 100] as const,
    movementMin: [0.9, 0.75] as const,
    movementMax: [1.1, 1.15] as const,
    normalization: [2000, 2500] as const,
    behavior: { trackingResponse: [0.444, 0.5] as const, trackingDamping: [0.56, 0.9] as const,
      releaseResponse: [0.444, 0.5] as const, releaseDamping: [0.56, 1] as const },
  },
  integrator: 0.3,
  glow: {
    response: 0.1, release: 0.5,
    dissipation: { distance: 50, little: 0.5, scale: 2, response: 0.5 },
    releaseScale: 4, scaleResponse: 0.5,
    tracking: { first: 0.15, response: 0.0015, smoothing: 1 },
    side: { times: 1.5, max: 160 },
  },
  lensLift: { response: 0.27, damping: 0.625, impulse: 0.032 },
  lensUnlift: { response: 0.5, damping: 0.7, impulse: 0.016 },
  lensHang: 0.22,
} as const;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (p: number, a: number, b: number) => (1 - p) * a + p * b;
const by = (v: number | readonly number[], t: number) =>
  typeof v === 'number' ? v : lerp(t, v[0], v[1]);
const edge = (v: number, [a, b]: readonly [number, number]) => clamp01((v - a) / (b - a));

/** 参考仓 flex.js:specification 的尺寸自适应规格 */
export function flexSpecification(size: readonly [number, number]) {
  const R = FLEX_SPEC.regular;
  const [w, h] = size;
  const long = Math.max(w, h), small = long < R.ultraSmall;
  const p = edge(Math.min(w, h), R.edges);
  return {
    long, small,
    lift: small ? R.lift.small : lerp(p, R.lift.range[0], R.lift.range[1]),
    scaleDistance: small ? R.scaleDistance.small : lerp(p, R.scaleDistance.range[0], R.scaleDistance.range[1]),
    behaviorT: small ? 0 : edge(long, R.edges),
    movement: R.movement,
  };
}

/**
 * 参考仓 flex.js:retarget → behavior(b, t) 的双套参数。
 * **按压（tracking）与松手（release）物理不同**，这是比旧 M3 单套弹簧更准确的核心。
 */
export function flexBehavior(size: readonly [number, number], active: boolean): SpringBehavior {
  const spec = flexSpecification(size);
  const b = FLEX_SPEC.regular.behavior;
  const t = spec.behaviorT;
  return active
    ? { response: by(b.trackingResponse, t), damping: by(b.trackingDamping, t) }
    : { response: by(b.releaseResponse, t), damping: by(b.releaseDamping, t) };
}

/**
 * 参考仓 flex.js:targets() 的静止契约 —— 未按下时恒 [1,1,0,0]。
 * 「按压时液态玻璃效果才重现，平常保持扁平主题」的可断言依据。
 */
export const FLEX_REST_TARGETS = [1, 1, 0, 0] as const;

/** 按压瞬间的抬升倍率（flex.js:targets 的 (long+lift)/long） */
export function flexPressScale(size: readonly [number, number]): number {
  const spec = flexSpecification(size);
  return (spec.long + spec.lift) / spec.long;
}

/** 参考仓 flex.js:softLimit 的界外渐近限幅 */
export function flexSoftLimit(v: number, lower: number, upper: number): number {
  const extension = (upper - lower) / 3;
  if (v < lower) {
    const e = lower - extension, width = lower - e;
    return e + width * (Math.tanh(((v - e) / width) * 0.55 - 0.55) + 1);
  }
  if (v > upper) {
    const width = extension;
    return upper + width * Math.tanh(((v - upper) / width) * 0.55);
  }
  return v;
}

export function interactionSpringContract() {
  return {
    basis: 'robinWongM/liquid-glass motion/flex.js:step + platform/ios26_5.ts:163-173',
    solver: 'analytic (underdamped / critical / overdamped)',
    pressBehavior: 'trackingResponse + trackingDamping',
    releaseBehavior: 'releaseResponse + releaseDamping',
    restTargets: [...FLEX_REST_TARGETS],
    restGlow: 0,
    flatAtRest: true,
    numericalIntegration: false,
    chromeBaseline: 153,
  };
}
