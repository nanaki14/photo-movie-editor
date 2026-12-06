import * as stylex from "@stylexjs/stylex";
import { useEffect, useRef, useState } from "react";
import { OUTPUT_SIZES } from "../../project/constants.ts";
import { getTotalDuration } from "../../project/timeline.ts";
import type { Size } from "../../project/types.ts";
import { FrameRenderer, isWebGL2Supported } from "../../renderer/FrameRenderer.ts";
import { colors, space } from "../../ui/tokens.stylex.ts";
import { projectStore, useProjectStore } from "../projectStore.ts";
import { playbackStore } from "./playbackStore.ts";

/**
 * プレビュー用の canvas と描画ループ。
 * React は canvas とループの生成・破棄だけを担い、毎フレームの状態はストアから直接読む。
 */
export function PreviewCanvas() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error] = useState(() =>
    isWebGL2Supported()
      ? null
      : "このブラウザは WebGL2 に対応していないため、プレビューを表示できません",
  );
  const isEmpty = useProjectStore((state) => state.project.slides.length === 0);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas || error) return;

    const renderer = new FrameRenderer(canvas);

    let containerSize: Size = { width: 0, height: 0 };
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      containerSize = { width: entry.contentRect.width, height: entry.contentRect.height };
    });
    observer.observe(container);

    let dirty = true;
    const markDirty = () => {
      dirty = true;
    };
    const unsubscribeProject = projectStore.subscribe(markDirty);
    const unsubscribePlayback = playbackStore.subscribe(markDirty);

    let lastFrameTime: number | null = null;
    let frameId = 0;
    const tick = (now: number) => {
      const { project, bitmaps } = projectStore.getState();
      advancePlayback(project.slides.length > 0 ? getTotalDuration(project.slides) : 0, now);
      if (resizeCanvas(canvas, containerSize, OUTPUT_SIZES[project.aspectRatio])) dirty = true;

      if (dirty) {
        dirty = false;
        renderer.render(project, playbackStore.getState().currentTime, bitmaps);
      }
      frameId = requestAnimationFrame(tick);
    };

    const advancePlayback = (totalDuration: number, now: number) => {
      const playback = playbackStore.getState();
      if (!playback.isPlaying) {
        lastFrameTime = null;
        return;
      }
      if (totalDuration <= 0) {
        playback.pause();
        return;
      }
      if (lastFrameTime !== null) {
        const next = playback.currentTime + (now - lastFrameTime) / 1000;
        playback.seek(next >= totalDuration ? next % totalDuration : next);
      }
      lastFrameTime = now;
    };

    frameId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      unsubscribeProject();
      unsubscribePlayback();
      renderer.dispose();
    };
  }, [error]);

  return (
    <div ref={containerRef} {...stylex.props(styles.container)}>
      <canvas ref={canvasRef} aria-label="プレビュー" {...stylex.props(styles.canvas)} />
      {(error || isEmpty) && (
        <p {...stylex.props(styles.message)}>
          {error ?? "写真を追加するとここにプレビューが表示されます"}
        </p>
      )}
    </div>
  );
}

/**
 * 出力の縦横比を保ったまま、コンテナに収まるよう canvas の表示サイズと描画バッファを合わせる。
 * 描画バッファは出力解像度を上限にする。サイズを変えたら true を返す。
 */
function resizeCanvas(canvas: HTMLCanvasElement, container: Size, output: Size): boolean {
  if (container.width <= 0 || container.height <= 0) return false;

  const scale = Math.min(container.width / output.width, container.height / output.height);
  const cssWidth = Math.floor(output.width * scale);
  const cssHeight = Math.floor(output.height * scale);
  const pixelScale = Math.min(window.devicePixelRatio, output.width / cssWidth);
  const bufferWidth = Math.max(1, Math.round(cssWidth * pixelScale));
  const bufferHeight = Math.max(1, Math.round(cssHeight * pixelScale));

  if (canvas.width === bufferWidth && canvas.height === bufferHeight) return false;
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;
  canvas.width = bufferWidth;
  canvas.height = bufferHeight;
  return true;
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
  canvas: {
    display: "block",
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
