import * as stylex from "@stylexjs/stylex";
import type { ComponentProps } from "react";
import { colors, radius, space } from "./tokens.stylex.ts";
import { breakpoints } from "./breakpoints.stylex.ts";

type ButtonProps = Omit<ComponentProps<"button">, "className" | "style"> & {
  variant?: "primary" | "secondary" | "ghost";
  /** icon: アイコンだけの正方形のボタン。aria-label を必ず付ける */
  size?: "md" | "sm" | "icon";
};

export function Button({
  variant = "secondary",
  size = "md",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      {...props}
      {...stylex.props(
        styles.base,
        styles[variant],
        size === "sm" && styles.small,
        size === "icon" && styles.icon,
      )}
    />
  );
}

const styles = stylex.create({
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    minHeight: 32,
    paddingInline: space.md,
    borderWidth: 1,
    borderStyle: "solid",
    borderRadius: radius.sm,
    fontFamily: "inherit",
    fontSize: 13,
    fontWeight: 600,
    cursor: {
      default: "pointer",
      ":disabled": "not-allowed",
    },
    opacity: {
      default: 1,
      ":disabled": 0.5,
    },
    transitionProperty: "background-color, border-color",
    transitionDuration: "120ms",
  },
  icon: {
    width: 40,
    height: 40,
    paddingInline: 0,
    borderRadius: "50%",
    flexShrink: 0,
  },
  small: {
    // スマホでは指で押しやすい大きさにする
    minHeight: {
      default: 24,
      [breakpoints.compact]: 36,
    },
    minWidth: {
      default: null,
      [breakpoints.compact]: 36,
    },
    paddingInline: space.xs,
    fontSize: 12,
  },
  primary: {
    backgroundColor: {
      default: colors.accent,
      ":hover:not(:disabled)": colors.accentHover,
    },
    borderColor: "transparent",
    color: colors.onAccent,
  },
  secondary: {
    backgroundColor: {
      default: colors.surfaceRaised,
      ":hover:not(:disabled)": colors.border,
    },
    borderColor: colors.border,
    color: colors.text,
  },
  ghost: {
    backgroundColor: {
      default: "transparent",
      ":hover:not(:disabled)": colors.surfaceRaised,
    },
    borderColor: "transparent",
    color: colors.text,
  },
});
