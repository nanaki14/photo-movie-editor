import * as stylex from "@stylexjs/stylex";
import {
  EFFECT_PRESETS,
  EFFECT_RANGES,
  isSameEffects,
  NEUTRAL_EFFECTS,
  type EffectKey,
} from "../../project/effects.ts";
import { Button } from "../../ui/Button.tsx";
import { RangeField } from "../../ui/RangeField.tsx";
import { colors, radius, space } from "../../ui/tokens.stylex.ts";
import { projectStore, useProjectStore } from "../projectStore.ts";
import { InspectorSection } from "./InspectorSection.tsx";

const EFFECT_FIELDS: readonly { key: EffectKey; label: string; format: (v: number) => string }[] = [
  { key: "brightness", label: "明るさ", format: formatSigned },
  { key: "contrast", label: "コントラスト", format: formatSigned },
  { key: "saturation", label: "彩度", format: formatSigned },
  { key: "temperature", label: "色温度", format: formatSigned },
  { key: "vignette", label: "周辺減光", format: formatPercent },
  { key: "grain", label: "粒子の強さ", format: formatPercent },
  { key: "grainSize", label: "粒子の大きさ", format: (v) => v.toFixed(1) },
];

/** 動画全体にかけるエフェクト */
export function EffectSettings() {
  const effects = useProjectStore((state) => state.project.effects);
  const { setEffect, setEffects } = projectStore.getState();

  return (
    <InspectorSection title="エフェクト">
      <div role="group" aria-label="プリセット" {...stylex.props(styles.presets)}>
        {EFFECT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            aria-pressed={isSameEffects(effects, preset.effects)}
            onClick={() => setEffects(preset.effects)}
            {...stylex.props(styles.preset)}
          >
            {preset.label}
          </button>
        ))}
      </div>
      {EFFECT_FIELDS.map(({ key, label, format }) => (
        <RangeField
          key={key}
          label={label}
          {...EFFECT_RANGES[key]}
          value={effects[key]}
          format={format}
          onChange={(value) => setEffect(key, value)}
        />
      ))}
      <div {...stylex.props(styles.actions)}>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setEffects(NEUTRAL_EFFECTS)}
          disabled={isSameEffects(effects, NEUTRAL_EFFECTS)}
        >
          リセット
        </Button>
      </div>
    </InspectorSection>
  );
}

/** -1〜1 を「+20」「-35」「0」のように表す */
function formatSigned(value: number): string {
  const percent = Math.round(value * 100);
  return percent > 0 ? `+${percent}` : String(percent);
}

/** 0〜1 を「45%」のように表す */
function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

const styles = stylex.create({
  presets: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: space.xs,
  },
  preset: {
    paddingBlock: space.xs,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: {
      default: colors.border,
      ":is([aria-pressed=true])": colors.accent,
    },
    borderRadius: radius.sm,
    backgroundColor: {
      default: colors.background,
      ":hover": colors.surfaceRaised,
      ":is([aria-pressed=true])": colors.surfaceRaised,
    },
    outlineOffset: 2,
    outlineStyle: {
      default: "none",
      ":focus-visible": "solid",
    },
    outlineWidth: 2,
    outlineColor: colors.accent,
    color: colors.text,
    fontFamily: "inherit",
    fontSize: 12,
    cursor: "pointer",
  },
  actions: {
    display: "flex",
    justifyContent: "flex-end",
  },
});
