import { describe, expect, it } from "vitest";
import { OUTPUT_SIZES } from "./constants.ts";

describe("OUTPUT_SIZES", () => {
  it("エンコーダーの制約に合わせて縦横とも偶数", () => {
    for (const { width, height } of Object.values(OUTPUT_SIZES)) {
      expect(width % 2).toBe(0);
      expect(height % 2).toBe(0);
    }
  });
});
