import * as stylex from "@stylexjs/stylex";

// 開発環境の動作確認用のプレースホルダー。エディタ本体の実装で置き換える。
export function App() {
  return (
    <main {...stylex.props(styles.page)}>
      <h1 {...stylex.props(styles.title)}>Photo Movie Editor</h1>
      <p {...stylex.props(styles.lead)}>
        写真を並べて、1〜2 秒で切り替わる動画をブラウザだけで作るエディタ。
      </p>
      <span {...stylex.props(styles.badge)}>Vite + React + StyleX</span>
    </main>
  );
}

const styles = stylex.create({
  page: {
    display: "grid",
    placeContent: "center",
    justifyItems: "center",
    gap: 16,
    minHeight: "100%",
    padding: 24,
    textAlign: "center",
  },
  title: {
    margin: 0,
    fontSize: 32,
    fontWeight: 700,
    letterSpacing: "-0.01em",
  },
  lead: {
    margin: 0,
    color: "#a1a1aa",
    lineHeight: 1.7,
  },
  badge: {
    paddingBlock: 4,
    paddingInline: 12,
    borderRadius: 999,
    backgroundColor: "#27272a",
    color: "#e4e4e7",
    fontSize: 13,
  },
});
