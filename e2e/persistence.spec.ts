import { createImages, expect, expectPixel, test } from "./helpers.ts";

const RED: [number, number, number] = [255, 0, 0];

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("編集中のプロジェクトはブラウザに保存され、読み直すと復元される", async ({ page }) => {
  const files = await createImages(page, [
    {
      name: "quadrants.png",
      width: 600,
      height: 600,
      fill: ["#ff0000", "#00ff00", "#0000ff", "#ffff00"],
    },
    { name: "red.png", width: 300, height: 300, fill: "#ff0000" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);
  const timeline = page.getByRole("list", { name: "タイムライン" });
  await expect(timeline.getByRole("listitem")).toHaveCount(2);

  await page.getByRole("radio", { name: "1:1" }).check();
  await page.getByRole("button", { name: "1枚目を後ろへ移動" }).click();
  await page.getByRole("button", { name: "テキストを追加" }).click();
  await page.getByLabel("内容").fill("復元テスト");
  await expect(page.getByText("ブラウザに保存しました")).toBeVisible();

  await page.reload();

  await expect(timeline.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("radio", { name: "1:1" })).toBeChecked();
  await expect(page.getByRole("list", { name: "テキスト一覧" })).toContainText("復元テスト");
  // 並べ替えた順番と写真の画素データも戻る（1 枚目は赤一色の写真）
  await expectPixel(page, page.getByLabel("プレビュー"), { x: 0.25, y: 0.75 }, RED);
  // 復元した状態から元に戻すことはできない（履歴は保存しない）
  await expect(page.getByRole("button", { name: "元に戻す" })).toBeDisabled();
});

test("新規作成は元に戻せ、保存されたあとは読み直しても空のまま", async ({ page }) => {
  const files = await createImages(page, [
    { name: "red.png", width: 300, height: 300, fill: "#ff0000" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);
  const timeline = page.getByRole("list", { name: "タイムライン" });
  await expect(timeline.getByRole("listitem")).toHaveCount(1);

  const newProject = page.getByRole("button", { name: "新規作成" });
  await newProject.click();
  await expect(timeline.getByRole("listitem")).toHaveCount(0);
  await expect(newProject).toBeDisabled();

  await page.getByRole("button", { name: "元に戻す" }).click();
  await expect(timeline.getByRole("listitem")).toHaveCount(1);
  await expectPixel(page, page.getByLabel("プレビュー"), { x: 0.5, y: 0.5 }, RED);

  await newProject.click();
  await expect(page.getByText("ブラウザに保存しました")).toBeVisible();
  await page.reload();
  await expect(page.getByText("写真を追加するとここにプレビューが表示されます")).toBeVisible();
  await expect(timeline.getByRole("listitem")).toHaveCount(0);
});

test("復元を待つあいだに写真を追加したら、そちらを優先して保存する", async ({ page }) => {
  const [red, blue] = await createImages(page, [
    { name: "red.png", width: 300, height: 300, fill: "#ff0000" },
    { name: "blue.png", width: 300, height: 300, fill: "#0000ff" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles([red!]);
  await expect(page.getByText("ブラウザに保存しました")).toBeVisible();

  // 読み直したあとの最初のデコード（＝復元）だけを遅らせる
  await page.addInitScript(() => {
    const original = globalThis.createImageBitmap;
    let first = true;
    globalThis.createImageBitmap = (async (...args: Parameters<typeof original>) => {
      if (first) {
        first = false;
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      return original(...args);
    }) as typeof original;
  });
  await page.reload();
  await expect(page.getByText("前回の作業を復元しています…")).toBeVisible();
  await page.getByLabel("写真ファイル").setInputFiles([blue!]);

  const timeline = page.getByRole("list", { name: "タイムライン" });
  await expect(timeline.getByRole("listitem")).toHaveCount(1);
  await expect(page.getByText("ブラウザに保存しました")).toBeVisible();

  await page.reload();
  await expect(timeline.getByRole("listitem")).toHaveCount(1);
  await expectPixel(page, page.getByLabel("プレビュー"), { x: 0.5, y: 0.5 }, [0, 0, 255]);
});

test("復元で写真をデコードできなくても、写真のデータは消さない", async ({ page }) => {
  const files = await createImages(page, [
    { name: "red.png", width: 300, height: 300, fill: "#ff0000" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);
  await expect(page.getByText("ブラウザに保存しました")).toBeVisible();

  // 次の読み直しでだけ、デコードに失敗させる
  await page.addInitScript(() => {
    if (sessionStorage.getItem("decode-failed")) return;
    sessionStorage.setItem("decode-failed", "1");
    globalThis.createImageBitmap = () => Promise.reject(new Error("decode failed"));
  });
  await page.reload();
  await expect(page.getByText(/1枚の写真を復元できませんでした/)).toBeVisible();
  const timeline = page.getByRole("list", { name: "タイムライン" });
  await expect(timeline.getByRole("listitem")).toHaveCount(1);

  // ほかの編集で保存し直しても、写真のデータは残る
  await page.getByRole("radio", { name: "1:1" }).check();
  await expect(page.getByText("ブラウザに保存しました")).toBeVisible();

  await page.reload();
  await expect(timeline.getByRole("listitem")).toHaveCount(1);
  await expectPixel(page, page.getByLabel("プレビュー"), { x: 0.5, y: 0.5 }, RED);
});
