import type { Effects } from "./types.ts";

export type EffectKey = keyof Effects;

export interface EffectRange {
  min: number;
  max: number;
  step: number;
}

export const EFFECT_RANGES: Readonly<Record<EffectKey, EffectRange>> = {
  brightness: { min: -1, max: 1, step: 0.01 },
  contrast: { min: -1, max: 1, step: 0.01 },
  saturation: { min: -1, max: 1, step: 0.01 },
  temperature: { min: -1, max: 1, step: 0.01 },
  vignette: { min: 0, max: 1, step: 0.01 },
  grain: { min: 0, max: 1, step: 0.01 },
  grainSize: { min: 1, max: 4, step: 0.1 },
};

/** 何もしないエフェクト */
export const NEUTRAL_EFFECTS: Readonly<Effects> = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  vignette: 0,
  grain: 0,
  grainSize: 1.5,
};

export interface EffectPreset {
  id: string;
  label: string;
  effects: Readonly<Effects>;
}

export const EFFECT_PRESETS: readonly EffectPreset[] = [
  { id: "none", label: "なし", effects: NEUTRAL_EFFECTS },
  {
    id: "film",
    label: "フィルム",
    effects: {
      ...NEUTRAL_EFFECTS,
      contrast: 0.1,
      saturation: -0.1,
      temperature: 0.15,
      vignette: 0.3,
      grain: 0.25,
    },
  },
  {
    id: "mono",
    label: "モノクロ",
    effects: { ...NEUTRAL_EFFECTS, contrast: 0.2, saturation: -1, vignette: 0.2, grain: 0.2 },
  },
  {
    id: "vivid",
    label: "ビビッド",
    effects: { ...NEUTRAL_EFFECTS, brightness: 0.05, contrast: 0.15, saturation: 0.35 },
  },
  {
    id: "retro",
    label: "レトロ",
    effects: {
      brightness: 0.05,
      contrast: -0.1,
      saturation: -0.25,
      temperature: 0.35,
      vignette: 0.45,
      grain: 0.35,
      grainSize: 2.5,
    },
  },
  {
    id: "cool",
    label: "クール",
    effects: { ...NEUTRAL_EFFECTS, contrast: 0.05, saturation: -0.05, temperature: -0.3 },
  },
];

/** 値を範囲内に収め、刻み幅に丸める。数値でなければ何もしない値にする */
export function clampEffect(key: EffectKey, value: number): number {
  if (!Number.isFinite(value)) return NEUTRAL_EFFECTS[key];
  const { min, max, step } = EFFECT_RANGES[key];
  const clamped = Math.min(max, Math.max(min, value));
  // 刻み幅に丸めたうえで、浮動小数点の端数（0.30000000000000004 など）を落とす
  return Number((Math.round(clamped / step) * step).toFixed(4));
}

/** 2 つのエフェクトが同じ値か */
export function isSameEffects(a: Readonly<Effects>, b: Readonly<Effects>): boolean {
  return (Object.keys(EFFECT_RANGES) as EffectKey[]).every((key) => a[key] === b[key]);
}
