import * as stylex from "@stylexjs/stylex";
import { FilePlus2 } from "lucide-react";
import { useEffect, useState, type DragEvent } from "react";
import { breakpoints } from "../ui/breakpoints.stylex.ts";
import { Button } from "../ui/Button.tsx";
import { colors, space } from "../ui/tokens.stylex.ts";
import { ExportButton } from "./export/ExportButton.tsx";
import { HistoryControls } from "./history/HistoryControls.tsx";
import { useHistoryShortcuts } from "./history/useHistoryShortcuts.ts";
import { isRestoring, startPersistence, usePersistenceStatus } from "./persistence/persistence.ts";
import { SaveStatus } from "./persistence/SaveStatus.tsx";
import { Inspector } from "./inspector/Inspector.tsx";
import { PanelTabBar } from "./PanelTabBar.tsx";
import type { PanelTab } from "./panelTabs.ts";
import { PlaybackControls } from "./preview/PlaybackControls.tsx";
import { PreviewCanvas } from "./preview/PreviewCanvas.tsx";
import { projectStore, useProjectStore } from "./projectStore.ts";
import { PhotoImportButton } from "./timeline/PhotoImportButton.tsx";
import { Timeline } from "./timeline/Timeline.tsx";

export function Editor() {
  const [notice, setNotice] = useState<string | null>(null);
  const [importingCount, setImportingCount] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [panelTab, setPanelTab] = useState<PanelTab>("photos");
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
              aria-label="新規作成"
            >
              <FilePlus2 size={16} aria-hidden />
              <span {...stylex.props(styles.labelHiddenOnCompact)}>新規作成</span>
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

      <PanelTabBar value={panelTab} onChange={setPanelTab} />

      {/* 広い画面では中身をそのまま外側のグリッドに並べ、スマホでは下部のスクロールするパネルにする。
          フォーカスの順は広い画面の見た目（設定 → 写真の一覧）に合わせ、スマホでは order で写真の一覧を先に出す */}
      <div {...stylex.props(styles.panel)}>
        <Inspector inert={restoring} activeTab={panelTab} />

        <section
          aria-label="写真"
          inert={restoring}
          {...stylex.props(
            styles.timeline,
            panelTab !== "photos" && styles.timelineHiddenOnCompact,
          )}
        >
          <div {...stylex.props(styles.timelineHeader)}>
            <PhotoImportButton onFiles={(files) => void importFiles(files)} />
            <span role="status" {...stylex.props(styles.hint)}>
              {importingCount > 0 ? (
                `${importingCount}枚を読み込み中…`
              ) : (
                // スマホではドラッグ＆ドロップできないため出さない
                <span {...stylex.props(styles.hiddenOnCompact)}>
                  ドラッグ＆ドロップでも追加できます
                </span>
              )}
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
    </div>
  );
}

const styles = stylex.create({
  root: {
    display: "grid",
    gridTemplateAreas: {
      default: '"header header" "preview inspector" "timeline timeline"',
      [breakpoints.compact]: '"header" "preview" "tabs" "panel"',
    },
    gridTemplateColumns: {
      default: "minmax(0, 1fr) 280px",
      [breakpoints.compact]: "minmax(0, 1fr)",
    },
    gridTemplateRows: {
      default: "auto minmax(0, 1fr) auto",
      // 下部のパネルは画面の高さの 4 割強にし、残りをプレビューにする
      [breakpoints.compact]: "auto minmax(0, 1fr) auto 42dvh",
    },
    height: {
      default: "100%",
      // iOS Safari のツールバーの出し入れに合わせる
      [breakpoints.compact]: "100dvh",
    },
    outlineOffset: -4,
  },
  panel: {
    display: {
      default: "contents",
      [breakpoints.compact]: "flex",
    },
    gridArea: "panel",
    flexDirection: "column",
    minHeight: 0,
    overflowY: "auto",
    overscrollBehavior: "contain",
    paddingBottom: "env(safe-area-inset-bottom)",
    backgroundColor: colors.surface,
  },
  // StyleX は同じプロパティを後のスタイルで丸ごと置き換えるため、既定の display: grid も書いておく
  timelineHiddenOnCompact: {
    display: {
      default: "grid",
      [breakpoints.compact]: "none",
    },
  },
  hiddenOnCompact: {
    display: {
      default: null,
      [breakpoints.compact]: "none",
    },
  },
  labelHiddenOnCompact: {
    display: {
      default: null,
      [breakpoints.compact]: "none",
    },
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
    gap: space.sm,
    paddingBlock: {
      default: space.md,
      [breakpoints.compact]: space.sm,
    },
    paddingTop: {
      default: null,
      [breakpoints.compact]: `max(${space.sm}, env(safe-area-inset-top))`,
    },
    paddingInline: {
      default: space.lg,
      [breakpoints.compact]: space.md,
    },
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: colors.border,
  },
  headerActions: {
    display: "flex",
    alignItems: "center",
    gap: {
      default: space.md,
      [breakpoints.compact]: space.xs,
    },
    minWidth: 0,
  },
  title: {
    margin: 0,
    fontSize: {
      default: 15,
      [breakpoints.compact]: 13,
    },
    fontWeight: 700,
    whiteSpace: "nowrap",
  },
  preview: {
    gridArea: "preview",
    display: "grid",
    gridTemplateRows: "minmax(0, 1fr) auto",
    minHeight: 0,
    paddingBlock: {
      default: space.lg,
      [breakpoints.compact]: space.sm,
    },
    paddingInline: {
      default: space.lg,
      [breakpoints.compact]: space.md,
    },
  },
  timeline: {
    gridArea: "timeline",
    order: {
      default: null,
      [breakpoints.compact]: -1,
    },
    flexShrink: 0,
    minWidth: 0,
    display: "grid",
    gap: space.md,
    padding: {
      default: space.lg,
      [breakpoints.compact]: space.md,
    },
    borderTopWidth: {
      default: 1,
      [breakpoints.compact]: 0,
    },
    borderBottomWidth: {
      default: 0,
      [breakpoints.compact]: 1,
    },
    borderTopStyle: "solid",
    borderBottomStyle: "solid",
    borderTopColor: colors.border,
    borderBottomColor: colors.border,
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
