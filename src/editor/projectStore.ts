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
  setAllSlideMotions,
  setAspectRatio,
  setBackgroundColor,
  setEffect,
  setEffects,
  setSlideDuration,
  setSlideFit,
  setSlideMotion,
  updateText,
} from "../project/operations.ts";
import type { EffectKey } from "../project/effects.ts";
import { createTextOverlay, type TextOverlayFields } from "../project/texts.ts";
import type { AspectRatio, Effects, FitMode, Project, SlideMotion } from "../project/types.ts";
import {
  commit,
  createHistory,
  getAllStates,
  redo,
  undo,
  type History,
} from "./history/history.ts";
import { decodePhotoFiles } from "./photoDecoder.ts";

interface ProjectState {
  /** 編集中のプロジェクト（`history.present` と同じ） */
  project: Project;
  /** 元に戻す・やり直すための履歴 */
  history: History<Project>;
  /** photoId → デコード済みの画素データ */
  bitmaps: ReadonlyMap<string, ImageBitmap>;
  /** photoId → 元の画像データ。プロジェクトの保存に使う */
  sources: ReadonlyMap<string, Blob>;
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
  setSlideMotion: (slideId: string, motion: SlideMotion) => void;
  setAllSlideMotions: (motion: SlideMotion) => void;
  setAspectRatio: (aspectRatio: AspectRatio) => void;
  setBackgroundColor: (color: string) => void;
  setEffect: (key: EffectKey, value: number) => void;
  setEffects: (effects: Readonly<Effects>) => void;
  /** テキストを追加して選択する。追加したテキストの id を返す */
  addText: () => string;
  updateText: (textId: string, patch: Partial<TextOverlayFields>) => void;
  removeText: (textId: string) => void;
  /**
   * テキストを動かす（プレビューでのドラッグ）。
   * 同じ `gestureId` の移動は、途中で手を止めても 1 回の操作として元に戻せる。
   */
  moveText: (textId: string, x: number, y: number, gestureId: string) => void;
  selectText: (textId: string | null) => void;
  undo: () => void;
  redo: () => void;
  /** プロジェクトを丸ごと置き換え、履歴を消す。使わなくなった画素データは解放する */
  loadProject: (
    project: Project,
    bitmaps: ReadonlyMap<string, ImageBitmap>,
    sources?: ReadonlyMap<string, Blob>,
  ) => void;
  /** 空のプロジェクトから作り直す。元に戻せる */
  resetProject: () => void;
}

export type ProjectStore = ProjectState & ProjectActions;

/**
 * 編集中のプロジェクトを保持するストア。
 * 描画ループなど React の外からも読めるよう、vanilla ストアとして作る。
 */
