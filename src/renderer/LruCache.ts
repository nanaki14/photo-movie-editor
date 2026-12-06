/**
 * 上限つきのキャッシュ。上限を超えたら、いちばん長く使われていないものから捨てる。
 * 捨てるときに `onEvict` を呼ぶ（GPU のテクスチャの解放など）。
 */
export class LruCache<K, V> {
  readonly #limit: number;
  readonly #onEvict: (key: K, value: V) => void;
  // Map は追加した順に並ぶため、使うたびに入れ直して末尾を「最近使った」側にする
  readonly #entries = new Map<K, V>();

  constructor(limit: number, onEvict: (key: K, value: V) => void) {
    if (!(limit >= 1)) throw new RangeError("キャッシュの上限は 1 以上にしてください");
    this.#limit = limit;
    this.#onEvict = onEvict;
  }

  get size(): number {
    return this.#entries.size;
  }

  /** 値を返し、最近使ったものとして扱う */
  get(key: K): V | undefined {
    if (!this.#entries.has(key)) return undefined;
    const value = this.#entries.get(key)!;
    this.#entries.delete(key);
    this.#entries.set(key, value);
    return value;
  }

  /** 値を入れ、上限を超えた分を古い順に捨てる。同じキーの古い値は捨てない（呼び出し側で扱う） */
  set(key: K, value: V): void {
    this.#entries.delete(key);
    this.#entries.set(key, value);
    for (const [oldKey, oldValue] of this.#entries) {
      if (this.#entries.size <= this.#limit) break;
      this.#entries.delete(oldKey);
      this.#onEvict(oldKey, oldValue);
    }
  }

  /** 値を取り除く。`onEvict` は呼ばない */
  delete(key: K): void {
    this.#entries.delete(key);
  }

  entries(): IterableIterator<[K, V]> {
    return this.#entries.entries();
  }

  /** すべて捨てる。それぞれに `onEvict` を呼ぶ */
  clear(): void {
    for (const [key, value] of this.#entries) this.#onEvict(key, value);
    this.#entries.clear();
  }
}
