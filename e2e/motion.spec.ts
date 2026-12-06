import { readFile } from "node:fs/promises";
import {
  createImages,
  decodeVideoPixels,
  expect,
  expectPixel,
  isNearColor,
  test,
} from "./helpers.ts";

const RED: [number, number, number] = [255, 0, 0];
const BLACK: [number, number, number] = [0, 0, 0];

/**
 * 正方形の写真を 16:9 に「全体を表示」で置くと、写真は横幅の 56% で左右に余白ができる。
 * ズームインで写真が 1.1 倍になると、左端の x = 0.2 の位置が余白から写真に変わる。
 */
const EDGE = { x: 0.2, y: 0.5 };

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  const files = await createImages(page, [
    { name: "red.png", width: 600, height: 600, fill: "#ff0000" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);
  await page.getByRole("radio", { name: "16:9" }).check();
  await page.getByRole("button", { name: /^1枚目を選択/ }).click();
  await page.getByRole("radio", { name: "全体を表示" }).check();
  await page.getByRole("radio", { name: "ズームイン" }).check();
});

test("ズームインで、写真が時間とともに大きくなる", async ({ page }) => {
  const preview = page.getByLabel("プレビュー");
  const seekBar = page.getByLabel("再生位置");

  await seekBar.fill("0");
  await expectPixel(page, preview, EDGE, BLACK);
  // 1.5 秒（45 フレーム）の最後のフレーム
  await seekBar.fill("44");
  await expectPixel(page, preview, EDGE, RED);

  // ズームアウトは逆になる
  await page.getByRole("radio", { name: "ズームアウト" }).check();
  await expectPixel(page, preview, EDGE, BLACK);
  await seekBar.fill("0");
  await expectPixel(page, preview, EDGE, RED);
});

test("書き出した動画でも同じように動く", async ({ page }) => {
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "書き出し" }).click();
  const download = await downloadPromise;
  const bytes = await readFile(await download.path());
  const mimeType = download.suggestedFilename().endsWith(".mp4") ? "video/mp4" : "video/webm";

  const [start, end] = await decodeVideoPixels(page, bytes, mimeType, [
    { time: 0.05, points: [EDGE] },
    { time: 1.45, points: [EDGE] },
  ]);
  expect(isNearColor(start!, BLACK, 40), `start: rgb(${start!.join(", ")})`).toBe(true);
  expect(isNearColor(end!, RED, 40), `end: rgb(${end!.join(", ")})`).toBe(true);
});
