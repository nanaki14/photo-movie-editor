import type { AspectRatio, Size } from "./types.ts";

/** 写真 1 枚の表示秒数として選べる値（短い順） */
export const SLIDE_DURATION_OPTIONS = [1, 1.5, 2] as const;
export const DEFAULT_SLIDE_DURATION = 1.5;
export const DEFAULT_FPS = 30;

/** 出力解像度。短辺 1080px を基準にし、エンコーダーの制約に合わせて縦横とも偶数にする */
export const OUTPUT_SIZES: Readonly<Record<AspectRatio, Size>> = {
  "9:16": { width: 1080, height: 1920 },
  "4:5": { width: 1080, height: 1350 },
  "1:1": { width: 1080, height: 1080 },
  "16:9": { width: 1920, height: 1080 },
};
