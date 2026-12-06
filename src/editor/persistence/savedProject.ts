import { EFFECT_RANGES, NEUTRAL_EFFECTS, type EffectKey } from "../../project/effects.ts";
import {
  addPhotos,
  addText,
  createProject,
  setAspectRatio,
  setBackgroundColor,
  setEffects,
  setSlideDuration,
  setSlideFit,
  setSlideMotion,
} from "../../project/operations.ts";
import { createTextOverlay } from "../../project/texts.ts";
import type {
  AspectRatio,
  Effects,
  FitMode,
  Photo,
  Project,
  SlideMotion,
  TextOverlay,
} from "../../project/types.ts";

/** 保存形式の版。形式を変えたら上げ、古い版の読み込み方を `parseSavedProject` に足す */
export const SAVED_PROJECT_VERSION = 1;

export interface SavedProject {
  version: typeof SAVED_PROJECT_VERSION;
  project: Project;
}

export function toSavedProject(project: Project): SavedProject {
  return { version: SAVED_PROJECT_VERSION, project };
}

const ASPECT_RATIOS: readonly AspectRatio[] = ["9:16", "4:5", "1:1", "16:9"];
const FIT_MODES: readonly FitMode[] = ["cover", "contain"];
const MOTIONS: readonly SlideMotion[] = ["none", "zoomIn", "zoomOut"];

/**
 * 保存したデータからプロジェクトを組み立てる。
 * 保存データは古い版や壊れたものかもしれないため、プロジェクトの操作を通して値を検証・正規化する。
 * 解釈できない項目は初期値にし、読めない写真のスライドは飛ばす。版が違う・形が違う場合は null。
 */
export function parseSavedProject(value: unknown): Project | null {
  if (!isRecord(value) || value.version !== SAVED_PROJECT_VERSION) return null;
  const saved = value.project;
  if (!isRecord(saved) || !isRecord(saved.photos) || !Array.isArray(saved.slides)) return null;

  let project = createProject();
  if (isOneOf(saved.aspectRatio, ASPECT_RATIOS)) {
    project = setAspectRatio(project, saved.aspectRatio);
  }
  if (typeof saved.backgroundColor === "string") {
    project = setBackgroundColor(project, saved.backgroundColor);
  }

  const usedPhotoIds = new Set<string>();
  for (const slide of saved.slides) {
    if (!isRecord(slide) || typeof slide.id !== "string" || typeof slide.photoId !== "string") {
      continue;
    }
    const photo = parsePhoto(saved.photos[slide.photoId]);
    // 1 枚の写真は 1 つのスライドだけが使う
    if (!photo || photo.id !== slide.photoId || usedPhotoIds.has(photo.id)) continue;
    if (project.slides.some((s) => s.id === slide.id)) continue;
    usedPhotoIds.add(photo.id);

    const slideId = slide.id;
    project = addPhotos(project, [photo], () => slideId);
    if (typeof slide.duration === "number") {
      project = setSlideDuration(project, slideId, slide.duration);
    }
    if (isOneOf(slide.fit, FIT_MODES)) project = setSlideFit(project, slideId, slide.fit);
    if (isOneOf(slide.motion, MOTIONS)) project = setSlideMotion(project, slideId, slide.motion);
  }

  if (isRecord(saved.effects)) project = setEffects(project, parseEffects(saved.effects));

  if (Array.isArray(saved.texts)) {
    for (const text of saved.texts) {
      if (!isRecord(text) || typeof text.id !== "string") continue;
      project = addText(project, parseText(text.id, text));
    }
  }
  return project;
}

function parsePhoto(value: unknown): Photo | null {
  if (!isRecord(value)) return null;
  const { id, name, width, height } = value;
  if (typeof id !== "string" || typeof name !== "string") return null;
  if (!isPositive(width) || !isPositive(height)) return null;
  return { id, name, width, height };
}

function parseEffects(value: Record<string, unknown>): Effects {
  const effects: Effects = { ...NEUTRAL_EFFECTS };
  for (const key of Object.keys(EFFECT_RANGES) as EffectKey[]) {
    const v = value[key];
    if (typeof v === "number" && Number.isFinite(v)) effects[key] = v;
  }
  return effects;
}

/** 型の合わない項目は初期値のままにする。値の範囲は addText が正規化する */
function parseText(id: string, value: Record<string, unknown>): TextOverlay {
  const text = createTextOverlay(id);
  return {
    ...text,
    text: typeof value.text === "string" ? value.text : text.text,
    slideId: typeof value.slideId === "string" ? value.slideId : null,
    x: typeof value.x === "number" ? value.x : text.x,
    y: typeof value.y === "number" ? value.y : text.y,
    fontSize: typeof value.fontSize === "number" ? value.fontSize : text.fontSize,
    color: typeof value.color === "string" ? value.color : text.color,
    font: value.font === "gothic" || value.font === "mincho" ? value.font : text.font,
    bold: typeof value.bold === "boolean" ? value.bold : text.bold,
    decoration:
      value.decoration === "none" || value.decoration === "shadow" || value.decoration === "outline"
        ? value.decoration
        : text.decoration,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}

function isPositive(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}
