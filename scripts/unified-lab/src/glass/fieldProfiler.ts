/**
 * fieldProfiler —— 借参考仓 FrameProfiler 的观测口径（纯 JS，无 GPUQuerySet）
 * ============================================================================
 * 参考 `robinWongM/liquid-glass` 的 `profile.ts`：按 batch 聚合、p50/p90 分位数、
 * 分阶段统计、容量上限 1024 帧。我们用 performance.now() 记录 CPU 侧帧与烘焙耗时，
 * 不申请任何 GPU 设备；`webgpu` 档位下可由调用方额外传 GPU 时长（若有）。
 */
export const PROFILE_CAPACITY = 1024;

export interface ProfileSummary {
  frames: number;
  cpu: { p50: number | null; p90: number | null };
  bake: { p50: number | null; p90: number | null };
  stages: Record<string, number>;
}

function quantile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3);
}

export class FieldProfiler {
  private cpu: number[] = [];
  private bake: number[] = [];
  private stages = new Map<string, number>();

  push(cpuMs: number, bakeMs = 0, stage = 'frame'): void {
    if (this.cpu.length >= PROFILE_CAPACITY) { this.cpu.shift(); this.bake.shift(); }
    this.cpu.push(cpuMs);
    this.bake.push(bakeMs);
    this.stages.set(stage, (this.stages.get(stage) ?? 0) + 1);
  }

  summary(): ProfileSummary {
    return {
      frames: this.cpu.length,
      cpu: { p50: quantile(this.cpu, 0.5), p90: quantile(this.cpu, 0.9) },
      bake: { p50: quantile(this.bake, 0.5), p90: quantile(this.bake, 0.9) },
      stages: Object.fromEntries(this.stages),
    };
  }

  reset(): void { this.cpu = []; this.bake = []; this.stages.clear(); }
}

/** 单例 + 调试读数（与参考仓 window.__glassProfileReport 同风格，只读） */
const profiler = new FieldProfiler();
export function fieldProfiler(): FieldProfiler { return profiler; }
export function publishFieldProfiler(): void {
  if (typeof window === 'undefined') return;
  (window as unknown as Record<string, unknown>).__md3eFieldProfile = () => profiler.summary();
}

export function fieldProfilerContract() {
  return { capacity: PROFILE_CAPACITY, quantiles: ['p50', 'p90'], gpuDependency: 0 };
}
