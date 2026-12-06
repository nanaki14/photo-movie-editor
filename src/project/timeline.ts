import { MAX_SLIDE_DURATION, MIN_SLIDE_DURATION } from "./constants.ts";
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

/** 表示秒数を許容範囲に収め、0.1 秒単位に丸める */
export function clampSlideDuration(duration: number): number {
  const clamped = Math.min(MAX_SLIDE_DURATION, Math.max(MIN_SLIDE_DURATION, duration));
  return Math.round(clamped * 10) / 10;
}

/** 書き出すフレーム数 */
export function getFrameCount(duration: number, fps: number): number {
  return Math.max(0, Math.round(duration * fps));
}
