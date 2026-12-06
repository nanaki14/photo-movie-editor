import { DEFAULT_FPS, DEFAULT_SLIDE_DURATION } from "./constants.ts";
import {
  clampEffect,
  EFFECT_RANGES,
  isSameEffects,
  NEUTRAL_EFFECTS,
  type EffectKey,
} from "./effects.ts";
import { createTextOverlay, sanitizeTextPatch, type TextOverlayFields } from "./texts.ts";
import { snapSlideDuration } from "./timeline.ts";
import type {
  AspectRatio,
  Effects,
  FitMode,
  Photo,
  Project,
  Slide,
  SlideMotion,
  TextOverlay,
} from "./types.ts";

export function createProject(): Project {
  return {
    aspectRatio: "9:16",
    fps: DEFAULT_FPS,
    backgroundColor: "#000000",
    photos: {},
    slides: [],
    effects: { ...NEUTRAL_EFFECTS },
    texts: [],
  };
}

/** 写真を登録し、末尾にスライドとして追加する */
export function addPhotos(
  project: Project,
  photos: readonly Photo[],
  createId: () => string = () => crypto.randomUUID(),
): Project {
  if (photos.length === 0) return project;

  const nextPhotos = { ...project.photos };
  const newSlides: Slide[] = [];
  for (const photo of photos) {
    nextPhotos[photo.id] = photo;
    newSlides.push({
      id: createId(),
      photoId: photo.id,
      duration: DEFAULT_SLIDE_DURATION,
      fit: "cover",
      motion: "none",
    });
  }

  return { ...project, photos: nextPhotos, slides: [...project.slides, ...newSlides] };
}

/**
 * スライドを削除する。どのスライドからも参照されなくなった写真と、
 * そのスライドだけに表示していたテキストも取り除く。
 */
export function removeSlide(project: Project, slideId: string): Project {
  const slides = project.slides.filter((slide) => slide.id !== slideId);
  if (slides.length === project.slides.length) return project;
  const texts = project.texts.filter((text) => text.slideId !== slideId);
  return {
    ...project,
    slides,
    photos: pickReferencedPhotos(project.photos, slides),
    texts: texts.length === project.texts.length ? project.texts : texts,
  };
}

/** スライドを `toIndex` の位置へ移動する。範囲外の位置は先頭・末尾に丸める */
export function moveSlide(project: Project, slideId: string, toIndex: number): Project {
  const fromIndex = project.slides.findIndex((slide) => slide.id === slideId);
  if (fromIndex < 0 || !Number.isFinite(toIndex)) return project;

  const target = Math.min(Math.max(0, Math.trunc(toIndex)), project.slides.length - 1);
  if (target === fromIndex) return project;

  const slides = [...project.slides];
  const [moved] = slides.splice(fromIndex, 1);
  slides.splice(target, 0, moved!);
  return { ...project, slides };
}

/** スライドの表示秒数を変える。選べる値のうち最も近いものに丸める */
export function setSlideDuration(project: Project, slideId: string, duration: number): Project {
  if (!Number.isFinite(duration)) return project;
  return updateSlide(project, slideId, { duration: snapSlideDuration(duration) });
}

/** すべてのスライドの表示秒数をそろえる */
export function setAllSlideDurations(project: Project, duration: number): Project {
  if (!Number.isFinite(duration)) return project;
  const clamped = snapSlideDuration(duration);
  if (project.slides.every((slide) => slide.duration === clamped)) return project;
  return {
    ...project,
    slides: project.slides.map((slide) => ({ ...slide, duration: clamped })),
  };
}

export function setSlideFit(project: Project, slideId: string, fit: FitMode): Project {
  return updateSlide(project, slideId, { fit });
}

export function setSlideMotion(project: Project, slideId: string, motion: SlideMotion): Project {
  return updateSlide(project, slideId, { motion });
}

/** すべてのスライドの動きをそろえる */
export function setAllSlideMotions(project: Project, motion: SlideMotion): Project {
  if (project.slides.every((slide) => slide.motion === motion)) return project;
  return { ...project, slides: project.slides.map((slide) => ({ ...slide, motion })) };
}

export function setAspectRatio(project: Project, aspectRatio: AspectRatio): Project {
  return project.aspectRatio === aspectRatio ? project : { ...project, aspectRatio };
}

/** 余白の色を変える。#rrggbb 以外は無視する */
export function setBackgroundColor(project: Project, color: string): Project {
  const normalized = color.toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(normalized) || normalized === project.backgroundColor) return project;
  return { ...project, backgroundColor: normalized };
}

/** エフェクトの 1 項目を変える。範囲内に丸める */
export function setEffect(project: Project, key: EffectKey, value: number): Project {
  const clamped = clampEffect(key, value);
  if (project.effects[key] === clamped) return project;
  return { ...project, effects: { ...project.effects, [key]: clamped } };
}

/** エフェクトをまとめて置き換える（プリセットの適用など） */
export function setEffects(project: Project, effects: Readonly<Effects>): Project {
  const next = Object.fromEntries(
    (Object.keys(EFFECT_RANGES) as EffectKey[]).map((key) => [key, clampEffect(key, effects[key])]),
  ) as unknown as Effects;
  return isSameEffects(project.effects, next) ? project : { ...project, effects: next };
}

/**
 * テキストを末尾（いちばん手前）に追加する。同じ id があれば何もしない。
 * 解釈できない値は初期値に、存在しないスライドの指定は動画全体への表示に置き換える。
 */
export function addText(project: Project, text: TextOverlay): Project {
  if (project.texts.some((t) => t.id === text.id)) return project;
  const { id, ...fields } = text;
  const sanitized = sanitizeTextPatch(project, fields);
  const next: TextOverlay = {
    ...createTextOverlay(id),
    ...sanitized,
    slideId: sanitized.slideId ?? null,
  };
  return { ...project, texts: [...project.texts, next] };
}

/** テキストを変更する。値は正規化し、変化がなければ同じプロジェクトを返す */
export function updateText(
  project: Project,
  textId: string,
  patch: Partial<TextOverlayFields>,
): Project {
  const sanitized = sanitizeTextPatch(project, patch);
  let changed = false;
  const texts = project.texts.map((text) => {
    if (text.id !== textId) return text;
    const next = { ...text, ...sanitized };
    changed = (Object.keys(sanitized) as (keyof TextOverlayFields)[]).some(
      (key) => text[key] !== next[key],
    );
    return changed ? next : text;
  });
  return changed ? { ...project, texts } : project;
}

export function removeText(project: Project, textId: string): Project {
  const texts = project.texts.filter((text) => text.id !== textId);
  return texts.length === project.texts.length ? project : { ...project, texts };
}

function updateSlide(
  project: Project,
  slideId: string,
  patch: Partial<Omit<Slide, "id">>,
): Project {
  let changed = false;
  const slides = project.slides.map((slide) => {
    if (slide.id !== slideId) return slide;
    const next = { ...slide, ...patch };
    changed = (Object.keys(patch) as (keyof typeof patch)[]).some(
      (key) => slide[key] !== next[key],
    );
    return next;
  });
  return changed ? { ...project, slides } : project;
}

function pickReferencedPhotos(
  photos: Project["photos"],
  slides: readonly Slide[],
): Project["photos"] {
  const referenced = new Set(slides.map((slide) => slide.photoId));
  return Object.fromEntries(Object.entries(photos).filter(([id]) => referenced.has(id)));
}
