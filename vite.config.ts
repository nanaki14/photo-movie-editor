import stylex from "@stylexjs/unplugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // StyleX は React プラグインより前に置く（@stylexjs/unplugin README 推奨の順序）
  plugins: [stylex(), react()],
  test: {
    // 単体テストは React・DOM に依存しない純粋なロジック（src/project、src/renderer の計算部分）を対象にする
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
