import * as stylex from "@stylexjs/stylex";
import { colors } from "../../ui/tokens.stylex.ts";
import { EffectSettings } from "./EffectSettings.tsx";
import { ProjectSettings } from "./ProjectSettings.tsx";
import { SlideSettings } from "./SlideSettings.tsx";
import { TextSettings } from "./TextSettings.tsx";

/** 右側の設定パネル */
export function Inspector({ inert = false }: { inert?: boolean }) {
  return (
    <aside aria-label="設定" inert={inert} {...stylex.props(styles.root)}>
      <ProjectSettings />
      <SlideSettings />
      <TextSettings />
      <EffectSettings />
    </aside>
  );
}

const styles = stylex.create({
  root: {
    gridArea: "inspector",
    minHeight: 0,
    overflowY: "auto",
    borderLeftWidth: 1,
    borderLeftStyle: "solid",
    borderLeftColor: colors.border,
    backgroundColor: colors.surface,
  },
});
