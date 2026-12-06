import { createImages, expect, expectPixel, test } from "./helpers.ts";

const RED: [number, number, number] = [255, 0, 0];
const BLUE: [number, number, number] = [0, 0, 255];
const GREEN: [number, number, number] = [0, 255, 0];
const BLACK: [number, number, number] = [0, 0, 0];

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  const files = await createImages(page, [
    { name: "red.png", width: 600, height: 600, fill: "#ff0000" },
    { name: "blue.png", width: 600, height: 600, fill: "#0000ff" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);
  await expect(page.getByRole("list", { name: "タイムライン" }).getByRole("listitem")).toHaveCount(
    2,
  );
});

test("ボタンでスライドの順番を入れ替えられる", async ({ page }) => {
  const preview = page.getByLabel("プレビュー");
  await page.getByRole("button", { name: "1枚目を後ろへ移動" }).click();

  await page.getByLabel("再生位置").fill("15");
  await expectPixel(page, preview, { x: 0.5, y: 0.5 }, BLUE);
  await page.getByLabel("再生位置").fill("60");
  await expectPixel(page, preview, { x: 0.5, y: 0.5 }, RED);

  await expect(page.getByRole("button", { name: "1枚目を前へ移動" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "2枚目を後ろへ移動" })).toBeDisabled();
});

test("ドラッグでスライドの順番を入れ替えられる", async ({ page }) => {
  const items = page.getByRole("list", { name: "タイムライン" }).getByRole("listitem");
  await items.nth(1).dragTo(items.nth(0));

  await page.getByLabel("再生位置").fill("15");
  await expectPixel(page, page.getByLabel("プレビュー"), { x: 0.5, y: 0.5 }, BLUE);
});

test("写真ごと・全体の秒数を変えると合計時間が変わる", async ({ page }) => {
  await expect(page.getByText("0:00.0 / 0:03.0")).toBeVisible();

  await page.getByRole("button", { name: /^1枚目を選択/ }).click();
  await page
    .getByRole("group", { name: "表示する秒数" })
    .getByRole("radio", { name: "2秒" })
    .check();
  await expect(page.getByText("0:00.0 / 0:03.5")).toBeVisible();

  // 秒数がそろっていないときは、全体の秒数はどれも選ばれていない
  const allDurations = page.getByRole("group", { name: "すべての写真の秒数" });
  await expect(page.getByText("写真ごとに秒数が異なります")).toBeVisible();
  for (const radio of await allDurations.getByRole("radio").all()) {
    await expect(radio).not.toBeChecked();
  }

  await allDurations.getByRole("radio", { name: "1秒" }).check();
  await expect(page.getByText("0:00.0 / 0:02.0")).toBeVisible();
  await expect(allDurations.getByRole("radio", { name: "1秒" })).toBeChecked();
  await expect(page.getByText("写真ごとに秒数が異なります")).toBeHidden();
});

test("選択した写真を表示すると、その写真の先頭に移動する", async ({ page }) => {
  await page.getByRole("button", { name: /^2枚目を選択/ }).click();
  await expect(page.getByRole("button", { name: /^2枚目を選択/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByText("0:01.5 / 0:03.0")).toBeVisible();
  await expect(page.getByRole("heading", { name: "選択中の写真（2枚目）" })).toBeVisible();
});

test("全体を表示にすると、余白が設定した色で描かれる", async ({ page }) => {
  const preview = page.getByLabel("プレビュー");
  await page.getByRole("button", { name: /^1枚目を選択/ }).click();

  // 正方形の写真を縦長の出力に cover で収めると、上端まで写真になる
  await expectPixel(page, preview, { x: 0.5, y: 0.05 }, RED);

  await page.getByRole("radio", { name: "全体を表示" }).check();
  await expectPixel(page, preview, { x: 0.5, y: 0.05 }, BLACK);
  await expectPixel(page, preview, { x: 0.5, y: 0.5 }, RED);

  await page.getByLabel("余白の色").fill("#00ff00");
  await expectPixel(page, preview, { x: 0.5, y: 0.05 }, GREEN);
});

test("縦横比を変えるとプレビューの形が変わる", async ({ page }) => {
  const preview = page.getByLabel("プレビュー");
  const portrait = await preview.boundingBox();
  expect(portrait!.height).toBeGreaterThan(portrait!.width);

  await page.getByRole("radio", { name: "16:9" }).check();
  await expect
    .poll(async () => {
      const box = await preview.boundingBox();
      return box!.width / box!.height;
    })
    .toBeCloseTo(16 / 9, 1);
});

test("選択中の写真を削除すると選択が解除され、隣の写真にフォーカスが移る", async ({ page }) => {
  await page.getByRole("button", { name: /^1枚目を選択/ }).click();
  await page.getByRole("button", { name: "1枚目を削除" }).click();

  await expect(page.getByText("タイムラインで写真を選ぶと、1 枚ずつ設定できます")).toBeVisible();
  await expect(page.getByText("0:00.0 / 0:01.5")).toBeVisible();
  await expect(page.getByRole("button", { name: /^1枚目を選択/ })).toBeFocused();
});

test("キーボードで続けて並べ替えられる", async ({ page }) => {
  const files = await createImages(page, [
    { name: "green.png", width: 600, height: 600, fill: "#00ff00" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);

  // 1 枚目（赤）を末尾まで 2 回動かす。フォーカスは移動した写真のボタンに残る
  await page.getByRole("button", { name: "1枚目を後ろへ移動" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "2枚目を後ろへ移動" })).toBeFocused();
  await page.keyboard.press("Enter");
  // 末尾ではボタンが無効になるため、選択ボタンにフォーカスが移る
  await expect(page.getByRole("button", { name: /^3枚目を選択（red\.png）/ })).toBeFocused();
});
