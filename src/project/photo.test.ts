import { describe, expect, it } from "vitest";
import { OUTPUT_SIZES } from "./constants.ts";
import { getPhotoDecodeScale, MAX_PHOTO_LONG_SIDE, MAX_PHOTO_SHORT_SIDE } from "./photo.ts";

describe("getPhotoDecodeScale", () => {
  it("小さい写真は縮小しない", () => {
    expect(getPhotoDecodeScale({ width: 1600, height: 1200 })).toBe(1);
  });

  it("短辺を上限に合わせて縮小する", () => {
    const scale = getPhotoDecodeScale({ width: 6000, height: 4000 });
    expect(4000 * scale).toBeCloseTo(MAX_PHOTO_SHORT_SIDE);
  });

  it("細長い写真は長辺の上限も守る", () => {
    const scale = getPhotoDecodeScale({ width: 20000, height: 3000 });
    expect(20000 * scale).toBeCloseTo(MAX_PHOTO_LONG_SIDE);
  });

  it("16:9 の写真を縮小しても、縦長出力を cover で埋めるのに足りる", () => {
    const photo = { width: 4032, height: 2268 };
    const scale = getPhotoDecodeScale(photo);
    const longestOutputSide = Math.max(
      ...Object.values(OUTPUT_SIZES).flatMap((size) => [size.width, size.height]),
    );
    expect(photo.height * scale).toBeGreaterThanOrEqual(longestOutputSide);
  });
});
