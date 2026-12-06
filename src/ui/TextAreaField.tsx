import * as stylex from "@stylexjs/stylex";
import { useId } from "react";
import { colors, radius, space } from "./tokens.stylex.ts";
import { breakpoints } from "./breakpoints.stylex.ts";

interface TextAreaFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
}

/** ラベル付きの複数行の文字入力 */
export function TextAreaField({ label, value, onChange, rows = 2 }: TextAreaFieldProps) {
  const id = useId();

  return (
    <div {...stylex.props(styles.root)}>
      <label htmlFor={id} {...stylex.props(styles.label)}>
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
        {...stylex.props(styles.textarea)}
      />
    </div>
  );
}

const styles = stylex.create({
  root: {
    display: "grid",
    gap: space.xs,
  },
  label: {
    color: colors.textMuted,
    fontSize: 12,
  },
  textarea: {
    padding: space.sm,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colors.border,
    borderRadius: radius.sm,
    backgroundColor: colors.background,
    color: colors.text,
    fontFamily: "inherit",
    // iOS Safari は 16px 未満の入力欄にフォーカスすると画面を拡大するため、スマホでは 16px にする
    fontSize: {
      default: 13,
      [breakpoints.compact]: 16,
    },
    lineHeight: 1.5,
    resize: "vertical",
    outlineOffset: -1,
    outlineStyle: {
      default: "none",
      ":focus-visible": "solid",
    },
    outlineWidth: 2,
    outlineColor: colors.accent,
  },
});
