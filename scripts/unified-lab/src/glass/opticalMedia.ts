/**
 * opticalMedia —— 真实光学介质色散数据库（Schott / refractiveindex.info）
 * ============================================================================
 * 1. 基于真实 Cauchy 经验色散方程 n(λ) = A + B/λ² + C/λ⁴（λ 单位 μm）；
 * 2. 提供阿贝数 Abbe V_d、Fraunhofer C/d/F 谱线折射率、全反射临界角 θ_c；
 * 3. 提供 Schlick Fresnel 反射率近似 R(θ) = R0 + (1 - R0)(1 - cosθ)^5；
 * 4. 导出非对称 R/G/B 色散通道倍率 [r, g, b]，让重火石 SF11 呈现真棱镜彩边、
 *    蓝宝石 Sapphire 保持低色散锐利边缘，替代旧版对称伪系数。
 */
import type { GlassProfile } from './liquidGlassKernel';

export type OpticalMediumId = 'water' | 'bk7' | 'sapphire' | 'sf11' | 'diamond';

export interface OpticalMediumPreset {
  id: OpticalMediumId;
  name: string;
  formula: string;
  /** Fraunhofer d 线折射率 (587.6 nm) */
  nd: number;
  /** 阿贝数 V_d = (n_d - 1) / (n_F - n_C)，越小色散越剧烈 */
  abbeVd: number;
  /** Cauchy 系数 A, B(μm²), C(μm⁴) */
  cauchy: readonly [number, number, number];
  /** 简短光学特性描述 */
  note: string;
  /** 适中的 Web 折射位移增益系数（相对于 n=1.50 基准） */
  refractionMultiplier: number;
  /** 默认建议的色散可见度倍率（确保 Web 视觉上直观可辨） */
  dispersionBoost: number;
}

export const OPTICAL_MEDIA: Record<OpticalMediumId, OpticalMediumPreset> = {
  water: {
    id: 'water',
    name: '纯净水',
    formula: 'H₂O',
    nd: 1.333,
    abbeVd: 55.7,
    cauchy: [1.3199, 0.00442, 0.00003],
    note: '轻盈低折射，如液滴初凝边缘柔缓',
    refractionMultiplier: 0.72,
    dispersionBoost: 0.75,
  },
  bk7: {
    id: 'bk7',
    name: '冕牌玻璃',
    formula: 'N-BK7',
    nd: 1.5168,
    abbeVd: 64.17,
    cauchy: [1.5046, 0.0042, 0.00003],
    note: '经典光学镜头材质，折射均衡低畸变',
    refractionMultiplier: 1.0,
    dispersionBoost: 1.0,
  },
  sapphire: {
    id: 'sapphire',
    name: '蓝宝石',
    formula: 'Al₂O₃',
    nd: 1.768,
    abbeVd: 72.2,
    cauchy: [1.7541, 0.00462, 0.00004],
    note: '超高折射但色散极低，边缘利落锐利',
    refractionMultiplier: 1.32,
    dispersionBoost: 0.55,
  },
  sf11: {
    id: 'sf11',
    name: '重火石',
    formula: 'SF11',
    nd: 1.7847,
    abbeVd: 25.76,
    cauchy: [1.749, 0.01355, 0.00025],
    note: '高折射超低阿贝数，棱镜虹彩分色极强',
    refractionMultiplier: 1.38,
    dispersionBoost: 1.75,
  },
  diamond: {
    id: 'diamond',
    name: '金刚石',
    formula: 'C',
    nd: 2.417,
    abbeVd: 55.4,
    cauchy: [2.378, 0.0131, 0.00018],
    note: '极致火彩与极小全反射临界角 (24.4°)',
    refractionMultiplier: 1.62,
    dispersionBoost: 1.5,
  },
};

export const OPTICAL_MEDIA_LIST: OpticalMediumPreset[] = [
  OPTICAL_MEDIA.water,
  OPTICAL_MEDIA.bk7,
  OPTICAL_MEDIA.sapphire,
  OPTICAL_MEDIA.sf11,
  OPTICAL_MEDIA.diamond,
];

/** 7 条可见光谱采样（红 C 线 → 紫 h 线） */
export interface SpectralBand {
  label: string;
  wavelengthNm: number;
  wavelengthUm: number;
  color: string;
}

