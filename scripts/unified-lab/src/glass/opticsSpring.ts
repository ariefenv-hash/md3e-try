/**
 * opticsSpring —— 交互态弹簧驱动光学（§37 换成 Liquid Glass 真实交互物理）
 * ============================================================================
 * 旧路线：AOSP `M3_SPRING_EXPRESSIVE_FAST` (k=800, ζ=0.6) 半隐式欧拉数值积分，
 *         一套参数从按下用到松手，按压倍率写死 1.28。
 * 新路线：`interactionSpring` 的解析弹簧 + `flexBehavior` 双套参数
 *         （按压 tracking / 松手 release），按压倍率由 `flexPressScale`
 *         按控件实际尺寸自适应派生；静止恒 value=1（扁平）、零 rAF。
 * 消费方式不变：rAF 内命令式直写 `setFilterScale`，不触发 React 重渲染
 *         （对应参考仓 frame.ts 的 commit/flushSync 同帧合成语义）。
 */
import { getFilterBaseScale, prefersReducedMotion, setFilterScale } from './liquidGlassKernel';
import {
  flexBehavior, flexPressScale, makeChannel, retarget, stepInteractionChannel,
  type InteractionChannel,
} from './interactionSpring';

/** 结算用控件尺寸（与参考仓 flex 规格的 CSS px 口径一致） */
const CONTROL_SIZE: readonly [number, number] = [48, 48];

/** 按压抬升倍率：flexPressScale([48,48]) ≈ 1.33，取代旧写死 1.28 */
export const OPTICAL_PRESS_FACTOR = flexPressScale(CONTROL_SIZE);

export interface OpticalSpringHandle {
  press(): void;
  release(onSettled?: () => void): void;
  rebind(oldId: string, newId: string, cap?: number): void;
  stop(): void;
}

/**
 * §49：caps 为按滤镜 id 给出的「位移 scale 硬上限」（通常取玻璃本地半径）。
 * 按压抬升 c.value>1 时，小尺寸瞬态水滴的 scale 会被推过自己的半径，
 * 违反 §40「不越界抽取邻近背景」物理红线。cap 只钳抬升态，不改变 baseScale。
 */
export function createOpticalSpring(
  filterId: string | string[],
  explicitBase?: number,
  caps?: Record<string, number>,
): OpticalSpringHandle {
  /* §45：一个按压可同时驱动「弹簧槽位」与「瞬态小球 drop 滤镜」。
     旧签名只接 slotId，小球的折射 scale 恒定不变 —— 按压时没有
     「玻璃化逐渐调制」的过程（官方 materialize：gradually modulating
     light bending），用户直观感受就是「液态玻璃效果不明显」。
     各滤镜仍用自己的 baseScale，不串味。 */
  const ids = Array.isArray(filterId) ? [...filterId] : [filterId];
  const activeCaps: Record<string, number> = { ...(caps ?? {}) };
  const base = explicitBase || getFilterBaseScale(ids[0]);
  const c: InteractionChannel = makeChannel(1, 0.5, 1);
  retarget(c, 1, flexBehavior(CONTROL_SIZE, false)); // 静止：扁平、释放参数
  let raf = 0;
  let last = 0;
  let pressed = false;
  let settledCb: (() => void) | null = null;

  const loop = (t: number) => {
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
    last = t;
    // 解析解，无数值积分漂移；dt 上限只防后台恢复后的超大步长
    const running = stepInteractionChannel(c, dt);
    for (const id of ids) {
      const activeBase = getFilterBaseScale(id) || base;
      setFilterScale(id, activeBase * c.value, activeCaps[id]);
    }
    const done = !running && !pressed && Math.abs(c.value - 1) < 0.002;
    if (done) {
      raf = 0;
      last = 0;
      const cb = settledCb;
      settledCb = null;
      if (cb) setTimeout(cb, 0);
      return;
    }
    raf = requestAnimationFrame(loop);
  };

  const kick = () => {
    if (!raf) {
      last = 0;
      raf = requestAnimationFrame(loop);
    }
  };

  return {
    press() {
      if (prefersReducedMotion()) return;
      pressed = true;
      settledCb = null;
      // 按压：抬升 + tracking 参数（比 release 更跟手）
      retarget(c, OPTICAL_PRESS_FACTOR, flexBehavior(CONTROL_SIZE, true));
      kick();
    },
    release(onSettled) {
      if (prefersReducedMotion()) {
        onSettled?.();
        return;
      }
      pressed = false;
      // 松手：回扁平 + release 参数（临界/轻欠阻尼回弹，glow 归零）
      retarget(c, 1, flexBehavior(CONTROL_SIZE, false));
      settledCb = onSettled ?? null;
      if (raf) return;
      onSettled?.();
    },
    rebind(oldId, newId, cap) {
      const idx = ids.indexOf(oldId);
      if (idx >= 0) ids[idx] = newId;
      else if (!ids.includes(newId)) ids.push(newId);
      if (cap !== undefined) activeCaps[newId] = cap;
      const activeBase = getFilterBaseScale(newId) || base;
      setFilterScale(newId, activeBase * c.value, activeCaps[newId]);
    },
    stop() {
      pressed = false;
      settledCb = null;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
      c.value = 1;
      c.velocity = 0;
      retarget(c, 1, flexBehavior(CONTROL_SIZE, false));
      /* §49：stop() 必须遍历所有 ids。旧实现把数组直接传给单位滤镜 API，
         在 [slotId, ...dropIds] 多滤镜场景下只有第一个（或根本无效）被还原。 */
      for (const id of ids) {
        const activeBase = getFilterBaseScale(id) || base;
        setFilterScale(id, activeBase, activeCaps[id]);
      }
    },
  };
}
