import { describe, expect, it } from "vitest";
import {
  addPhotos,
  addText,
  createProject,
  setAspectRatio,
  setBackgroundColor,
  setEffect,
  setSlideDuration,
  setSlideFit,
  setSlideMotion,
} from "../../project/operations.ts";
import { createTextOverlay } from "../../project/texts.ts";
import type { Project } from "../../project/types.ts";
import { parseSavedProject, SAVED_PROJECT_VERSION, toSavedProject } from "./savedProject.ts";

function sampleProject(): Project {
  let next = 0;
  let project = addPhotos(
    createProject(),
    [
      { id: "p1", name: "a.jpg", width: 400, height: 300 },
      { id: "p2", name: "b.jpg", width: 300, height: 400 },
    ],
    () => `slide-${next++}`,
  );
  project = setAspectRatio(project, "4:5");
  project = setBackgroundColor(project, "#123456");
  project = setSlideDuration(project, "slide-1", 1.2);
  project = setSlideFit(project, "slide-0", "contain");
  project = setSlideMotion(project, "slide-1", "zoomOut");
  project = setEffect(project, "vignette", 0.4);
  project = addText(project, { ...createTextOverlay("t1", "slide-1"), text: "こんにちは" });
  return project;
}

/** IndexedDB に入れて取り出したのと同じく、構造化複製を通す */
const roundTrip = (value: unknown) => structuredClone(value) as unknown;

describe("parseSavedProject", () => {
  it("保存したプロジェクトを同じ内容で復元する", () => {
    const project = sampleProject();
    expect(parseSavedProject(roundTrip(toSavedProject(project)))).toEqual(project);
  });

  it("版が違う・形が違うデータは読まない", () => {
    expect(parseSavedProject(null)).toBeNull();
    expect(parseSavedProject({ version: SAVED_PROJECT_VERSION + 1, project: {} })).toBeNull();
    expect(
      parseSavedProject({ version: SAVED_PROJECT_VERSION, project: { slides: [] } }),
    ).toBeNull();
  });

  it("壊れた項目は初期値にし、読めない写真のスライドと、行き先のないテキストの結びつきを外す", () => {
    const saved = roundTrip(toSavedProject(sampleProject())) as {
      project: Record<string, unknown> & { slides: Record<string, unknown>[] };
    };
    saved.project.aspectRatio = "3:2";
    saved.project.slides[0]!.photoId = "missing";
    saved.project.slides[1]!.duration = 99;
    (saved.project.effects as Record<string, unknown>).grain = "strong";

    const project = parseSavedProject(saved)!;
    expect(project.aspectRatio).toBe("9:16");
    expect(project.slides.map((s) => s.id)).toEqual(["slide-1"]);
    expect(Object.keys(project.photos)).toEqual(["p2"]);
    expect(project.slides[0]?.duration).toBe(2);
    expect(project.effects).toMatchObject({ vignette: 0.4, grain: 0 });
    expect(project.texts[0]).toMatchObject({ id: "t1", slideId: "slide-1", text: "こんにちは" });
  });

  it("写真を使わなくなったスライドに結びついたテキストは動画全体に表示する", () => {
    const saved = roundTrip(toSavedProject(sampleProject())) as {
      project: { slides: Record<string, unknown>[] };
    };
    saved.project.slides[1]!.photoId = "missing";
    const project = parseSavedProject(saved)!;
    expect(project.texts[0]?.slideId).toBeNull();
  });
});
