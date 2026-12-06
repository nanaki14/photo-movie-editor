import { BufferTarget, CanvasSource, Output, QUALITY_HIGH } from "mediabunny";
import { OUTPUT_SIZES } from "../project/constants.ts";
import { getFrameCount, getFrameSampleTime, getTotalDuration } from "../project/timeline.ts";
import type { Project } from "../project/types.ts";
import { FrameRenderer, type PhotoSources } from "../renderer/FrameRenderer.ts";
import { chooseOutputFormat } from "./outputFormat.ts";

export interface ExportOptions {
  /** 書き出しの進捗（0〜1） */
  onProgress?: (progress: number) => void;
  signal?: AbortSignal;
}

export interface ExportedVideo {
  blob: Blob;
  /** ".mp4" など */
  fileExtension: string;
}

/** このブラウザで動画をエンコードできない */
export class UnsupportedEncoderError extends Error {
  constructor() {
    super("このブラウザでは動画をエンコードできません（WebCodecs の対応が必要です）");
    this.name = "UnsupportedEncoderError";
  }
}

/**
 * プロジェクトを動画ファイルに書き出す。
 * プレビューと同じ FrameRenderer で 1 フレームずつ描き、WebCodecs でエンコードして Mediabunny で mux する。
 * `signal` で中断すると AbortError（DOMException）を投げる。
 */
export async function exportVideo(
  project: Project,
  sources: PhotoSources,
  { onProgress, signal }: ExportOptions = {},
): Promise<ExportedVideo> {
  signal?.throwIfAborted();
  if (typeof VideoEncoder === "undefined") throw new UnsupportedEncoderError();

  const size = OUTPUT_SIZES[project.aspectRatio];
  const choice = await chooseOutputFormat(size, project.fps);
  if (!choice) throw new UnsupportedEncoderError();

  const canvas = new OffscreenCanvas(size.width, size.height);
  const renderer = new FrameRenderer(canvas);
  const output = new Output({ format: choice.format, target: new BufferTarget() });
  const videoSource = new CanvasSource(canvas, { codec: choice.codec, quality: QUALITY_HIGH });
  output.addVideoTrack(videoSource, { frameRate: project.fps });

  try {
    await output.start();

    const frameCount = getFrameCount(getTotalDuration(project.slides), project.fps);
    const frameDuration = 1 / project.fps;
    for (let frame = 0; frame < frameCount; frame++) {
      signal?.throwIfAborted();
      renderer.render(project, getFrameSampleTime(frame, project.fps), sources);
      // add() は描画直後の canvas をその場で取り込む。待つのはエンコーダーの受け入れ（背圧）
      await videoSource.add(frame * frameDuration, frameDuration);
      onProgress?.((frame + 1) / frameCount);
    }

    signal?.throwIfAborted();
    await output.finalize();
  } catch (error) {
    if (output.state !== "finalized" && output.state !== "canceled") await output.cancel();
    throw error;
  } finally {
    renderer.dispose();
  }

  const buffer = output.target.buffer;
  if (!buffer) throw new Error("書き出しの結果が空です");
  return {
    blob: new Blob([buffer], { type: choice.format.mimeType }),
    fileExtension: choice.format.fileExtension,
  };
}
