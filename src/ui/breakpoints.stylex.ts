import * as stylex from "@stylexjs/stylex";

/**
 * 画面幅による切り替え。StyleX のスタイルのキーとして使う（例: `{ default: 16, [breakpoints.compact]: 12 }`）。
 * compact はスマホなど幅の狭い画面で、縦に積んだレイアウトにする。
 */
export const breakpoints = stylex.defineConsts({
  compact: "@media (max-width: 767px)",
});
