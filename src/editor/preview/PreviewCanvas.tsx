import * as stylex from "@stylexjs/stylex";
import { useEffect, useRef, useState } from "react";
import { OUTPUT_SIZES } from "../../project/constants.ts";
import { advancePlaybackTime, getTotalDuration } from "../../project/timeline.ts";
import type { Size } from "../../project/types.ts";
import { FrameRenderer } from "../../renderer/FrameRenderer.ts";
import { colors, space } from "../../ui/tokens.stylex.ts";
import { projectStore, useProjectStore } from "../projectStore.ts";
import { fitCanvasSize } from "./canvasSize.ts";
import { playbackStore } from "./playbackStore.ts";
import { PreviewErrorBoundary } from "./PreviewErrorBoundary.tsx";
import { attachTextDrag, NO_SNAP_GUIDES, type SnapGuides } from "./textDrag.ts";

export function PreviewCanvas() {
  return (
    <PreviewErrorBoundary fallback={renderPreviewError}>
      <PreviewSurface />
    </PreviewErrorBoundary>
  );
}

function renderPreviewError(message: string) {
  return (
    <div {...stylex.props(styles.container)}>
      <p role="alert" {...stylex.props(styles.message)}>
        プレビューを表示できません（{message}）
      </p>
    </div>
  );
}

/**
 * プレビュー用の canvas と描画ループ。
 * React は canvas とループの生成・破棄だけを担い、毎フレームの状態はストアから直接読む。
 * レンダラーの生成に失敗した場合は例外を投げ、PreviewErrorBoundary に表示を任せる。
 */
function PreviewSurface() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [contextLost, setContextLost] = useState(false);
  const [guides, setGuides] = useState<SnapGuides>(NO_SNAP_GUIDES);
  const isEmpty = useProjectStore((state) => state.project.slides.length === 0);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let renderer: FrameRenderer | null = new FrameRenderer(canvas);
    let dirty = true;

    // GPU のリセットなどでコンテキストが失われたら描画を止め、復帰したらレンダラーを作り直す
    const handleContextLost = (event: Event) => {
      event.preventDefault();
      renderer = null;
      setContextLost(true);
    };
    const handleContextRestored = () => {
      renderer = new FrameRenderer(canvas);
      dirty = true;
      setContextLost(false);
    };
    canvas.addEventListener("webglcontextlost", handleContextLost);
    canvas.addEventListener("webglcontextrestored", handleContextRestored);

    let containerSize: Size = { width: 0, height: 0 };
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      containerSize = { width: entry.contentRect.width, height: entry.contentRect.height };
    });
    observer.observe(container);

    const detachTextDrag = attachTextDrag(canvas, () => renderer?.getTextBounds() ?? [], setGuides);

    const markDirty = () => {
      dirty = true;
    };
    const unsubscribeProject = projectStore.subscribe(markDirty);
    const unsubscribePlayback = playbackStore.subscribe(markDirty);

    let lastFrameTime: number | null = null;
    let frameId = 0;
    const tick = (now: number) => {
      const { project, bitmaps } = projectStore.getState();
      const playback = playbackStore.getState();
      const total = getTotalDuration(project.slides);

      if (playback.isPlaying && total <= 0) {
        playback.pause();
      } else if (playback.isPlaying) {
        const delta = lastFrameTime === null ? 0 : (now - lastFrameTime) / 1000;
        playback.seek(advancePlaybackTime(playback.currentTime, delta, total));
      } else if (playback.currentTime > total) {
        // スライドを削除して末尾が手前に来たら、再生位置も合わせる
        playback.seek(total);
      }
      lastFrameTime = playbackStore.getState().isPlaying ? now : null;

      const size = fitCanvasSize(
        containerSize,
        OUTPUT_SIZES[project.aspectRatio],
        window.devicePixelRatio,
      );
      if (size && (canvas.width !== size.bufferWidth || canvas.height !== size.bufferHeight)) {
        canvas.style.width = `${size.cssWidth}px`;
        canvas.style.height = `${size.cssHeight}px`;
        canvas.width = size.bufferWidth;
        canvas.height = size.bufferHeight;
        dirty = true;
      }

      if (renderer && dirty) {
        dirty = false;
        renderer.render(project, playbackStore.getState().currentTime, bitmaps);
      }
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      detachTextDrag();
      unsubscribeProject();
      unsubscribePlayback();
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      canvas.removeEventListener("webglcontextrestored", handleContextRestored);
      renderer?.dispose();
    };
  }, []);

  const message = contextLost
    ? "GPU のリセットによりプレビューが一時停止しています"
    : isEmpty
      ? "写真を追加するとここにプレビューが表示されます"
      : null;

  return (
    <div ref={containerRef} {...stylex.props(styles.container)}>
      {/* 補助線を canvas に重ねるため、canvas と同じ大きさの枠で包む */}
      <div {...stylex.props(styles.stage)}>
        <canvas
          ref={canvasRef}
          role="img"
          aria-label="プレビュー"
          {...stylex.props(styles.canvas)}
        />
        {guides.x !== null && (
          <div
            aria-hidden
            data-snap-guide="vertical"
            {...stylex.props(styles.guide, styles.verticalGuide(guides.x))}
          />
        )}
        {guides.y !== null && (
          <div
            aria-hidden
            data-snap-guide="horizontal"
            {...stylex.props(styles.guide, styles.horizontalGuide(guides.y))}
          />
        )}
      </div>
      {message && <p {...stylex.props(styles.message)}>{message}</p>}
    </div>
  );
}

const styles = stylex.create({
  container: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    minWidth: 0,
    minHeight: 0,
    overflow: "hidden",
  },
  stage: {
    position: "relative",
  },
  // 補助線はプレビューの上に重ねるだけで、書き出す動画には入らない
  guide: {
    position: "absolute",
    backgroundColor: colors.accent,
    pointerEvents: "none",
  },
  verticalGuide: (x: number) => ({
    top: 0,
    bottom: 0,
    left: `${x * 100}%`,
    width: 1,
    transform: "translateX(-50%)",
  }),
  horizontalGuide: (y: number) => ({
    top: `${y * 100}%`,
    left: 0,
    right: 0,
    height: 1,
    transform: "translateY(-50%)",
  }),
  canvas: {
    display: "block",
    // テキストのドラッグ中に、タッチ操作でページがスクロールしないようにする
    touchAction: "none",
    backgroundColor: "#000",
    boxShadow: "0 8px 32px rgba(0, 0, 0, 0.5)",
  },
  message: {
    position: "absolute",
    margin: 0,
    padding: space.lg,
    color: colors.textMuted,
    fontSize: 14,
    textAlign: "center",
    pointerEvents: "none",
  },
});
