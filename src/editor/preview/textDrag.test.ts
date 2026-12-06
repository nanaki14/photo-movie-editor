import { describe, expect, it } from "vitest";
import type { TextBounds } from "../../renderer/textLayout.ts";
import { getDraggedCenter, getSnapGuides, hitTestText, snapToTargets } from "./textDrag.ts";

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

describe("snapToTargets", () => {
  it("距離以内のいちばん近い位置に合わせ、離れていればそのまま", () => {
    expect(snapToTargets(0.51, [0.5], 0.02)).toBe(0.5);
    expect(snapToTargets(0.53, [0.5], 0.02)).toBe(0.53);
    expect(snapToTargets(0.16, [0.15, 0.5, 0.85], 0.02)).toBe(0.15);
  });
});

describe("getDraggedCenter（吸い付き）", () => {
  const bounds = box("t", 0, 0);

  it("中央やプリセットの近くでは、中心がその位置に吸い付く", () => {
    const snap = { x: 0.02, y: 0.02 };
    const center = getDraggedCenter({ x: 0.515, y: 0.84 }, { x: 0, y: 0 }, bounds, snap);
    expect(center).toEqual({ x: 0.5, y: 0.85 });
    expect(getSnapGuides(center)).toEqual({ x: 0.5, y: 0.85 });
  });

  it("距離を渡さなければ吸い付かず、補助線も出ない", () => {
    const center = getDraggedCenter({ x: 0.515, y: 0.84 }, { x: 0, y: 0 }, bounds);
    expect(center.x).toBeCloseTo(0.515);
    expect(center.y).toBeCloseTo(0.84);
    expect(getSnapGuides(center)).toEqual({ x: null, y: null });
  });

  it("吸い付いた位置が枠からはみ出すときは枠に収め、補助線は出さない", () => {
    // 高さ 0.5 のテキストは、中心を 0.15 に置くと上にはみ出す
    const tall = box("t", 0, 0, 0.2, 0.5);
    const center = getDraggedCenter({ x: 0.3, y: 0.16 }, { x: 0, y: 0 }, tall, {
      x: 0.02,
      y: 0.02,
    });
    expect(center.y).toBeCloseTo(0.26);
    expect(getSnapGuides(center).y).toBeNull();
  });
});
