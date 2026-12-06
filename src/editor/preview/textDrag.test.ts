import { describe, expect, it } from "vitest";
import type { TextBounds } from "../../renderer/textLayout.ts";
import { getDraggedCenter, hitTestText } from "./textDrag.ts";

const box = (id: string, x: number, y: number, width = 0.2, height = 0.1): TextBounds => ({
  id,
  x,
  y,
  width,
  height,
  extentWidth: width + 0.02,
  extentHeight: height + 0.02,
});

describe("hitTestText", () => {
  it("重なっているときは手前（後に描いた）テキストを返す", () => {
    const bounds = [box("back", 0.4, 0.4), box("front", 0.45, 0.42)];
    expect(hitTestText(bounds, { x: 0.5, y: 0.45 })?.id).toBe("front");
    expect(hitTestText(bounds, { x: 0.41, y: 0.41 })?.id).toBe("back");
  });

  it("範囲の外なら null。わずかな外側はつかめる", () => {
    const bounds = [box("t", 0.4, 0.4)];
    expect(hitTestText(bounds, { x: 0.1, y: 0.1 })).toBeNull();
    expect(hitTestText(bounds, { x: 0.395, y: 0.45 })?.id).toBe("t");
  });
});

describe("getDraggedCenter", () => {
  it("つかんだ位置と中心のずれを保って動かす", () => {
    const center = getDraggedCenter({ x: 0.6, y: 0.3 }, { x: 0.05, y: -0.02 }, box("t", 0, 0));
    expect(center.x).toBeCloseTo(0.55);
    expect(center.y).toBeCloseTo(0.32);
  });

  it("出力枠からはみ出す位置は、枠に収まる位置に丸める", () => {
    const bounds = box("t", 0, 0, 0.2, 0.1); // 余白込みで 0.22 × 0.12
    const center = getDraggedCenter({ x: -0.5, y: 2 }, { x: 0, y: 0 }, bounds);
    expect(center.x).toBeCloseTo(0.11);
    expect(center.y).toBeCloseTo(1 - 0.06);
  });
});
