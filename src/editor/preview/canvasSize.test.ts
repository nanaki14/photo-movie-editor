import { describe, expect, it } from "vitest";
import { fitCanvasSize } from "./canvasSize.ts";

const portrait = { width: 1080, height: 1920 };

describe("fitCanvasSize", () => {
  it("縦横比を保ってコンテナの高さに合わせる", () => {
    expect(fitCanvasSize({ width: 1000, height: 480 }, portrait, 1)).toEqual({
      cssWidth: 270,
      cssHeight: 480,
      bufferWidth: 270,
      bufferHeight: 480,
    });
  });

  it("描画バッファは devicePixelRatio 倍にする", () => {
    const size = fitCanvasSize({ width: 1000, height: 480 }, portrait, 2);
    expect(size).toMatchObject({ bufferWidth: 540, bufferHeight: 960 });
  });

  it("devicePixelRatio が 2 を超えても 2 倍までにする", () => {
    const size = fitCanvasSize({ width: 1000, height: 480 }, portrait, 3);
    expect(size).toMatchObject({ bufferWidth: 540, bufferHeight: 960 });
  });

  it.each([
    { container: { width: 2000, height: 1500 }, dpr: 3 },
    { container: { width: 2000, height: 1920 }, dpr: 1 },
    { container: { width: 700, height: 1250 }, dpr: 2 },
  ])(
    "描画バッファは出力解像度を超えない（$container.width×$container.height, dpr $dpr）",
    ({ container, dpr }) => {
      const size = fitCanvasSize(container, portrait, dpr);
      expect(size?.bufferWidth).toBeLessThanOrEqual(1080);
      expect(size?.bufferHeight).toBeLessThanOrEqual(1920);
    },
  );

  it("コンテナの大きさが 0 なら null", () => {
    expect(fitCanvasSize({ width: 0, height: 300 }, portrait, 1)).toBeNull();
  });
});
