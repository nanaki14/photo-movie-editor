import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import { removeSlide } from "../../project/operations.ts";
import type { Project } from "../../project/types.ts";
import { decodePhotos, type PhotoSource } from "../photoDecoder.ts";
import { projectStore, type ProjectStore } from "../projectStore.ts";
import { ProjectDatabase } from "./ProjectDatabase.ts";
import { parseSavedProject, toSavedProject } from "./savedProject.ts";

/** 変更が落ち着いてから保存するまでの待ち時間（ミリ秒） */
const SAVE_DELAY_MS = 500;

export type PersistenceStatus =
  | "starting"
  | "restoring"
  | "idle"
  | "saving"
  | "saved"
  | "unavailable"
  | "error";

const persistenceStore = createStore<{ status: PersistenceStatus }>()(() => ({
  status: "starting",
}));

export function usePersistenceStatus(): PersistenceStatus {
  return useStore(persistenceStore, (state) => state.status);
}

const setStatus = (status: PersistenceStatus) => persistenceStore.setState({ status });

let started = false;

/**
 * 前回のプロジェクトを復元し、以降の変更を自動で保存する。何度呼んでも 1 回だけ動く。
 * 保存できない環境（IndexedDB が使えないなど）では、保存せずに編集だけできる。
 */
export function startPersistence(): void {
  if (started) return;
  started = true;
  void run();
}

async function run() {
  let db: ProjectDatabase;
  try {
    db = await ProjectDatabase.open();
  } catch {
    setStatus("unavailable");
    return;
  }

  setStatus("restoring");
  try {
    await restore(db);
  } catch {
    // 保存データが壊れていても、編集は空のプロジェクトから始められるようにする
  }
  setStatus("idle");
  startAutosave(db);
}

async function restore(db: ProjectDatabase) {
  const stored = await db.load();
  const project = stored ? parseSavedProject(stored.project) : null;
  if (!stored || !project || isEmpty(project)) return;

  const sources: PhotoSource[] = [];
  for (const photo of Object.values(project.photos)) {
    const blob = stored.photos.get(photo.id);
    if (blob) sources.push({ id: photo.id, name: photo.name, blob });
  }
  const { decoded } = await decodePhotos(sources);

  // 復元を待つあいだに編集を始めていたら、そちらを優先する
  if (!isPristine(projectStore.getState())) {
    for (const { bitmap } of decoded) bitmap.close();
    return;
  }

  // 読めなかった写真のスライドは外す
  const decodedIds = new Set(decoded.map((d) => d.photo.id));
  let restored = project;
  for (const slide of project.slides) {
    if (!decodedIds.has(slide.photoId)) restored = removeSlide(restored, slide.id);
  }
  projectStore
    .getState()
    .loadProject(
      restored,
      new Map(decoded.map((d) => [d.photo.id, d.bitmap])),
      new Map(decoded.map((d) => [d.photo.id, d.source])),
    );
}

function startAutosave(db: ProjectDatabase) {
  let lastSaved = projectStore.getState().project;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving = false;
  let pending = false;

  const flush = async () => {
    clearTimeout(timer);
    timer = undefined;
    if (saving) {
      pending = true;
      return;
    }
    const { project, sources } = projectStore.getState();
    if (project === lastSaved) return;

    saving = true;
    setStatus("saving");
    try {
      await db.save(toSavedProject(project), sources);
      lastSaved = project;
      setStatus("saved");
    } catch {
      // 容量不足などで保存できなくても、編集は続けられるようにする
      setStatus("error");
    } finally {
      saving = false;
      if (pending) {
        pending = false;
        void flush();
      }
    }
  };

  const schedule = () => {
    // 保存を待っているあいだも「保存中」にして、前の「保存しました」が残らないようにする
    setStatus("saving");
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), SAVE_DELAY_MS);
  };

  projectStore.subscribe((state) => {
    if (state.project !== lastSaved) schedule();
  });
  // タブを閉じる・切り替えるときは待たずに保存を始める
  window.addEventListener("pagehide", () => void flush());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flush();
  });
}

function isEmpty(project: Project): boolean {
  return project.slides.length === 0 && project.texts.length === 0;
}

/** まだ何も編集していない状態か */
function isPristine(state: ProjectStore): boolean {
  return (
    state.history.past.length === 0 && state.history.future.length === 0 && isEmpty(state.project)
  );
}
