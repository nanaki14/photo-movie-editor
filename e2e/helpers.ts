import { test as base, expect, type Locator, type Page } from "@playwright/test";

/** ページのエラーとコンソールエラーがないことを、各テストの最後に自動で確認する */
export const test = base.extend<{ noPageErrors: void }>({
  noPageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export interface FixtureImage {
  name: string;
  width: number;
  height: number;
  /** 塗りつぶす色（#rrggbb） */
  color: string;
}

/** 単色の PNG をブラウザ内で生成し、ファイル入力に渡せる形で返す */
export async function createSolidImages(page: Page, images: readonly FixtureImage[]) {
  const encoded = await page.evaluate(async (specs) => {
    const results: string[] = [];
    for (const spec of specs) {
      const canvas = new OffscreenCanvas(spec.width, spec.height);
      const context = canvas.getContext("2d")!;
      context.fillStyle = spec.color;
      context.fillRect(0, 0, spec.width, spec.height);
      const blob = await canvas.convertToBlob({ type: "image/png" });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      results.push(btoa(String.fromCharCode(...bytes)));
    }
    return results;
  }, images);

  return images.map((image, i) => ({
    name: image.name,
    mimeType: "image/png",
    buffer: Buffer.from(encoded[i]!, "base64"),
  }));
}

/**
 * 要素のスクリーンショットを撮り、相対位置（0〜1）の画素の色を返す。
 * WebGL の描画バッファはフレームの合成後に消えるため、canvas を直接読まず画面から取得する。
 */
export async function readPixel(
  page: Page,
  locator: Locator,
  at: { x: number; y: number },
): Promise<[number, number, number]> {
  const png = (await locator.screenshot()).toString("base64");
  return page.evaluate(
    async ({ encoded, point }) => {
      const blob = await (await fetch(`data:image/png;base64,${encoded}`)).blob();
      const bitmap = await createImageBitmap(blob);
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      const x = Math.min(bitmap.width - 1, Math.floor(bitmap.width * point.x));
      const y = Math.min(bitmap.height - 1, Math.floor(bitmap.height * point.y));
      const [r, g, b] = context.getImageData(x, y, 1, 1).data;
      return [r!, g!, b!] as [number, number, number];
    },
    { encoded: png, point: at },
  );
}

/** 色が期待値の許容誤差内か */
export function isNearColor(
  actual: readonly [number, number, number],
  expected: readonly [number, number, number],
  tolerance = 8,
): boolean {
  return actual.every((value, i) => Math.abs(value - expected[i]!) <= tolerance);
}

/** 画素の色が期待値に近づくまで待つ。失敗時は実際の色をメッセージに出す */
export async function expectPixel(
  page: Page,
  locator: Locator,
  at: { x: number; y: number },
  expected: readonly [number, number, number],
) {
  await expect
    .poll(async () => {
      const actual = await readPixel(page, locator, at);
      return isNearColor(actual, expected) ? "match" : `rgb(${actual.join(", ")})`;
    })
    .toBe("match");
}
