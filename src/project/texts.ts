import { getSlideAt } from "./timeline.ts";
import type { Project, TextOverlay } from "./types.ts";

export const TEXT_FONT_SIZE_RANGE = { min: 24, max: 240, step: 1 } as const;

/** 位置のプリセット（縦位置） */
export const TEXT_POSITION_PRESETS = [
  { id: "top", label: "上", y: 0.15 },
  { id: "middle", label: "中央", y: 0.5 },
  { id: "bottom", label: "下", y: 0.85 },
] as const;

export type TextOverlayFields = Omit<TextOverlay, "id">;

/** 追加したばかりのテキスト。下寄せ・白文字・影付きで、たいていの写真で読める */
export function createTextOverlay(id: string, slideId: string | null = null): TextOverlay {
  return {
    id,
    text: "テキスト",
    slideId,
    x: 0.5,
    y: 0.85,
    fontSize: 72,
    color: "#ffffff",
    font: "gothic",
    bold: true,
    decoration: "shadow",
  };
}

/** 時刻 `time` に表示するテキスト（描く順） */
export function getVisibleTexts(project: Project, time: number): readonly TextOverlay[] {
  if (project.texts.length === 0) return project.texts;
  const slideId = getSlideAt(project.slides, time)?.slide.id ?? null;
  return project.texts.filter((text) => text.slideId === null || text.slideId === slideId);
}

/**
 * 変更内容を正規化する。範囲外の数値は丸め、解釈できない値や存在しないスライドは無視する。
 */
export function sanitizeTextPatch(
  project: Project,
  patch: Partial<TextOverlayFields>,
): Partial<TextOverlayFields> {
  const result: Partial<TextOverlayFields> = {};
  if (patch.text !== undefined) result.text = patch.text.replaceAll(/\r\n?/g, "\n");
  if (patch.slideId !== undefined) {
    if (patch.slideId === null || project.slides.some((slide) => slide.id === patch.slideId)) {
      result.slideId = patch.slideId;
    }
  }
  if (patch.x !== undefined && Number.isFinite(patch.x)) result.x = clamp(patch.x, 0, 1);
  if (patch.y !== undefined && Number.isFinite(patch.y)) result.y = clamp(patch.y, 0, 1);
  if (patch.fontSize !== undefined && Number.isFinite(patch.fontSize)) {
    result.fontSize = Math.round(
      clamp(patch.fontSize, TEXT_FONT_SIZE_RANGE.min, TEXT_FONT_SIZE_RANGE.max),
    );
  }
  if (patch.color !== undefined) {
    const color = patch.color.toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(color)) result.color = color;
  }
  if (patch.font === "gothic" || patch.font === "mincho") result.font = patch.font;
  if (patch.bold !== undefined) result.bold = patch.bold;
  if (
    patch.decoration === "none" ||
    patch.decoration === "shadow" ||
    patch.decoration === "outline"
  ) {
    result.decoration = patch.decoration;
  }
  return result;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
