import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import {
  addPhotos,
  addText,
  createProject,
  moveSlide,
  removeSlide,
  removeText,
  setAllSlideDurations,
  setAspectRatio,
  setBackgroundColor,
  setEffect,
  setEffects,
  setSlideDuration,
  setSlideFit,
  updateText,
} from "../project/operations.ts";
import type { EffectKey } from "../project/effects.ts";
import { createTextOverlay, type TextOverlayFields } from "../project/texts.ts";
import type { AspectRatio, Effects, FitMode, Project } from "../project/types.ts";
import { decodePhotoFiles } from "./photoDecoder.ts";

interface ProjectState {
  project: Project;
  /** photoId → デコード済みの画素データ */
  bitmaps: ReadonlyMap<string, ImageBitmap>;
  /** タイムラインで選択中のスライド */
  selectedSlideId: string | null;
  /** インスペクターで編集中のテキスト */
  selectedTextId: string | null;
}

interface ProjectActions {
  /** 画像ファイルを読み込んで末尾に追加する。読み込めなかったファイル名を返す */
  importPhotos: (files: readonly File[]) => Promise<{ failed: string[] }>;
  removeSlide: (slideId: string) => void;
  selectSlide: (slideId: string | null) => void;
  moveSlide: (slideId: string, toIndex: number) => void;
  setSlideDuration: (slideId: string, duration: number) => void;
  setAllSlideDurations: (duration: number) => void;
  setSlideFit: (slideId: string, fit: FitMode) => void;
  setAspectRatio: (aspectRatio: AspectRatio) => void;
  setBackgroundColor: (color: string) => void;
  setEffect: (key: EffectKey, value: number) => void;
  setEffects: (effects: Readonly<Effects>) => void;
  /** テキストを追加して選択する。追加したテキストの id を返す */
  addText: () => string;
  updateText: (textId: string, patch: Partial<TextOverlayFields>) => void;
  removeText: (textId: string) => void;
  selectText: (textId: string | null) => void;
}

export type ProjectStore = ProjectState & ProjectActions;

/**
 * 編集中のプロジェクトを保持するストア。
 * 描画ループなど React の外からも読めるよう、vanilla ストアとして作る。
 */
export const projectStore = createStore<ProjectStore>()((set, get) => ({
  project: createProject(),
  bitmaps: new Map(),
  selectedSlideId: null,
  selectedTextId: null,

  importPhotos: async (files) => {
    const { decoded, failed } = await decodePhotoFiles(files);
    if (decoded.length > 0) {
      set((state) => ({
        project: addPhotos(
          state.project,
          decoded.map((d) => d.photo),
        ),
        bitmaps: new Map([
          ...state.bitmaps,
          ...decoded.map((d) => [d.photo.id, d.bitmap] as const),
        ]),
      }));
    }
    return { failed };
  },

  removeSlide: (slideId) => {
    const { project, bitmaps } = get();
    const next = removeSlide(project, slideId);
    if (next === project) return;
    set((state) => ({
      project: next,
      bitmaps: releaseUnusedBitmaps(bitmaps, next),
      selectedSlideId: state.selectedSlideId === slideId ? null : state.selectedSlideId,
      // スライドと一緒に消えたテキストの選択も解除する
      selectedTextId: keepTextSelection(next, state.selectedTextId),
    }));
  },

  selectSlide: (slideId) => set({ selectedSlideId: slideId }),
  moveSlide: (slideId, toIndex) => updateProject(set, (p) => moveSlide(p, slideId, toIndex)),
  setSlideDuration: (slideId, duration) =>
    updateProject(set, (p) => setSlideDuration(p, slideId, duration)),
  setAllSlideDurations: (duration) => updateProject(set, (p) => setAllSlideDurations(p, duration)),
  setSlideFit: (slideId, fit) => updateProject(set, (p) => setSlideFit(p, slideId, fit)),
  setAspectRatio: (aspectRatio) => updateProject(set, (p) => setAspectRatio(p, aspectRatio)),
  setBackgroundColor: (color) => updateProject(set, (p) => setBackgroundColor(p, color)),
  setEffect: (key, value) => updateProject(set, (p) => setEffect(p, key, value)),
  setEffects: (effects) => updateProject(set, (p) => setEffects(p, effects)),
  addText: () => {
    const id = crypto.randomUUID();
    set((state) => ({
      project: addText(state.project, createTextOverlay(id)),
      selectedTextId: id,
    }));
    return id;
  },
  updateText: (textId, patch) => updateProject(set, (p) => updateText(p, textId, patch)),
  removeText: (textId) =>
    set((state) => {
      const project = removeText(state.project, textId);
      return { project, selectedTextId: keepTextSelection(project, state.selectedTextId) };
    }),
  selectText: (textId) => set({ selectedTextId: textId }),
}));

function keepTextSelection(project: Project, textId: string | null): string | null {
  return project.texts.some((text) => text.id === textId) ? textId : null;
}

/** プロジェクトを純粋関数で更新する。変化がなければストアを更新しない */
function updateProject(
  set: (partial: (state: ProjectStore) => Partial<ProjectStore>) => void,
  update: (project: Project) => Project,
) {
  set((state) => {
    const next = update(state.project);
    return next === state.project ? state : { project: next };
  });
}

export function useProjectStore<T>(selector: (state: ProjectStore) => T): T {
  return useStore(projectStore, selector);
}

/** プロジェクトから参照されなくなった写真の ImageBitmap を解放する */
function releaseUnusedBitmaps(
  bitmaps: ReadonlyMap<string, ImageBitmap>,
  project: Project,
): ReadonlyMap<string, ImageBitmap> {
  const next = new Map<string, ImageBitmap>();
  for (const [photoId, bitmap] of bitmaps) {
    if (photoId in project.photos) next.set(photoId, bitmap);
    else bitmap.close();
  }
  return next;
}
