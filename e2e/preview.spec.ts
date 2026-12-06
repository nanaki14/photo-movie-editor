import { createSolidImages, expect, expectPixel, test } from "./helpers.ts";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("写真を読み込み、時刻に応じたスライドがプレビューに描かれる", async ({ page }) => {
  const files = await createSolidImages(page, [
    { name: "red.png", width: 640, height: 480, color: "#ff0000" },
    { name: "blue.png", width: 480, height: 640, color: "#0000ff" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);

  const timeline = page.getByRole("list", { name: "タイムライン" });
  await expect(timeline.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByText("0:00.0 / 0:03.0")).toBeVisible();

  const preview = page.getByLabel("プレビュー");
  const seekBar = page.getByLabel("再生位置");

  // 0〜1.5 秒は 1 枚目（赤）。cover なので端まで写真で埋まる
  await seekBar.fill("0.5");
  await expectPixel(page, preview, { x: 0.5, y: 0.5 }, [255, 0, 0]);
  await expectPixel(page, preview, { x: 0.02, y: 0.02 }, [255, 0, 0]);

  // 1.5〜3 秒は 2 枚目（青）
  await seekBar.fill("2");
  await expectPixel(page, preview, { x: 0.5, y: 0.5 }, [0, 0, 255]);
});

test("スライドを削除すると合計時間とプレビューが更新される", async ({ page }) => {
  const files = await createSolidImages(page, [
    { name: "red.png", width: 320, height: 320, color: "#ff0000" },
    { name: "green.png", width: 320, height: 320, color: "#00ff00" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);
  await page.getByRole("button", { name: "1枚目を削除" }).click();

  await expect(page.getByRole("list", { name: "タイムライン" }).getByRole("listitem")).toHaveCount(
    1,
  );
  await expect(page.getByText("0:00.0 / 0:01.5")).toBeVisible();
  await expectPixel(page, page.getByLabel("プレビュー"), { x: 0.5, y: 0.5 }, [0, 255, 0]);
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

test("再生すると再生位置が進み、一時停止で止まる", async ({ page }) => {
  const files = await createSolidImages(page, [
    { name: "red.png", width: 320, height: 320, color: "#ff0000" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);

  const seekBar = page.getByLabel("再生位置");
  await page.getByRole("button", { name: "再生" }).click();
  await expect.poll(async () => Number(await seekBar.inputValue())).toBeGreaterThan(0.2);

  await page.getByRole("button", { name: "一時停止" }).click();
  const paused = Number(await seekBar.inputValue());
  await page.waitForTimeout(300);
  expect(Number(await seekBar.inputValue())).toBe(paused);
});
