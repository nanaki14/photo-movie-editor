import { describe, expect, it } from "vitest";
import { DEFAULT_SLIDE_DURATION } from "./constants.ts";
import { addPhotos, createProject, removeSlide } from "./operations.ts";
import type { Photo } from "./types.ts";

const photo = (id: string): Photo => ({ id, name: `${id}.jpg`, width: 100, height: 100 });

const sequentialIds = () => {
  let next = 0;
  return () => `slide-${next++}`;
};

describe("addPhotos", () => {
  it("写真を登録し、末尾にスライドを追加する", () => {
    const project = addPhotos(createProject(), [photo("p1"), photo("p2")], sequentialIds());

    expect(Object.keys(project.photos)).toEqual(["p1", "p2"]);
    expect(project.slides).toEqual([
      { id: "slide-0", photoId: "p1", duration: DEFAULT_SLIDE_DURATION, fit: "cover" },
      { id: "slide-1", photoId: "p2", duration: DEFAULT_SLIDE_DURATION, fit: "cover" },
    ]);
  });

  it("空配列なら同じオブジェクトを返す", () => {
    const project = createProject();
    expect(addPhotos(project, [])).toBe(project);
  });
});

describe("removeSlide", () => {
  it("スライドと、参照されなくなった写真を取り除く", () => {
    const project = addPhotos(createProject(), [photo("p1"), photo("p2")], sequentialIds());
    const next = removeSlide(project, "slide-0");

    expect(next.slides.map((slide) => slide.id)).toEqual(["slide-1"]);
    expect(Object.keys(next.photos)).toEqual(["p2"]);
  });

  it("存在しない ID なら同じオブジェクトを返す", () => {
    const project = addPhotos(createProject(), [photo("p1")], sequentialIds());
    expect(removeSlide(project, "missing")).toBe(project);
  });
});
