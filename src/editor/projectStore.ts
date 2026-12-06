import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import { addPhotos, createProject, removeSlide } from "../project/operations.ts";
import type { Project } from "../project/types.ts";
import { decodePhotoFiles } from "./photoDecoder.ts";

interface ProjectState {
  project: Project;
  /** photoId → デコード済みの画素データ */
  bitmaps: ReadonlyMap<string, ImageBitmap>;
}

interface ProjectActions {
  /** 画像ファイルを読み込んで末尾に追加する。読み込めなかったファイル名を返す */
  importPhotos: (files: readonly File[]) => Promise<{ failed: string[] }>;
  removeSlide: (slideId: string) => void;
}

export type ProjectStore = ProjectState & ProjectActions;

/**
 * 編集中のプロジェクトを保持するストア。
 * 描画ループなど React の外からも読めるよう、vanilla ストアとして作る。
 */
export const projectStore = createStore<ProjectStore>()((set, get) => ({
  project: createProject(),
  bitmaps: new Map(),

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
    set({ project: next, bitmaps: releaseUnusedBitmaps(bitmaps, next) });
  },
}));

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
