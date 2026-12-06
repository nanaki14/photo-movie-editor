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
 * 中央に大きな「■」を置く（既定は赤で飾りなし）。
 * 文字の形は端末のフォントで変わるため、塗りつぶされた記号の色や、その縁からの距離で確かめる。
 */
async function addSquare(
  page: Page,
  { color = "#ff0000", decoration = "なし" }: { color?: string; decoration?: string } = {},
) {
  await page.getByRole("button", { name: "テキストを追加" }).click();
  await page.getByLabel("内容").fill("■");
  await page.getByRole("group", { name: "位置" }).getByRole("button", { name: "中央" }).click();
  await page.getByLabel("文字の大きさ").fill("240");
  await page.getByLabel("文字の色").fill(color);
  await page.getByRole("radio", { name: decoration }).check();
}

const addRedSquare = (page: Page) => addSquare(page);

/** プレビューの中央の縦 1 列の色を、上から順に読む */
async function readCenterColumn(page: Page): Promise<[number, number, number][]> {
  const png = (await page.getByLabel("プレビュー").screenshot()).toString("base64");
  return page.evaluate(async (encoded) => {
    const blob = await (await fetch(`data:image/png;base64,${encoded}`)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    const data = context.getImageData(Math.floor(bitmap.width / 2), 0, 1, bitmap.height).data;
    return Array.from({ length: bitmap.height }, (_, y): [number, number, number] => [
      data[y * 4]!,
      data[y * 4 + 1]!,
      data[y * 4 + 2]!,
    ]);
  }, png);
}

/**
 * 中央の列で、白い「■」の上下の縁と、その外側の明るさ（R）を測る。
 * `distance` は縁から外側へ離れるピクセル数。
 */
async function measureSquareShadow(page: Page, distance: number) {
  const column = await readCenterColumn(page);
  const white = column.flatMap((color, y) => (isNearColor(color, [255, 255, 255]) ? [y] : []));
  const top = white[0]!;
  const bottom = white.at(-1)!;
  /** 縁から下へ、背景より暗い画素が続く数 */
  let shadowLength = 0;
  while (column[bottom + 1 + shadowLength]![0] < GRAY[0] - 4) shadowLength++;
  return {
    height: column.length,
    top,
    bottom,
    above: column[top - distance]![0],
    below: column[bottom + distance]![0],
    shadowLength,
  };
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

test("影は文字の下にずれてぼけ、影を付けたテキストにだけ付く", async ({ page }) => {
  await loadPhotos(page, ["#808080"]);
  const preview = page.getByLabel("プレビュー");
  await addSquare(page, { color: "#ffffff", decoration: "影" });
  await expectPixel(page, preview, CENTER, [255, 255, 255]);

  const large = await measureSquareShadow(page, 3);
  // 縁のすぐ外は背景より暗く、下にずれているぶん上より下が暗い
  expect(large.below, JSON.stringify(large)).toBeLessThan(GRAY[0] - 20);
  expect(large.below, JSON.stringify(large)).toBeLessThan(large.above - 10);
  // ぼかしは文字の大きさに応じた範囲で消える
  expect(large.shadowLength, JSON.stringify(large)).toBeGreaterThan(2);
  expect(large.shadowLength, JSON.stringify(large)).toBeLessThan(large.height / 10);

  // 文字が小さいと、影のぼかしも小さくなる
  await page.getByLabel("文字の大きさ").fill("120");
  await expect
    .poll(async () => (await measureSquareShadow(page, 3)).shadowLength)
    .toBeLessThan(large.shadowLength);

  // 飾りなしのテキストには影が付かない
  await page.getByRole("radio", { name: "なし" }).check();
  await expect.poll(async () => (await measureSquareShadow(page, 3)).shadowLength).toBe(0);
});

test("書き出した動画にも、プレビューと同じ向きに影が入る", async ({ page }) => {
  await loadPhotos(page, ["#808080"]);
  const preview = page.getByLabel("プレビュー");
  await addSquare(page, { color: "#ffffff", decoration: "影" });
  await expectPixel(page, preview, CENTER, [255, 255, 255]);
  const { top, bottom, height } = await measureSquareShadow(page, 3);

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "書き出し" }).click();
  const download = await downloadPromise;
  const bytes = await readFile(await download.path());
  const mimeType = download.suggestedFilename().endsWith(".mp4") ? "video/mp4" : "video/webm";

  // プレビューで縁から 3px 外側にあたる位置。出力の解像度でも同じ比率の位置になる
  const above = { x: 0.5, y: (top - 3) / height };
  const below = { x: 0.5, y: (bottom + 3) / height };
  const [aboveColor, belowColor] = await decodeVideoPixels(page, bytes, mimeType, [
    { time: 0.5, points: [above, below] },
  ]);
  const message = `上: rgb(${aboveColor!.join(", ")}) 下: rgb(${belowColor!.join(", ")})`;
  expect(belowColor![0], message).toBeLessThan(GRAY[0] - 20);
  expect(belowColor![0], message).toBeLessThan(aboveColor![0] - 10);
});
