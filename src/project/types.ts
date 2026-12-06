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

/** 写真を表示しているあいだの動き。ゆっくり拡大・縮小する（Ken Burns 風） */
export type SlideMotion = "none" | "zoomIn" | "zoomOut";

/** タイムライン上の 1 枚分の表示区間 */
export interface Slide {
  id: string;
  photoId: string;
  /** 表示秒数。MIN_SLIDE_DURATION〜MAX_SLIDE_DURATION の範囲 */
  duration: number;
  fit: FitMode;
  motion: SlideMotion;
}

/**
 * 動画全体にかけるエフェクト。すべて GLSL で実装する（docs/adr/0001-video-export.md）。
 * 値の範囲は `EFFECT_RANGES`、何もしない値は `NEUTRAL_EFFECTS`（src/project/effects.ts）。
 */
export interface Effects {
  /** 明るさ（露出）。-1〜1、±1 で 1 段 */
  brightness: number;
  /** コントラスト。-1〜1 */
  contrast: number;
  /** 彩度。-1（モノクロ）〜1 */
  saturation: number;
  /** 色温度。-1（寒色）〜1（暖色） */
  temperature: number;
  /** 周辺減光の強さ。0〜1 */
  vignette: number;
  /** フィルムグレインの強さ。0〜1 */
  grain: number;
  /** 粒の大きさ。短辺 1080px のときのピクセル数 */
  grainSize: number;
}

/** テキストの書体。端末に入っている日本語フォントを使う */
export type TextFont = "gothic" | "mincho";

/** 文字の装飾。読みやすくするために影か縁取りを付ける */
export type TextDecoration = "none" | "shadow" | "outline";

/** 写真に重ねるテキスト */
export interface TextOverlay {
  id: string;
  /** 表示する文字。改行で複数行にする（自動では折り返さない） */
  text: string;
  /** 表示するスライド。null なら動画全体に表示する */
  slideId: string | null;
  /** テキスト全体の中心の位置。出力枠の左上を (0, 0)、右下を (1, 1) とする */
  x: number;
  y: number;
  /** 文字の大きさ。短辺 1080px のときのピクセル数 */
  fontSize: number;
  /** 文字の色（#rrggbb） */
  color: string;
  font: TextFont;
  bold: boolean;
  decoration: TextDecoration;
}

export interface Project {
  aspectRatio: AspectRatio;
  fps: number;
  /** contain で余白になる部分の色（#rrggbb） */
  backgroundColor: string;
  photos: Readonly<Record<string, Photo>>;
  slides: readonly Slide[];
  effects: Effects;
  /** 重ねるテキスト。後ろのものほど手前に描く */
  texts: readonly TextOverlay[];
}

export interface Size {
  width: number;
  height: number;
}
