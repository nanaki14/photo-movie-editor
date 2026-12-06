import { useEffect } from "react";
import { projectStore } from "../projectStore.ts";
import { isMacPlatform, isTextEditingTarget, matchHistoryShortcut } from "./shortcuts.ts";

/** 元に戻す・やり直すのキーボードショートカットを登録する */
export function useHistoryShortcuts() {
  useEffect(() => {
    const isMac = isMacPlatform(navigator.platform);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      const command = matchHistoryShortcut(event, isMac);
      if (!command || isTextEditingTarget(event.target)) return;
      // 書き出し中などのモーダルダイアログが開いているあいだは、編集操作をしない
      if (document.querySelector("dialog[open]")) return;

      event.preventDefault();
      projectStore.getState()[command]();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}
