import type { Page } from "@playwright/test";
import { createImages, expect, test } from "./helpers.ts";

/**
 * スマホのブラウザを模す。共有シート（Web Share API）は Playwright の Chrome では開けないため、
 * 渡されたファイルを記録する偽物に置き換える。`shareResult` が "cancel" なら利用者が閉じたものとして扱う。
 */
async function emulatePhone(page: Page, shareResult: "ok" | "cancel" | "fail" = "ok") {
  await page.addInitScript((result) => {
    const shared: { name: string; type: string; size: number }[] = [];
    Object.assign(window, { sharedFiles: shared });
    Object.defineProperty(navigator, "canShare", {
      value: (data: ShareData) => (data.files?.length ?? 0) > 0,
    });
    Object.defineProperty(navigator, "share", {
      value: async (data: ShareData) => {
        if (result === "cancel") throw new DOMException("cancelled", "AbortError");
        if (result === "fail") throw new DOMException("共有に失敗", "NotAllowedError");
        for (const file of data.files ?? []) {
          shared.push({ name: file.name, type: file.type, size: file.size });
        }
      },
    });
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query: string) =>
      query === "(pointer: coarse)"
        ? ({ ...original(query), matches: true } as MediaQueryList)
        : original(query);
  }, shareResult);
}

async function exportOnePhoto(page: Page) {
  await page.goto("/");
  const files = await createImages(page, [
    { name: "gray.png", width: 600, height: 600, fill: "#808080" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);
  await page.getByRole("button", { name: "書き出し" }).click();
  await expect(page.getByText("書き出しが完了しました", { exact: false })).toBeVisible();
}

test("スマホでは自動でダウンロードせず、共有シートに動画ファイルを渡す", async ({ page }) => {
  await emulatePhone(page);
  let downloaded = false;
  page.on("download", () => {
    downloaded = true;
  });
  await exportOnePhoto(page);

  await page.getByRole("button", { name: "写真に保存・共有" }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { sharedFiles: unknown[] }).sharedFiles))
    .toEqual([
      {
        name: expect.stringMatching(/^photo-movie-\d{8}-\d{6}\.(mp4|webm)$/),
        type: expect.stringMatching(/^video\//),
        size: expect.any(Number),
      },
    ]);
  expect(downloaded).toBe(false);
  // ファイルとして保存するリンクも残す
  await expect(page.getByRole("link", { name: "こちら" })).toHaveAttribute(
    "download",
    /^photo-movie-/,
  );
});

test("共有シートを閉じただけなら、エラーを出さない", async ({ page }) => {
  await emulatePhone(page, "cancel");
  await exportOnePhoto(page);
  await page.getByRole("button", { name: "写真に保存・共有" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "写真に保存・共有" })).toBeEnabled();
});

test("共有に失敗したら、理由を表示する", async ({ page }) => {
  await emulatePhone(page, "fail");
  await exportOnePhoto(page);
  await page.getByRole("button", { name: "写真に保存・共有" }).click();
  await expect(page.getByRole("alert")).toHaveText(/共有できませんでした/);
});

test("タッチ操作の端末でなければ、これまでどおり自動でダウンロードする", async ({ page }) => {
  const downloadPromise = page.waitForEvent("download");
  await exportOnePhoto(page);
  await downloadPromise;
});

test("共有できないブラウザでは、共有のボタンを出さない", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", { value: undefined });
  });
  const downloadPromise = page.waitForEvent("download");
  await exportOnePhoto(page);
  await downloadPromise;
  await expect(page.getByRole("button", { name: "写真に保存・共有" })).toHaveCount(0);
});
