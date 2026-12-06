import { readFile } from "node:fs/promises";
import { ALL_FORMATS, BufferSource, Input } from "mediabunny";
import { createImages, expect, isNearColor, test } from "./helpers.ts";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("書き出した動画のフレーム数・サイズ・内容がプレビューと一致する", async ({ page }) => {
  const files = await createImages(page, [
    {
      name: "quadrants.png",
      width: 600,
      height: 600,
      fill: ["#ff0000", "#00ff00", "#0000ff", "#ffff00"],
    },
    { name: "blue.png", width: 480, height: 640, fill: "#0000ff" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "書き出し" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^photo-movie-\d{8}-\d{6}\.(mp4|webm)$/);
  await expect(page.getByText("書き出しが完了しました")).toBeVisible();

  const bytes = await readFile(await download.path());

  // コンテナの情報を Node 側で確認する（デコードは不要）
  using input = new Input({ source: new BufferSource(bytes), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  expect(track).not.toBeNull();
  expect(track!.displayWidth).toBe(1080);
  expect(track!.displayHeight).toBe(1920);
  expect((await track!.computePacketStats()).packetCount).toBe(90);
  expect(await track!.computeDuration()).toBeCloseTo(3, 1);

  // ブラウザの <video> でデコードし、プレビューと同じ配置・向きで描かれているか確認する
  const mimeType = download.suggestedFilename().endsWith(".mp4") ? "video/mp4" : "video/webm";
  const samples = [
    { time: 0.5, x: 0.25, y: 0.25 },
    { time: 0.5, x: 0.75, y: 0.25 },
    { time: 0.5, x: 0.25, y: 0.75 },
    { time: 0.5, x: 0.75, y: 0.75 },
    { time: 2.25, x: 0.5, y: 0.5 },
  ];
  const colors = await page.evaluate(
    async ({ base64, type, points }) => {
      const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const video = document.createElement("video");
      video.muted = true;
      video.src = URL.createObjectURL(new Blob([data], { type }));
      await new Promise((resolve, reject) => {
        video.addEventListener("loadeddata", resolve, { once: true });
        video.addEventListener("error", () => reject(new Error("動画を読み込めません")), {
          once: true,
        });
      });

      const results: [number, number, number][] = [];
      for (const point of points) {
        video.currentTime = point.time;
        await new Promise((resolve) => video.addEventListener("seeked", resolve, { once: true }));
        const canvas = new OffscreenCanvas(video.videoWidth, video.videoHeight);
        const context = canvas.getContext("2d")!;
        context.drawImage(video, 0, 0);
        const [r, g, b] = context.getImageData(
          Math.floor(video.videoWidth * point.x),
          Math.floor(video.videoHeight * point.y),
          1,
          1,
        ).data;
        results.push([r!, g!, b!]);
      }
      return results;
    },
    { base64: bytes.toString("base64"), type: mimeType, points: samples },
  );

  const expected: [number, number, number][] = [
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
    [255, 255, 0],
    [0, 0, 255],
  ];
  // 非可逆圧縮と色空間の変換で多少ずれるため、許容誤差を広めにとる
  colors.forEach((color, i) => {
    expect(isNearColor(color, expected[i]!, 40), `sample ${i}: rgb(${color.join(", ")})`).toBe(
      true,
    );
  });
});

test("書き出しを途中でキャンセルできる", async ({ page }) => {
  // キャンセルが間に合うよう、長めの動画にする
  const files = await createImages(
    page,
    Array.from({ length: 12 }, (_, i) => ({
      name: `photo-${i}.png`,
      width: 400,
      height: 400,
      fill: i % 2 === 0 ? "#ff0000" : "#0000ff",
    })),
  );
  await page.getByLabel("写真ファイル").setInputFiles(files);

  let downloaded = false;
  page.on("download", () => {
    downloaded = true;
  });
  await page.getByRole("button", { name: "書き出し" }).click();
  const dialog = page.getByRole("dialog", { name: "動画の書き出し" });
  await expect(dialog.getByLabel("書き出しの進捗")).toBeVisible();
  await dialog.getByRole("button", { name: "キャンセル" }).click();

  await expect(dialog).toBeHidden();
  await page.waitForTimeout(500);
  expect(downloaded).toBe(false);
  // キャンセル後も書き出し直せる
  await expect(page.getByRole("button", { name: "書き出し" })).toBeEnabled();
});
