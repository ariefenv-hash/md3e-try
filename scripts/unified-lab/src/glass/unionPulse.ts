/**
 * unionPulse —— 「按钮展开为小菜单」的液滴融合脉冲
 * ============================================================================
 * 参考 `robinWongM/liquid-glass` 的 `menuMorph.ts`：UNION=20 是融合强度峰值，
 * `go(open)` 后由 due 队列在 0.3s 平滑归零 —— **液滴感是一次有起止的脉冲，
 * 不是持续状态**。这里只借时序语义，用无依赖的解析弹簧重写，不搬 23 通道状态机。
 *
 * 消费方式：`GlassFieldScope` 把 `value()` 写进 `gaussianRadius`（对应参考仓
 * `live.gaussian = p.union` → `glassGPU.js` 的 `gaussianRadius`），
 * 由一次字段重烘焙生成颈部；脉冲收敛后回到 0，静止态零开销。
 */
export const UNION_PULSE = {
  /** 融合强度峰值（参考仓 MenuMorph 的 UNION 常量） */
  peak: 20,
  /** 快开 response/damping（参考仓 UNION_ON=[0.07,1]） */
  on: [0.07, 1] as const,
  /** 慢收（参考仓 UNION_OFF=[0.42,1]） */
  off: [0.42, 1] as const,
  /** 展开后开始收拢的时点（参考仓 step(0.3, smoothOff)） */
  holdMs: 300,
  /** 收敛容差 */
  epsilon: 0.01,
};

/* §37：弹簧统一走 interactionSpring 的完整解析解
   （欠阻尼 / 临界 / 过阻尼双实根三分支），不再自留一份临界近似。 */
import { makeChannel, stepInteractionChannel, type InteractionChannel } from './interactionSpring';

export class UnionPulse {
  private ch: InteractionChannel = makeChannel(0, UNION_PULSE.off[0], UNION_PULSE.off[1]);
  private t = 0;
  private started = false;
  private holdAt = -1;
  private tier: PulseTierId = 'control';
  private tierAt = -1;
  private tierActive = false;
  /** §67：真实「分离事件」时点；-1 表示相接/静止，颈分离度为 0 */
  private sepAt = -1;

  /** 按钮点击展开 / 收起小菜单（§62/§65 现有判据依赖此签名，保持原语义） */
  go(open: boolean, nowMs: number): void {
    /* §62 接入实测：首次调用时 t=0 会把 performance.now()/1000 当成 dt，
       弹簧被一次推进 2 秒 → 脉冲在触发瞬间就收敛归零（永远看不到）。 */
    if (!this.started) { this.started = true; this.t = nowMs; }
    this.advance(nowMs);
    const [r, d] = open ? UNION_PULSE.on : UNION_PULSE.off;
    this.ch.target = open ? UNION_PULSE.peak : 0;
    this.ch.response = r;
    this.ch.damping = d;
    this.holdAt = open ? nowMs + UNION_PULSE.holdMs : -1;
    /* §67：go(open) 是旧签名，只在「展开」时切回 control 档；
       「收起」不应打断正在跑的 fusion 分离轴（否则 separation 会被瞬间归零，
       断裂过程丢失）。tierAt 保留供 separation/aperture 按时间收束。 */
    if (open) this.tier = 'control';
  }

  /** §67：按事件分档触发有起止的过渡脉冲；稳定态结束无条件回落。 */
  goTier(tier: PulseTierId, nowMs: number): void {
    this.advance(nowMs);
    const t = PULSE_TIERS[tier];
    this.tier = tier;
    this.tierAt = nowMs;
    this.tierActive = true;
    /* 新一次相接脉冲：颈分离轴归零，颈部重新可见 */
    this.sepAt = -1;
    if ('singleFrame' in t && t.singleFrame) {
      /* 单帧硬开关：立即到位、下一帧由 off() 收回，不做渐隐 */
      this.ch.value = UNION_PULSE.peak;
      this.ch.target = 0;
      this.ch.response = t.off[0];
      this.ch.damping = t.off[1];
      this.holdAt = nowMs;
      return;
    }
    this.ch.target = UNION_PULSE.peak;
    this.ch.response = t.on[0];
    /* control 档用轻欠阻尼（0.86）自然产生 +15.7% 面积过冲，不抬高目标值 */
    this.ch.damping = t.on[1];
    this.holdAt = nowMs + t.riseMs + t.holdMs;
  }