export const SPECTRAL_BANDS: SpectralBand[] = [
  { label: 'C (红)', wavelengthNm: 656.3, wavelengthUm: 0.6563, color: '#ff4d4f' },
  { label: '橙', wavelengthNm: 615.0, wavelengthUm: 0.615, color: '#ff8a34' },
  { label: 'd (黄)', wavelengthNm: 587.6, wavelengthUm: 0.5876, color: '#ffd644' },
  { label: 'e (绿)', wavelengthNm: 546.1, wavelengthUm: 0.5461, color: '#39d98a' },
  { label: '青', wavelengthNm: 505.0, wavelengthUm: 0.505, color: '#26c6da' },
  { label: 'F (蓝)', wavelengthNm: 486.1, wavelengthUm: 0.4861, color: '#4d94ff' },
  { label: 'h (紫)', wavelengthNm: 404.7, wavelengthUm: 0.4047, color: '#a864ff' },
];

export interface OpticalProfileMeta {
  id: GlassProfile;
  label: string;
  note: string;
}

export const OPTICAL_PROFILES: OpticalProfileMeta[] = [
  { id: 'squircle', label: 'Squircle', note: '超椭圆平顶微弯' },
  { id: 'convex', label: 'Convex', note: '球面凸透镜聚光' },
  { id: 'dome', label: 'Dome', note: '抛物放大圆顶' },
  { id: 'rim', label: 'Rim', note: '柔和单环缘带' },
  { id: 'fluted', label: 'Fluted', note: '建筑长虹条纹玻璃' },
];

/** Cauchy 方程：n(λ) = A + B/λ² + C/λ⁴ */
export function cauchyIndex(medium: OpticalMediumPreset, wavelengthUm: number): number {
  const [A, B, C] = medium.cauchy;
  const l2 = wavelengthUm * wavelengthUm;
  return A + B / l2 + C / (l2 * l2);
}

/** 介质到空气的全反射临界角（度） */
export function criticalAngleDeg(ior: number): number {
  if (ior <= 1) return 90;
  return (Math.asin(1 / ior) * 180) / Math.PI;
}

/** Snell 定律：返回折射角（弧度）与是否全反射 */
export function snellRefract(
  n1: number,
  n2: number,
  thetaIRad: number,
): { thetaT: number; tir: boolean } {
  const sinT = (n1 / n2) * Math.sin(thetaIRad);
  if (Math.abs(sinT) > 1) return { thetaT: Math.PI / 2, tir: true };
  return { thetaT: Math.asin(sinT), tir: false };
}

/** Schlick Fresnel 正入射反射率 R0 */
export function fresnelR0(ior: number): number {
  const r = (ior - 1) / (ior + 1);
  return r * r;
}

/** Schlick Fresnel 任意角度反射率 R(θ) ∈ [0, 1] */
export function schlickFresnel(ior: number, thetaRad: number): number {
  const r0 = fresnelR0(ior);
  const cosTheta = Math.max(0, Math.min(1, Math.cos(thetaRad)));
  const m = 1 - cosTheta;
  return r0 + (1 - r0) * m * m * m * m * m;
}

/**
 * 计算非对称 R / G / B 通道位移倍率（以黄绿 d 线 587.6nm 为基准 1.0）。
 * 通过放大真实 (n(λ)-n_d)/(n_d-1) 相对偏移并叠加用户 dispersion 滑块，
 * 既忠实反映阿贝数大小顺序（SF11 >> Diamond > Water > BK7 > Sapphire），
 * 又保证 2D SVG 滤镜中的棱镜彩边清晰可观。
 */
export function computeChannelScales(
  medium: OpticalMediumPreset,
  userDispersion: number,
): [number, number, number] {
  const disp = Math.max(0, userDispersion);
  if (disp <= 0.005) return [1, 1, 1];
  const nR = cauchyIndex(medium, 0.6563);
  const nD = cauchyIndex(medium, 0.5876);
  const nB = cauchyIndex(medium, 0.4861);
  const denom = Math.max(0.08, nD - 1);
  // 真实相对偏离量放大至 UI 可感知范围，以用户 dispersion 滑块为强度锚点
  const relR = ((nR - nD) / denom) * 9.5;
  const relB = ((nB - nD) / denom) * 9.5;
  const gain = disp * 1.45;
  const sR = Math.max(0.68, Math.min(1.0, 1 + relR * gain));
  const sB = Math.min(1.42, Math.max(1.0, 1 + relB * gain));
  return [Number(sR.toFixed(3)), 1, Number(sB.toFixed(3))];
}

/** 计算给定入射角下 7 条可见光谱的折射结果 */
export function computeSpectralRays(medium: OpticalMediumPreset, thetaIDeg: number) {
  const thetaIRad = (Math.max(0, Math.min(89, thetaIDeg)) * Math.PI) / 180;
  return SPECTRAL_BANDS.map((band) => {
    const n = cauchyIndex(medium, band.wavelengthUm);
    const { thetaT, tir } = snellRefract(1, n, thetaIRad);
    return {
      ...band,
      n,
      thetaTDeg: (thetaT * 180) / Math.PI,
      thetaTRad: thetaT,
      tir,
    };
  });
}
