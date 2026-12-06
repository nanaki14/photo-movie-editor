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
  // 書き出しは写真を順に 1 回ずつ使うため、GPU には今の写真と直前の写真だけを置く
  const renderer = new FrameRenderer(canvas, { maxCachedTextures: 2 });
  const output = new Output({ format: choice.format, target: new BufferTarget() });
  const videoSource = new CanvasSource(canvas, { codec: choice.codec, quality: QUALITY_HIGH });
  output.addVideoTrack(videoSource, { frameRate: project.fps });

  try {
    await output.start();

    const fps = project.fps;
    const frameCount = getFrameCount(getTotalDuration(project.slides), fps);
    for (let frame = 0; frame < frameCount; frame++) {
      signal?.throwIfAborted();
      renderer.render(project, getFrameSampleTime(frame, fps), sources);
      // add() は描画直後の canvas を同じタスク内で取り込む（preserveDrawingBuffer: false でも消える前に読める）。
      // await で待つのはエンコーダーの受け入れ（背圧）
      await videoSource.add(frame / fps, 1 / fps);
      onProgress?.((frame + 1) / frameCount);
    }

    signal?.throwIfAborted();
    await output.finalize();
    signal?.throwIfAborted();
  } catch (error) {
    if (output.state !== "finalized" && output.state !== "canceled") {
      // 後始末の失敗で元の例外（AbortError など）を上書きしない
      await output.cancel().catch(() => {});
    }
    throw error;
  } finally {
    renderer.dispose();
  }

  // 出力全体をメモリに持つため、長い動画ほどメモリを使う（docs/architecture.md の「書き出し」を参照）
  const buffer = output.target.buffer;
  if (!buffer) throw new Error("書き出しの結果が空です");
  return {
    blob: new Blob([new Uint8Array(buffer)], { type: choice.format.mimeType }),
    fileExtension: choice.format.fileExtension,
  };
}
