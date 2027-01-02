/**
 * engineCapabilities —— 只读能力诊断层（§36/§37：兼容基线钉在 Chrome 153）
 * ============================================================================
 * 本层只做「能力探测 + 分档 + 可覆盖 + 自动回落」，**不把任何高版本变成运行门槛**。
 * 参考来源（仅借语义，不搬实现）：robinWongM/liquid-glass 的
 * `htmlInCanvasSupported()` 与 `getSharedDevice()`；官方状态见 docs/官方参考对照.md。
 *
 * §36 核查（docs/CHROME158-NECESSITY.md）：158 只修了 157 的 HTML-in-Canvas
 * 滚动绘制 bug；153 之后没有任何「必须保留高版本」的特色或数倍性能优化。
 * §37 起 **native158 档位纯诊断，不再启用任何原生增强**（LiquidGlassScope
 * 已不挂载 attachNativeBackdrop）；保留档位名只为历史可观测性。
 *
 * 四档（从强到弱，均为只读诊断，不改变渲染路线）：
 *   native158  HTML-in-Canvas + WebGPU 均在（仅标记，不启用快照）
 *   webgpu     仅 WebGPU（可标记 GPU 计时能力，折射仍走 SVG 位移图）
 *   svg        Chromium 系 → 现有 feDisplacementMap + backdrop-filter 路径
 *   css        其余内核 → 背景副本 + 纯 CSS 模糊回落，绝不白屏
 *
 * 任何新 API 调用都必须包 try/catch 并允许逐级回落；`?glassEngine=` 与
 * localStorage 覆盖仅用于调试与自动化分支模拟，不改变默认行为。
 */
export type GlassEngine = 'native158' | 'webgpu' | 'svg' | 'css';

export const ENGINE_ORDER: readonly GlassEngine[] = ['css', 'svg', 'webgpu', 'native158'];
export const ENGINE_OVERRIDE_KEY = 'md3e.glass.engine';

export interface EngineFeatures {
  htmlInCanvas: boolean;
  webgpu: boolean;
  drawElementImageToTexture: boolean;
  svgBackdropFilter: boolean;
  timestampQuery: boolean;
}

export interface EngineSnapshot extends EngineFeatures {
  engine: GlassEngine;
  overridden: boolean;
  reason: string;
}

/** 只读能力探测：全部走 typeof / in，不触发任何 GPU 设备申请或绘制 */
export function detectEngineFeatures(): EngineFeatures {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { htmlInCanvas: false, webgpu: false, drawElementImageToTexture: false,
      svgBackdropFilter: false, timestampQuery: false };
  }
  const proto = HTMLCanvasElement.prototype as unknown as Record<string, unknown>;
  const gpu = (navigator as unknown as Record<string, unknown>).gpu;
  const queue = typeof GPUQueue !== 'undefined'
    ? (GPUQueue.prototype as unknown as Record<string, unknown>) : {};
  const css = typeof CSS !== 'undefined' && typeof CSS.supports === 'function';
  return {
    htmlInCanvas: Boolean(gpu) && 'requestPaint' in proto && 'updateElementGeometry' in proto && 'onpaint' in proto,
    webgpu: Boolean(gpu),
    drawElementImageToTexture: typeof queue.drawElementImageToTexture === 'function',
    /* §74 P0：普通 blur() 支持不代表 SVG url() 滤镜可用（Safari/Firefox 会被误报为
       true，进而走不互操作的 backdrop-filter:url() 路径）。W3C svgwg#1142 明确该能力
       尚无互操作标准；只认 url() 语法探测，其余内核自然回落 css 档。 */
    svgBackdropFilter: css && CSS.supports('backdrop-filter', 'url("#f")'),
    timestampQuery: css && CSS.supports('backdrop-filter', 'blur(2px)'),
  };
}

/** 归一化覆盖值：非法值一律忽略，避免误锁死在低档 */
export function normalizeEngine(v: unknown): GlassEngine | null {
  return typeof v === 'string' && (ENGINE_ORDER as readonly string[]).includes(v)
    ? (v as GlassEngine) : null;
}

/** 解析 URL / localStorage 覆盖（URL 优先），没有则 null */
export function readEngineOverride(): GlassEngine | null {
  if (typeof window === 'undefined') return null;
  try {
    const q = new URLSearchParams(window.location.search).get('glassEngine');
    const fromUrl = normalizeEngine(q);
    if (fromUrl) return fromUrl;
    const fromStore = normalizeEngine(window.localStorage.getItem(ENGINE_OVERRIDE_KEY));
    return fromStore;
  } catch { return null; }
}

/** 自然档位：能力决定，不读 UA、不猜版本号 */
export function naturalEngine(f: EngineFeatures = detectEngineFeatures()): GlassEngine {
  if (f.htmlInCanvas && f.webgpu && f.drawElementImageToTexture) return 'native158';
  if (f.webgpu) return 'webgpu';
  if (f.svgBackdropFilter) return 'svg';
  return 'css';
}

/**
 * 最终档位：覆盖只可**降档**，不可凭空升档（防止在 153 上伪造 158 原生能力）。
 * 这样 `?glassEngine=native158` 在 153 上会安全落到 svg，而不是崩掉。
 */
export function resolveEngine(override?: string | null): EngineSnapshot {
  const f = detectEngineFeatures();
  const natural = naturalEngine(f);
  const raw = override === undefined ? readEngineOverride() : normalizeEngine(override);
  const capped = raw && ENGINE_ORDER.indexOf(raw) <= ENGINE_ORDER.indexOf(natural) ? raw : null;
  const engine = capped ?? natural;
  return {
    ...f,
    engine,
    overridden: Boolean(capped && capped !== natural),
    reason: capped ? `override:${capped}` : `natural:${natural}`,
  };
}

/** §36 起恒 false：原生 backdrop 快照增强明确不采纳（只读诊断，不启用） */
export function canUseNativeBackdrop(_s: EngineSnapshot = resolveEngine()): boolean {
  return false;
}

/** 是否允许 GPU 时间戳观测（仅 webgpu 及以上） */
export function canUseGpuTiming(s: EngineSnapshot = resolveEngine()): boolean {
  return s.engine === 'webgpu' || s.engine === 'native158';
}

/** 闸门用契约快照：所有分支可静态断言，不依赖真机内核 */
export function engineCapabilitiesContract() {
  return {
    order: [...ENGINE_ORDER],
    overrideKey: ENGINE_OVERRIDE_KEY,
    downgradeOnly: true,
    chromeBaseline: 153,
    diagnosticsOnly: true,
    nativeBackdrop: 'not adopted (§36: 158 只是 bugfix，快照全量重绘慢)',
    cssFallback: '背景副本 + 纯 CSS 模糊，绝不白屏',
  };
}
