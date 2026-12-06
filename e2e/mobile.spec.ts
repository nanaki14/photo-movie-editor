import { createImages, expect, test } from "./helpers.ts";

// iPhone 程度の画面。Chrome でタッチ端末として振る舞わせる
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  const files = await createImages(page, [
    { name: "a.png", width: 600, height: 800, fill: "#808080" },
    { name: "b.png", width: 800, height: 600, fill: "#3366cc" },
  ]);
  await page.getByLabel("写真ファイル").setInputFiles(files);
  await expect(page.getByRole("list", { name: "タイムライン" }).getByRole("listitem")).toHaveCount(
    2,
  );
});

test("スマホでは横にはみ出さず、ヘッダーのボタンとプレビューが画面に収まる", async ({ page }) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);

  for (const name of ["新規作成", "元に戻す", "やり直す", "書き出し"]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeInViewport({ ratio: 1 });
  }
  await expect(page.getByLabel("プレビュー")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: "再生" })).toBeInViewport({ ratio: 1 });
});

test("下部のタブで、写真・テキスト・エフェクト・動画の設定を切り替える", async ({ page }) => {
  const tabs = page.getByRole("navigation", { name: "表示する設定" });
  const timeline = page.getByRole("list", { name: "タイムライン" });

  await expect(tabs.getByRole("button", { name: "写真" })).toHaveAttribute("aria-pressed", "true");
  await expect(timeline).toBeVisible();
  await expect(page.getByRole("button", { name: "テキストを追加" })).toBeHidden();

  await tabs.getByRole("button", { name: "テキスト" }).click();
  await expect(page.getByRole("button", { name: "テキストを追加" })).toBeVisible();
  await expect(timeline).toBeHidden();

  await tabs.getByRole("button", { name: "エフェクト" }).click();
  await expect(page.getByLabel("明るさ")).toBeVisible();
  await expect(page.getByRole("button", { name: "テキストを追加" })).toBeHidden();

  await tabs.getByRole("button", { name: "動画" }).click();
  await expect(page.getByRole("group", { name: "縦横比" })).toBeVisible();
  await expect(page.getByLabel("明るさ")).toBeHidden();
});

test("スマホでは入力欄の文字を 16px にする（iOS でフォーカス時に拡大されないように）", async ({
  page,
}) => {
  await page
    .getByRole("navigation", { name: "表示する設定" })
    .getByRole("button", { name: "テキスト" })
    .click();
  await page.getByRole("button", { name: "テキストを追加" }).click();
  for (const field of [page.getByLabel("内容"), page.getByLabel("表示する写真")]) {
    await expect(field).toHaveCSS("font-size", "16px");
  }
});

test("広い画面に戻すと、タブを隠してすべての設定を並べる", async ({ page }) => {
  // 写真以外のタブを選んだまま広げても、写真の一覧の並びが崩れない
  await page
    .getByRole("navigation", { name: "表示する設定" })
    .getByRole("button", { name: "テキスト" })
    .click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole("region", { name: "写真", exact: true })).toHaveCSS(
    "display",
    "grid",
  );
  await expect(page.getByRole("navigation", { name: "表示する設定" })).toBeHidden();
  await expect(page.getByRole("list", { name: "タイムライン" })).toBeVisible();
  await expect(page.getByRole("button", { name: "テキストを追加" })).toBeVisible();
  await expect(page.getByLabel("明るさ")).toBeVisible();
});

test("指でテキストを動かせ、マウスより広い範囲で吸い付く", async ({ page }) => {
  await page
    .getByRole("navigation", { name: "表示する設定" })
    .getByRole("button", { name: "テキスト" })
    .click();
  await page.getByRole("button", { name: "テキストを追加" }).click();
  const box = (await page.getByLabel("プレビュー").boundingBox())!;

  // 実際のタッチ操作として送る（pointerType が "touch" のポインターイベントになる）
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
  const startX = box.x + box.width * 0.5;
  const startY = box.y + box.height * 0.85;
  // 中央から右へ 10px・上へ 10px ずれた位置まで動かす（マウスの 8px より遠く、指の 14px より近い）
  const endX = startX + 10;
  const endY = box.y + box.height * 0.5 - 10;
  await touch("touchStart", startX, startY);
  for (let i = 1; i <= 8; i++) {
    await touch(
      "touchMove",
      startX + ((endX - startX) * i) / 8,
      startY + ((endY - startY) * i) / 8,
    );
  }
  await touch("touchEnd", endX, endY);

  await expect.poll(async () => Number(await page.getByLabel("縦の位置").inputValue())).toBe(0.5);
  expect(Number(await page.getByLabel("横の位置").inputValue())).toBe(0.5);
});
