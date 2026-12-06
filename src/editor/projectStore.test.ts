import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addPhotos, createProject } from "../project/operations.ts";
import { projectStore } from "./projectStore.ts";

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

  it("消した写真の画素データは、元に戻せるあいだは残し、戻せなくなったら解放する", () => {
    const { bitmapA, bitmapB } = loadTwoSlides();
    store().removeSlide("slide-0");
    expect(bitmapA.close).not.toHaveBeenCalled();
    expect(store().bitmaps.has("a")).toBe(true);

    // 元に戻すと、同じ画素データで表示できる
    store().undo();
    expect(store().project.slides).toHaveLength(2);
    expect(store().bitmaps.get("a")).toBe(bitmapA);

    // やり直してから別の操作をすると、削除を元に戻せなくなる
    store().redo();
    store().setAspectRatio("1:1");
    expect(bitmapA.close).not.toHaveBeenCalled(); // まだ「削除の前」に戻せる
    store().loadProject(store().project, store().bitmaps);
    expect(bitmapA.close).toHaveBeenCalledOnce();
    expect(bitmapB.close).not.toHaveBeenCalled();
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
