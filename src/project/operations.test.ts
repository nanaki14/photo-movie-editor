import { describe, expect, it } from "vitest";
import { DEFAULT_SLIDE_DURATION } from "./constants.ts";
import {
  addPhotos,
  createProject,
  moveSlide,
  removeSlide,
  setAllSlideDurations,
  setAspectRatio,
  setBackgroundColor,
  setSlideDuration,
  setAllSlideMotions,
  setSlideFit,
  setSlideMotion,
} from "./operations.ts";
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
      {
        id: "slide-0",
        photoId: "p1",
        duration: DEFAULT_SLIDE_DURATION,
        fit: "cover",
        motion: "none",
      },
      {
        id: "slide-1",
        photoId: "p2",
        duration: DEFAULT_SLIDE_DURATION,
        fit: "cover",
        motion: "none",
      },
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

const threeSlides = () =>
  addPhotos(createProject(), [photo("p1"), photo("p2"), photo("p3")], sequentialIds());
const slideIds = (project: ReturnType<typeof createProject>) => project.slides.map((s) => s.id);

describe("moveSlide", () => {
  it("指定した位置へ移動する", () => {
    expect(slideIds(moveSlide(threeSlides(), "slide-0", 2))).toEqual([
      "slide-1",
      "slide-2",
      "slide-0",
    ]);
    expect(slideIds(moveSlide(threeSlides(), "slide-2", 0))).toEqual([
      "slide-2",
      "slide-0",
      "slide-1",
    ]);
  });

  it("範囲外の位置は先頭・末尾に丸める", () => {
    expect(slideIds(moveSlide(threeSlides(), "slide-1", 99))).toEqual([
      "slide-0",
      "slide-2",
      "slide-1",
    ]);
    expect(slideIds(moveSlide(threeSlides(), "slide-1", -5))).toEqual([
      "slide-1",
      "slide-0",
      "slide-2",
    ]);
  });

  it("位置が変わらない・ID が存在しない・位置が数値でないなら同じオブジェクトを返す", () => {
    const project = threeSlides();
    expect(moveSlide(project, "slide-1", 1)).toBe(project);
    expect(moveSlide(project, "missing", 0)).toBe(project);
    expect(moveSlide(project, "slide-1", Number.NaN)).toBe(project);
  });
});

describe("setSlideDuration / setAllSlideDurations", () => {
  it("1 枚の秒数を、許容範囲に丸めて変える", () => {
    const project = setSlideDuration(threeSlides(), "slide-1", 5);
    expect(project.slides.map((s) => s.duration)).toEqual([1.5, 2, 1.5]);
  });

  it("全スライドの秒数をそろえる", () => {
    const project = setAllSlideDurations(threeSlides(), 1.04);
    expect(project.slides.map((s) => s.duration)).toEqual([1, 1, 1]);
  });

  it("値が変わらない・数値でなければ同じオブジェクトを返す", () => {
    const project = threeSlides();
    expect(setSlideDuration(project, "slide-0", 1.5)).toBe(project);
    expect(setSlideDuration(project, "slide-0", Number.NaN)).toBe(project);
    expect(setAllSlideDurations(project, 1.5)).toBe(project);
    expect(setAllSlideDurations(createProject(), 1)).toEqual(createProject());
  });
});

describe("setSlideFit / setAspectRatio / setBackgroundColor", () => {
  it("収め方を変える", () => {
    const project = setSlideFit(threeSlides(), "slide-2", "contain");
    expect(project.slides.map((s) => s.fit)).toEqual(["cover", "cover", "contain"]);
  });

  it("縦横比を変える", () => {
    expect(setAspectRatio(createProject(), "16:9").aspectRatio).toBe("16:9");
  });

  it("余白の色は #rrggbb のみ受け付け、小文字にそろえる", () => {
    const project = createProject();
    expect(setBackgroundColor(project, "#FFAA00").backgroundColor).toBe("#ffaa00");
    expect(setBackgroundColor(project, "red")).toBe(project);
  });
});

describe("変化のない操作", () => {
  it("同じ値を設定したら同じオブジェクトを返す", () => {
    const project = threeSlides();
    expect(setSlideFit(project, "slide-0", "cover")).toBe(project);
    expect(setAspectRatio(project, project.aspectRatio)).toBe(project);
    expect(setBackgroundColor(project, "#000000")).toBe(project);
    const white = setBackgroundColor(project, "#ffffff");
    expect(setBackgroundColor(white, "#FFFFFF")).toBe(white);
  });
});

describe("setSlideMotion / setAllSlideMotions", () => {
  it("追加した写真は動きなしで始まる", () => {
    expect(threeSlides().slides.map((s) => s.motion)).toEqual(["none", "none", "none"]);
  });

  it("1 枚ずつ、またはまとめて動きを変える", () => {
    const project = setSlideMotion(threeSlides(), "slide-1", "zoomIn");
    expect(project.slides.map((s) => s.motion)).toEqual(["none", "zoomIn", "none"]);

    const all = setAllSlideMotions(project, "zoomOut");
    expect(all.slides.map((s) => s.motion)).toEqual(["zoomOut", "zoomOut", "zoomOut"]);
    expect(setAllSlideMotions(all, "zoomOut")).toBe(all);
    expect(setSlideMotion(all, "slide-0", "zoomOut")).toBe(all);
  });
});