export const projectStore = createStore<ProjectStore>()((set, get) => {
  /**
   * プロジェクトの変更を履歴に記録する。
   * `key` が同じ変更（スライダーの連続した操作など）は、元に戻すときに 1 回の操作として扱う。
   */
  const update = (change: (project: Project) => Project, key?: string, mergeWindowMs?: number) => {
    const state = get();
    const next = change(state.project);
    if (next === state.project) return;
    set(applyHistory(state, commit(state.history, next, { key, now: Date.now(), mergeWindowMs })));
  };

  const initial = createProject();
  return {
    project: initial,
    history: createHistory(initial),
    bitmaps: new Map(),
    sources: new Map(),
    selectedSlideId: null,
    selectedTextId: null,

    importPhotos: async (files) => {
      const { decoded, failed } = await decodePhotoFiles(files);
      if (decoded.length > 0) {
        // 先に画素データを登録してから、写真をプロジェクトに追加する
        set((state) => ({
          bitmaps: new Map([
            ...state.bitmaps,
            ...decoded.map((d) => [d.photo.id, d.bitmap] as const),
          ]),
          sources: new Map([
            ...state.sources,
            ...decoded.map((d) => [d.photo.id, d.source] as const),
          ]),
        }));
        update((p) =>
          addPhotos(
            p,
            decoded.map((d) => d.photo),
          ),
        );
      }
      return { failed };
    },

    removeSlide: (slideId) => update((p) => removeSlide(p, slideId)),
    selectSlide: (slideId) => set({ selectedSlideId: slideId }),
    moveSlide: (slideId, toIndex) => update((p) => moveSlide(p, slideId, toIndex)),
    setSlideDuration: (slideId, duration) =>
      update((p) => setSlideDuration(p, slideId, duration), `slide-duration:${slideId}`),
    setAllSlideDurations: (duration) =>
      update((p) => setAllSlideDurations(p, duration), "all-slide-durations"),
    setSlideFit: (slideId, fit) => update((p) => setSlideFit(p, slideId, fit)),
    setSlideMotion: (slideId, motion) => update((p) => setSlideMotion(p, slideId, motion)),
    setAllSlideMotions: (motion) => update((p) => setAllSlideMotions(p, motion)),
    setAspectRatio: (aspectRatio) => update((p) => setAspectRatio(p, aspectRatio)),
    setBackgroundColor: (color) => update((p) => setBackgroundColor(p, color), "background-color"),
    setEffect: (key, value) => update((p) => setEffect(p, key, value), `effect:${key}`),
    setEffects: (effects) => update((p) => setEffects(p, effects)),
    addText: () => {
      const id = crypto.randomUUID();
      update((p) => addText(p, createTextOverlay(id)));
      set({ selectedTextId: id });
      return id;
    },
    updateText: (textId, patch) =>
      update((p) => updateText(p, textId, patch), textKey(textId, patch)),
    removeText: (textId) => update((p) => removeText(p, textId)),
    moveText: (textId, x, y, gestureId) =>
      update((p) => updateText(p, textId, { x, y }), `move-text:${gestureId}`, Infinity),
    selectText: (textId) => set({ selectedTextId: textId }),

    undo: () => {
      const state = get();
      const history = undo(state.history);
      if (history !== state.history) set(applyHistory(state, history));
    },
    redo: () => {
      const state = get();
      const history = redo(state.history);
      if (history !== state.history) set(applyHistory(state, history));
    },
    resetProject: () => update(() => createProject()),
    loadProject: (project, bitmaps, sources = new Map()) => {
      const kept = new Map([...bitmaps].filter(([photoId]) => photoId in project.photos));
      const keptBitmaps = new Set(kept.values());
      // 今の画素データと渡された画素データのうち、新しいプロジェクトで使わないものを 1 回ずつ解放する
      for (const bitmap of new Set([...get().bitmaps.values(), ...bitmaps.values()])) {
        if (!keptBitmaps.has(bitmap)) bitmap.close();
      }
      set({
        project,
        history: createHistory(project),
        bitmaps: kept,
        sources: new Map([...sources].filter(([photoId]) => photoId in project.photos)),
        selectedSlideId: null,
        selectedTextId: null,
      });
    },
  };
});

/** 細かく続けて変える項目（文字入力・スライダー・色）。書体などの切り替えはまとめない */
const CONTINUOUS_TEXT_FIELDS: ReadonlySet<string> = new Set([
  "text",
  "x",
  "y",
  "fontSize",
  "color",
]);

function textKey(textId: string, patch: Partial<TextOverlayFields>): string | undefined {
  const fields = Object.keys(patch);
  if (!fields.every((field) => CONTINUOUS_TEXT_FIELDS.has(field))) return undefined;
  return `text:${textId}:${fields.toSorted().join(",")}`;
}

/**
 * 履歴を反映する。履歴のどこからも参照されなくなった写真の画素データを解放し、
 * 消えたスライド・テキストの選択を解除する。
 */
function applyHistory(state: ProjectState, history: History<Project>): Partial<ProjectState> {
  const project = history.present;
  return {
    history,
    project,
    ...releaseUnusedPhotos(state, getAllStates(history)),
    selectedSlideId: project.slides.some((slide) => slide.id === state.selectedSlideId)
      ? state.selectedSlideId
      : null,
    selectedTextId: project.texts.some((text) => text.id === state.selectedTextId)
      ? state.selectedTextId
      : null,
  };
}

export function useProjectStore<T>(selector: (state: ProjectStore) => T): T {
  return useStore(projectStore, selector);
}

/**
 * 履歴のどこからも参照されなくなった写真の ImageBitmap を解放し、元の画像データも手放す。
 * 元に戻せる状態が参照している写真は、削除したあとも残す（元に戻したときに表示できるように）。
 * 解放するものがなければ同じ Map を返す。
 */
function releaseUnusedPhotos(
  state: Pick<ProjectState, "bitmaps" | "sources">,
  projects: readonly Project[],
): Pick<ProjectState, "bitmaps" | "sources"> {
  const referenced = new Set(projects.flatMap((project) => Object.keys(project.photos)));
  const isReferenced = ([photoId]: [string, unknown]) => referenced.has(photoId);

  let { bitmaps, sources } = state;
  if (![...bitmaps].every(isReferenced)) {
    for (const [photoId, bitmap] of bitmaps) {
      if (!referenced.has(photoId)) bitmap.close();
    }
    bitmaps = new Map([...bitmaps].filter(isReferenced));
  }
  if (![...sources].every(isReferenced)) sources = new Map([...sources].filter(isReferenced));
  return { bitmaps, sources };
}
