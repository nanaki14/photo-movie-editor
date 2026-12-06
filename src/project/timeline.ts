import { SLIDE_DURATION_OPTIONS } from "./constants.ts";
import type { Slide } from "./types.ts";

export interface SlideAtTime {
  index: number;
  slide: Slide;
  /** スライドの開始からの経過秒数 */
  localTime: number;
}

/** 全スライドの合計秒数 */
export function getTotalDuration(slides: readonly Slide[]): number {
  return slides.reduce((total, slide) => total + slide.duration, 0);
}

/**
 * 時刻 `time`（秒）に表示するスライドを返す。
 * 範囲外の時刻は先頭・末尾に丸める。スライドがなければ null。
 */
export function getSlideAt(slides: readonly Slide[], time: number): SlideAtTime | null {
  if (slides.length === 0) return null;

  let start = 0;
  for (const [index, slide] of slides.entries()) {
    const end = start + slide.duration;
    if (time < end) {
      return { index, slide, localTime: Math.max(0, time - start) };
    }
    start = end;
  }

  const index = slides.length - 1;
  const slide = slides[index]!;
  return { index, slide, localTime: slide.duration };
}

/** `index` 番目のスライドが始まる時刻（秒） */
export function getSlideStartTime(slides: readonly Slide[], index: number): number {
  return getTotalDuration(slides.slice(0, Math.max(0, index)));
}

/**
 * 表示秒数を、選べる値（SLIDE_DURATION_OPTIONS）のうち最も近いものに丸める。
 * ちょうど中間なら短いほうにする。以前の 0.1 秒刻みの保存データもこれで読み込める。
 */
export function snapSlideDuration(duration: number): number {
  let nearest: number = SLIDE_DURATION_OPTIONS[0];
  for (const option of SLIDE_DURATION_OPTIONS) {
    if (Math.abs(option - duration) < Math.abs(nearest - duration)) nearest = option;
  }
  return nearest;
}

/** 書き出すフレーム数 */
export function getFrameCount(duration: number, fps: number): number {
  return Math.max(0, Math.round(duration * fps));
}

/**
 * 書き出すときに、フレーム `frameIndex` で描く時刻。
 * フレームの区間 [i / fps, (i + 1) / fps) の中央を使い、スライドの境界で浮動小数点の誤差により
 * 前後のスライドが混ざらないようにする。
 */
export function getFrameSampleTime(frameIndex: number, fps: number): number {
  return (frameIndex + 0.5) / fps;
}

/**
 * 時刻 `time` が含まれるフレームの番号。
 * `frame / fps * fps` が浮動小数点の誤差で `frame` をわずかに下回っても、前のフレームにならないようにする。
 */
export function getFrameIndex(time: number, fps: number): number {
  return Math.max(0, Math.floor(time * fps + 1e-6));
}

/** 1 回の更新で進める時間の上限（秒）。タブが非表示だった間などに再生位置が飛ばないようにする */
export const MAX_PLAYBACK_STEP = 0.25;

/**
 * 再生中の時刻を `delta` 秒進める。末尾を越えたら先頭に戻ってループする。
 * 現在位置が末尾以降（スライドを削除した直後など）なら先頭から再生する。
 */
export function advancePlaybackTime(current: number, delta: number, total: number): number {
  if (total <= 0) return 0;
  const start = current >= total || current < 0 ? 0 : current;
  const next = start + Math.min(Math.max(delta, 0), MAX_PLAYBACK_STEP);
  return next >= total ? next % total : next;
}
