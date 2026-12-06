import * as stylex from "@stylexjs/stylex";
import { useEffect, useRef, useState } from "react";
import { exportVideo } from "../../export/exportVideo.ts";
import { Button } from "../../ui/Button.tsx";
import { colors, radius, space } from "../../ui/tokens.stylex.ts";
import { playbackStore } from "../preview/playbackStore.ts";
import { projectStore, useProjectStore } from "../projectStore.ts";
import { canShareFile, prefersShareSheet, shareFile } from "./shareVideo.ts";

type ExportState =
  | { status: "idle" }
  | { status: "exporting"; percent: number }
  | {
      status: "done";
      url: string;
      file: File;
      /** 共有シートに渡せるか（iPhone の写真アプリに保存できる経路） */
      canShare: boolean;
      /** 自動ダウンロードせず、共有シートから保存してもらうか（書き出し完了時に決める） */
      shareFirst: boolean;
      isSharing: boolean;
      shareError: string | null;
    }
  | { status: "error"; message: string };

/**
 * 書き出しボタンと進捗ダイアログ。
 * 書き出し中はモーダルダイアログで他の操作を止め、書き出し対象のプロジェクトが変わらないようにする。
 * ダイアログがどの経路で閉じても（ボタン、Esc、アンマウント）書き出しを中断する。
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

  useEffect(() => () => abortRef.current?.abort(), []);

  const startExport = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    playbackStore.getState().pause();
    setState({ status: "exporting", percent: 0 });
    if (!dialogRef.current?.open) dialogRef.current?.showModal();

    const { project, bitmaps } = projectStore.getState();
    try {
      const video = await exportVideo(project, bitmaps, {
        signal: controller.signal,
        onProgress: (progress) => {
          // 再レンダリングを減らすため、表示が変わるときだけ更新する
          const percent = Math.floor(progress * 100);
          setState((prev) =>
            prev.status === "exporting" && prev.percent === percent
              ? prev
              : { status: "exporting", percent },
          );
        },
      });
      controller.signal.throwIfAborted();
      const fileName = `photo-movie-${formatTimestamp(new Date())}${video.fileExtension}`;
      const file = new File([video.blob], fileName, { type: video.blob.type });
      const url = URL.createObjectURL(file);
      const canShare = canShareFile(file);
      // スマホでは共有シートから写真アプリに保存してもらう。共有シートは利用者の操作の中でしか開けないため、
      // ここでは開かずにボタンを出す
      const shareFirst = canShare && prefersShareSheet();
      setState({
        status: "done",
        url,
        file,
        canShare,
        shareFirst,
        isSharing: false,
        shareError: null,
      });
      if (!shareFirst) triggerDownload(url, fileName);
    } catch (error) {
      if (controller.signal.aborted) return;
      setState({
        status: "error",
        message: error instanceof Error ? error.message : String(error),
      });
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  /** 共有シートを開く。利用者の操作が切れないよう、await より前に navigator.share を呼ぶ */
  const share = async (file: File) => {
    const patch = (fields: { isSharing: boolean; shareError?: string | null }) =>
      setState((prev) =>
        prev.status === "done" && prev.file === file ? { ...prev, ...fields } : prev,
      );
    const pending = shareFile(file);
    patch({ isSharing: true, shareError: null });
    try {
      await pending;
      patch({ isSharing: false });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      patch({ isSharing: false, shareError: message });
    }
  };

  // Esc キーやボタンなど、どの経路で閉じても呼ばれる
  const handleClose = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setState({ status: "idle" });
  };

  return (
    <>
      <Button variant="primary" onClick={() => void startExport()} disabled={!hasSlides}>
        書き出し
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby="export-dialog-title"
        onClose={handleClose}
        {...stylex.props(styles.dialog)}
      >
        <h2 id="export-dialog-title" {...stylex.props(styles.title)}>
          動画の書き出し
        </h2>

        <div aria-live="polite">
          {state.status === "exporting" && (
            <>
              <progress
                aria-label="書き出しの進捗"
                aria-valuetext={`${state.percent}%`}
                value={state.percent}
                max={100}
                {...stylex.props(styles.progress)}
              />
              <p {...stylex.props(styles.text)}>
                {state.percent < 100 ? `${state.percent}%` : "仕上げています…"}
              </p>
            </>
          )}
          {state.status === "done" &&
            (state.shareFirst ? (
              <p {...stylex.props(styles.text)}>
                書き出しが完了しました。「写真に保存・共有」から「ビデオを保存」を選ぶと、写真アプリに保存できます。
                ファイルとして保存する場合は{" "}
                <a href={state.url} download={state.file.name} {...stylex.props(styles.link)}>
                  こちら
                </a>
                。
              </p>
            ) : (
              <p {...stylex.props(styles.text)}>
                書き出しが完了しました。ダウンロードが始まらない場合は{" "}
                <a href={state.url} download={state.file.name} {...stylex.props(styles.link)}>
                  こちら
                </a>
                から保存してください。
              </p>
            ))}
          {state.status === "done" && state.shareError && (
            <p role="alert" {...stylex.props(styles.text, styles.error)}>
              共有できませんでした: {state.shareError}
            </p>
          )}
          {state.status === "error" && (
            <p role="alert" {...stylex.props(styles.text, styles.error)}>
              書き出しに失敗しました: {state.message}
            </p>
          )}
        </div>

        <div {...stylex.props(styles.actions)}>
          {state.status === "error" && (
            <Button variant="primary" onClick={() => void startExport()}>
              もう一度
            </Button>
          )}
          {state.status === "done" && state.canShare && (
            <Button
              variant="primary"
              onClick={() => void share(state.file)}
              disabled={state.isSharing}
            >
              写真に保存・共有
            </Button>
          )}
          <Button onClick={() => dialogRef.current?.close()}>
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
    gap: space.sm,
    marginTop: space.lg,
  },
});
