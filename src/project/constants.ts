import type { AspectRatio, Size } from "./types.ts";

export const MIN_SLIDE_DURATION = 1;
export const MAX_SLIDE_DURATION = 2;
export const DEFAULT_SLIDE_DURATION = 1.5;
export const DEFAULT_FPS = 30;

/** 出力解像度。短辺 1080px を基準にし、エンコーダーの制約に合わせて縦横とも偶数にする */
export const OUTPUT_SIZES: Readonly<Record<AspectRatio, Size>> = {
  "9:16": { width: 1080, height: 1920 },
  "4:5": { width: 1080, height: 1350 },
  "1:1": { width: 1080, height: 1080 },
  "16:9": { width: 1920, height: 1080 },
};