  /** 当前档位（供消费侧/验收读取，稳定态返回 'control'） */
  get activeTier(): PulseTierId { return this.tier; }
  /** §67 口径更正：颈收细→断裂由**真实分离事件**驱动，不是相接脉冲的时间衰减。
   *  官方 188.43→188.77 是「融合体断开」的 0.34s 连续过程；若绑在相接时刻，
   *  相接后 760ms 颈会凭空消失，与「已融合滞留」画面直接矛盾。
   *  与 value() 的 advance/off() 开关状态完全解耦（scene rAF 先调 value）。 */
  beginSeparation(nowMs: number): void {
    this.sepAt = nowMs;
    this.tier = 'fusion';
  }
  /** 0=相接、1=断裂；340ms 单调收敛、断裂后不回弹，下一次相接归零 */
  separation(nowMs: number): number {
    if (this.sepAt < 0) return 0;
    const u = Math.max(0, Math.min(1, (nowMs - this.sepAt) / PULSE_SEPARATION_MS));
    return u * u * (3 - 2 * u);
  }
  /** 全孔径涂抹量 0..1（脉冲上升期短暂越过稳定态中心清透契约，结束无条件回 0） */
  aperture(nowMs: number): number {
    const v = this.value(nowMs);
    if (v <= 0 || this.settled) return 0;
    return Math.max(0, Math.min(1, v / UNION_PULSE.peak));
  }

  private off(): void {
    this.tierActive = false;
    this.ch.target = 0;
    this.ch.response = UNION_PULSE.off[0];
    this.ch.damping = UNION_PULSE.off[1];
    this.holdAt = -1;
  }

  advance(nowMs: number): void {
    if (!this.started) { this.started = true; this.t = nowMs; }
    if (this.holdAt >= 0 && nowMs >= this.holdAt) this.off();
    // 掉帧/后台恢复后按 ≤16ms 子步推进，避免大 dt 让弹簧卡在未收敛状态
    let remain = Math.max(0, Math.min(2, (nowMs - this.t) / 1000));
    this.t = nowMs;
    while (remain > 0) {
      const dt = Math.min(0.016, remain);
      remain -= dt;
      stepInteractionChannel(this.ch, dt);
      if (this.holdAt >= 0 && this.t - remain * 1000 >= this.holdAt) this.off();
    }
    if (this.holdAt >= 0 && this.tierAt >= 0 && this.tier === 'fusion'
        && nowMs >= this.tierAt + PULSE_TIERS.fusion.riseMs + PULSE_TIERS.fusion.holdMs + PULSE_TIERS.fusion.decayMs) {
      this.off();
    }
    if (this.settled) { this.ch.value = this.ch.target; this.ch.velocity = 0; this.tierActive = false; }
  }

  get settled(): boolean {
    return this.holdAt < 0 && Math.abs(this.ch.value - this.ch.target) < UNION_PULSE.epsilon
      && Math.abs(this.ch.velocity) < UNION_PULSE.epsilon;
  }

  /** 当前融合强度（0..peak），直接对应 gaussianRadius */
  value(nowMs = this.t): number {
    this.advance(nowMs);
    /* §67：control 档的 +15.7% 面积过冲不能被 peak 钳掉；其余档仍守 UNION=20。 */
    const cap = UNION_PULSE.peak * (1 + (PULSE_TIERS[this.tier].overshoot ?? 0));
    return Math.max(0, Math.min(cap, this.ch.value));
  }
}

/**
 * §67 吸附态数值修复：过渡脉冲按事件分档（发布会逐帧量级，工程量级非官方 token）
 * ---------------------------------------------------------------------------
 *  control      菜单 morph 0.30s，面积过冲 +15.7% 后弹簧回落（13.60→13.90）
 *  fusion       Select→○△Done 融合→断裂 1.07s：上升 0.27 / 平台 0.15 / 衰减 0.70
 *  materialize  液滴撑满 0.53s（205.07→205.60，起点是面积极小点）
 *  lens         透镜出现/移除单帧（168.30，<33ms 硬开关，非渐隐）
 * 内容清晰恢复滞后形状 ≈0.10s（13.70→13.80），由消费侧 clarity 通道承担。
 */
export const PULSE_TIERS = {
  control:     { riseMs: 300, holdMs: 0,   decayMs: 0,   overshoot: 0.157, on: [0.07, 0.51], off: [0.42, 1] },
  fusion:      { riseMs: 270, holdMs: 150, decayMs: 700, overshoot: 0,     on: [0.07, 1],    off: [0.42, 1] },
  materialize: { riseMs: 400, holdMs: 0,   decayMs: 130, overshoot: 0,     on: [0.06, 1],    off: [0.32, 1] },
  lens:        { riseMs: 0,   holdMs: 0,   decayMs: 0,   overshoot: 0,     on: [0.07, 1],    off: [0.42, 1], singleFrame: true },
} as const;

export type PulseTierId = keyof typeof PULSE_TIERS;
/** 内容清晰恢复滞后（ms，3 帧 @30fps） */
export const PULSE_CLARITY_DELAY_MS = 100;
/** 颈收细→断裂时长（ms，188.43→188.77 单调收敛、断裂后无回弹） */
export const PULSE_SEPARATION_MS = 340;

export function unionPulseContract() {
  return { ...UNION_PULSE, on: [...UNION_PULSE.on], off: [...UNION_PULSE.off],
    transient: true, restingCost: 0, tiers: PULSE_TIERS,
    clarityDelayMs: PULSE_CLARITY_DELAY_MS, separationMs: PULSE_SEPARATION_MS,
    source: 'menuMorph UNION 时序语义 + 发布会逐帧量级（工程口径，非官方 token）' };
}
