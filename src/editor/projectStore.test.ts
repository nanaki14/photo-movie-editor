import { beforeEach, describe, expect, it, vi } from "vitest";
import { addPhotos, createProject } from "../project/operations.ts";
import { projectStore } from "./projectStore.ts";

const fakeBitmap = () => ({ close: vi.fn() }) as unknown as ImageBitmap & { close: () => void };

describe("projectStore.removeSlide", () => {
  const bitmapA = fakeBitmap();
  const bitmapB = fakeBitmap();

  beforeEach(() => {
    vi.mocked(bitmapA.close).mockClear();
    vi.mocked(bitmapB.close).mockClear();
    let next = 0;
    const project = addPhotos(
      createProject(),
      [
        { id: "a", name: "a.png", width: 10, height: 10 },
        { id: "b", name: "b.png", width: 10, height: 10 },
      ],
      () => `slide-${next++}`,
    );
    projectStore.setState({
      project,
      bitmaps: new Map([
        ["a", bitmapA],
        ["b", bitmapB],
      ]),
      selectedSlideId: "slide-0",
    });
  });

  it("選択中のスライドを消すと選択を解除し、使われなくなった写真だけを解放する", () => {
    projectStore.getState().removeSlide("slide-0");
    const state = projectStore.getState();

    expect(state.selectedSlideId).toBeNull();
    expect([...state.bitmaps.keys()]).toEqual(["b"]);
    expect(bitmapA.close).toHaveBeenCalledOnce();
    expect(bitmapB.close).not.toHaveBeenCalled();
  });

  it("選択していないスライドを消しても選択は残る", () => {
    projectStore.getState().removeSlide("slide-1");
    expect(projectStore.getState().selectedSlideId).toBe("slide-0");
  });
});
