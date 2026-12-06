import type { Page } from "@playwright/test";
import { createImages, expect, expectPixel, test } from "./helpers.ts";

const GRAY: [number, number, number] = [128, 128, 128];
const RED: [number, number, number] = [255, 0, 0];

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  const files = await createImages(page, [
    { name: "gray.png", width: 600, height: 600, fill: "#808080" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);
  // 中央に大きな赤い「■」を置く
  await page.getByRole("button", { name: "テキストを追加" }).click();
  await page.getByLabel("内容").fill("■");
  await page.getByRole("group", { name: "位置" }).getByRole("button", { name: "中央" }).click();
  await page.getByLabel("文字の大きさ").fill("200");
  await page.getByLabel("文字の色").fill("#ff0000");
  await page.getByRole("radio", { name: "なし" }).check();
});

/** プレビュー上の正規化座標の間をマウスでドラッグする */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  const box = (await page.getByLabel("プレビュー").boundingBox())!;
  const at = (p: { x: number; y: number }) => [box.x + box.width * p.x, box.y + box.height * p.y];
  const [fromX, fromY] = at(from);
  const [toX, toY] = at(to);
  await page.mouse.move(fromX!, fromY!);
  await page.mouse.down();
  await page.mouse.move(toX!, toY!, { steps: 8 });
  await page.mouse.up();
}

test("プレビューでテキストをつかんで動かし、1 回で元に戻せる", async ({ page }) => {
  const preview = page.getByLabel("プレビュー");
  await expectPixel(page, preview, { x: 0.5, y: 0.5 }, RED);

  await drag(page, { x: 0.5, y: 0.5 }, { x: 0.5, y: 0.25 });
  await expectPixel(page, preview, { x: 0.5, y: 0.25 }, RED);
  await expectPixel(page, preview, { x: 0.5, y: 0.5 }, GRAY);
  // インスペクターの値も追従する
  await expect(page.getByLabel("縦の位置")).toHaveAttribute("aria-valuetext", "25%");

  await page.getByRole("button", { name: "元に戻す" }).click();
  await expectPixel(page, preview, { x: 0.5, y: 0.5 }, RED);
  await expect(page.getByLabel("縦の位置")).toHaveAttribute("aria-valuetext", "50%");
});

test("テキストのない場所をドラッグしても何も動かない", async ({ page }) => {
  const preview = page.getByLabel("プレビュー");
  await drag(page, { x: 0.2, y: 0.2 }, { x: 0.5, y: 0.8 });
  await expectPixel(page, preview, { x: 0.5, y: 0.5 }, RED);
  await expect(page.getByLabel("縦の位置")).toHaveAttribute("aria-valuetext", "50%");
});

test("中心からずれた位置をつかんでも、テキストは跳ねずに同じだけ動く", async ({ page }) => {
  // 中心より少し下をつかんで 0.2 だけ上へ動かすと、中心も 0.5 → 0.3 になる
  await drag(page, { x: 0.52, y: 0.52 }, { x: 0.52, y: 0.32 });
  await expect(page.getByLabel("縦の位置")).toHaveAttribute("aria-valuetext", "30%");
  await expect(page.getByLabel("横の位置")).toHaveAttribute("aria-valuetext", "50%");
});

test("出力枠の外まで引っぱっても、テキストは枠の中に収まる", async ({ page }) => {
  const preview = page.getByLabel("プレビュー");
  await drag(page, { x: 0.5, y: 0.5 }, { x: 0.5, y: 1.3 });
  await expectPixel(page, preview, { x: 0.5, y: 0.9 }, RED);
  const value = Number(await page.getByLabel("縦の位置").inputValue());
  expect(value).toBeGreaterThan(0.85);
  expect(value).toBeLessThan(1);
});

test("中央や下の位置に近づけると吸い付き、補助線が出る。Alt を押すと吸い付かない", async ({
  page,
}) => {
  const box = (await page.getByLabel("プレビュー").boundingBox())!;
  const at = (p: { x: number; y: number }) =>
    [box.x + box.width * p.x, box.y + box.height * p.y] as const;
  const guides = page.locator("[data-snap-guide]");

  // 中心から右へ 4px、「下」の位置（85%）の 4px 上まで動かす
  await page.mouse.move(...at({ x: 0.5, y: 0.5 }));
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5 + 4, box.y + box.height * 0.85 - 4, { steps: 8 });
  await expect(page.locator('[data-snap-guide="vertical"]')).toBeVisible();
  await expect(page.locator('[data-snap-guide="horizontal"]')).toBeVisible();
  await page.mouse.up();
  await expect(guides).toHaveCount(0);
  expect(Number(await page.getByLabel("横の位置").inputValue())).toBe(0.5);
  expect(Number(await page.getByLabel("縦の位置").inputValue())).toBe(0.85);

  // Alt を押したままなら、同じ動かし方でも吸い付かない
  await page.mouse.move(...at({ x: 0.5, y: 0.85 }));
  await page.keyboard.down("Alt");
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5 + 4, box.y + box.height * 0.5 - 4, { steps: 8 });
  await expect(guides).toHaveCount(0);
  await page.mouse.up();
  await page.keyboard.up("Alt");
  expect(Number(await page.getByLabel("横の位置").inputValue())).toBeGreaterThan(0.5);
  expect(Number(await page.getByLabel("縦の位置").inputValue())).toBeLessThan(0.5);
});
