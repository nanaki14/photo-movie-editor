import { SLIDE_DURATION_OPTIONS } from "../project/constants.ts";

/** 表示秒数の表記（例: 1秒、1.5秒） */
export function formatSlideDuration(duration: number): string {
  return `${duration}秒`;
}

/** 秒数を選ぶ SegmentedControl の選択肢。値は文字列で持ち、選んだら Number() で戻す */
export const SLIDE_DURATION_CHOICES: readonly { value: string; label: string }[] =
  SLIDE_DURATION_OPTIONS.map((duration) => ({
    value: String(duration),
    label: formatSlideDuration(duration),
  }));
