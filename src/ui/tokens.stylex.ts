import * as stylex from "@stylexjs/stylex";

export const colors = stylex.defineVars({
  background: "#0b0b0f",
  surface: "#15151b",
  surfaceRaised: "#1f1f27",
  border: "#2a2a33",
  text: "#f4f4f5",
  textMuted: "#a1a1aa",
  accent: "#f97316",
  accentHover: "#fb923c",
  onAccent: "#0b0b0f",
  danger: "#f87171",
});

export const space = stylex.defineVars({
  xs: "4px",
  sm: "8px",
  md: "12px",
  lg: "16px",
  xl: "24px",
});

export const radius = stylex.defineVars({
  sm: "6px",
  md: "10px",
  full: "999px",
});
