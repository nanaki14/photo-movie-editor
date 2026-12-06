import type { Size } from "./types.ts";

/**
 * 保持する写真の短辺の上限。出力の長辺（1920px）を cover で埋めても拡大にならない大きさに、
 * ズームの余裕を足している。
 */
export const MAX_PHOTO_SHORT_SIDE = 2160;

/**
 * スマホなどメモリの少ない端末で保持する写真の短辺の上限。
 * 写真 1 枚のメモリは短辺 2160px のときの半分以下になる（4:3 の写真で約 25MB → 約 11MB）。
 * 縦長の写真を縦長の出力（1080×1920）に cover で収めるなら、これでも拡大にならない。
 * 横長の写真を縦長の出力に cover で収めるときは、1.33 倍ほど拡大して描く。
 */
export const COMPACT_MAX_PHOTO_SHORT_SIDE = 1440;

/** 保持する写真の長辺の上限。パノラマなどがテクスチャの最大サイズを超えないようにする */
export const MAX_PHOTO_LONG_SIDE = 4096;

/** 読み込んだ写真を保持するときの縮小率（1 以下） */
export function getPhotoDecodeScale(
  { width, height }: Size,
  maxShortSide: number = MAX_PHOTO_SHORT_SIDE,
): number {
  if (width <= 0 || height <= 0) return 1;
  const short = Math.min(width, height);
  const long = Math.max(width, height);
  return Math.min(1, maxShortSide / short, MAX_PHOTO_LONG_SIDE / long);
}
