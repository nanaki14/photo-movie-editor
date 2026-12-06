import { describe, expect, it } from "vitest";
import {
  advancePlaybackTime,
  clampSlideDuration,
  getFrameCount,
  getSlideAt,
  getTotalDuration,
  MAX_PLAYBACK_STEP,
} from "./timeline.ts";
import type { Slide } from "./types.ts";

const slide = (id: string, duration: number): Slide => ({
  id,
  photoId: `photo-${id}`,
  duration,
  fit: "cover",
});

const slides = [slide("a", 1), slide("b", 1.5), slide("c", 2)];

describe("getTotalDuration", () => {
  it("合計秒数を返す", () => {
    expect(getTotalDuration(slides)).toBe(4.5);
    expect(getTotalDuration([])).toBe(0);
  });
});

describe("getSlideAt", () => {
  it("時刻を含むスライドと経過秒数を返す", () => {
    expect(getSlideAt(slides, 0)).toMatchObject({ index: 0, localTime: 0 });
    expect(getSlideAt(slides, 0.99)).toMatchObject({ index: 0 });
    expect(getSlideAt(slides, 1)).toMatchObject({ index: 1, localTime: 0 });
    expect(getSlideAt(slides, 2.6)?.index).toBe(2);
    expect(getSlideAt(slides, 2.6)?.localTime).toBeCloseTo(0.1);
  });

  it("範囲外の時刻は先頭・末尾に丸める", () => {
    expect(getSlideAt(slides, -1)).toMatchObject({ index: 0, localTime: 0 });
    expect(getSlideAt(slides, 4.5)).toMatchObject({ index: 2, localTime: 2 });
    expect(getSlideAt(slides, 100)).toMatchObject({ index: 2, localTime: 2 });
  });

  it("スライドがなければ null", () => {
    expect(getSlideAt([], 0)).toBeNull();
  });
});

describe("clampSlideDuration", () => {
  it("1〜2 秒に収め、0.1 秒単位に丸める", () => {
    expect(clampSlideDuration(0.2)).toBe(1);
    expect(clampSlideDuration(3)).toBe(2);
    expect(clampSlideDuration(1.234)).toBe(1.2);
  });
});

describe("getFrameCount", () => {
  it("秒数 × fps を整数に丸める", () => {
    expect(getFrameCount(4.5, 30)).toBe(135);
    expect(getFrameCount(0, 30)).toBe(0);
  });
});

describe("advancePlaybackTime", () => {
  it("経過秒数だけ進める", () => {
    expect(advancePlaybackTime(1, 0.1, 3)).toBeCloseTo(1.1);
  });

  it("末尾を越えたら先頭に戻る", () => {
    expect(advancePlaybackTime(2.95, 0.1, 3)).toBeCloseTo(0.05);
  });

  it("現在位置が末尾以降なら先頭から再生する", () => {
    expect(advancePlaybackTime(5, 0.1, 3)).toBeCloseTo(0.1);
    expect(advancePlaybackTime(3, 0.1, 3)).toBeCloseTo(0.1);
  });

  it("1 回に進める量を制限する", () => {
    expect(advancePlaybackTime(0, 10, 3)).toBeCloseTo(MAX_PLAYBACK_STEP);
    expect(advancePlaybackTime(1, -1, 3)).toBe(1);
  });

  it("合計時間が 0 なら 0", () => {
    expect(advancePlaybackTime(1, 0.1, 0)).toBe(0);
  });
});
