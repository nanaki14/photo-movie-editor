import { describe, expect, it } from "vitest";
import {
  clampEffect,
  EFFECT_PRESETS,
  EFFECT_RANGES,
  isSameEffects,
  NEUTRAL_EFFECTS,
  type EffectKey,
} from "./effects.ts";
import { createProject, setEffect, setEffects } from "./operations.ts";

const keys = Object.keys(EFFECT_RANGES) as EffectKey[];

describe("clampEffect", () => {
  it("範囲内に収め、刻み幅に丸める", () => {
    expect(clampEffect("brightness", 3)).toBe(1);
    expect(clampEffect("vignette", -0.5)).toBe(0);
    expect(clampEffect("grainSize", 2.345)).toBe(2.3);
    expect(clampEffect("contrast", 0.1 + 0.2)).toBe(0.3);
  });

  it("数値でなければ何もしない値にする", () => {
    expect(clampEffect("grainSize", Number.NaN)).toBe(NEUTRAL_EFFECTS.grainSize);
  });
});

describe("EFFECT_PRESETS", () => {
  it("すべての値が範囲内で、ID が重複しない", () => {
    for (const preset of EFFECT_PRESETS) {
      for (const key of keys) {
        expect(clampEffect(key, preset.effects[key]), `${preset.id}.${key}`).toBe(
          preset.effects[key],
        );
      }
    }
    expect(new Set(EFFECT_PRESETS.map((p) => p.id)).size).toBe(EFFECT_PRESETS.length);
  });

  it("最初のプリセットは何もしない", () => {
    expect(isSameEffects(EFFECT_PRESETS[0]!.effects, NEUTRAL_EFFECTS)).toBe(true);
  });
});

describe("setEffect / setEffects", () => {
  it("1 項目を範囲内に丸めて変える", () => {
    const project = setEffect(createProject(), "saturation", -2);
    expect(project.effects.saturation).toBe(-1);
  });

  it("まとめて置き換える", () => {
    const mono = EFFECT_PRESETS.find((p) => p.id === "mono")!.effects;
    expect(isSameEffects(setEffects(createProject(), mono).effects, mono)).toBe(true);
  });

  it("値が変わらなければ同じオブジェクトを返す", () => {
    const project = createProject();
    expect(setEffect(project, "grain", 0)).toBe(project);
    expect(setEffects(project, NEUTRAL_EFFECTS)).toBe(project);
  });
});
