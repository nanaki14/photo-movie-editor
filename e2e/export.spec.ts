import { readFile } from "node:fs/promises";
import { ALL_FORMATS, BufferSource, Input } from "mediabunny";
import { createImages, expect, isNearColor, slowDownFrameCapture, test } from "./helpers.ts";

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
    {
      time: 0.5,
      points: [
        { x: 0.25, y: 0.25 },
        { x: 0.75, y: 0.25 },
        { x: 0.25, y: 0.75 },
        { x: 0.75, y: 0.75 },
      ],
    },
    { time: 2.25, points: [{ x: 0.5, y: 0.5 }] },
  ];
  const colors = await page.evaluate(
    async ({ base64, type, frames }) => {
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
      for (const frame of frames) {
        const seeked = new Promise((resolve) =>
          video.addEventListener("seeked", resolve, { once: true }),
        );
        video.currentTime = frame.time;
        await seeked;
        const canvas = new OffscreenCanvas(video.videoWidth, video.videoHeight);
        const context = canvas.getContext("2d")!;
        context.drawImage(video, 0, 0);
        for (const point of frame.points) {
          const [r, g, b] = context.getImageData(
            Math.floor(video.videoWidth * point.x),
            Math.floor(video.videoHeight * point.y),
            1,
            1,
          ).data;
          results.push([r!, g!, b!]);
        }
      }
      return results;
    },
    { base64: bytes.toString("base64"), type: mimeType, frames: samples },
  );

  // 0.5 秒: 4 分割の写真（左上・右上・左下・右下）、2.25 秒: 青一色の写真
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
  await slowDownFrameCapture(page);

  const files = await createImages(page, [
    { name: "red.png", width: 400, height: 400, fill: "#ff0000" },
    { name: "blue.png", width: 400, height: 400, fill: "#0000ff" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);

  let downloaded = false;
  page.on("download", () => {
    downloaded = true;
  });
  await page.getByRole("button", { name: "書き出し" }).click();
  const dialog = page.getByRole("dialog", { name: "動画の書き出し" });
  const progress = dialog.getByLabel("書き出しの進捗");
  await expect.poll(async () => Number(await progress.getAttribute("value"))).toBeGreaterThan(0);
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await expect(dialog).toBeHidden();

  // 中断しなければ書き出しが終わるはずの時間（90 フレーム × 20ms 以上）待っても、ダウンロードされない
  await page.waitForTimeout(2500);
  expect(downloaded).toBe(false);
  await expect(dialog).toBeHidden();

  // キャンセル後も書き出し直せる
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "書き出し" }).click();
  await downloadPromise;
  await expect(dialog.getByText("書き出しが完了しました")).toBeVisible();
});

test("Esc キーでダイアログを閉じても書き出しを中断する", async ({ page }) => {
  await slowDownFrameCapture(page);

  const files = await createImages(page, [
    { name: "red.png", width: 400, height: 400, fill: "#ff0000" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);

  let downloaded = false;
  page.on("download", () => {
    downloaded = true;
  });
  await page.getByRole("button", { name: "書き出し" }).click();
  const dialog = page.getByRole("dialog", { name: "動画の書き出し" });
  await expect(dialog.getByLabel("書き出しの進捗")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await page.waitForTimeout(1500);
  expect(downloaded).toBe(false);
});
