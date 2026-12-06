import * as stylex from "@stylexjs/stylex";
import { useId } from "react";
import { colors, space } from "./tokens.stylex.ts";

interface RangeFieldProps {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  /** 値の表示（例: 1.5 → "1.5秒"） */
  format?: (value: number) => string;
}

/** ラベルと現在値の表示が付いたスライダー */
export function RangeField({
  label,
  min,
  max,
  step,
  value,
  onChange,
  format = String,
}: RangeFieldProps) {
  const id = useId();
  const text = format(value);

  return (
    <div {...stylex.props(styles.root)}>
      <div {...stylex.props(styles.header)}>
        <label htmlFor={id} {...stylex.props(styles.label)}>
          {label}
        </label>
        {/* 値は aria-valuetext で読み上げるため、output のライブリージョンは止める */}
        <output htmlFor={id} aria-live="off" {...stylex.props(styles.value)}>
          {text}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={text}
        onChange={(e) => onChange(e.currentTarget.valueAsNumber)}
        {...stylex.props(styles.input)}
      />
    </div>
  );
}

const styles = stylex.create({
  root: {
    display: "grid",
    gap: space.xs,
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    fontSize: 12,
  },
  label: {
    color: colors.textMuted,
  },
  value: {
    color: colors.text,
    fontVariantNumeric: "tabular-nums",
  },
  input: {
    width: "100%",
    margin: 0,
    accentColor: colors.accent,
  },
});
