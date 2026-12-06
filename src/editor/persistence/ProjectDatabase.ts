import type { SavedProject } from "./savedProject.ts";

const DB_NAME = "photo-movie-editor";
const DB_VERSION = 1;
const PROJECT_STORE = "project";
const PHOTO_STORE = "photos";
/** 保存するプロジェクトは 1 つだけ */
const CURRENT_PROJECT_KEY = "current";

export interface StoredProject {
  /** 保存したプロジェクト（未検証。`parseSavedProject` で読む） */
  project: unknown;
  /** photoId → 元の画像データ */
  photos: ReadonlyMap<string, Blob>;
}

/**
 * 編集中のプロジェクトをブラウザ内（IndexedDB）に保存する。外部には送らない（ADR 0002）。
 * プロジェクトの JSON と、写真の元の画像データを別々のストアに持つ。
 */
export class ProjectDatabase {
  readonly #db: IDBDatabase;

  private constructor(db: IDBDatabase) {
    this.#db = db;
  }

  static async open(): Promise<ProjectDatabase> {
    if (typeof indexedDB === "undefined") throw new Error("IndexedDB を利用できません");
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.addEventListener("upgradeneeded", () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROJECT_STORE)) db.createObjectStore(PROJECT_STORE);
      if (!db.objectStoreNames.contains(PHOTO_STORE)) db.createObjectStore(PHOTO_STORE);
    });
    return new ProjectDatabase(await promisify(request));
  }

  /** 保存したプロジェクトと写真を読む。保存したものがなければ null */
  async load(): Promise<StoredProject | null> {
    const transaction = this.#db.transaction([PROJECT_STORE, PHOTO_STORE], "readonly");
    const projectRequest = transaction.objectStore(PROJECT_STORE).get(CURRENT_PROJECT_KEY);
    const photos = transaction.objectStore(PHOTO_STORE);
    const keysRequest = photos.getAllKeys();
    const valuesRequest = photos.getAll();
    await done(transaction);

    const project: unknown = projectRequest.result;
    if (project === undefined) return null;
    const keys = keysRequest.result;
    const values = valuesRequest.result as unknown[];
    const map = new Map<string, Blob>();
    keys.forEach((key, i) => {
      const value = values[i];
      if (typeof key === "string" && value instanceof Blob) map.set(key, value);
    });
    return { project, photos: map };
  }

  /**
   * プロジェクトを保存する。まだ保存していない写真を書き込み、使わなくなった写真は消す。
   * 1 つのトランザクションで書くため、途中で失敗しても前の状態が残る。
   */
  async save(saved: SavedProject, sources: ReadonlyMap<string, Blob>): Promise<void> {
    const transaction = this.#db.transaction([PROJECT_STORE, PHOTO_STORE], "readwrite");
    transaction.objectStore(PROJECT_STORE).put(saved, CURRENT_PROJECT_KEY);

    const photos = transaction.objectStore(PHOTO_STORE);
    const needed = new Set(Object.keys(saved.project.photos));
    const keysRequest = photos.getAllKeys();
    keysRequest.addEventListener("success", () => {
      const stored = new Set(keysRequest.result);
      for (const photoId of needed) {
        const source = sources.get(photoId);
        if (!stored.has(photoId) && source) photos.put(source, photoId);
      }
      for (const key of stored) {
        if (typeof key !== "string" || !needed.has(key)) photos.delete(key);
      }
    });
    await done(transaction);
  }
}

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () => reject(request.error));
  });
}

function done(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.addEventListener("complete", () => resolve());
    transaction.addEventListener("error", () => reject(transaction.error));
    transaction.addEventListener("abort", () =>
      reject(transaction.error ?? new Error("保存を中断しました")),
    );
  });
}
