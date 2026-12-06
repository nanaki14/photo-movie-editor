import { describe, expect, it } from "vitest";
import {
  addPhotos,
  addText,
  createProject,
  removeSlide,
  removeText,
  updateText,
} from "./operations.ts";
import { createTextOverlay, getVisibleTexts, sanitizeTextPatch } from "./texts.ts";
import type { Photo, Project } from "./types.ts";

const photo = (id: string): Photo => ({ id, name: `${id}.jpg`, width: 100, height: 100 });

/** 1.5 秒のスライド 2 枚（slide-0, slide-1） */
function twoSlides(): Project {
  let next = 0;
  return addPhotos(createProject(), [photo("p1"), photo("p2")], () => `slide-${next++}`);
}

function withText(): Project {
  return addText(twoSlides(), createTextOverlay("t"));
}

describe("getVisibleTexts", () => {
  it("動画全体のテキストと、表示中のスライドのテキストだけを描く順に返す", () => {
    let project = twoSlides();
    project = addText(project, createTextOverlay("all"));
    project = addText(project, createTextOverlay("first", "slide-0"));
    project = addText(project, createTextOverlay("second", "slide-1"));

    expect(getVisibleTexts(project, 0).map((t) => t.id)).toEqual(["all", "first"]);
    expect(getVisibleTexts(project, 1.6).map((t) => t.id)).toEqual(["all", "second"]);
  });

  it("スライドがなければ動画全体のテキストだけを返す", () => {
    const project = addText(createProject(), createTextOverlay("all"));
    expect(getVisibleTexts(project, 0).map((t) => t.id)).toEqual(["all"]);
  });
});

describe("addText", () => {
  it("存在しないスライドの指定は動画全体への表示にし、解釈できない値は初期値にする", () => {
    const project = addText(twoSlides(), {
      ...createTextOverlay("t"),
      slideId: "missing",
      color: "red",
      fontSize: 9999,
    });
    const [text] = project.texts;
    expect(text?.slideId).toBeNull();
    expect(text?.color).toBe("#ffffff");
    expect(text?.fontSize).toBe(240);
  });

  it("同じ id のテキストは追加しない", () => {
    const project = addText(twoSlides(), createTextOverlay("t"));
    expect(addText(project, createTextOverlay("t"))).toBe(project);
  });
});

describe("updateText", () => {
  it("値を範囲内に丸め、色は小文字にそろえる", () => {
    const project = updateText(withText(), "t", { x: -1, y: 2, fontSize: 1, color: "#FF0000" });
    expect(project.texts[0]).toMatchObject({ x: 0, y: 1, fontSize: 24, color: "#ff0000" });
  });

  it("改行コードを \\n にそろえる", () => {
    const project = updateText(withText(), "t", { text: "一行目\r\n二行目\r三行目" });
    expect(project.texts[0]?.text).toBe("一行目\n二行目\n三行目");
  });

  it("変化がない・解釈できない変更は同じオブジェクトを返す", () => {
    const project = withText();
    expect(updateText(project, "t", { x: 0.5 })).toBe(project);
    expect(updateText(project, "t", { color: "blue", slideId: "missing" })).toBe(project);
    expect(updateText(project, "missing", { x: 0.1 })).toBe(project);
  });

  it("表示するスライドを変えられる", () => {
    const project = updateText(withText(), "t", { slideId: "slide-1" });
    expect(project.texts[0]?.slideId).toBe("slide-1");
    expect(updateText(project, "t", { slideId: null }).texts[0]?.slideId).toBeNull();
  });
});

describe("removeText / removeSlide", () => {
  it("テキストを削除する", () => {
    const project = addText(twoSlides(), createTextOverlay("t"));
    expect(removeText(project, "t").texts).toEqual([]);
    expect(removeText(project, "missing")).toBe(project);
  });

  it("スライドを消すと、そのスライドだけに表示していたテキストも消える", () => {
    let project = twoSlides();
    project = addText(project, createTextOverlay("all"));
    project = addText(project, createTextOverlay("first", "slide-0"));
    project = addText(project, createTextOverlay("second", "slide-1"));

    const next = removeSlide(project, "slide-0");
    expect(next.texts.map((t) => t.id)).toEqual(["all", "second"]);
  });

  it("消えるテキストがなければ texts は同じ配列のまま", () => {
    const project = addText(twoSlides(), createTextOverlay("all"));
    expect(removeSlide(project, "slide-0").texts).toBe(project.texts);
  });
});

describe("sanitizeTextPatch", () => {
  it("未知の書体・装飾は無視する", () => {
    const patch = sanitizeTextPatch(createProject(), {
      font: "comic" as never,
      decoration: "glow" as never,
      fontSize: Number.NaN,
    });
    expect(patch).toEqual({});
  });
});
