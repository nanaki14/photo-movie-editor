import { describe, expect, it } from "vitest";
import {
  commit,
  createHistory,
  getAllStates,
  HISTORY_LIMIT,
  MERGE_WINDOW_MS,
  redo,
  undo,
} from "./history.ts";

describe("history", () => {
  it("記録した順に戻し、やり直せる", () => {
    let history = createHistory("a");
    history = commit(history, "b", { now: 0 });
    history = commit(history, "c", { now: 10_000 });

    history = undo(history);
    expect(history.present).toBe("b");
    history = undo(history);
    expect(history.present).toBe("a");
    expect(undo(history)).toBe(history);

    history = redo(history);
    expect(history.present).toBe("b");
    history = redo(history);
    expect(history.present).toBe("c");
    expect(redo(history)).toBe(history);
  });

  it("戻したあとに新しく記録すると、やり直しの履歴は消える", () => {
    let history = commit(createHistory("a"), "b", { now: 0 });
    history = undo(history);
    history = commit(history, "c", { now: 10_000 });
    expect(history.future).toEqual([]);
    expect(getAllStates(history)).toEqual(["a", "c"]);
  });

  it("同じ種類の変更が続いたら 1 回の操作にまとめる", () => {
    let history = createHistory(0);
    history = commit(history, 1, { key: "slider", now: 0 });
    history = commit(history, 2, { key: "slider", now: 100 });
    history = commit(history, 3, { key: "slider", now: 200 });
    expect(history.past).toEqual([0]);

    // 間が空いたら別の操作
    history = commit(history, 4, { key: "slider", now: 200 + MERGE_WINDOW_MS + 1 });
    expect(history.past).toEqual([0, 3]);

    // 種類が違えば別の操作
    history = commit(history, 5, { key: "other", now: 1300 });
    expect(history.past).toEqual([0, 3, 4]);
  });

  it("key を省略した変更はまとめない", () => {
    let history = createHistory(0);
    history = commit(history, 1, { now: 0 });
    history = commit(history, 2, { now: 1 });
    expect(history.past).toEqual([0, 1]);
  });

  it("戻したあとの変更は、直前と同じ種類でもまとめない", () => {
    let history = createHistory(0);
    history = commit(history, 1, { key: "slider", now: 0 });
    history = undo(history);
    history = commit(history, 2, { key: "slider", now: 10 });
    expect(history.past).toEqual([0]);
    expect(history.present).toBe(2);
  });

  it("値が変わらなければ同じ履歴を返す", () => {
    const history = createHistory("a");
    expect(commit(history, "a", { now: 0 })).toBe(history);
  });

  it("上限を超えた古い履歴は捨てる", () => {
    let history = createHistory(0);
    for (let i = 1; i <= HISTORY_LIMIT + 10; i++) history = commit(history, i, { now: i });
    expect(history.past).toHaveLength(HISTORY_LIMIT);
    expect(history.past[0]).toBe(10);
  });
});
