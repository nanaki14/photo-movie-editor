import { createImages, expect, expectPixel, test } from "./helpers.ts";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("削除した写真を元に戻すと、同じ写真が表示される", async ({ page }) => {
  const files = await createImages(page, [
    { name: "red.png", width: 400, height: 400, fill: "#ff0000" },
    { name: "blue.png", width: 400, height: 400, fill: "#0000ff" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);
  const timeline = page.getByRole("list", { name: "タイムライン" });
  const preview = page.getByLabel("プレビュー");
  const undo = page.getByRole("button", { name: "元に戻す" });
  const redo = page.getByRole("button", { name: "やり直す" });
  await expect(timeline.getByRole("listitem")).toHaveCount(2);
  await expect(redo).toBeDisabled();

  await timeline.getByRole("button", { name: "1枚目を削除" }).click();
  await expect(timeline.getByRole("listitem")).toHaveCount(1);
  await expectPixel(page, preview, { x: 0.5, y: 0.5 }, [0, 0, 255]);

  await undo.click();
  await expect(timeline.getByRole("listitem")).toHaveCount(2);
  // 画素データが解放されていなければ、削除した写真をそのまま描ける
  await expectPixel(page, preview, { x: 0.5, y: 0.5 }, [255, 0, 0]);

  await redo.click();
  await expect(timeline.getByRole("listitem")).toHaveCount(1);

  // 写真の追加も元に戻せる
  await undo.click();
  await undo.click();
  await expect(timeline.getByRole("listitem")).toHaveCount(0);
  await expect(undo).toBeDisabled();
});

test("キーボードで元に戻すと、スライダーの連続した操作が 1 回で戻る", async ({ page }) => {
  const files = await createImages(page, [
    { name: "gray.png", width: 400, height: 400, fill: "#808080" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);
  const vignette = page.getByLabel("周辺減光");

  for (const value of ["0.2", "0.4", "0.6"]) await vignette.fill(value);
  await expect(vignette).toHaveValue("0.6");

  await vignette.press("ControlOrMeta+z");
  await expect(vignette).toHaveValue("0");
  await vignette.press("ControlOrMeta+Shift+z");
  await expect(vignette).toHaveValue("0.6");
});

test("文字の入力欄では、キーボードの元に戻すでプロジェクトの履歴を動かさない", async ({ page }) => {
  await page.getByRole("button", { name: "テキストを追加" }).click();
  // 入力欄にフォーカスを移しただけの状態。プロジェクトの履歴の直前の操作は「テキストを追加」
  const content = page.getByLabel("内容");
  await content.focus();
  await content.press("ControlOrMeta+z");

  // テキストの追加は取り消されていない
  const items = page.getByRole("list", { name: "テキスト一覧" }).getByRole("listitem");
  await expect(items).toHaveCount(1);

  // 入力欄の外（スライダー）では、同じキーで追加を取り消せる
  await page.getByLabel("文字の大きさ").press("ControlOrMeta+z");
  await expect(items).toHaveCount(0);
});
