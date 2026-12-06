import * as stylex from "@stylexjs/stylex";
import { useRef } from "react";
import { Button } from "../../ui/Button.tsx";

/** ファイル選択ダイアログから写真を追加するボタン */
export function PhotoImportButton({ onFiles }: { onFiles: (files: File[]) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <Button variant="primary" onClick={() => inputRef.current?.click()}>
        写真を追加
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        aria-label="写真ファイル"
        onChange={(e) => {
          const files = Array.from(e.currentTarget.files ?? []);
          // 同じファイルを続けて選んでも change が発火するように空にする
          e.currentTarget.value = "";
          if (files.length > 0) onFiles(files);
        }}
        {...stylex.props(styles.hidden)}
      />
    </>
  );
}

const styles = stylex.create({
  hidden: {
    display: "none",
  },
});
