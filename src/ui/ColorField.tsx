import * as stylex from "@stylexjs/stylex";
import { useId } from "react";
import { colors, radius, space } from "./tokens.stylex.ts";

interface ColorFieldProps {
  label: string;
  /** #rrggbb */
  value: string;
  onChange: (value: string) => void;
}

/** ラベル付きの色の入力 */
export function ColorField({ label, value, onChange }: ColorFieldProps) {
  const id = useId();

  return (
    <div {...stylex.props(styles.root)}>
      <label htmlFor={id} {...stylex.props(styles.label)}>
        {label}
      </label>
      <input
        id={id}
        type="color"
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
        {...stylex.props(styles.input)}
      />
    </div>
  );
}

const styles = stylex.create({
  root: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  label: {
    color: colors.textMuted,
    fontSize: 12,
  },
  input: {
    width: 40,
    height: 24,
    padding: 0,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colors.border,
    borderRadius: radius.sm,
    backgroundColor: "transparent",
    cursor: "pointer",
  },
});
