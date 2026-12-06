import { createImages, dropFiles, expect, expectPixel, test } from "./helpers.ts";

const RED: [number, number, number] = [255, 0, 0];
const GREEN: [number, number, number] = [0, 255, 0];
const BLUE: [number, number, number] = [0, 0, 255];
const YELLOW: [number, number, number] = [255, 255, 0];

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("写真を読み込み、時刻に応じたスライドが正しい向きで描かれる", async ({ page }) => {
  const files = await createImages(page, [
    // 正方形の写真を縦長の出力に cover で収める。左右が切り抜かれても 4 分割は判別できる
    {
      name: "quadrants.png",
      width: 600,
      height: 600,
      fill: ["#ff0000", "#00ff00", "#0000ff", "#ffff00"],
    },
    { name: "blue.png", width: 480, height: 640, fill: "#0000ff" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);

  const timeline = page.getByRole("list", { name: "タイムライン" });
  await expect(timeline.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByText("0:00.0 / 0:03.0")).toBeVisible();

  const preview = page.getByLabel("プレビュー");
  const seekBar = page.getByLabel("再生位置");

  // 0〜1.5 秒（0〜44 フレーム）は 1 枚目
  await seekBar.fill("15");
  await expectPixel(page, preview, { x: 0.25, y: 0.25 }, RED);
  await expectPixel(page, preview, { x: 0.75, y: 0.25 }, GREEN);
  await expectPixel(page, preview, { x: 0.25, y: 0.75 }, BLUE);
  await expectPixel(page, preview, { x: 0.75, y: 0.75 }, YELLOW);

  // 1.5〜3 秒は 2 枚目
  await seekBar.fill("60");
  await expectPixel(page, preview, { x: 0.5, y: 0.5 }, BLUE);
});

test("ドラッグ＆ドロップで写真を追加できる", async ({ page }) => {
  const files = await createImages(page, [
    { name: "green.png", width: 320, height: 320, fill: "#00ff00" },
  ]);
  await dropFiles(page, page.locator("body > #root > div"), files);

  await expect(page.getByRole("list", { name: "タイムライン" }).getByRole("listitem")).toHaveCount(
    1,
  );
  await expectPixel(page, page.getByLabel("プレビュー"), { x: 0.5, y: 0.5 }, GREEN);
});

test("スライドを削除すると合計時間とプレビューが更新される", async ({ page }) => {
  const files = await createImages(page, [
    { name: "red.png", width: 320, height: 320, fill: "#ff0000" },
    { name: "green.png", width: 320, height: 320, fill: "#00ff00" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);
  await page.getByLabel("再生位置").fill("60");
  await page.getByRole("button", { name: "1枚目を削除" }).click();

  await expect(page.getByRole("list", { name: "タイムライン" }).getByRole("listitem")).toHaveCount(
    1,
  );
  // 再生位置は新しい末尾に合わせられる
  await expect(page.getByText("0:01.5 / 0:01.5")).toBeVisible();
  await expectPixel(page, page.getByLabel("プレビュー"), { x: 0.5, y: 0.5 }, GREEN);
});

test("画像以外のファイルは読み込まずに通知する", async ({ page }) => {
  await page.getByLabel("写真ファイル").setInputFiles({
    name: "note.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("hello"),
  });
  await expect(page.getByRole("alert")).toContainText("note.txt");
  await expect(page.getByText("写真がまだありません")).toBeVisible();
});

test("再生すると再生位置が進んでループし、一時停止で止まる", async ({ page }) => {
  const files = await createImages(page, [
    { name: "red.png", width: 320, height: 320, fill: "#ff0000" },
    { name: "blue.png", width: 320, height: 320, fill: "#0000ff" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);

  const seekBar = page.getByLabel("再生位置");
  const preview = page.getByLabel("プレビュー");
  await seekBar.fill("80");
  await page.getByRole("button", { name: "再生" }).click();

  // 末尾（90 フレーム）を越えると先頭に戻り、1 枚目が表示される
  await expect.poll(async () => Number(await seekBar.inputValue())).toBeLessThan(30);
  await expectPixel(page, preview, { x: 0.5, y: 0.5 }, RED);

  await page.getByRole("button", { name: "一時停止" }).click();
  const paused = await seekBar.inputValue();
  await page.waitForTimeout(300);
  expect(await seekBar.inputValue()).toBe(paused);
});
