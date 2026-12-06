/** 出力する動画の縦横比 */
export type AspectRatio = "9:16" | "4:5" | "1:1" | "16:9";

/** 写真を出力枠に収める方法。cover は枠を埋めるように切り抜き、contain は全体が収まるように余白を付ける */
export type FitMode = "cover" | "contain";

/**
 * 読み込んだ写真のメタデータ。
 * 画素データ（ImageBitmap）はシリアライズできないため、editor 側で `id` をキーに別管理する。
 */
export interface Photo {
  id: string;
  name: string;
  /** デコード後（縮小後）の画素サイズ */
  width: number;
  height: number;
}

/** タイムライン上の 1 枚分の表示区間 */
export interface Slide {
  id: string;
  photoId: string;
  /** 表示秒数。MIN_SLIDE_DURATION〜MAX_SLIDE_DURATION の範囲 */
  duration: number;
  fit: FitMode;
}

export interface Project {
  aspectRatio: AspectRatio;
  fps: number;
  /** contain で余白になる部分の色（#rrggbb） */
  backgroundColor: string;
  photos: Readonly<Record<string, Photo>>;
  slides: readonly Slide[];
}

export interface Size {
  width: number;
  height: number;
}
