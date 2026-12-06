import { readFile } from "node:fs/promises";
import { createImages, decodeVideoPixels, expect, isGray, readPixel, test } from "./helpers.ts";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

/** 点ごとに違う色が混ざり、どれも灰色（色の付かない粒）なら true */
function isNoisy(snapshot: string): boolean {
  const colors = JSON.parse(snapshot) as [number, number, number][];
  return new Set(colors.map((c) => c.join(","))).size > 1 && colors.every((c) => isGray(c, 2));
}

async function loadSolid(page: import("@playwright/test").Page, fill: string) {
  const files = await createImages(page, [{ name: "photo.png", width: 600, height: 600, fill }]);
  await page.getByLabel("写真ファイル").setInputFiles(files);
  await expect(page.getByRole("list", { name: "タイムライン" }).getByRole("listitem")).toHaveCount(
    1,
  );
}

test("モノクロのプリセットで色が抜ける", async ({ page }) => {
  await loadSolid(page, "#ff0000");
  const preview = page.getByLabel("プレビュー");
  const presets = page.getByRole("group", { name: "プリセット" });

  await expect(presets.getByRole("button", { name: "なし" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await presets.getByRole("button", { name: "モノクロ" }).click();
  await expect(presets.getByRole("button", { name: "モノクロ" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect
    .poll(async () => isGray(await readPixel(page, preview, { x: 0.5, y: 0.5 })))
    .toBe(true);

  // リセットで元の色に戻る
  await page.getByRole("button", { name: "リセット" }).click();
  await expect
    .poll(async () => (await readPixel(page, preview, { x: 0.5, y: 0.5 }))[0])
    .toBeGreaterThan(245);
});

test("明るさを下げると暗くなり、周辺減光で四隅が暗くなる", async ({ page }) => {
  await loadSolid(page, "#ffffff");
  const preview = page.getByLabel("プレビュー");

  await page.getByLabel("明るさ").fill("-1");
  // 露出 -1 段（リニアで半分）は sRGB でおよそ 188
  await expect
    .poll(async () => (await readPixel(page, preview, { x: 0.5, y: 0.5 }))[0])
    .toBeLessThan(200);

  await page.getByLabel("明るさ").fill("0");
  await page.getByLabel("周辺減光").fill("1");
  await expect
    .poll(async () => (await readPixel(page, preview, { x: 0.02, y: 0.02 }))[0])
    .toBeLessThan(60);
  expect((await readPixel(page, preview, { x: 0.5, y: 0.5 }))[0]).toBeGreaterThan(245);
});

test("粒子はフレームごとに変わり、同じフレームなら同じになる", async ({ page }) => {
  await loadSolid(page, "#808080");
  const preview = page.getByLabel("プレビュー");
  const seekBar = page.getByLabel("再生位置");
  await page.getByLabel("粒子の強さ").fill("1");
  await page.getByLabel("粒子の大きさ").fill("4");

  // 横に並べた点の色をまとめて読む。粒が大きいので、点ごとに違う値になりやすい
  const points = [0.3, 0.4, 0.5, 0.6, 0.7].map((x) => ({ x, y: 0.5 }));
  const read = async () =>
    JSON.stringify(await Promise.all(points.map((point) => readPixel(page, preview, point))));

  await seekBar.fill("10");
  // 灰色の写真に、色の付かない粒が乗る
  await expect.poll(async () => isNoisy(await read())).toBe(true);
  const frame10 = await read();

  await seekBar.fill("11");
  await expect.poll(read).not.toBe(frame10);

  await seekBar.fill("10");
  await expect.poll(read).toBe(frame10);
});

test("書き出した動画にもエフェクトがかかる", async ({ page }) => {
  await loadSolid(page, "#ff0000");
  await page
    .getByRole("group", { name: "プリセット" })
    .getByRole("button", { name: "モノクロ" })
    .click();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "書き出し" }).click();
  const download = await downloadPromise;
  const bytes = await readFile(await download.path());
  const mimeType = download.suggestedFilename().endsWith(".mp4") ? "video/mp4" : "video/webm";

  const [center, corner] = await decodeVideoPixels(page, bytes, mimeType, [
    {
      time: 0.5,
      points: [
        { x: 0.5, y: 0.5 },
        { x: 0.03, y: 0.03 },
      ],
    },
  ]);
  expect(isGray(center!, 16), `center: rgb(${center!.join(", ")})`).toBe(true);
  // 周辺減光で四隅は中央より暗い
  expect(corner![0]).toBeLessThan(center![0]);
});
