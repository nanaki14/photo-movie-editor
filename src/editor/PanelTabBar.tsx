import * as stylex from "@stylexjs/stylex";
import { breakpoints } from "../ui/breakpoints.stylex.ts";
import { colors, space } from "../ui/tokens.stylex.ts";
import { PANEL_TABS, type PanelTab } from "./panelTabs.ts";

/**
 * スマホ（compact）で、下部パネルに表示する設定を切り替えるタブ。広い画面では表示しない。
 * 広い画面ではすべての設定を並べるため、タブの状態は compact のときだけ見た目に効く。
 */
export function PanelTabBar({
  value,
  onChange,
}: {
  value: PanelTab;
  onChange: (tab: PanelTab) => void;
}) {
  return (
    <nav aria-label="表示する設定" {...stylex.props(styles.root)}>
      {PANEL_TABS.map((tab) => (
        <button
          key={tab.value}
          type="button"
          aria-pressed={tab.value === value}
          onClick={() => onChange(tab.value)}
          {...stylex.props(styles.tab, tab.value === value && styles.selected)}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}

const styles = stylex.create({
  root: {
    gridArea: "tabs",
    display: {
      default: "none",
      [breakpoints.compact]: "flex",
    },
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: colors.border,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  tab: {
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 44,
    paddingInline: space.xs,
    borderWidth: 0,
    borderBottomWidth: 2,
    borderBottomStyle: "solid",
    borderBottomColor: "transparent",
    backgroundColor: "transparent",
    color: colors.textMuted,
    fontFamily: "inherit",
    fontSize: 13,
    fontWeight: 600,
    cursor: "pointer",
  },
  selected: {
    borderBottomColor: colors.accent,
    color: colors.text,
  },
});
