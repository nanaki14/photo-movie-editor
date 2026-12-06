import { DEFAULT_FPS, DEFAULT_SLIDE_DURATION } from "./constants.ts";
import type { Photo, Project, Slide } from "./types.ts";

export function createProject(): Project {
  return {
    aspectRatio: "9:16",
    fps: DEFAULT_FPS,
    backgroundColor: "#000000",
    photos: {},
    slides: [],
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
    });
  }

  return { ...project, photos: nextPhotos, slides: [...project.slides, ...newSlides] };
}

/** スライドを削除する。どのスライドからも参照されなくなった写真も取り除く */
export function removeSlide(project: Project, slideId: string): Project {
  const slides = project.slides.filter((slide) => slide.id !== slideId);
  if (slides.length === project.slides.length) return project;
  return { ...project, slides, photos: pickReferencedPhotos(project.photos, slides) };
}

function pickReferencedPhotos(
  photos: Project["photos"],
  slides: readonly Slide[],
): Project["photos"] {
  const referenced = new Set(slides.map((slide) => slide.photoId));
  return Object.fromEntries(Object.entries(photos).filter(([id]) => referenced.has(id)));
}
