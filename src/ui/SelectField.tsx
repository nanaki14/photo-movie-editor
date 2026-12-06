import * as stylex from "@stylexjs/stylex";
import { useId } from "react";
import { colors, radius, space } from "./tokens.stylex.ts";
import { breakpoints } from "./breakpoints.stylex.ts";

interface SelectFieldProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** ラベル付きのドロップダウン。選択肢が多いときに使う */
export function SelectField<T extends string>({
  label,
  options,
  value,
  onChange,
}: SelectFieldProps<T>) {
  const id = useId();

  return (
    <div {...stylex.props(styles.root)}>
      <label htmlFor={id} {...stylex.props(styles.label)}>
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value as T)}
        {...stylex.props(styles.select)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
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
  select: {
    minHeight: {
      default: 28,
      [breakpoints.compact]: 40,
    },
    paddingInline: space.sm,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colors.border,
    borderRadius: radius.sm,
    backgroundColor: colors.background,
    color: colors.text,
    fontFamily: "inherit",
    // iOS Safari は 16px 未満の入力欄にフォーカスすると画面を拡大するため、スマホでは 16px にする
    fontSize: {
      default: 12,
      [breakpoints.compact]: 16,
    },
  },
});
