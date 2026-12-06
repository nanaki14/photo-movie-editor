# photo-movie-editor

複数の写真を選び、1〜2 秒ごとに切り替わる動画を作るブラウザ完結のエディタ。テキストの重ね表示、ノイズ・色味の調整を行い、動画ファイルとして書き出す。

- 概要と目標機能: [docs/overview.md](docs/overview.md)
- 技術構成と設計方針: [docs/architecture.md](docs/architecture.md)
- 設計判断の記録: [docs/adr/](docs/adr/)

## セットアップ

- Node.js 22.12 以上（`.node-version` は 26）、pnpm（`packageManager` で固定）
- `pnpm install` のあと `pnpm dev` で開発サーバーを起動する。

## 主要コマンド

| コマンド                        | 内容                                                                |
| ------------------------------- | ------------------------------------------------------------------- |
| `pnpm dev`                      | 開発サーバー                                                        |
| `pnpm build`                    | 型チェック + 本番ビルド                                             |
| `pnpm preview`                  | 本番ビルドの確認                                                    |
| `pnpm typecheck`                | `tsc -b`                                                            |
| `pnpm lint` / `pnpm lint:fix`   | oxlint                                                              |
| `pnpm fmt` / `pnpm fmt:check`   | oxfmt                                                               |
| `pnpm test` / `pnpm test:watch` | Vitest（単体テスト）                                                |
| `pnpm test:e2e`                 | Playwright（本番ビルドを起動して E2E テスト。Google Chrome が必要） |
| `pnpm check`                    | typecheck + lint + fmt:check + test（コミット前に実行する）         |

## 開発ルール

- ディレクトリ構成と層の依存ルールは [docs/architecture.md](docs/architecture.md#ディレクトリ構成) に従う。層をまたぐ import の制限は `pnpm lint` で検査される。

- 基本方針としてバックエンドを持たず、ブラウザで完結させる。写真やプロジェクトのデータを外部サーバーへ送る処理を追加する場合は、先に ADR で判断を残す。
- プレビューと書き出しは同じ描画経路（`src/renderer/`）を使う。書き出し専用の描画処理を別に作らない。
- 描画は WebGL2、書き出しは WebCodecs + Mediabunny で行う（[ADR 0001](docs/adr/0001-video-export.md)）。`src/renderer/` と `src/export/` は React に依存しないプレーンな TypeScript にする。
- フィルター類を含むエフェクトはすべて GLSL で実装する。CSS `filter` や Canvas 2D の `ctx.filter` は使わない。
- 音声（BGM）は扱わない。
- スタイルは StyleX（`stylex.create` / `stylex.props`）で書く。グローバル CSS は `src/app/global.css`（リセット、body の基本スタイル、タッチ操作の基本設定）に限る。画面幅による切り替えは `src/ui/breakpoints.stylex.ts` の定数を使う。
- 描画・シェーダー・書き出しを変更したら、ビルドが通るだけで済ませず、`pnpm test:e2e` で描画結果（画素の色）とコンソールエラーを確認する。
- 技術選定など後から経緯を追いたい判断は `docs/adr/` に ADR として残す。

## ブランチ運用

- `main`: 安定版
- `develop`: 開発のベースブランチ。機能ブランチは `develop` から切り、`develop` へ PR を出す。
- リリースは `develop` → `main` の PR をマージコミットで取り込む（squash すると develop と main の履歴がずれる）。

## デプロイ

`main` を Cloudflare Workers に、静的アセットだけの Worker `parapara` として公開する（設定: `cloudflare.config.ts`）。

1. `main` をチェックアウトし、`pnpm install` と `pnpm build` を実行する。
2. `cf deploy dist --dry-run --profile <プロファイル名>` で、Worker 名と送るファイルを確かめる。
3. `cf deploy dist --profile <プロファイル名>` で公開する。

- `cf` CLI の認証は、公開先の個人アカウントにログインしたプロファイルを `--profile` で必ず指定する。既定のプロファイルが別のアカウントを指していることがある。
- `cf deploy` は `package.json` の `build` スクリプトではなく Vite のビルドだけを実行するため、ビルドは `pnpm build`（型チェック込み）で先に済ませ、ディレクトリを渡す。
