import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { breakpoints } from "../../ui/breakpoints.stylex.ts";
import { colors } from "../../ui/tokens.stylex.ts";
import type { PanelTab } from "../panelTabs.ts";
import { EffectSettings } from "./EffectSettings.tsx";
import { ProjectSettings } from "./ProjectSettings.tsx";
import { SlideSettings } from "./SlideSettings.tsx";
import { TextSettings } from "./TextSettings.tsx";

/**
 * 設定パネル。広い画面では右側にすべての区画を並べる。
 * スマホ（compact）では下部のパネルに入り、`activeTab` の区画だけを表示する。
 */
export function Inspector({ inert = false, activeTab }: { inert?: boolean; activeTab: PanelTab }) {
  const tabSection = (tab: PanelTab, children: ReactNode) => (
    <div {...stylex.props(tab !== activeTab && styles.hiddenOnCompact)}>{children}</div>
  );

  return (
    <aside aria-label="設定" inert={inert} {...stylex.props(styles.root)}>
      {tabSection("video", <ProjectSettings />)}
      {tabSection("photos", <SlideSettings />)}
      {tabSection("text", <TextSettings />)}
      {tabSection("effects", <EffectSettings />)}
    </aside>
  );
}

const styles = stylex.create({
  root: {
    gridArea: "inspector",
    minHeight: 0,
    // スマホのパネル（縦の flex）の中で縮まず、パネル側がスクロールするようにする
    flexShrink: 0,
    overflowY: {
      default: "auto",
      // スマホでは外側のパネルがスクロールする
      [breakpoints.compact]: "visible",
    },
    borderLeftWidth: {
      default: 1,
      [breakpoints.compact]: 0,
    },
    borderLeftStyle: "solid",
    borderLeftColor: colors.border,
    backgroundColor: colors.surface,
  },
  hiddenOnCompact: {
    display: {
      default: null,
      [breakpoints.compact]: "none",
    },
  },
});
