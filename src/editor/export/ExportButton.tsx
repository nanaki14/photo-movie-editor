import * as stylex from "@stylexjs/stylex";
import { useEffect, useRef, useState } from "react";
import { exportVideo } from "../../export/exportVideo.ts";
import { Button } from "../../ui/Button.tsx";
import { colors, radius, space } from "../../ui/tokens.stylex.ts";
import { playbackStore } from "../preview/playbackStore.ts";
import { projectStore, useProjectStore } from "../projectStore.ts";

type ExportState =
  | { status: "idle" }
  | { status: "exporting"; progress: number }
  | { status: "done"; url: string; fileName: string }
  | { status: "error"; message: string };

/**
 * 書き出しボタンと進捗ダイアログ。
 * 書き出し中はモーダルダイアログで他の操作を止め、書き出し対象のプロジェクトが変わらないようにする。
 */
export function ExportButton() {
  const hasSlides = useProjectStore((state) => state.project.slides.length > 0);
  const [state, setState] = useState<ExportState>({ status: "idle" });
  const dialogRef = useRef<HTMLDialogElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const downloadUrl = state.status === "done" ? state.url : null;
  useEffect(() => {
    if (!downloadUrl) return;
    return () => URL.revokeObjectURL(downloadUrl);
  }, [downloadUrl]);

  const startExport = async () => {
    const controller = new AbortController();
    abortRef.current = controller;
    playbackStore.getState().pause();
    setState({ status: "exporting", progress: 0 });
    dialogRef.current?.showModal();

    const { project, bitmaps } = projectStore.getState();
    try {
      const video = await exportVideo(project, bitmaps, {
        signal: controller.signal,
        onProgress: (progress) => setState({ status: "exporting", progress }),
      });
      const url = URL.createObjectURL(video.blob);
      const fileName = `photo-movie-${formatTimestamp(new Date())}${video.fileExtension}`;
      setState({ status: "done", url, fileName });
      triggerDownload(url, fileName);
    } catch (error) {
      if (controller.signal.aborted) {
        setState({ status: "idle" });
        dialogRef.current?.close();
      } else {
        setState({
          status: "error",
          message: error instanceof Error ? error.message : String(error),
        });
      }
    } finally {
      abortRef.current = null;
    }
  };

  const closeDialog = () => {
    abortRef.current?.abort();
    dialogRef.current?.close();
  };

  return (
    <>
      <Button variant="primary" onClick={() => void startExport()} disabled={!hasSlides}>
        書き出し
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby="export-dialog-title"
        // Esc キーで閉じたときも書き出しを中断する
        onCancel={closeDialog}
        {...stylex.props(styles.dialog)}
      >
        <h2 id="export-dialog-title" {...stylex.props(styles.title)}>
          動画の書き出し
        </h2>

        {state.status === "exporting" && (
          <>
            <progress
              aria-label="書き出しの進捗"
              value={state.progress}
              max={1}
              {...stylex.props(styles.progress)}
            />
            <p {...stylex.props(styles.text)}>{Math.floor(state.progress * 100)}%</p>
          </>
        )}
        {state.status === "done" && (
          <p {...stylex.props(styles.text)}>
            書き出しが完了しました。ダウンロードが始まらない場合は{" "}
            <a href={state.url} download={state.fileName} {...stylex.props(styles.link)}>
              こちら
            </a>
            から保存してください。
          </p>
        )}
        {state.status === "error" && (
          <p role="alert" {...stylex.props(styles.text, styles.error)}>
            書き出しに失敗しました: {state.message}
          </p>
        )}

        <div {...stylex.props(styles.actions)}>
          <Button onClick={closeDialog}>
            {state.status === "exporting" ? "キャンセル" : "閉じる"}
          </Button>
        </div>
      </dialog>
    </>
  );
}

function triggerDownload(url: string, fileName: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
}

/** 20261206-153000 の形式 */
function formatTimestamp(date: Date): string {
  return (
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}-` +
    `${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`
  );
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

const styles = stylex.create({
  dialog: {
    width: "min(420px, calc(100vw - 32px))",
    padding: space.xl,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    color: colors.text,
    "::backdrop": {
      backgroundColor: "rgba(0, 0, 0, 0.6)",
    },
  },
  title: {
    margin: 0,
    marginBottom: space.lg,
    fontSize: 16,
  },
  progress: {
    width: "100%",
    accentColor: colors.accent,
  },
  text: {
    marginBlock: space.sm,
    fontSize: 13,
    lineHeight: 1.7,
  },
  error: {
    color: colors.danger,
  },
  link: {
    color: colors.accent,
  },
  actions: {
    display: "flex",
    justifyContent: "flex-end",
    marginTop: space.lg,
  },
});
