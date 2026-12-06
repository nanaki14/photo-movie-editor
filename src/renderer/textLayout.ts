import type { TextFont, TextOverlay } from "../project/types.ts";
import { parseHexColor } from "./gl.ts";

/** 文字の大きさ（fontSize）の基準にする短辺のピクセル数 */
export const TEXT_REFERENCE_SHORT_SIDE = 1080;

/** 行の高さ（文字の大きさに対する倍率） */
export const LINE_HEIGHT = 1.3;

/** 縁取りの太さ・影のぼかしなど（文字の大きさに対する比率） */
export const OUTLINE_WIDTH_RATIO = 0.12;
export const SHADOW_BLUR_RATIO = 0.12;
export const SHADOW_OFFSET_RATIO = 0.03;
/** 出力枠の内側へずらすときに、縁取りや影が切れないよう空ける余白 */
const EDGE_PADDING_RATIO = OUTLINE_WIDTH_RATIO + SHADOW_OFFSET_RATIO;

/** Web フォントは読み込まず、端末に入っている日本語フォントを使う */
const FONT_STACKS: Readonly<Record<TextFont, string>> = {
  gothic:
    '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic", Meiryo, sans-serif',
  mincho: '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif',
};

/** Canvas 2D の `font` に渡す文字列 */
export function buildFont(text: Pick<TextOverlay, "font" | "bold">, fontPx: number): string {
  return `${text.bold ? 700 : 400} ${fontPx}px ${FONT_STACKS[text.font]}`;
}

/** 改行で行に分ける。プレビューと書き出しで折り返しが変わらないよう、自動では折り返さない */
export function splitLines(text: string): string[] {
  return text.split("\n");
}

/** 空白だけのテキストは描かない */
export function hasVisibleText(text: string): boolean {
  return text.trim().length > 0;
}

export interface TextBlockLayout {
  /** 文字の大きさ（描画解像度のピクセル） */
  fontPx: number;
  lineHeight: number;
  /** テキスト全体の中心 */
  centerX: number;
  /** 1 行目の中心の y 座標 */
  firstLineY: number;
}

/**
 * テキスト全体の配置を決める。
 * 中心を (x, y) に置き、縁取りや影も含めてはみ出す場合は出力枠に収まるようにずらす（枠より大きい場合は中央に置く）。
 */
export function layoutTextBlock(
  text: Pick<TextOverlay, "x" | "y" | "fontSize">,
  lineCount: number,
  blockWidth: number,
  frame: { width: number; height: number },
): TextBlockLayout {
  const fontPx = text.fontSize * getTextScale(frame);
  const lineHeight = fontPx * LINE_HEIGHT;
  const blockHeight = lineHeight * lineCount;

  const padding = fontPx * EDGE_PADDING_RATIO * 2;
  const centerX = clampCenter(text.x * frame.width, blockWidth + padding, frame.width);
  const centerY = clampCenter(text.y * frame.height, blockHeight + padding, frame.height);
  return {
    fontPx,
    lineHeight,
    centerX,
    firstLineY: centerY - blockHeight / 2 + lineHeight / 2,
  };
}

/** 短辺 1080px を 1 とした倍率 */
export function getTextScale(frame: { width: number; height: number }): number {
  return Math.min(frame.width, frame.height) / TEXT_REFERENCE_SHORT_SIDE;
}

/** 縁取りの色。明るい文字には黒、暗い文字には白で縁取る */
export function getOutlineColor(color: string): string {
  const [r, g, b] = parseHexColor(color);
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luma > 0.5 ? "#000000" : "#ffffff";
}

function clampCenter(center: number, size: number, frameSize: number): number {
  if (size >= frameSize) return frameSize / 2;
  return Math.min(frameSize - size / 2, Math.max(size / 2, center));
}
