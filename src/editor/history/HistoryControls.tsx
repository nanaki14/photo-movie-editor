import * as stylex from "@stylexjs/stylex";
import { Button } from "../../ui/Button.tsx";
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
      >
        元に戻す
      </Button>
      <Button
        size="sm"
        variant="ghost"
        onClick={redo}
        disabled={!canRedo}
        title={labels.redo}
        aria-keyshortcuts={labels.redoAria}
      >
        やり直す
      </Button>
    </div>
  );
}

const styles = stylex.create({
  root: {
    display: "flex",
    gap: space.xs,
  },
});
