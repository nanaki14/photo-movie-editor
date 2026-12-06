# 技術構成と設計方針

## 技術スタック

| 用途                   | 採用                                                    | 備考                                                           |
| ---------------------- | ------------------------------------------------------- | -------------------------------------------------------------- |
| ビルド / 開発サーバー  | [Vite](https://vite.dev/) 8                             |                                                                |
| UI                     | React 19                                                |                                                                |
| スタイリング           | [StyleX](https://stylexjs.com/)                         | `@stylexjs/unplugin` の Vite アダプターでビルド時に CSS を生成 |
| 型チェック             | TypeScript 7                                            | `tsc -b`（tsconfig は app / node の project references 構成）  |
| Lint                   | [oxlint](https://oxc.rs/docs/guide/usage/linter.html)   | 設定: `.oxlintrc.json`                                         |
| フォーマット           | [oxfmt](https://oxc.rs/docs/guide/usage/formatter.html) | 設定: `.oxfmtrc.json`                                          |
| パッケージマネージャー | pnpm                                                    | バージョンは `package.json` の `packageManager` で固定         |
| 動画の書き出し         | 未決定（推奨: Canvas + WebCodecs + Mediabunny）         | [ADR 0001](adr/0001-video-export.md)                           |

## ディレクトリ構成

現在はプレースホルダーのみ。

```
src/
├── main.tsx      # エントリーポイント
├── App.tsx       # ルートコンポーネント（現在はプレースホルダー）
└── global.css    # リセット CSS（StyleX の出力先 CSS アセットも兼ねる）
```

実装に合わせて、次のように分ける想定（[ADR 0001](adr/0001-video-export.md) の推奨案 A を採用した場合。B なら `renderer/` は Remotion のコンポジションになり、`export/` は Remotion の API 呼び出しに置き換わる）。

```
src/
├── project/      # プロジェクトのデータモデル（写真・秒数・テキスト・エフェクト）と操作
├── renderer/     # 「時刻 t のフレーム」を描く層。React に依存しない
├── export/       # フレームを動画ファイルにエンコードする層。React に依存しない
├── editor/       # エディタ UI（React）。タイムライン、プレビュー、各種パネル
└── ...
```

## 設計方針

### 1 つの描画経路をプレビューと書き出しで共有する

プロジェクトのデータと時刻 `t` を渡すと 1 フレームを描く、という関数（またはクラス）を `src/renderer/` に置き、プレビューと書き出しの両方から使う。

- プレビュー: `requestAnimationFrame` で現在時刻を進めながら、画面上の canvas に描く
- 書き出し: 時刻を `1 / fps` ずつ進めながら、書き出しサイズの canvas（`OffscreenCanvas` など）に描き、各フレームをエンコーダーに渡す

経路を 1 本にすることで、「プレビューと書き出し結果の見た目が違う」問題を構造的に防ぐ。書き出しはリアルタイムである必要はなく、フレームを順番に確実に描くことを優先する。

この方針は、書き出しを自前の canvas で行うか Remotion に任せるかに関係なく守る（[ADR 0001](adr/0001-video-export.md)）。

### 描画・書き出し層は React から切り離す（ADR 0001 で A を採用した場合）

`src/renderer/` と `src/export/` はプレーンな TypeScript にする。React 側は canvas の生成・破棄と、再生位置などの状態を渡すだけにする。編集操作のたびに React の再レンダリングで描画ループを作り直さないためと、書き出しを Web Worker に移せる余地を残すためである。

### 写真の扱い

- 読み込んだ写真は `createImageBitmap()` でデコードして保持する。EXIF の向きは `imageOrientation: "from-image"` で反映する。
- 元画像がとても大きい場合は、書き出しサイズに合わせて縮小した `ImageBitmap` を作ってメモリを抑える。不要になったら `close()` で解放する。
- 写真はサーバーへ送らない。

### エフェクト

- 色味（明るさ・コントラスト・彩度・色温度・ビネット）とノイズは、画素単位の処理になる。プレビューでもリアルタイムに動かしたいため、WebGL2 のフラグメントシェーダーで実装する案を第一候補にする。
- グレインなど画素単位のエフェクトは解像度で見た目の粒度が変わる。プレビューと書き出しで揃えるため、基準解像度に対するスケールをパラメータとして渡す。
- ノイズはフレームごとに乱数のシードを変え、同じ時刻なら同じ結果になるようにする（書き出しの再現性のため）。
