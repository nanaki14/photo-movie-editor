import { describe, expect, it } from "vitest";
import {
  buildFont,
  getOutlineColor,
  getShadowMetrics,
  getTextPassRect,
  hasVisibleText,
  layoutTextBlock,
  LINE_HEIGHT,
  splitLines,
  toTextBounds,
} from "./textLayout.ts";

describe("layoutTextBlock", () => {
  const frame = { width: 1080, height: 1920 };

  it("中心を (x, y) に置く", () => {
    const layout = layoutTextBlock({ x: 0.5, y: 0.5, fontSize: 100 }, 1, 300, frame);
    expect(layout.fontPx).toBe(100);
    expect(layout.centerX).toBe(540);
    expect(layout.firstLineY).toBe(960);
  });

  it("複数行は全体の中心が (x, y) になるように並べる", () => {
    const layout = layoutTextBlock({ x: 0.5, y: 0.5, fontSize: 100 }, 3, 300, frame);
    expect(layout.lineHeight).toBeCloseTo(100 * LINE_HEIGHT);
    expect(layout.firstLineY).toBeCloseTo(960 - layout.lineHeight);
  });

  it("はみ出す位置は出力枠の内側へずらす", () => {
    const layout = layoutTextBlock({ x: 0, y: 1, fontSize: 100 }, 1, 300, frame);
    // 縁取りや影の分（文字の大きさの 15%）も内側に空ける
    expect(layout.centerX).toBeCloseTo(150 + 15);
    expect(layout.firstLineY).toBeCloseTo(1920 - (100 * LINE_HEIGHT) / 2 - 15);
  });

  it("枠より大きいテキストは中央に置く", () => {
    const layout = layoutTextBlock({ x: 0.1, y: 0.5, fontSize: 100 }, 1, 2000, frame);
    expect(layout.centerX).toBe(540);
  });

  it("文字の大きさは短辺 1080px を基準に拡大・縮小する", () => {
    const small = layoutTextBlock({ x: 0.5, y: 0.5, fontSize: 100 }, 1, 0, {
      width: 540,
      height: 960,
    });
    expect(small.fontPx).toBe(50);
    const wide = layoutTextBlock({ x: 0.5, y: 0.5, fontSize: 100 }, 1, 0, {
      width: 1920,
      height: 1080,
    });
    expect(wide.fontPx).toBe(100);
  });
});

describe("その他", () => {
  it("改行だけで行に分ける", () => {
    expect(splitLines("一行目\n\n三行目")).toEqual(["一行目", "", "三行目"]);
  });

  it("空白だけのテキストは描かない", () => {
    expect(hasVisibleText(" \n　")).toBe(false);
    expect(hasVisibleText("a")).toBe(true);
  });

  it("明るい文字は黒、暗い文字は白で縁取る", () => {
    expect(getOutlineColor("#ffffff")).toBe("#000000");
    expect(getOutlineColor("#ffeb3b")).toBe("#000000");
    expect(getOutlineColor("#000000")).toBe("#ffffff");
    expect(getOutlineColor("#1e3a8a")).toBe("#ffffff");
  });

  it("太さと大きさを font 文字列に含める", () => {
    expect(buildFont({ font: "mincho", bold: true }, 48)).toMatch(/^700 48px "Hiragino Mincho/);
    expect(buildFont({ font: "gothic", bold: false }, 20)).toMatch(/^400 20px "Hiragino Sans"/);
  });
});

describe("toTextBounds", () => {
  it("描いた範囲を出力枠を 1 とした座標にする", () => {
    const frame = { width: 1000, height: 2000 };
    const layout = layoutTextBlock({ x: 0.5, y: 0.5, fontSize: 100 }, 1, 200, {
      width: 1080,
      height: 1920,
    });
    const bounds = toTextBounds("t", { ...layout, centerX: 500, centerY: 1000 }, frame);
    expect(bounds.x).toBeCloseTo(0.4);
    expect(bounds.width).toBeCloseTo(0.2);
    expect(bounds.y).toBeCloseTo((1000 - layout.blockHeight / 2) / 2000);
    expect(bounds.extentWidth).toBeGreaterThan(bounds.width);
  });
});

describe("getShadowMetrics", () => {
  it("ぼかしとずれは文字の大きさに比例する", () => {
    expect(getShadowMetrics(100)).toEqual({ sigma: 6, offsetY: 3 });
    expect(getShadowMetrics(50)).toEqual({ sigma: 3, offsetY: 1.5 });
  });
});

describe("getTextPassRect", () => {
  const frame = { width: 1080, height: 1920 };
  // 中心 (540, 960)、幅 300、高さ 130（1 行）
  const layout = layoutTextBlock({ x: 0.5, y: 0.5, fontSize: 100 }, 1, 300, frame);

  it("文字の部分に、はみ出しうる量を足した範囲を下から数えた座標で返す", () => {
    // 余白は文字の大きさの 25%
    expect(getTextPassRect(layout, false, frame)).toEqual({
      x: 365,
      y: 1920 - 1050,
      width: 350,
      height: 180,
    });
  });

  it("影を付けるときは、ぼかし（3σ）とずれの分も広げる", () => {
    // 余白は 25 + 3 × 6 + 3 = 46
    expect(getTextPassRect(layout, true, frame)).toEqual({
      x: 344,
      y: 1920 - 1071,
      width: 392,
      height: 222,
    });
  });

  it("出力枠の外にはみ出す分は切り取る", () => {
    const edge = layoutTextBlock({ x: 0, y: 1, fontSize: 100 }, 1, 300, frame);
    const rect = getTextPassRect(edge, true, frame);
    expect(rect.x).toBe(0);
    expect(rect.y).toBe(0);
    expect(rect.x + rect.width).toBeLessThanOrEqual(frame.width);
    expect(rect.y + rect.height).toBeLessThanOrEqual(frame.height);
  });
});
