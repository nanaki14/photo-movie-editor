import { describe, expect, it } from "vitest";
import { isMacPlatform, matchHistoryShortcut } from "./shortcuts.ts";

type Modifier = "meta" | "ctrl" | "shift" | "alt";

function press(key: string, ...modifiers: Modifier[]) {
  return {
    key,
    metaKey: modifiers.includes("meta"),
    ctrlKey: modifiers.includes("ctrl"),
    shiftKey: modifiers.includes("shift"),
    altKey: modifiers.includes("alt"),
  };
}

describe("matchHistoryShortcut", () => {
  it("Mac は Cmd で操作する", () => {
    expect(matchHistoryShortcut(press("z", "meta"), true)).toBe("undo");
    expect(matchHistoryShortcut(press("Z", "meta", "shift"), true)).toBe("redo");
    expect(matchHistoryShortcut(press("z", "ctrl"), true)).toBeNull();
    expect(matchHistoryShortcut(press("y", "meta"), true)).toBeNull();
  });

  it("Windows・Linux は Ctrl で操作し、Ctrl+Y でもやり直せる", () => {
    expect(matchHistoryShortcut(press("z", "ctrl"), false)).toBe("undo");
    expect(matchHistoryShortcut(press("Z", "ctrl", "shift"), false)).toBe("redo");
    expect(matchHistoryShortcut(press("y", "ctrl"), false)).toBe("redo");
    expect(matchHistoryShortcut(press("z", "meta"), false)).toBeNull();
  });

  it("Alt 付きや修飾キーなしは対象外", () => {
    expect(matchHistoryShortcut(press("z", "meta", "alt"), true)).toBeNull();
    expect(matchHistoryShortcut(press("z"), true)).toBeNull();
  });

  it("プラットフォーム名から Mac を判定する", () => {
    expect(isMacPlatform("MacIntel")).toBe(true);
    expect(isMacPlatform("Win32")).toBe(false);
  });
});
