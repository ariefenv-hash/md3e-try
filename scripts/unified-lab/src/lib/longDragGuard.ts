/**
 * longDragGuard —— 真·长按拖拽守卫（§56）
 * ==========================================================================
 * 【用户症状】「短时间的长度还行，大概一超过一秒钟它就自动松手，即使我没有
 *   将我的手指移开屏幕，仍然是在拖动对应的东西」。
 *
 * 【真 Chrome 移动端复现】CDP `Input.dispatchTouchEvent` 持续 touchMove 2 秒，
 *   事件序列（相对 pointerdown）：
 *     pointerdown@0 → touchstart@17 → **pointercancel@841** → lostpointercapture@844
 *   之后手指继续移动，`aria-valuenow` 卡在 1.05 不再变化；touchend 直到
 *   真正抬手才到。即 Chrome Android 的**长按默认手势**（~500–900ms）抢走
 *   pointer 并发 pointercancel，随后浏览器释放 pointer capture，
 *   `onPointerCancel` / `onLostPointerCapture` 把拖拽判成"松手"。
 *
 * 【A/B 淘汰的两条常见做法】本侧逐项实测（真 Chrome 153 / isMobile / hasTouch）：
 *   - `document.addEventListener('contextmenu', e=>e.preventDefault(), true)`
 *     → pointercancel@914，**无效**；AospExpressiveSwitch 第 24 轮就只做了这个。
 *   - `-webkit-touch-callout:none` + `user-select:none` + `-webkit-user-select:none`
 *     → pointercancel@810，**无效**。
 *   - **`touchstart` 上 `preventDefault()`（非 passive、capture）→ 零 pointercancel，
 *     2 秒后 aria-valuenow 从 1.05 继续到 1.2，拖动全程存活。**
 *
 * 【为什么不能全局 preventDefault】Chrome 在 touchstart 被 preventDefault 后会
 *   抑制合成的 mouse/click。AospExpressiveSwitch 非拖拽态完全靠 `onClick` 切换，
 *   radio / button / tab 等也依赖 click。故守卫只作用于**纯 Pointer Events 自管
 *   拖拽**的宿主：computed `touch-action: none` 且不是上述 click 语义角色。
 *   这类宿主本来就不允许原生滚动，抑制 click 无副作用。
 */
const CLICK_ROLES = new Set([
  'button', 'switch', 'radio', 'checkbox', 'tab', 'menuitem', 'option',
]);

/** 是否属于「纯 pointer 自管拖拽」宿主 */
export function isLongDragHost(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  /* 从触点向上找最近的 touch-action:none 宿主 */
  let node: Element | null = target;
  let host: Element | null = null;
  while (node) {
    if (getComputedStyle(node).touchAction === 'none') { host = node; break; }
    node = node.parentElement;
  }
  if (!host) return false;
  /* §61：显式标记为「纯 Pointer Events 自管拖拽」的宿主优先放行。
     展示吸附态的固定小组件多为 <button>，但它们的点击语义由 pointerup
     的位移阈值自行判定（不依赖合成 click），故即使 tagName=button 也要
     能吃 touchstart preventDefault，否则超过 1 秒必被长按手势抢断。 */
  if (host.hasAttribute('data-md3e-drag-host')) return true;
  /* 依赖合成 click 的控件不在此列（防止吞掉切换/选中语义） */
  const role = host.getAttribute('role');
  if (CLICK_ROLES.has(host.tagName.toLowerCase()) || (role && CLICK_ROLES.has(role))) return false;
  if (host.closest('[data-md3e-keep-click="1"]')) return false;
  return true;
}

/**
 * 安装一次文档级 capture 监听，返回卸载函数。
 * 用 `document` 而非 Bridge 宿主：部分拖动舞台不在 Bridge 子树内。
 */
export function installLongDragGuard(): () => void {
  if (typeof document === 'undefined') return () => {};
  const onTouchStart = (e: TouchEvent) => {
    if (e.defaultPrevented || e.touches.length > 1) return;
    if (isLongDragHost(e.target)) e.preventDefault();
  };
  document.addEventListener('touchstart', onTouchStart, { capture: true, passive: false });
  return () => document.removeEventListener('touchstart', onTouchStart, { capture: true });
}
