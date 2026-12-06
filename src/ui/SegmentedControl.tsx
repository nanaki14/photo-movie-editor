import * as stylex from "@stylexjs/stylex";
import { useId } from "react";
import { colors, radius, space } from "./tokens.stylex.ts";
import { breakpoints } from "./breakpoints.stylex.ts";

interface SegmentedControlProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** 少数の選択肢から 1 つを選ぶ。ラジオボタンのグループとして振る舞う */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  const name = useId();

  return (
    <fieldset {...stylex.props(styles.fieldset)}>
      <legend {...stylex.props(styles.legend)}>{label}</legend>
      <div {...stylex.props(styles.group)}>
        {options.map((option) => (
          <label
            key={option.value}
            {...stylex.props(styles.option, option.value === value && styles.selected)}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              {...stylex.props(styles.input)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const styles = stylex.create({
  fieldset: {
    margin: 0,
    padding: 0,
    borderWidth: 0,
    minWidth: 0,
  },
  legend: {
    marginBottom: space.sm,
    padding: 0,
    color: colors.textMuted,
    fontSize: 12,
  },
  group: {
    display: "flex",
    gap: 2,
    padding: 2,
    borderRadius: radius.sm,
    backgroundColor: colors.background,
  },
  option: {
    position: "relative",
    flexGrow: 1,
    flexBasis: 0,
    paddingBlock: {
      default: space.xs,
      [breakpoints.compact]: space.sm,
    },
    borderRadius: radius.sm,
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: 600,
    textAlign: "center",
    cursor: "pointer",
    outlineOffset: -2,
    outlineStyle: {
      default: "none",
      ":has(:focus-visible)": "solid",
    },
    outlineWidth: 2,
    outlineColor: colors.accent,
  },
  selected: {
    backgroundColor: colors.surfaceRaised,
    color: colors.text,
  },
  // 見た目はラベルで描き、透明なラジオボタンをラベル全体に重ねてクリックとキーボード操作を受ける
  input: {
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
    margin: 0,
    opacity: 0,
    cursor: "pointer",
  },
});
