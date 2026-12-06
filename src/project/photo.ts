import type { Size } from "./types.ts";

/**
 * 保持する写真の短辺の上限。出力の長辺（1920px）を cover で埋めても拡大にならない大きさに、
 * ズームの余裕を足している。
 */
export const MAX_PHOTO_SHORT_SIDE = 2160;

/** 保持する写真の長辺の上限。パノラマなどがテクスチャの最大サイズを超えないようにする */
export const MAX_PHOTO_LONG_SIDE = 4096;

/** 読み込んだ写真を保持するときの縮小率（1 以下） */
export function getPhotoDecodeScale({ width, height }: Size): number {
  if (width <= 0 || height <= 0) return 1;
  const short = Math.min(width, height);
  const long = Math.max(width, height);
  return Math.min(1, MAX_PHOTO_SHORT_SIDE / short, MAX_PHOTO_LONG_SIDE / long);
}
