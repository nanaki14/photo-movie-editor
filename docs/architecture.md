# 技術構成と設計方針

## 技術スタック

| 用途                   | 採用                                                    | 備考                                                           |
| ---------------------- | ------------------------------------------------------- | -------------------------------------------------------------- |
| ビルド / 開発サーバー  | [Vite](https://vite.dev/) 8                             |                                                                |
| UI                     | React 19                                                |                                                                |
| スタイリング           | [StyleX](https://stylexjs.com/)                         | `@stylexjs/unplugin` の Vite アダプターでビルド時に CSS を生成 |
| アイコン               | [Lucide](https://lucide.dev/)（`lucide-react`）         | アイコンだけのボタンには `aria-label` を付ける                 |
| 型チェック             | TypeScript 7                                            | `tsc -b`（tsconfig は app / node の project references 構成）  |
| Lint                   | [oxlint](https://oxc.rs/docs/guide/usage/linter.html)   | 設定: `.oxlintrc.json`                                         |
| フォーマット           | [oxfmt](https://oxc.rs/docs/guide/usage/formatter.html) | 設定: `.oxfmtrc.json`                                          |
| 状態管理               | [zustand](https://zustand.docs.pmnd.rs/)                | React の外（描画ループ）からも読めるよう vanilla ストアで使う  |
| 単体テスト             | [Vitest](https://vitest.dev/)                           | `src/**/*.test.ts`                                             |
| E2E テスト             | [Playwright](https://playwright.dev/)                   | インストール済みの Google Chrome で本番ビルドを確認する        |
| パッケージマネージャー | pnpm                                                    | バージョンは `package.json` の `packageManager` で固定         |
| 描画・エフェクト       | WebGL2 + GLSL ES 3.00                                   | フィルター類を含むエフェクトはすべて GLSL                      |
| 動画の書き出し         | WebCodecs + [Mediabunny](https://mediabunny.dev/)       | [ADR 0001](adr/0001-video-export.md)                           |
| プロジェクトの保存     | IndexedDB（自動保存）                                   | [ADR 0002](adr/0002-project-autosave.md)                       |
| 公開                   | Cloudflare Workers（静的アセットのみ）                  | `cf deploy dist`。設定は `cloudflare.config.ts`                |

## ディレクトリ構成

```
src/
├── main.tsx                # エントリーポイント
├── app/                    # アプリの組み立て（ルートコンポーネント、グローバル CSS）
├── project/                # データモデルと純粋な操作。React・DOM に依存しない
│   ├── types.ts            #   Project / Slide / Photo / TextOverlay などの型
│   ├── constants.ts        #   選べる秒数、出力解像度などの定数
│   ├── operations.ts       #   プロジェクトを変更する純粋関数（新しいオブジェクトを返す）
│   ├── timeline.ts         #   合計時間、時刻 t のスライド、再生位置の計算
│   ├── effects.ts          #   エフェクトの範囲・プリセット
│   ├── texts.ts            #   テキストの初期値・値の正規化・時刻 t に表示するテキスト
│   └── photo.ts            #   写真を保持するときの縮小率
├── renderer/               # 時刻 t のフレームを WebGL2 で描く層。React に依存しない
│   ├── FrameRenderer.ts
│   ├── TextLayer.ts        #   テキストの形を Canvas 2D で描き、影を付けて 1 枚のテクスチャにまとめる
│   ├── textLayout.ts       #   テキストの配置・書体の計算
│   ├── layout.ts           #   cover / contain の配置計算、ズームの拡大率
│   ├── gl.ts               #   WebGL のヘルパー
│   └── shaders/            #   GLSL（`?raw` で読み込む）。合成（composite）とテキストの重ね・影（textLayer）
├── export/                 # フレームを動画にエンコードする層。React に依存しない
│   ├── exportVideo.ts      #   描画 → エンコード → mux の流れ、進捗とキャンセル
│   └── outputFormat.ts     #   エンコードできる形式の選択（MP4 / H.264 優先、WebM にフォールバック）
├── editor/                 # エディタ UI（React）とその状態
│   ├── Editor.tsx          #   画面全体のレイアウト
│   ├── projectStore.ts     #   編集中のプロジェクトのストア（zustand）
│   ├── photoDecoder.ts     #   画像ファイル → ImageBitmap
│   ├── slideDuration.ts    #   表示秒数の表記と選択肢
│   ├── export/             #   書き出しボタンと進捗ダイアログ
│   ├── history/            #   元に戻す・やり直す（履歴、ボタン、キーボードショートカット）
│   ├── persistence/        #   プロジェクトの自動保存と復元（IndexedDB）
│   ├── inspector/          #   右側の設定パネル（動画全体・選択中の写真・テキスト・エフェクト）
│   ├── preview/            #   プレビュー canvas と描画ループ、再生状態、再生コントロール、テキストのドラッグ
│   └── timeline/           #   写真の追加、スライド一覧（選択・並べ替え・削除）
└── ui/                     # ドメインを知らない汎用 UI 部品（Button、RangeField など）と StyleX のデザイントークン
e2e/                        # Playwright の E2E テスト
```

### 依存の向き

```
app → editor → export → renderer → project
         └──────────────────────────→ ui
```

- 矢印の向きにだけ import できる（`editor` は `export`・`renderer`・`project`・`ui` を使える）。逆向きの import はしない。
- `project`・`renderer`・`export` は React・zustand・StyleX に依存しない。Web Worker やテストからそのまま使えるようにするためである。
- `ui` はドメイン（`project` など）を知らない汎用部品に限る。
- これらは `.oxlintrc.json` の `no-restricted-imports`（`overrides`）で検査している。違反すると `pnpm lint` が失敗する。

### 置き場所のルール

- 新しい機能は、まず「どの層の責務か」で置き場所を決める。UI の機能は `editor/` の下に機能ごとのディレクトリ（`preview/`、`timeline/` など）を作る。
- `utils/`・`helpers/`・`common/` のような何でも入るディレクトリは作らない。関数は使う層の中に、内容が分かる名前のファイルで置く。
- 単体テストは対象ファイルの隣に `*.test.ts` として置く（Vitest、`src/**/*.test.ts`）。対象は React・DOM に依存しないロジック。UI と描画結果は `e2e/` で確認する。
- 写真の画素データ（`ImageBitmap`）はシリアライズできないため `Project` に入れず、`editor` のストアで `photoId` をキーに持つ。

### 命名

- React コンポーネントのファイルは `PascalCase.tsx`、クラスを公開するファイルは `PascalCase.ts`、それ以外は `camelCase.ts`。
- StyleX の `defineVars` は `*.stylex.ts` に置く（StyleX の制約）。
- import にはパスの拡張子（`.ts` / `.tsx`）を付ける。

## 設計方針

### 1 つの描画経路をプレビューと書き出しで共有する

プロジェクトのデータと時刻 `t` を渡すと 1 フレームを描く、という関数（またはクラス）を `src/renderer/` に置き、プレビューと書き出しの両方から使う。

- プレビュー: `requestAnimationFrame` で現在時刻を進めながら、画面上の canvas に描く
- 書き出し: 出力解像度の `OffscreenCanvas` に、フレームごとに描いてエンコーダーに渡す。フレーム i で描く時刻は区間 `[i / fps, (i + 1) / fps)` の中央（`getFrameSampleTime`）にし、スライドの境界で浮動小数点の誤差により前後のスライドが混ざらないようにする

経路を 1 本にすることで、「プレビューと書き出し結果の見た目が違う」問題を構造的に防ぐ。書き出しはリアルタイムである必要はなく、フレームを順番に確実に描くことを優先する。

書き出しは WebCodecs でエンコードし、Mediabunny で MP4 / WebM に mux する（[ADR 0001](adr/0001-video-export.md)）。出力形式は実行時にエンコードできるかを確かめて選ぶ（MP4 / H.264 を優先し、使えなければ WebM の VP9・VP8・AV1）。書き出し中はモーダルダイアログで編集操作を止め、書き出し対象のプロジェクトや写真が途中で変わらないようにする。

書き出した動画は、完成するまで全体をメモリに持つ（`BufferTarget` と、Web で再生しやすいよう moov を先頭に置く `fastStart: "in-memory"`）。1〜2 秒の写真を数十枚並べる用途（数分以内）を想定している。これより長い動画に対応する場合は、`StreamTarget` でファイルへ直接書き出す方式を検討する。

### 描画・書き出し層は React から切り離す

`src/renderer/` と `src/export/` はプレーンな TypeScript にする。React 側は canvas の生成・破棄と、再生位置などの状態を渡すだけにする。編集操作のたびに React の再レンダリングで描画ループを作り直さないためと、書き出しを Web Worker に移せる余地を残すためである。

### 写真の動き（ズーム）

- スライドごとに `motion`（なし・ズームイン・ズームアウト）を持つ。新しく追加した写真は「なし」。
- 拡大率はスライドの進み具合（`localTime / duration`）だけから決め（1.0〜1.1 倍、`src/renderer/layout.ts`）、時計は読まない。プレビューと書き出しで同じ動きになる。
- cover / contain で決めた配置を、出力枠の中央を中心に拡大する。contain では余白が狭まっていく。

### 元に戻す・やり直す

- `Project` は不変オブジェクトなので、履歴は過去・現在・未来の `Project` を並べて持つ（`src/editor/history/history.ts`）。上限は 100 操作。
- プロジェクトを変える操作は、すべてストアの `update` を通して履歴に記録する。スライダーや色の入力のように細かく続く操作は、同じ種類（`key`）の変更が 1 秒以内に続いたら 1 回の操作にまとめる。
- 選択状態（スライド・テキスト）と再生位置は履歴に入れない。元に戻して消えたスライド・テキストの選択は解除する。
- 写真の画素データ（`ImageBitmap`）は、履歴のどこからも参照されなくなったときに解放する。削除した写真を元に戻したときに表示できるようにするためである。
- キーボードは Cmd+Z / Shift+Cmd+Z（Mac）、Ctrl+Z / Ctrl+Y（その他）。文字の入力欄では入力欄の取り消しを優先し、モーダルダイアログ（書き出し中）が開いているあいだは動かさない。

### プロジェクトの保存

- 編集中のプロジェクトは IndexedDB に自動で保存し、次に開いたときに復元する（[ADR 0002](adr/0002-project-autosave.md)）。
- 写真は元の画像データ（`Blob`）を保存する。そのためストアは画素データ（`bitmaps`）と一緒に元の画像データ（`sources`）も持ち、同じ規則（履歴のどこからも参照されなくなったら手放す）で管理する。
- 保存データは `parseSavedProject` でプロジェクトの操作を通して検証してから使う。保存形式を変えたら `SAVED_PROJECT_VERSION` を上げる。
- 保存データは、利用者が編集するまで書き換えない。
  - 復元しているあいだはエディタを操作できないようにする（`inert`）。復元中の編集で保存データが置き換わるのを防ぐため。
  - 自動保存は復元が終わってから始める。復元に失敗した場合も、空のプロジェクトで保存データを上書きしない。
  - 写真の元の画像データがない・デコードできない場合も、スライドとテキストは残す（一時的な失敗で失わないため）。画面には余白の色で表示し、復元できなかったことをヘッダーに出す。
- 保存できないとき（IndexedDB が使えない、容量不足）はコンソールにエラーを出さず、ヘッダーに状態を表示して編集を続けられるようにする。

### 写真の扱い

- 読み込んだ写真は `createImageBitmap()` でデコードして保持する。EXIF の向きは `imageOrientation: "from-image"` で反映する。
- 元画像が大きい場合は縮小して保持し、メモリを抑える。上限は短辺 2160px・長辺 4096px（`src/project/photo.ts`）。短辺の上限は、出力の長辺 1920px を cover で埋めても拡大にならない大きさから決めている。不要になったら `close()` で解放する。
- デコードは同時に 3 ファイルまでにする（大量の写真を一度に追加したときのメモリの急増を防ぐ）。
- 写真はサーバーへ送らない（ブラウザ内の IndexedDB にだけ保存する）。

### エフェクトは GLSL に任せる

- 色味（明るさ・コントラスト・彩度・色温度）、周辺減光、フィルムグレインは、すべて `src/renderer/shaders/composite.frag.glsl` で実装する。CSS `filter` や Canvas 2D の `ctx.filter` は使わない。ブラウザ間で見た目を揃え、プレビューと書き出しで同じ処理を通すためである。
- エフェクトは動画全体に 1 組（`Project.effects`）。値の範囲・何もしない値・プリセットは `src/project/effects.ts` にまとめる。
- 処理の順番: 写真（または余白の色）→ 色味の調整 → 周辺減光 → グレイン。
  - 明るさ（露出）・色温度・彩度はリニア空間で、コントラストは sRGB 空間で調整する。
  - グレインは整数ハッシュ（PCG）で作る。`sin` を使うハッシュは GPU によって精度が変わり、見た目がずれるため使わない。
- グレインの粒の大きさは、短辺 1080px を基準にした倍率（`u_pixelScale`）を掛けて、プレビューと書き出しで同じ見た目にする。プレビューの描画バッファが小さく粒が 1px 未満になる場合は、1px の粒にしたうえで、複数の粒を平均したときと同じ強さに弱める。
- グレインは中間調で強く、黒・白に近づくほど弱める（端で片側だけクリップされて明るさがずれないようにする）。
- 周辺減光は縦横比を補正しない（出力枠に沿った楕円形）。
- グレインの乱数の種はフレーム番号（`getFrameIndex`）にする。書き出しはフレーム区間の中央の時刻で描くため、プレビューの同じフレームと同じ粒になる。
- シェーダーは `.glsl` ファイルで管理し、Vite の `?raw` インポートで文字列として読み込む。各ファイルの 1 行目は `#version 300 es` にする。
- シェーダーのコンパイルエラーは実行時にしか分からない。型チェックやビルドが通っても描画できるとは限らないため、変更したら `pnpm test:e2e` で描画とコンソールを確認する。

### テキスト

- テキスト（`Project.texts`）は動画全体、または 1 枚の写真（`slideId`）に結びつけて表示する。写真を削除すると、その写真だけのテキストも削除する。時刻ごとに表示するテキストは `getVisibleTexts`（`src/project/texts.ts`）で決める。
- 文字の形（グリフと縁取り）だけを Canvas 2D（`OffscreenCanvas`）で描き、乗算済みアルファのテクスチャとして WebGL に渡す（`src/renderer/TextLayer.ts`）。Canvas 2D の `shadowBlur` や `ctx.filter` は使わない。
- 影はシェーダー（`src/renderer/shaders/textLayer.frag.glsl`）で作る。
  - テキストを 1 つずつ、文字の形を横・縦の順にガウスぼかしし、下にずらして黒（不透明度 0.6）で塗る。ぼかしの標準偏差とずれは文字の大きさに比例する（`getShadowMetrics`）。
  - テキストは描いた順に「影 → 文字」と重ねて 1 枚のテクスチャにまとめる。後のテキストの影は、前のテキストにも落ちる。
  - 処理する範囲は、文字の部分にぼかしとずれの分を足した矩形に絞る（`getTextPassRect`、WebGL の scissor）。
  - まとめたテクスチャは WebGL の描画先と同じく下の行から並ぶため、合成のシェーダーでは上下を反転して読む。
- 位置・大きさは出力枠に対する比率と、短辺 1080px を基準にしたピクセル数で持ち、描画解像度に合わせて拡大・縮小する。はみ出す位置は出力枠の内側へずらす。
- 自動では折り返さず、改行だけで行を分ける。測った文字幅で折り返すと、解像度によって折り返し位置が変わり、プレビューと書き出しで行がずれるためである。
- 合成の順番: 写真 → 色味の調整 → 周辺減光 → テキスト → グレイン。テキストには色味の調整と周辺減光をかけず（モノクロのプリセットでも文字の色は変わらない）、グレインは写真と同じようにかけてなじませる。
- フォントは Web フォントを読み込まず、端末に入っている日本語フォント（ゴシック・明朝）を使う。読み込み待ちが不要になる代わりに、端末によって字形が変わる。Web フォントを使う場合は、`document.fonts.load()` の完了を待ってから描く。
- テキストのテクスチャは、表示するテキストと描画サイズが変わったときだけ描き直す。
- プレビューでテキストをつかんで動かせる（`src/editor/preview/textDrag.ts`）。当たり判定には、レンダラーが直前に描いたテキストの範囲（`FrameRenderer.getTextBounds()`）を使い、editor 側で文字幅を測り直さない。つかんだ位置と中心のずれを保ち、描画と同じく出力枠に収まる位置に丸めて保存する。1 回のドラッグは 1 回の操作として元に戻せる。
  - 中心が横の中央や、縦の位置のプリセット（上・中央・下）に近づくと、その位置に吸い付く。吸い付く距離は画面上のピクセルで決める（マウス 8px、タッチ 14px）。Alt（Option）キーを押している間は吸い付かない。
  - 吸い付いている間は、プレビューの上に補助線を DOM で重ねる。補助線は描画経路を通らないため、書き出す動画には入らない。
