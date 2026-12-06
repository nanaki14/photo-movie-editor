import {
  getFirstEncodableVideoCodec,
  Mp4OutputFormat,
  WebMOutputFormat,
  type OutputFormat,
  type VideoCodec,
} from "mediabunny";
import type { Size } from "../project/types.ts";

export interface OutputFormatChoice {
  format: OutputFormat;
  codec: VideoCodec;
}

/**
 * このブラウザでエンコードできる出力形式を選ぶ。
 * 再生できる環境が最も広い MP4（H.264）を優先し、使えなければ WebM（VP9 / VP8 / AV1）にする。
 * どちらも使えなければ null。
 */
export async function chooseOutputFormat(
  size: Size,
  fps: number,
): Promise<OutputFormatChoice | null> {
  const options = { width: size.width, height: size.height, frameRate: fps };

  const mp4Codec = await getFirstEncodableVideoCodec(["avc"], options);
  if (mp4Codec) return { format: new Mp4OutputFormat({ fastStart: "in-memory" }), codec: mp4Codec };

  const webmCodec = await getFirstEncodableVideoCodec(["vp9", "vp8", "av1"], options);
  if (webmCodec) return { format: new WebMOutputFormat(), codec: webmCodec };

  return null;
}
