import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import {
  createImages,
  decodeVideoPixels,
  expect,
  expectPixel,
  isNearColor,
  test,
} from "./helpers.ts";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

const GRAY: [number, number, number] = [128, 128, 128];
const BLUE: [number, number, number] = [0, 0, 255];
const RED: [number, number, number] = [255, 0, 0];
const CENTER = { x: 0.5, y: 0.5 };

async function loadPhotos(page: Page, fills: readonly string[]) {
  const files = await createImages(
    page,
    fills.map((fill, i) => ({ name: `photo-${i}.png`, width: 600, height: 600, fill })),
  );
  await page.getByLabel("写真ファイル").setInputFiles(files);
  await expect(page.getByRole("list", { name: "タイムライン" }).getByRole("listitem")).toHaveCount(
    fills.length,
  );
}

/**
 * 中央に大きな赤い「■」を置く。
 * 文字の形は端末のフォントで変わるため、塗りつぶされた記号の中心の色だけを確かめる。
 */
async function addRedSquare(page: Page) {
  await page.getByRole("button", { name: "テキストを追加" }).click();
  await page.getByLabel("内容").fill("■");
  await page.getByRole("group", { name: "位置" }).getByRole("button", { name: "中央" }).click();
  await page.getByLabel("文字の大きさ").fill("240");
  await page.getByLabel("文字の色").fill("#ff0000");
  await page.getByRole("radio", { name: "なし" }).check();
}

test("テキストがプレビューに重なり、色味の調整を受けず、削除すると消える", async ({ page }) => {
  await loadPhotos(page, ["#808080"]);
  const preview = page.getByLabel("プレビュー");
  await expectPixel(page, preview, CENTER, GRAY);

  await addRedSquare(page);
  await expectPixel(page, preview, CENTER, RED);
  await expect(page.getByRole("list", { name: "テキスト一覧" }).getByRole("button")).toHaveText(
    /■/,
  );

  // モノクロのプリセットでも、テキストの色は変わらない
  await page
    .getByRole("group", { name: "プリセット" })
    .getByRole("button", { name: "モノクロ" })
    .click();
  await expectPixel(page, preview, CENTER, RED);

  await page.getByRole("button", { name: "このテキストを削除" }).click();
  await expect(page.getByRole("list", { name: "テキスト一覧" })).toHaveCount(0);
  await expectPixel(page, preview, CENTER, GRAY);
});

test("写真に結びつけたテキストは、その写真の間だけ表示される", async ({ page }) => {
  await loadPhotos(page, ["#808080", "#0000ff"]);
  const preview = page.getByLabel("プレビュー");
  const seekBar = page.getByLabel("再生位置");

  await addRedSquare(page);
  await page.getByLabel("表示する写真").selectOption({ label: "1枚目の写真" });
  await expectPixel(page, preview, CENTER, RED);

  // 2 枚目（1.5 秒 = 45 フレーム以降）には表示しない
  await seekBar.fill("50");
  await expectPixel(page, preview, CENTER, BLUE);

  // 一覧から選ぶと、そのテキストが表示される写真へ移動する
  await page.getByRole("list", { name: "テキスト一覧" }).getByRole("button").click();
  await expectPixel(page, preview, CENTER, RED);

  // 写真を消すと、その写真だけのテキストも消える
  const timeline = page.getByRole("list", { name: "タイムライン" });
  await timeline.getByRole("listitem").first().getByRole("button", { name: /削除/ }).click();
  await expect(page.getByRole("list", { name: "テキスト一覧" })).toHaveCount(0);
  await expectPixel(page, preview, CENTER, BLUE);
});

test("書き出した動画にもテキストが入る", async ({ page }) => {
  await loadPhotos(page, ["#808080", "#0000ff"]);
  await addRedSquare(page);
  await page.getByLabel("表示する写真").selectOption({ label: "1枚目の写真" });

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "書き出し" }).click();
  const download = await downloadPromise;
  const bytes = await readFile(await download.path());
  const mimeType = download.suggestedFilename().endsWith(".mp4") ? "video/mp4" : "video/webm";

  const [first, second] = await decodeVideoPixels(page, bytes, mimeType, [
    { time: 0.5, points: [CENTER] },
    { time: 2, points: [CENTER] },
  ]);
  // H.264 の色差の間引きで色がずれるため、許容誤差を広めにとる
  expect(isNearColor(first!, RED, 40), `1 枚目: rgb(${first!.join(", ")})`).toBe(true);
  expect(isNearColor(second!, BLUE, 40), `2 枚目: rgb(${second!.join(", ")})`).toBe(true);
});
