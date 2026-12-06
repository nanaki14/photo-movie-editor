import { describe, expect, it } from "vitest";
import {
  advancePlaybackTime,
  getFrameCount,
  getFrameIndex,
  getFrameSampleTime,
  getSlideAt,
  getSlideStartTime,
  getTotalDuration,
  MAX_PLAYBACK_STEP,
  snapSlideDuration,
} from "./timeline.ts";
import type { Slide } from "./types.ts";

const slide = (id: string, duration: number): Slide => ({
  id,
  photoId: `photo-${id}`,
  duration,
  fit: "cover",
  motion: "none",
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

describe("snapSlideDuration", () => {
  it("1・1.5・2 秒のうち最も近い値に丸める", () => {
    expect(snapSlideDuration(0.2)).toBe(1);
    expect(snapSlideDuration(3)).toBe(2);
    expect(snapSlideDuration(1.2)).toBe(1);
    expect(snapSlideDuration(1.4)).toBe(1.5);
    expect(snapSlideDuration(1.8)).toBe(2);
  });

  it("ちょうど中間なら短いほうにする", () => {
    expect(snapSlideDuration(1.25)).toBe(1);
    expect(snapSlideDuration(1.75)).toBe(1.5);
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

describe("getFrameSampleTime", () => {
  it("フレーム区間の中央の時刻を返す", () => {
    expect(getFrameSampleTime(0, 30)).toBeCloseTo(1 / 60);
    expect(getFrameSampleTime(29, 30)).toBeCloseTo(29.5 / 30);
  });

  it("小数の秒数が続いても、境界のフレームが正しいスライドに入る", () => {
    // 1.2 + 1.3 + 1.1 のように、合計が浮動小数点で表せない秒数の並び
    const tricky = [slide("a", 1.2), slide("b", 1.3), slide("c", 1.1)];
    const fps = 30;
    const indexes = Array.from(
      { length: getFrameCount(getTotalDuration(tricky), fps) },
      (_, i) => getSlideAt(tricky, getFrameSampleTime(i, fps))!.index,
    );
    expect(indexes.filter((i) => i === 0)).toHaveLength(36);
    expect(indexes.filter((i) => i === 1)).toHaveLength(39);
    expect(indexes.filter((i) => i === 2)).toHaveLength(33);
  });
});

describe("getSlideStartTime", () => {
  it("そのスライドより前の秒数の合計を返す", () => {
    expect(getSlideStartTime(slides, 0)).toBe(0);
    expect(getSlideStartTime(slides, 2)).toBe(2.5);
  });
});

describe("getFrameIndex", () => {
  it.each([24, 25, 30, 60])(
    "シークした時刻（frame / fps）が同じフレームに戻る（%d fps）",
    (fps) => {
      for (let frame = 0; frame <= 1000; frame++) {
        expect(getFrameIndex(frame / fps, fps)).toBe(frame);
      }
    },
  );

  it("書き出しで描く時刻（フレーム区間の中央）も同じフレームになる", () => {
    for (let frame = 0; frame <= 1000; frame++) {
      expect(getFrameIndex(getFrameSampleTime(frame, 30), 30)).toBe(frame);
    }
  });
});
