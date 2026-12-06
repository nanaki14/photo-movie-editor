import type { Size } from "../../project/types.ts";

export interface CanvasSize {
  /** 表示サイズ（CSS ピクセル） */
  cssWidth: number;
  cssHeight: number;
  /** 描画バッファのサイズ（デバイスピクセル） */
  bufferWidth: number;
  bufferHeight: number;
}

/**
 * プレビューの描画バッファに使う devicePixelRatio の上限。
 * スマホ（3 倍）でも 2 倍までにして、描画とテキストの描き直しを軽くする。見た目の差はほとんどない。
 */
export const MAX_PREVIEW_PIXEL_RATIO = 2;

/**
 * 出力の縦横比を保ったまま、コンテナに収まる canvas のサイズを求める。
 * 描画バッファは表示サイズ × devicePixelRatio（上限 MAX_PREVIEW_PIXEL_RATIO）とし、出力解像度を上限にする。
 * コンテナの大きさが 0 なら null。
 */
export function fitCanvasSize(
  container: Size,
  output: Size,
  devicePixelRatio: number,
): CanvasSize | null {
  if (container.width <= 0 || container.height <= 0) return null;

  const scale = Math.min(container.width / output.width, container.height / output.height);
  const cssWidth = Math.max(1, Math.floor(output.width * scale));
  const cssHeight = Math.max(1, Math.floor(output.height * scale));
  const pixelScale = Math.min(
    devicePixelRatio,
    MAX_PREVIEW_PIXEL_RATIO,
    output.width / cssWidth,
    output.height / cssHeight,
  );
  return {
    cssWidth,
    cssHeight,
    bufferWidth: clamp(Math.round(cssWidth * pixelScale), 1, output.width),
    bufferHeight: clamp(Math.round(cssHeight * pixelScale), 1, output.height),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
