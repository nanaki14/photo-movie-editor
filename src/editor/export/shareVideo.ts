/**
 * 書き出した動画を、OS の共有シート（Web Share API）に渡す。
 * iPhone / iPad では共有シートの「ビデオを保存」で写真アプリに直接保存できる。
 * ダウンロードだと「ファイル」アプリに入り、写真アプリには入らない。
 */

/** このブラウザで、動画ファイルを共有シートに渡せるか */
export function canShareFile(file: File): boolean {
  return typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
}

/**
 * 共有シートを優先する端末か（タッチ操作が主の端末）。
 * こうした端末では自動ダウンロードをせず、共有シートから保存してもらう。
 */
export function prefersShareSheet(): boolean {
  return window.matchMedia("(pointer: coarse)").matches;
}

/**
 * 共有シートを開く。利用者が閉じた（取り消した）ときは "cancelled" を返し、それ以外の失敗は例外にする。
 * ボタンのクリックなど、利用者の操作の中で呼ぶこと（ブラウザがそれ以外の呼び出しを拒否する）。
 */
export async function shareFile(file: File): Promise<"shared" | "cancelled"> {
  try {
    await navigator.share({ files: [file] });
    return "shared";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    throw error;
  }
}
