import { describe, expect, it } from "vitest";
import { LruCache } from "./LruCache.ts";

function createCache(limit: number) {
  const evicted: string[] = [];
  const cache = new LruCache<string, number>(limit, (key) => evicted.push(key));
  return { cache, evicted };
}

describe("LruCache", () => {
  it("上限を超えたら、いちばん長く使われていないものを捨てる", () => {
    const { cache, evicted } = createCache(2);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.get("a");
    cache.set("c", 3);
    expect(evicted).toEqual(["b"]);
    expect(cache.get("a")).toBe(1);
    expect(cache.get("b")).toBeUndefined();
    expect(cache.size).toBe(2);
  });

  it("delete では onEvict を呼ばず、clear ではすべてに呼ぶ", () => {
    const { cache, evicted } = createCache(3);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.delete("a");
    expect(evicted).toEqual([]);
    cache.clear();
    expect(evicted).toEqual(["b"]);
    expect(cache.size).toBe(0);
  });

  it("同じキーを set し直すと、捨てずに最新扱いにする", () => {
    const { cache, evicted } = createCache(2);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.set("a", 10);
    expect(evicted).toEqual([]);
    cache.set("c", 3);
    expect(evicted).toEqual(["b"]);
    expect(cache.get("a")).toBe(10);
  });

  it("上限が 1 未満ならエラー", () => {
    expect(() => new LruCache(0, () => {})).toThrow(RangeError);
  });
});
