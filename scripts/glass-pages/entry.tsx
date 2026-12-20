/**
 * Glass Lab Pages —— 按原版 UI 布局稍改的分支展示页（scripts/ 内独立资产）
 * ============================================================================
 * 布局 1:1 沿用原版 src/components/ripple/App.tsx 的「Top Bar Contract」：
 *   sticky 顶栏三区（wordmark / 简洁单行导航 / 1 个深色模式 action）、
 *   main.mx-auto.max-w-7xl.px-6.py-10.space-y-16、hero 区、表格区、footer 四栏。
 * 只做「稍微改一下」：文案与导航换成玻璃实验室口径、顶栏去掉 backdrop-blur
 * （贴合玻璃层静止零 backdrop-filter 契约，改纯色不透明底）、主区嵌入试吃台。
 *
 * 甜品玻璃为 **D 层 Web 光学材质增强**，不是 AOSP 17 源码真值；
 * 色值只读派生自 buildM3Theme（HCT A 层真值）。零渐变、零降采样、零 npm 运行时依赖。
 */
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { buildM3Theme } from '../../drop-in/aosp/dynamicColor';
import { TastingApp } from '../dessert-tasting/entry';

const SEED = '#6750A4';
const TOP_LINKS: [string, string][] = [
  ['#tasting', '甜品试吃台'],
  ['#compare', '三态对照'],
  ['#contract', '性能契约'],
  ['#limits', '验证留口'],
  ['../liquid-glass-lab/', '统一实验室'],
  ['#about', '关于本页'],
];

