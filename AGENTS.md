# photo-movie-editor

複数の写真を選び、1〜2 秒ごとに切り替わる動画を作るブラウザ完結のエディタ。テキストの重ね表示、ノイズ・色味の調整を行い、動画ファイルとして書き出す。

- 概要と目標機能: [docs/overview.md](docs/overview.md)
- 技術構成と設計方針: [docs/architecture.md](docs/architecture.md)
- 設計判断の記録: [docs/adr/](docs/adr/)

## セットアップ

- Node.js 22.12 以上（`.node-version` は 26）、pnpm（`packageManager` で固定）
- `pnpm install` のあと `pnpm dev` で開発サーバーを起動する。

## 主要コマンド

| コマンド                      | 内容                                                 |
| ----------------------------- | ---------------------------------------------------- |
| `pnpm dev`                    | 開発サーバー                                         |
| `pnpm build`                  | 型チェック + 本番ビルド                              |
| `pnpm preview`                | 本番ビルドの確認                                     |
| `pnpm typecheck`              | `tsc -b`                                             |
| `pnpm lint` / `pnpm lint:fix` | oxlint                                               |
| `pnpm fmt` / `pnpm fmt:check` | oxfmt                                                |
| `pnpm check`                  | typecheck + lint + fmt:check（コミット前に実行する） |

## 開発ルール

- バックエンドを持たない。写真やプロジェクトのデータを外部サーバーへ送る処理を追加しない。
- プレビューと書き出しは同じ描画経路（`src/renderer/`）を使う。書き出し専用の描画処理を別に作らない。
- `src/renderer/` と `src/export/` は React に依存させない。React 側はライフサイクル管理と状態の受け渡しだけを担う。
- スタイルは StyleX（`stylex.create` / `stylex.props`）で書く。グローバル CSS はリセット用途の `src/global.css` に限る。
- 描画・エフェクト・書き出しを変更したら、ビルドが通るだけで済ませず、ブラウザでプレビューと書き出し結果を確認する。
- 技術選定など後から経緯を追いたい判断は `docs/adr/` に ADR として残す。

## ブランチ運用

- `main`: 安定版
- `develop`: 開発のベースブランチ。機能ブランチは `develop` から切り、`develop` へ PR を出す。
