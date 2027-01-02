/**
 * fusionState —— §75 P2 吸附态四相状态机 {bond, still, cool, joined}
 * ==========================================================================
 * 依据：用户裁决 ①「展台改事件驱动」；`docs/ROUTE-A-P2-PLAN.md` §4 P2 第 3 项。
 * 官方相接态只有两种结局——合体成单胶囊或断裂成独立控件，中间「多圆+颈」
 * 只活约 0.34s；故由**事件**（connect / snap / 冷却）驱动相位，而非把过渡帧
 * 当常态。数值全部为 [C] 工程量级，不是 Apple 官方常数。
 *
 * 与既有零件的关系：只消费 `fluidPhysics.ts` 的 `TensionHysteresis` 事件、
 * `neckWaist(stretch)` 与 `CONNECT_STRETCH / SNAP_STRETCH`，不另造物理常数；
 * 不写 DOM、不写 CSS、不重烘焙位图，输出纯数值供场层连续驱动。
 */
import { BASE_WAIST, CONNECT_STRETCH, neckWaist, SNAP_STRETCH } from './fluidPhysics';

export type FusionPhase = 'bond' | 'still' | 'cool' | 'joined';

/** 断裂后冷却：期间不允许立刻重粘（对应「拉断冷却弹回」）[C] */
export const COOL_MS = 340;
/** 相接后进入稳态的滞留窗口 [C]，与发布会 ~0.34s 瞬态液桥同量级 */
export const BOND_MS = 340;
/** 完全合体的 stretch 阈值：中心距远小于半径和 [C] */
export const JOIN_STRETCH = 0.86;

export interface FusionStateSnapshot {
  phase: FusionPhase;
  /** 连续颈宽系数 0..1，由 neckWaist(stretch) 归一化，无阶跃 */
  bond: number;
  /** 冷却剩余 0..1，1=刚断开 */
  cool: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/**
 * 连续 bond：把 `neckWaist(stretch)` 的 [BASE_WAIST*0.6, BASE_WAIST]
 * 映射到 0..1。stretch 从 SNAP_STRETCH 降到 CONNECT_STRETCH 时单调升到 1，
 * 与 `buildNeckPlan` 的 `grow` 同语义但**无 NECK_ONSET=0.34 硬门控**。
 */
export function continuousBond(stretch: number): number {
  return clamp01(neckWaist(stretch) / BASE_WAIST);
}

export class FusionPhaseState {
  private phase: FusionPhase = 'still';
  private phaseAt = -1;
  private connected = false;

  /**
   * 每帧推进。`tensionEvent` 来自 `TensionHysteresis.update` 的 connect/snap。
   * 返回纯数值快照，消费侧自行写 CSS 变量 / 场配置。
   */
  update(
    stretch: number,
    tensionEvent: 'none' | 'connect' | 'snap',
    nowMs: number,
  ): FusionStateSnapshot {
    /* 冷却窗口内忽略 connect：官方「拉断冷却弹回」不允许立刻重粘。
       实测若不拦，snap 后 100ms 的一次 connect 会把相位直接切回 bond、
       bond 跳到 0.857，断裂动画被打断（§75 P2 专项 ⑨ 抓到）。 */
    if (tensionEvent === 'connect' && this.phase !== 'cool') {
      this.connected = true;
      this.phase = 'bond';
      this.phaseAt = nowMs;
    } else if (tensionEvent === 'snap') {
      this.connected = false;
      this.phase = 'cool';
      this.phaseAt = nowMs;
    }
    const elapsed = this.phaseAt < 0 ? Infinity : nowMs - this.phaseAt;
    if (this.phase === 'bond' && elapsed >= BOND_MS) {
      /* 瞬态液桥结束：按 stretch 分两种官方结局，不留常驻「多圆+颈」 */
      this.phase = stretch <= JOIN_STRETCH ? 'joined' : 'still';
      this.phaseAt = nowMs;
    } else if (this.phase === 'cool' && elapsed >= COOL_MS) {
      this.phase = 'still';
      this.phaseAt = nowMs;
    }
    const cool = this.phase === 'cool'
      ? 1 - clamp01(elapsed / COOL_MS)
      : 0;
    /* 冷却期强制 bond=0（不立刻重粘）；其余相位按 stretch 连续给出，
       断裂后无回弹由 cool 单调收敛保证。 */
    const bond = this.phase === 'cool'
      ? 0
      : (this.connected || this.phase === 'joined'
        ? continuousBond(stretch) : 0);
    return { phase: this.phase, bond, cool };
  }

  get current(): FusionPhase { return this.phase; }
  get isConnected(): boolean { return this.connected; }

  /** 暴露给验收的只读口径（与 FUSION_STANDARD 同源，不自造） */
  static contract() {
    return { connectStretch: CONNECT_STRETCH, snapStretch: SNAP_STRETCH,
      joinStretch: JOIN_STRETCH, bondMs: BOND_MS, coolMs: COOL_MS,
      phases: ['bond', 'still', 'cool', 'joined'] as FusionPhase[],
      source: 'TensionHysteresis 事件 + neckWaist(stretch) 连续驱动（[C] 工程量级）' };
  }
}