function App() {
  const [isDark, setIsDark] = useState(false);
  const theme = buildM3Theme(SEED, 'tonal_spot', isDark);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.style.setProperty('--md-sys-color-primary', theme.primary);
    root.style.setProperty('--md-sys-color-on-primary', theme.onPrimary);
    root.style.setProperty('--md-sys-color-surface', theme.surface);
    root.style.setProperty('--md-sys-color-on-surface', theme.onSurface);
    root.style.setProperty('--md-sys-color-outline', theme.outline);
    root.style.setProperty('--md-sys-color-outline-variant', theme.outlineVariant);
    // 与试吃台调试条的明暗开关同步（同一页只有一套明暗口径）
    (window as Window & { __tasting?: { setDark: (b: boolean) => void } }).__tasting?.setDark(isDark);
  }, [isDark, theme]);

  return (
    <div data-glass-pages="true" className="relative z-10 min-h-screen text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Bar Contract: 3 zones（wordmark / 简洁单行链接 / 1 action），与原版同位 */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a href="#lab" className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            Glass Lab
          </a>
          <nav aria-label="主导航"
            className="hidden md:flex min-w-0 overflow-x-auto items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {TOP_LINKS.map(([href, label]) => (
              <a key={href} href={href}
                className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">{label}</a>
            ))}
          </nav>
          <div className="flex items-center shrink-0">
            <button type="button" data-pages-dark onClick={() => setIsDark((d) => !d)}
              style={{ backgroundColor: theme.primary, color: theme.onPrimary }}
              className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium hover:opacity-90 transition-opacity whitespace-nowrap shrink-0">
              {isDark ? '浅色模式' : '深色模式'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-10 space-y-16">
        <section id="lab" className="max-w-3xl space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>glass-lab 分支</span><span aria-hidden="true">·</span>
            <span>Liquid Glass → Dessert Glass</span><span aria-hidden="true">·</span>
            <span>Monet HCT × 弹簧驱动光学</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
            甜品玻璃实验室 · 26 组件的 D 层光学材质增强
          </h1>
          <p className="text-base leading-relaxed text-slate-600 dark:text-slate-300">
            在原有 26 个组件之外并列接入液态玻璃材质层：三态材质（<code className="font-mono text-xs">matte / liquid / dessert</code>）、
            10 种 HCT 口味、可调甜度/厚度/霜度，以及按压时由 <code className="font-mono text-xs">M3_SPRING_EXPRESSIVE_FAST</code> 驱动的
            折射脉冲。本页为 <b>D 层 Web 光学材质增强</b>展示，不是 AOSP android-17.0.0_r1 源码真值。
          </p>
        </section>

        {/* 主区只换内容：试吃台整块嵌入，调试条与本地 Vite 版同源 */}
        <section id="tasting" className="scroll-mt-24 space-y-4">
          <div className="max-w-3xl space-y-2">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">甜品玻璃 · 可视化试吃台</h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              顶栏调试条可切三态、明暗、10 变体口味（<code className="font-mono text-xs">cmf</code> 标明仅 palette）、
              甜度/厚度/霜度三滑块与壁纸 preset；下方组件可直接按压感受果冻回弹。
            </p>
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
            <TastingApp />
          </div>
        </section>

        <section id="compare" className="scroll-mt-24 space-y-4">
          <div className="max-w-3xl space-y-2">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">三态材质 · 口味对照</h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              <code className="font-mono text-xs">matte</code> 等同 <code className="font-mono text-xs">glassOff</code>（AOSP 17 原貌对照基准），
              <code className="font-mono text-xs">liquid</code> 为 Step 1 中性液态玻璃（向后兼容），
              <code className="font-mono text-xs">dessert</code> 叠加糖浆染色体与同色系糖霜 inset 高光边。
              全部色相只读派生自 <code className="font-mono text-xs">M3ThemeTokens</code>，零硬编码糖果色 HEX、零 CSS 渐变。
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[
              ['tonal_spot', '海盐清透', '克制轻霜，主色透如薄盐'],
              ['expressive', '撞色马卡龙', '糖霜边微混 tertiary 同色阶'],
              ['vibrant', '浓郁果汁', '糖浆厚、饱和度高'],
              ['monochromatic', '纯净矿泉冰晶', '零彩度，仅明暗折光'],
            ].map(([v, name, note]) => (
              <div key={v} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">{name}</div>
                <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{v}</div>
                <div className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">{note}</div>
              </div>
            ))}
          </div>
        </section>

        <section id="contract" className="scroll-mt-24 space-y-4">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">性能契约 · 收官实测</h2>
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                <tr><th className="px-4 py-2.5 font-medium">契约项</th><th className="px-4 py-2.5 font-medium">实测值</th><th className="px-4 py-2.5 font-medium">口径</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                {[
                  ['活跃 lens / 弹簧槽位上限', '3 / 3', 'activeLensCap = SPRING_SLOT_CAP'],
                  ['<filter> DOM 节点', '4 静态 + 3 槽位 <= 7', '位图全分辨率共享，槽位只重绑 feImage'],
                  ['位图尺寸', 'CSS × DPR', '零降采样；DPR=3 已验 PNG 头'],
                  ['26 组件同屏', '4 filter · maxLens 2', '静止活跃 backdrop-filter = 0'],
                  ['烘焙耗时 p95', '24.8ms（DPR3 单块 103ms）', '64 行分块烘焙，LRU 上限 64'],
                  ['分支闸门 / tsc', '85 项全绿 / 0 错', 'Step 1+2+3 断言全部保留'],
                ].map(([a, b, c]) => (
                  <tr key={a}><td className="px-4 py-2.5 font-mono">{a}</td><td className="px-4 py-2.5">{b}</td><td className="px-4 py-2.5">{c}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="unified" className="scroll-mt-24 space-y-4">
          <div className="max-w-3xl space-y-2">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">统一实验室 · MD3e × Liquid Glass Lab</h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              合并进本站的第二条实验线：把玻璃材质做成<b>原生容器基元</b>（GlassSurface）、
              带 Snell 折射舞台与分栏套件，静态产物已部署在同站
              <code className="mx-1 font-mono text-xs">liquid-glass-lab/</code>子路径。
              该线含色散与径向渐变、依赖构建期 npm 包，<b>不并入本分支的红线自包含层</b>，
              仅作为独立展示资产收编；两套实验室入口在本页导航与页脚互通。
            </p>
            <a href="../liquid-glass-lab/" data-pages-unified
              style={{ backgroundColor: theme.primary, color: theme.onPrimary }}
              className="inline-flex items-center rounded-lg px-4 py-2 text-xs font-medium hover:opacity-90 transition-opacity">
              打开统一实验室 →
            </a>
          </div>
        </section>

        <section id="limits" className="scroll-mt-24 space-y-4">
          <div className="max-w-3xl space-y-2">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">验证留口 · 真机人工把关</h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              桌面 Chrome 已过全部静态 / 运行时 / 压测断言；<b>webkit 与 firefox 内核未安装</b>，
              仅做了 Chromium 强制背景副本分支模拟，未真内核实跑。iOS Safari、Android Chrome 触控手感、
              折叠屏与 DPR=3 大面板主观卡顿仍待真机验证。
            </p>
          </div>
        </section>
      </main>

      <footer id="about" className="scroll-mt-24 border-t border-slate-200 dark:border-slate-800">
        <div className="mx-auto max-w-7xl px-6 py-10">
          <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">关于本页 · 项目性质说明</h2>
          <div className="mt-5 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {[
              ['性质与定位', 'glass-lab 分支的实验性展示页，学习 / 研究性质。甜品玻璃是 D 层 Web 光学材质增强，不是 AOSP 17 源码真值，也不冒充任何官方实现。'],
              ['数据与代码溯源', '色值来自 buildM3Theme（HCT A 层真值）；弹簧只读复用 aosp/spring 的 M3_SPRING_EXPRESSIVE_FAST（k=800, ζ=0.6）；折射层语义参考两个 MIT 开源仓库。'],
              ['交互与分发说明', '43 个原有 drop-in 文件逐字节未动；全部增量位于 drop-in/glass 与分支内脚本。零 npm 运行时依赖、零 @/ 别名、零渐变、零色散。'],
              ['还原边界 · 使用须知', 'cmf 变体仅 palette 定义，未接 2026 角色 tone 映射；静止态严格零 backdrop-filter；真机跨引擎表现尚未验证。'],
            ].map(([h, p]) => (
              <div key={h} className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{h}</h3>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">{p}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="border-t border-slate-200 dark:border-slate-800 py-8">
          <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-4 px-6 text-xs text-slate-500 dark:text-slate-400">
            <span>Liquid glass layer ported with MIT-semantic reference · HCT tokens from AOSP / MDC-Android</span>
            <div className="flex flex-wrap items-center gap-4">
              <a href="../liquid-glass-lab/" style={{ color: theme.primary }} className="font-medium hover:underline whitespace-nowrap">统一实验室</a>
              <span aria-hidden="true">·</span>
              <a href="../" style={{ color: theme.primary }} className="font-medium hover:underline whitespace-nowrap">返回原版主站</a>
              <span aria-hidden="true">·</span>
              <span className="font-mono">cap 3 · 4+3 filters · LRU 64 · no dispersion</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);
