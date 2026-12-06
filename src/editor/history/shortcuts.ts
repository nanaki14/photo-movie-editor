export type HistoryCommand = "undo" | "redo";

interface ShortcutKey {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/**
 * キー入力を元に戻す・やり直すの操作に対応づける。該当しなければ null。
 * - 元に戻す: Cmd+Z（Mac）/ Ctrl+Z
 * - やり直す: Shift+Cmd+Z（Mac）/ Ctrl+Y / Shift+Ctrl+Z
 */
export function matchHistoryShortcut(event: ShortcutKey, isMac: boolean): HistoryCommand | null {
  const primary = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  if (!primary || event.altKey) return null;

  const key = event.key.toLowerCase();
  if (key === "z") return event.shiftKey ? "redo" : "undo";
  if (key === "y" && !isMac && !event.shiftKey) return "redo";
  return null;
}

export function isMacPlatform(platform: string): boolean {
  return /mac|iphone|ipad/i.test(platform);
}

/** ボタンのツールチップと aria-keyshortcuts */
export function getShortcutLabels(platform: string) {
  return isMacPlatform(platform)
    ? {
        undo: "元に戻す（⌘Z）",
        redo: "やり直す（⇧⌘Z）",
        undoAria: "Meta+Z",
        redoAria: "Meta+Shift+Z",
      }
    : {
        undo: "元に戻す（Ctrl+Z）",
        redo: "やり直す（Ctrl+Y）",
        undoAria: "Control+Z",
        redoAria: "Control+Y",
      };
}

/**
 * キー入力の対象が、自分で元に戻す操作を持つ文字入力欄か。
 * その場合は入力欄の取り消しを優先し、プロジェクトの履歴は動かさない。
 */
export function isTextEditingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement) return true;
  if (!(target instanceof HTMLInputElement)) return false;
  return ["text", "search", "email", "url", "tel", "password", "number"].includes(target.type);
}
