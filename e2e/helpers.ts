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
  /**
   * 塗りつぶす色（#rrggbb）。4 色を渡すと左上・右上・左下・右下の順に塗り分ける。
   * 塗り分けた画像を使うと、上下・左右の反転や切り抜き位置の誤りを検出できる。
   */
  fill: string | readonly [string, string, string, string];
}

/** 単色または 4 分割の PNG をブラウザ内で生成し、ファイル入力に渡せる形で返す */
export async function createImages(page: Page, images: readonly FixtureImage[]) {
  const encoded = await page.evaluate(async (specs) => {
    const results: string[] = [];
    for (const spec of specs) {
      const canvas = new OffscreenCanvas(spec.width, spec.height);
      const context = canvas.getContext("2d")!;
      const colors =
        typeof spec.fill === "string" ? [spec.fill, spec.fill, spec.fill, spec.fill] : spec.fill;
      const halfWidth = spec.width / 2;
      const halfHeight = spec.height / 2;
      colors.forEach((color, i) => {
        context.fillStyle = color;
        context.fillRect(
          (i % 2) * halfWidth,
          Math.floor(i / 2) * halfHeight,
          halfWidth,
          halfHeight,
        );
      });
      const blob = await canvas.convertToBlob({ type: "image/png" });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      results.push(btoa(binary));
    }
    return results;
  }, images);

  return images.map((image, i) => ({
    name: image.name,
    mimeType: "image/png",
    buffer: Buffer.from(encoded[i]!, "base64"),
  }));
}

/** ファイルを要素へドラッグ＆ドロップする */
export async function dropFiles(
  page: Page,
  target: Locator,
  files: readonly { name: string; mimeType: string; buffer: Buffer }[],
) {
  const dataTransfer = await page.evaluateHandle(
    (items) => {
      const transfer = new DataTransfer();
      for (const item of items) {
        const bytes = Uint8Array.from(atob(item.base64), (c) => c.charCodeAt(0));
        transfer.items.add(new File([bytes], item.name, { type: item.mimeType }));
      }
      return transfer;
    },
    files.map((file) => ({
      name: file.name,
      mimeType: file.mimeType,
      base64: file.buffer.toString("base64"),
    })),
  );
  await target.dispatchEvent("dragover", { dataTransfer });
  await target.dispatchEvent("drop", { dataTransfer });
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

/**
 * 書き出しでのフレームの取り込み（VideoFrame の生成）を 1 枚あたり `delayMs` 遅くし、ページを読み直す。
 * エンコーダーの速さに左右されずに、書き出し中の操作（キャンセルなど）を試せるようにする。
 */
export async function slowDownFrameCapture(page: Page, delayMs = 20) {
  await page.addInitScript((delay) => {
    const Original = globalThis.VideoFrame;
    // 書き出しは canvas から VideoFrame を作るため、その形のコンストラクタだけを包む
    class SlowVideoFrame extends Original {
      constructor(image: CanvasImageSource, init?: VideoFrameInit) {
        const until = performance.now() + delay;
        while (performance.now() < until) {
          // busy wait
        }
        super(image, init);
      }
    }
    globalThis.VideoFrame = SlowVideoFrame as unknown as typeof VideoFrame;
  }, delayMs);
  await page.reload();
}

/** 動画ファイルをブラウザの <video> でデコードし、指定した時刻・位置の画素の色を返す */
export async function decodeVideoPixels(
  page: Page,
  bytes: Buffer,
  mimeType: string,
  frames: readonly { time: number; points: readonly { x: number; y: number }[] }[],
): Promise<[number, number, number][]> {
  return page.evaluate(
    async ({ base64, type, samples }) => {
      const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const video = document.createElement("video");
      video.muted = true;
      video.src = URL.createObjectURL(new Blob([data], { type }));
      await new Promise((resolve, reject) => {
        video.addEventListener("loadeddata", resolve, { once: true });
        video.addEventListener("error", () => reject(new Error("動画を読み込めません")), {
          once: true,
        });
      });

      const results: [number, number, number][] = [];
      for (const sample of samples) {
        const seeked = new Promise((resolve) =>
          video.addEventListener("seeked", resolve, { once: true }),
        );
        video.currentTime = sample.time;
        await seeked;
        const canvas = new OffscreenCanvas(video.videoWidth, video.videoHeight);
        const context = canvas.getContext("2d")!;
        context.drawImage(video, 0, 0);
        for (const point of sample.points) {
          const [r, g, b] = context.getImageData(
            Math.floor(video.videoWidth * point.x),
            Math.floor(video.videoHeight * point.y),
            1,
            1,
          ).data;
          results.push([r!, g!, b!]);
        }
      }
      return results;
    },
    { base64: bytes.toString("base64"), type: mimeType, samples: frames },
  );
}

/** 色がほぼ無彩色（R・G・B の差が小さい）か */
export function isGray(color: readonly [number, number, number], tolerance = 8): boolean {
  return Math.max(...color) - Math.min(...color) <= tolerance;
}
