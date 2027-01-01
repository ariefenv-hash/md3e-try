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

  /** 按钮点击展开 / 收起小菜单 */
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
  }

  private off(): void {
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
    if (this.settled) { this.ch.value = this.ch.target; this.ch.velocity = 0; }
  }

  get settled(): boolean {
    return this.holdAt < 0 && Math.abs(this.ch.value - this.ch.target) < UNION_PULSE.epsilon
      && Math.abs(this.ch.velocity) < UNION_PULSE.epsilon;
  }

  /** 当前融合强度（0..peak），直接对应 gaussianRadius */
  value(nowMs = this.t): number {
    this.advance(nowMs);
    return Math.max(0, Math.min(UNION_PULSE.peak, this.ch.value));
  }
}

export function unionPulseContract() {
  return { ...UNION_PULSE, on: [...UNION_PULSE.on], off: [...UNION_PULSE.off],
    transient: true, restingCost: 0, source: 'menuMorph UNION 时序语义（数值为参考仓逆向）' };
}
