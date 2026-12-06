import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addPhotos, createProject } from "../project/operations.ts";
import { HISTORY_LIMIT } from "./history/history.ts";
import { decodePhotoFiles } from "./photoDecoder.ts";
import { projectStore } from "./projectStore.ts";

vi.mock("./photoDecoder.ts", () => ({ decodePhotoFiles: vi.fn() }));

const fakeBitmap = () => ({ close: vi.fn() }) as unknown as ImageBitmap & { close: () => void };

const store = () => projectStore.getState();

/** 写真 a・b のスライド 2 枚（slide-0, slide-1）で始める */
function loadTwoSlides(bitmapA = fakeBitmap(), bitmapB = fakeBitmap()) {
  let next = 0;
  const project = addPhotos(
    createProject(),
    [
      { id: "a", name: "a.png", width: 10, height: 10 },
      { id: "b", name: "b.png", width: 10, height: 10 },
    ],
    () => `slide-${next++}`,
  );
  store().loadProject(
    project,
    new Map([
      ["a", bitmapA],
      ["b", bitmapB],
    ]),
  );
  return { bitmapA, bitmapB };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("projectStore.removeSlide", () => {
  it("選択中のスライドを消すと選択を解除する", () => {
    loadTwoSlides();
    store().selectSlide("slide-0");
    store().removeSlide("slide-0");
    expect(store().selectedSlideId).toBeNull();
  });

  it("選択していないスライドを消しても選択は残る", () => {
    loadTwoSlides();
    store().selectSlide("slide-0");
    store().removeSlide("slide-1");
    expect(store().selectedSlideId).toBe("slide-0");
  });

  it("消した写真の画素データは、元に戻せるあいだは残す", () => {
    const { bitmapA } = loadTwoSlides();
    store().removeSlide("slide-0");
    store().setAspectRatio("1:1");
    expect(bitmapA.close).not.toHaveBeenCalled();

    // 元に戻すと、同じ画素データで表示できる
    store().undo();
    store().undo();
    expect(store().project.slides).toHaveLength(2);
    expect(store().bitmaps.get("a")).toBe(bitmapA);
  });
});

describe("projectStore の画素データの解放", () => {
  it("写真の追加を元に戻してから別の操作をすると、追加した写真の画素データを解放する", async () => {
    loadTwoSlides();
    const bitmapC = fakeBitmap();
    vi.mocked(decodePhotoFiles).mockResolvedValueOnce({
      decoded: [
        {
          photo: { id: "c", name: "c.png", width: 10, height: 10 },
          bitmap: bitmapC,
          source: new Blob(),
        },
      ],
      failed: [],
    });
    await store().importPhotos([]);
    expect(store().project.slides).toHaveLength(3);
    expect(store().sources.has("c")).toBe(true);

    // 元に戻しても、やり直せるあいだは残す
    store().undo();
    expect(bitmapC.close).not.toHaveBeenCalled();
    expect(store().bitmaps.has("c")).toBe(true);

    // 別の操作でやり直せなくなったら解放する
    store().setAspectRatio("1:1");
    expect(bitmapC.close).toHaveBeenCalledOnce();
    expect(store().bitmaps.has("c")).toBe(false);
    expect(store().sources.has("c")).toBe(false);
  });

  it("履歴の上限で古い状態が消えたら、その状態だけが使っていた画素データを解放する", () => {
    const { bitmapA, bitmapB } = loadTwoSlides();
    store().removeSlide("slide-0");
    for (let i = 0; i < HISTORY_LIMIT; i++) {
      store().setAspectRatio(i % 2 === 0 ? "1:1" : "9:16");
    }
    expect(bitmapA.close).toHaveBeenCalledOnce();
    expect(bitmapB.close).not.toHaveBeenCalled();
    expect(store().bitmaps.has("a")).toBe(false);
  });
});

describe("projectStore の元に戻す・やり直す", () => {
  it("操作を 1 つずつ戻し、やり直せる", () => {
    loadTwoSlides();
    store().setAspectRatio("1:1");
    store().moveSlide("slide-0", 1);

    store().undo();
    expect(store().project.slides.map((s) => s.id)).toEqual(["slide-0", "slide-1"]);
    expect(store().project.aspectRatio).toBe("1:1");
    store().undo();
    expect(store().project.aspectRatio).toBe("9:16");
    store().redo();
    store().redo();
    expect(store().project.slides.map((s) => s.id)).toEqual(["slide-1", "slide-0"]);
  });

  it("スライダーを動かし続けた変更は 1 回で戻る", () => {
    loadTwoSlides();
    for (const value of [0.1, 0.2, 0.3, 0.4]) {
      store().setEffect("vignette", value);
      vi.advanceTimersByTime(50);
    }
    store().undo();
    expect(store().project.effects.vignette).toBe(0);
  });

  it("間が空いた操作や、別のスライダーの操作は別々に戻る", () => {
    loadTwoSlides();
    store().setEffect("vignette", 0.5);
    vi.advanceTimersByTime(5000);
    store().setEffect("vignette", 0.8);
    store().setEffect("grain", 0.3);

    store().undo();
    expect(store().project.effects).toMatchObject({ vignette: 0.8, grain: 0 });
    store().undo();
    expect(store().project.effects.vignette).toBe(0.5);
  });

  it("元に戻して消えたテキストの選択を解除する", () => {
    loadTwoSlides();
    const id = store().addText();
    expect(store().selectedTextId).toBe(id);
    store().undo();
    expect(store().project.texts).toEqual([]);
    expect(store().selectedTextId).toBeNull();
  });

  it("新規作成は元に戻せる", () => {
    const { bitmapA } = loadTwoSlides();
    store().resetProject();
    expect(store().project.slides).toEqual([]);
    expect(bitmapA.close).not.toHaveBeenCalled();
    store().undo();
    expect(store().project.slides).toHaveLength(2);
  });

  it("loadProject は履歴を消す", () => {
    loadTwoSlides();
    store().setAspectRatio("1:1");
    store().loadProject(createProject(), new Map());
    store().undo();
    expect(store().project.slides).toEqual([]);
    expect(store().history.past).toEqual([]);
  });
});

describe("projectStore のテキスト", () => {
  it("1 回のドラッグでの移動は、途中で手を止めても 1 回で元に戻る", () => {
    loadTwoSlides();
    const id = store().addText();
    store().moveText(id, 0.3, 0.3, "drag-1");
    vi.advanceTimersByTime(5000);
    store().moveText(id, 0.2, 0.2, "drag-1");
    store().moveText(id, 0.6, 0.6, "drag-2");

    store().undo();
    expect(store().project.texts[0]).toMatchObject({ x: 0.2, y: 0.2 });
    store().undo();
    expect(store().project.texts[0]).toMatchObject({ x: 0.5, y: 0.85 });
  });

  it("追加したテキストを選択し、削除すると選択を解除する", () => {
    loadTwoSlides();
    const id = store().addText();
    expect(store().selectedTextId).toBe(id);

    store().removeText(id);
    expect(store().project.texts).toEqual([]);
    expect(store().selectedTextId).toBeNull();
  });

  it("スライドと一緒にテキストが消えたら選択を解除する", () => {
    loadTwoSlides();
    const id = store().addText();
    store().updateText(id, { slideId: "slide-0" });
    store().removeSlide("slide-0");

    expect(store().project.texts).toEqual([]);
    expect(store().selectedTextId).toBeNull();
  });
});
