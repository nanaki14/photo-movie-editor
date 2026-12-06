import { describe, expect, it } from "vitest";
import {
  computeFitRect,
  getMotionScale,
  MOTION_ZOOM_AMOUNT,
  scaleRectFromCenter,
} from "./layout.ts";

const square = { width: 1000, height: 1000 };
const portrait = { width: 1080, height: 1920 };

describe("computeFitRect", () => {
  it("cover は枠を埋め、はみ出した分を中央で切り抜く", () => {
    const rect = computeFitRect(square, portrait, "cover");
    expect(rect.height).toBeCloseTo(1);
    expect(rect.width).toBeCloseTo(1920 / 1080);
    expect(rect.x).toBeCloseTo((1 - 1920 / 1080) / 2);
    expect(rect.y).toBeCloseTo(0);
  });

  it("contain は全体を収め、余白を上下に均等に付ける", () => {
    const rect = computeFitRect(square, portrait, "contain");
    expect(rect.width).toBeCloseTo(1);
    expect(rect.height).toBeCloseTo(1080 / 1920);
    expect(rect.x).toBeCloseTo(0);
    expect(rect.y).toBeCloseTo((1 - 1080 / 1920) / 2);
  });

  it("縦横比が同じなら枠と一致する", () => {
    expect(computeFitRect({ width: 540, height: 960 }, portrait, "cover")).toEqual({
      x: 0,
      y: 0,
      width: 1,
      height: 1,
    });
  });

  it("サイズが 0 のときは枠全体を返す", () => {
    expect(computeFitRect({ width: 0, height: 0 }, portrait, "contain")).toEqual({
      x: 0,
      y: 0,
      width: 1,
      height: 1,
    });
  });
});

describe("getMotionScale", () => {
  it("ズームインは 1 から始まり、最後に 1 + MOTION_ZOOM_AMOUNT になる", () => {
    expect(getMotionScale("zoomIn", 0)).toBe(1);
    expect(getMotionScale("zoomIn", 0.5)).toBeCloseTo(1 + MOTION_ZOOM_AMOUNT / 2);
    expect(getMotionScale("zoomIn", 1)).toBeCloseTo(1 + MOTION_ZOOM_AMOUNT);
  });

  it("ズームアウトは逆向きに動く", () => {
    expect(getMotionScale("zoomOut", 0)).toBeCloseTo(1 + MOTION_ZOOM_AMOUNT);
    expect(getMotionScale("zoomOut", 1)).toBe(1);
  });

  it("動きなしは常に 1、範囲外の進み具合は丸める", () => {
    expect(getMotionScale("none", 0.7)).toBe(1);
    expect(getMotionScale("zoomIn", -1)).toBe(1);
    expect(getMotionScale("zoomIn", 2)).toBeCloseTo(1 + MOTION_ZOOM_AMOUNT);
  });
});

describe("scaleRectFromCenter", () => {
  it("出力枠の中央を中心に拡大する", () => {
    const rect = scaleRectFromCenter({ x: 0.25, y: 0, width: 0.5, height: 1 }, 2);
    expect(rect).toEqual({ x: 0, y: -0.5, width: 1, height: 2 });
  });

  it("1 倍なら同じ配置を返す", () => {
    const rect = { x: 0, y: 0, width: 1, height: 1 };
    expect(scaleRectFromCenter(rect, 1)).toBe(rect);
  });
});
