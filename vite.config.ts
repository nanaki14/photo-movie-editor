import stylex from "@stylexjs/unplugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // StyleX は React プラグインより前に置く（@stylexjs/unplugin README 推奨の順序）
  plugins: [stylex(), react()],
});
