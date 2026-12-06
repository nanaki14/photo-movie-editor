import * as stylex from "@stylexjs/stylex";
import { Redo2, Undo2 } from "lucide-react";
import { Button } from "../../ui/Button.tsx";
import { breakpoints } from "../../ui/breakpoints.stylex.ts";
import { space } from "../../ui/tokens.stylex.ts";
import { projectStore, useProjectStore } from "../projectStore.ts";
import { getShortcutLabels } from "./shortcuts.ts";

/** 元に戻す・やり直すボタン */
export function HistoryControls() {
  const canUndo = useProjectStore((state) => state.history.past.length > 0);
  const canRedo = useProjectStore((state) => state.history.future.length > 0);
  const { undo, redo } = projectStore.getState();
  const labels = getShortcutLabels(navigator.platform);

  return (
    <div role="group" aria-label="編集履歴" {...stylex.props(styles.root)}>
      <Button
        size="sm"
        variant="ghost"
        onClick={undo}
        disabled={!canUndo}
        title={labels.undo}
        aria-keyshortcuts={labels.undoAria}
        aria-label="元に戻す"
      >
        <Undo2 size={16} aria-hidden />
        <span {...stylex.props(styles.label)}>元に戻す</span>
      </Button>
      <Button
        size="sm"
        variant="ghost"
        onClick={redo}
        disabled={!canRedo}
        title={labels.redo}
        aria-keyshortcuts={labels.redoAria}
        aria-label="やり直す"
      >
        <Redo2 size={16} aria-hidden />
        <span {...stylex.props(styles.label)}>やり直す</span>
      </Button>
    </div>
  );
}

const styles = stylex.create({
  root: {
    display: "flex",
    gap: space.xs,
  },
  // スマホではアイコンだけにする（名前は aria-label で付ける）
  label: {
    display: {
      default: null,
      [breakpoints.compact]: "none",
    },
  },
});
