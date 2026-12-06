/** 元に戻せる操作の数の上限 */
export const HISTORY_LIMIT = 100;

/** 同じ種類の操作をこの間隔（ミリ秒）より短く続けたら、1 回の操作としてまとめる */
export const MERGE_WINDOW_MS = 1000;

/**
 * 元に戻す・やり直すための履歴。値は不変オブジェクトとして扱い、参照で比較する。
 * React・DOM に依存しない。
 */
export interface History<T> {
  past: readonly T[];
  present: T;
  future: readonly T[];
  /** 直前の変更の種類。同じ種類の変更が続いたら 1 つにまとめる */
  lastKey: string | null;
  lastTime: number;
}

export interface CommitOptions {
  /** 変更の種類（例: スライダーごと）。同じ種類が続いた変更を 1 つにまとめる。省略するとまとめない */
  key?: string;
  /** 変更した時刻（ミリ秒） */
  now: number;
  /** まとめる間隔。省略すると MERGE_WINDOW_MS */
  mergeWindowMs?: number;
}

export function createHistory<T>(present: T): History<T> {
  return { past: [], present, future: [], lastKey: null, lastTime: 0 };
}

/** 新しい状態を記録する。やり直しの履歴は捨てる。値が変わらなければ同じ履歴を返す */
export function commit<T>(history: History<T>, next: T, options: CommitOptions): History<T> {
  if (next === history.present) return history;

  const { key, now, mergeWindowMs = MERGE_WINDOW_MS } = options;
  const merge =
    key !== undefined && key === history.lastKey && now - history.lastTime <= mergeWindowMs;
  if (merge) {
    return { ...history, present: next, future: [], lastTime: now };
  }
  return {
    past: [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
    lastKey: key ?? null,
    lastTime: now,
  };
}

export function undo<T>(history: History<T>): History<T> {
  if (history.past.length === 0) return history;
  return {
    past: history.past.slice(0, -1),
    present: history.past.at(-1) as T,
    future: [history.present, ...history.future],
    lastKey: null,
    lastTime: 0,
  };
}

export function redo<T>(history: History<T>): History<T> {
  if (history.future.length === 0) return history;
  const [next, ...rest] = history.future;
  return {
    past: [...history.past, history.present],
    present: next as T,
    future: rest,
    lastKey: null,
    lastTime: 0,
  };
}

/** 履歴に残っているすべての状態（戻せる・やり直せる状態を含む） */
export function getAllStates<T>(history: History<T>): readonly T[] {
  return [...history.past, history.present, ...history.future];
}
