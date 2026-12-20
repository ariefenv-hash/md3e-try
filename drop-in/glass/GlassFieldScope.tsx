"use client";
/**
 * GlassFieldScope —— 容器级单一共享位移场的作用域（T0 / T1 / T4）
 * ============================================================================
 * 【架构】对应 Apple `GlassEffectContainer(spacing:)`：容器把每个带 glassEffect
 * 的视图「贡献一个形状」到共享形状集，一次渲染；成员不再各自 ensureGlassFilter。
 * 本作用域持有**唯一一张合并位移图与一棵 filter 树**，成员 HOC 只读共享结果。
 * 这直接修掉「折射只作用于外层底板、组件本体各自为政」的结构问题：同组开关、
 * 滑块与卡片都由同一张位移场折光，颈部是合并场的梯度副产品。
 *
 * 【不做吸附态状态机】官方只有 paths start to blend / merge the shapes /
 * morph apart or together，未找到 pull / snap / attract / magnetic；真机的液滴感
 * 来自颈部占据间隙的视觉重心内移，几何位置不变。故**不建邻居吸引位移弹簧**，
 * 暴露的只有 spacing（反应开始范围，不是合并阈值）与 union（glassEffectUnion 语义）。
 *
 * 【性能红线】成员注册/尺寸变化才重建（idle 调度 + 组合指纹缓存键）；拖拽期间
 * 冻结合并场、只做速度形变，松手后 syncMembers 重注册重建。每帧不 setState、
 * 不重建位图；静止态 backdrop-filter 仍为 none，activeLensCap / LRU 64 /
 * 4+3 filter DOM 上限 / 零降采样全部继承。
 *
 * 【D 层诚实标注】本文件是 D 层 Web 光学材质增强（SVG feDisplacementMap 烘焙期
 * 等价口径），不是 AOSP 17 真值，也不使用 iOS 私有 API。spacing 默认值与
 * k = 2×spacing 属 C 层实现假设，需真机标定。
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { GLASS_TIERS, bakeDisplacementMap, ensureContainerFilter, rebindGlassFilter,
  releaseGlassFilter, schedulePrewarm, type BakedMap, type FieldShape,
  type GlassComponentSpec, type GlassField } from './liquidGlassKernel';
import { FIELD_MEMBER_CAP, fieldFingerprint } from './containerField';

export interface GlassFieldActions {
  /** 成员注册（传 DOM 元素，容器自己读相对坐标；稳定引用，绝不在每帧调用） */
  registerMember(id: string, el: HTMLElement): void;
  unregisterMember(id: string): void;
  /** 拖拽结束后重注册一次 → 组合指纹变化 → 重建合并场（非每帧） */
  syncMembers(): void;
}

const NoopActions: GlassFieldActions = {
  registerMember: () => {}, unregisterMember: () => {}, syncMembers: () => {},
};

export interface GlassFieldState {
  filterId: string;
  map: BakedMap | null;
  field: GlassField | null;
  spacing: number;
  union: boolean;
}

const ActionsContext = createContext<GlassFieldActions>(NoopActions);
const StateContext = createContext<GlassFieldState | null>(null);

export function useGlassFieldActions(): GlassFieldActions { return useContext(ActionsContext); }
export function useGlassFieldState(): GlassFieldState | null { return useContext(StateContext); }

export interface GlassFieldScopeProps {
  children: React.ReactNode;
  /** 反应开始范围（CSS px，默认 40）；k = 2×spacing 由其派生 */
  spacing?: number;
  /** 对应 glassEffectUnion：无视距离归入同一形状 */
  union?: boolean;
  /** 容器场几何档位（默认 card）；只决定厚度/雾霜，不决定颜色 */
  tier?: GlassComponentSpec['tier'];
  /** 外观缓存键因子（甜品口味/明暗），由外层注入，避免第二套取色 */
  appearanceKey?: string;
  refractionScale?: number;
}

export const GlassFieldScope: React.FC<GlassFieldScopeProps> = ({
  children, spacing = 40, union = false, tier = 'card', appearanceKey, refractionScale = 1,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const members = useRef(new Map<string, HTMLElement>());
  const filterRef = useRef('');
  const [state, setState] = useState<GlassFieldState>({
    filterId: '', map: null, field: null, spacing, union,
  });

  const build = useCallback(() => {
    const host = hostRef.current;
    if (!host || !members.current.size) return;
    const box = host.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return;
    const dpr = window.devicePixelRatio || 1;
    const shapes: FieldShape[] = [];
    let n = 0;
    for (const el of members.current.values()) {
      if (n++ >= FIELD_MEMBER_CAP) break;         // C 层成员上限，与活动透镜数分开计数
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      shapes.push({
        x: (r.left - box.left) * dpr,
        y: (r.top - box.top) * dpr,
        w: r.width * dpr,
        h: r.height * dpr,
        radius: Math.min(28, Math.min(r.width, r.height) / 2) * dpr,
      });
    }
    if (!shapes.length) return;
    const field: GlassField = { members: shapes, spacing, union };
    const spec: GlassComponentSpec = {
      name: 'GlassFieldScope', tier, ...GLASS_TIERS[tier],
      appearanceKey: [appearanceKey ?? '', fieldFingerprint(field)].join('#'),
      refractionScale,
      field,
    };
    // 位图始终严格 CSS × DPR 全分辨率；组合指纹已在 mapKey 内命中 LRU
    const map = bakeDisplacementMap(box.width, box.height, dpr, spec);
    const id = filterRef.current || ensureContainerFilter(spec, map);
    if (filterRef.current) rebindGlassFilter(filterRef.current, map, spec);
    filterRef.current = id;
    setState({ filterId: id, map, field, spacing, union });
  }, [spacing, union, tier, appearanceKey, refractionScale]);

  const schedule = useCallback(() => { schedulePrewarm(build); }, [build]);
  const scheduleRef = useRef(schedule);
  scheduleRef.current = schedule;   // 最新 build 放 ref：spacing/union 变化不触发 cleanup，容器树保持

  const actions = useMemo<GlassFieldActions>(() => ({
    registerMember(id, el) { members.current.set(id, el); schedule(); },
    unregisterMember(id) { if (members.current.delete(id)) schedule(); },
    syncMembers() { schedule(); },
  }), [schedule]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const ro = new ResizeObserver(() => scheduleRef.current());
    ro.observe(host);
    return () => {
      ro.disconnect();
      if (filterRef.current) { releaseGlassFilter(filterRef.current); filterRef.current = ''; }
      members.current.clear();
    };
  }, []);

  const value = useMemo(() => state, [state]);
  return (
    <ActionsContext.Provider value={actions}>
      <StateContext.Provider value={value}>
        <div
          ref={hostRef}
          data-md3e-glass-field="container"
          data-md3e-glass-field-spacing={spacing}
          data-md3e-glass-field-k={(spacing * 2).toFixed(1)}
          data-md3e-glass-field-union={union ? '1' : '0'}
          data-md3e-glass-field-members={state.field?.members.length ?? 0}
          style={{ position: 'relative', isolation: 'isolate', contain: 'paint' }}
        >
          {children}
        </div>
      </StateContext.Provider>
    </ActionsContext.Provider>
  );
};
