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

/** 二阶弹簧解析解（damping>=1 临界分支），与参考仓 menuMorph.step 同族 */
function springValue(from: number, to: number, velocity: number, dt: number,
  response: number, damping: number): { value: number; velocity: number } {
  const omega = (2 * Math.PI) / Math.max(0.001, response);
  const a = omega * damping, u = from - to, e = Math.exp(-a * dt);
  const c = velocity + a * u;
  return { value: to + (u + c * dt) * e, velocity: (velocity - a * c * dt) * e };
}

export class UnionPulse {
  private value_ = 0;
  private velocity = 0;
  private target = 0;
  private response = UNION_PULSE.off[0];
  private damping = UNION_PULSE.off[1];
  private t = 0;
  private holdAt = -1;

  /** 按钮点击展开 / 收起小菜单 */
  go(open: boolean, nowMs: number): void {
    this.advance(nowMs);
    this.target = open ? UNION_PULSE.peak : 0;
    const [r, d] = open ? UNION_PULSE.on : UNION_PULSE.off;
    this.response = r; this.damping = d;
    this.holdAt = open ? nowMs + UNION_PULSE.holdMs : -1;
  }

  advance(nowMs: number): void {
    if (this.holdAt >= 0 && nowMs >= this.holdAt) {
      this.target = 0;
      this.response = UNION_PULSE.off[0];
      this.damping = UNION_PULSE.off[1];
      this.holdAt = -1;
    }
    // 掉帧/后台恢复后按 ≤16ms 子步推进，避免大 dt 让弹簧卡在未收敛状态
    let remain = Math.max(0, Math.min(2, (nowMs - this.t) / 1000));
    this.t = nowMs;
    while (remain > 0) {
      const dt = Math.min(0.016, remain);
      remain -= dt;
      const s = springValue(this.value_, this.target, this.velocity, dt, this.response, this.damping);
      this.value_ = s.value; this.velocity = s.velocity;
      if (this.holdAt >= 0 && this.t - remain * 1000 >= this.holdAt) {
        this.target = 0; this.response = UNION_PULSE.off[0]; this.damping = UNION_PULSE.off[1]; this.holdAt = -1;
      }
    }
    if (this.settled) { this.value_ = this.target; this.velocity = 0; }
  }

  get settled(): boolean {
    return this.holdAt < 0 && Math.abs(this.value_ - this.target) < UNION_PULSE.epsilon
      && Math.abs(this.velocity) < UNION_PULSE.epsilon;
  }

  /** 当前融合强度（0..peak），直接对应 gaussianRadius */
  value(nowMs = this.t): number {
    this.advance(nowMs);
    return Math.max(0, Math.min(UNION_PULSE.peak, this.value_));
  }
}

export function unionPulseContract() {
  return { ...UNION_PULSE, on: [...UNION_PULSE.on], off: [...UNION_PULSE.off],
    transient: true, restingCost: 0, source: 'menuMorph UNION 时序语义（数值为参考仓逆向）' };
}
