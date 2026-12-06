import { defineConfig } from "@playwright/test";

const PORT = 4173;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    // ブラウザのダウンロードを避けるため、インストール済みの Google Chrome を使う
    channel: "chrome",
    viewport: { width: 1280, height: 800 },
  },
  // 本番ビルドで確認する（StyleX の CSS 出力が dev と異なるため）
  webServer: {
    command: `pnpm build && pnpm preview --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: false,
  },
});
