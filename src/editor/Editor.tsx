import * as stylex from "@stylexjs/stylex";
import { useEffect, useState, type DragEvent } from "react";
import { Button } from "../ui/Button.tsx";
import { colors, space } from "../ui/tokens.stylex.ts";
import { ExportButton } from "./export/ExportButton.tsx";
import { HistoryControls } from "./history/HistoryControls.tsx";
import { useHistoryShortcuts } from "./history/useHistoryShortcuts.ts";
import { isRestoring, startPersistence, usePersistenceStatus } from "./persistence/persistence.ts";
import { SaveStatus } from "./persistence/SaveStatus.tsx";
import { Inspector } from "./inspector/Inspector.tsx";
import { PlaybackControls } from "./preview/PlaybackControls.tsx";
import { PreviewCanvas } from "./preview/PreviewCanvas.tsx";
import { projectStore, useProjectStore } from "./projectStore.ts";
import { PhotoImportButton } from "./timeline/PhotoImportButton.tsx";
import { Timeline } from "./timeline/Timeline.tsx";

export function Editor() {
  const [notice, setNotice] = useState<string | null>(null);
  const [importingCount, setImportingCount] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  useHistoryShortcuts();
  useEffect(() => startPersistence(), []);
  // 復元中に編集すると、復元をやめて保存データを上書きすることになるため、操作を止める
  const restoring = usePersistenceStatus() === "restoring";
  const isEmpty = useProjectStore(
    (state) => state.project.slides.length === 0 && state.project.texts.length === 0,
  );

  const importFiles = async (files: File[]) => {
    if (isRestoring()) return;
    setNotice(null);
    setImportingCount((count) => count + files.length);
    try {
      const { failed } = await projectStore.getState().importPhotos(files);
      if (failed.length > 0) setNotice(`読み込めなかったファイル: ${failed.join(", ")}`);
    } finally {
      setImportingCount((count) => count - files.length);
    }
  };

  const handleDragOver = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    setIsDragging(true);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) void importFiles(files);
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={(e) => {
        // 子要素への移動では解除しない
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragging(false);
      }}
      onDrop={handleDrop}
      {...stylex.props(styles.root, isDragging && styles.dragging)}
    >
      <header {...stylex.props(styles.header)}>
        <h1 {...stylex.props(styles.title)}>Photo Movie Editor</h1>
        <div {...stylex.props(styles.headerActions)}>
          <SaveStatus />
          <div inert={restoring} {...stylex.props(styles.headerActions)}>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => projectStore.getState().resetProject()}
              disabled={isEmpty}
              title="空のプロジェクトから作り直します（元に戻せます）"
            >
              新規作成
            </Button>
            <HistoryControls />
            <ExportButton />
          </div>
        </div>
      </header>

      <main inert={restoring} {...stylex.props(styles.preview)}>
        <PreviewCanvas />
        <PlaybackControls />
      </main>

      <Inspector inert={restoring} />

      <section aria-label="写真" inert={restoring} {...stylex.props(styles.timeline)}>
        <div {...stylex.props(styles.timelineHeader)}>
          <PhotoImportButton onFiles={(files) => void importFiles(files)} />
          <span role="status" {...stylex.props(styles.hint)}>
            {importingCount > 0
              ? `${importingCount}枚を読み込み中…`
              : "ドラッグ＆ドロップでも追加できます"}
          </span>
          {notice && (
            <span role="alert" {...stylex.props(styles.notice)}>
              {notice}
            </span>
          )}
        </div>
        <Timeline />
      </section>
    </div>
  );
}

const styles = stylex.create({
  root: {
    display: "grid",
    gridTemplateAreas: '"header header" "preview inspector" "timeline timeline"',
    gridTemplateColumns: "minmax(0, 1fr) 280px",
    gridTemplateRows: "auto minmax(0, 1fr) auto",
    height: "100%",
    outlineOffset: -4,
  },
  dragging: {
    outlineWidth: 2,
    outlineStyle: "dashed",
    outlineColor: colors.accent,
  },
  header: {
    gridArea: "header",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBlock: space.md,
    paddingInline: space.lg,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: colors.border,
  },
  headerActions: {
    display: "flex",
    alignItems: "center",
    gap: space.md,
  },
  title: {
    margin: 0,
    fontSize: 15,
    fontWeight: 700,
  },
  preview: {
    gridArea: "preview",
    display: "grid",
    gridTemplateRows: "minmax(0, 1fr) auto",
    minHeight: 0,
    paddingBlock: space.lg,
    paddingInline: space.lg,
  },
  timeline: {
    gridArea: "timeline",
    minWidth: 0,
    display: "grid",
    gap: space.md,
    padding: space.lg,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  timelineHeader: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.md,
  },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
  },
  notice: {
    color: colors.danger,
    fontSize: 12,
  },
});
