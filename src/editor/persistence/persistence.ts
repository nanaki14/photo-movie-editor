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

const persistenceStore = createStore<{ status: PersistenceStatus; notice: string | null }>()(
  () => ({ status: "starting", notice: null }),
);

export function usePersistenceStatus(): PersistenceStatus {
  return useStore(persistenceStore, (state) => state.status);
}

/** 復元で気づいたこと（読めなかった写真など）。なければ null */
export function usePersistenceNotice(): string | null {
  return useStore(persistenceStore, (state) => state.notice);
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
  let saved: Project | null = null;
  try {
    saved = await restore(db);
  } catch {
    // 保存データが壊れていても、編集は空のプロジェクトから始められるようにする
  }
  setStatus("idle");
  startAutosave(db, saved);
}

/**
 * 保存したプロジェクトを復元する。
 * 戻り値は、保存先の内容と同じだと分かっているプロジェクト（自動保存の基準）。分からなければ null。
 */
async function restore(db: ProjectDatabase): Promise<Project | null> {
  const stored = await db.load();
  const project = stored ? parseSavedProject(stored.project) : null;
  if (!stored || !project || isEmpty(project)) {
    // 保存したものがない。何も編集していなければ、保存し直す必要はない
    const state = projectStore.getState();
    return isPristine(state) ? state.project : null;
  }

  // 元の画像データが残っていない写真は表示できないので外す
  let restored = project;
  for (const slide of project.slides) {
    if (!stored.photos.has(slide.photoId)) restored = removeSlide(restored, slide.id);
  }
  const sources: PhotoSource[] = Object.values(restored.photos).map((photo) => ({
    id: photo.id,
    name: photo.name,
    blob: stored.photos.get(photo.id)!,
  }));
  const { decoded, failed } = await decodePhotos(sources);

  // 復元を待つあいだに編集を始めていたら、そちらを優先する（保存先とは内容が違う）
  if (!isPristine(projectStore.getState())) {
    for (const { bitmap } of decoded) bitmap.close();
    return null;
  }

  // デコードできなかった写真も、元の画像データとスライドは残す（一時的な失敗で消さないため）。
  // 画面には余白の色で表示されるので、利用者が削除できる
  if (failed.length > 0) {
    persistenceStore.setState({
      notice: `${failed.length}枚の写真を復元できませんでした（${failed.join(", ")}）`,
    });
  }
  projectStore
    .getState()
    .loadProject(
      restored,
      new Map(decoded.map((d) => [d.photo.id, d.bitmap])),
      new Map(sources.map((source) => [source.id, source.blob])),
    );
  return restored === project ? restored : null;
}

/**
 * 変更を自動で保存する。
 * `saved` は保存先と同じ内容のプロジェクト。今のプロジェクトと違えば（null も含む）、すぐに保存する。
 */
function startAutosave(db: ProjectDatabase, saved: Project | null) {
  let lastSaved = saved;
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
    if (project === lastSaved) {
      // 保存を待つあいだに元に戻して、保存したときと同じになった
      setStatus("saved");
      return;
    }

    saving = true;
    setStatus("saving");
    try {
      await db.save(toSavedProject(project), sources);
      lastSaved = project;
      // 保存中にさらに変更があれば、その保存が終わるまで「保存中」のままにする
      if (timer === undefined && !pending) setStatus("saved");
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

  projectStore.subscribe((state, previous) => {
    if (state.project !== previous.project) schedule();
  });
  // タブを閉じる・切り替えるときは待たずに保存を始める
  window.addEventListener("pagehide", () => void flush());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void flush();
  });

  if (projectStore.getState().project !== lastSaved) schedule();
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
