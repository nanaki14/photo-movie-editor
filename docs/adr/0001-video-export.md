# ADR 0001: 動画の書き出し方式

- ステータス: **採用**（A: Canvas / WebGL + WebCodecs + Mediabunny）
- 日付: 2026-12-06（提案・採用とも）

## 背景

写真を 1〜2 秒ごとに切り替え、テキストを重ね、ノイズ（グレイン）と色味調整をかけた動画を書き出したい。条件は次のとおり。

- バックエンドを持たず、書き出しまでブラウザ内で完結させる
- ノイズ・色味は画素単位の処理で、プレビューでもリアルタイムに動かしたい
- プレビューと書き出し結果の見た目を一致させたい

候補は 2 つ。

- **A. 自前の Canvas / WebGL 描画 + WebCodecs + [Mediabunny](https://mediabunny.dev/)**
- **B. [Remotion](https://www.remotion.dev/)**（プレビューに `@remotion/player`、書き出しに `@remotion/web-renderer`）

## 調べた事実（2026-12-06 時点）

### Remotion のブラウザ内書き出し（`@remotion/web-renderer` 4.0.548）

- `renderMediaOnWeb()` などの API は v4.0.491 から stable。対応ブラウザは Chrome 94+、Firefox 130+、Safari 26+。（[Client-side rendering](https://www.remotion.dev/docs/client-side-rendering)）
- 仕組みはスクリーンショットではない。DOM のレイアウトを読み取り、canvas 上に描き直す。`<canvas>`・`<img>`・`<svg>` の画素はそのまま取り込まれる。（[How it works](https://www.remotion.dev/docs/client-side-rendering/how-it-works)）
- 主な制限（[Limitations](https://www.remotion.dev/docs/client-side-rendering/limitations)）:
  - CSS `filter`（contrast・saturate など）は使えるが、**Safari / WebKit では非対応**
  - JS の `FontFace` API だけで追加したフォントは非対応。`writing-mode`（縦書き）も非対応
  - `backdrop-filter`、大半の `background-*` プロパティは非対応。明記されていないスタイルは非対応扱い
  - 書き出しは 1 本ずつで並列化されない。タブがバックグラウンドに回ると遅くなる
- エンコードには内部で WebCodecs と Mediabunny を使っている（npm の依存関係で確認）。

### Remotion のライセンスとテレメトリー

- 個人（商用含む）、従業員 3 人以下の営利組織、非営利団体は無料。4 人以上は Company License が必要（[LICENSE.md](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md)、[FAQ](https://www.remotion.dev/docs/license/faq)）。Remotion 5.0 に向けたライセンス改定の PR が出ている（未マージ）。
- `renderMediaOnWeb()` は**テレメトリーを必ず送信し、無効にできない**。送信内容はドメイン、エンドユーザーの IP アドレス、書き出しの成否。プライバシーポリシーへの記載が求められている（[Telemetry](https://www.remotion.dev/docs/telemetry)）。

### WebCodecs と Mediabunny

- `VideoEncoder` は Chrome/Edge 94+、Firefox 130+（デスクトップのみ。Android 版 Firefox は非対応）、Safari 16.4+（iOS も同じ）で使える。`AudioEncoder` は Safari 26 から。（[MDN browser-compat-data](https://github.com/mdn/browser-compat-data/blob/main/api/VideoEncoder.json)）
- エンコードできるコーデックはブラウザごとに違う。H.264 が最も広く使えるが、実行時に `VideoEncoder.isConfigSupported()` で確認する必要がある（[MDN: Codec selection](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API/Codec_selection)）。
- Mediabunny は MPL-2.0 で依存パッケージなし。MP4 / WebM などに書き出せる。`CanvasSource` に canvas を渡し、フレームごとに `add(timestamp, duration)` を呼ぶとエンコードと mux まで行う。音声も `AudioBufferSource` で追加できる（[Media sources](https://mediabunny.dev/guide/media-sources)）。

## 比較

| 観点               | A. Canvas + WebCodecs + Mediabunny                           | B. Remotion                                                     |
| ------------------ | ------------------------------------------------------------ | --------------------------------------------------------------- |
| ブラウザ完結       | できる                                                       | できる                                                          |
| ノイズ・色味       | WebGL シェーダーでそのまま実装し、プレビューと書き出しで共用 | 結局 `<canvas>`（WebGL）で描くことになり、Remotion の利点が薄い |
| Safari             | VideoEncoder は 16.4+ で使える                               | Safari 26+ が必要。CSS filter は Safari で効かない              |
| テキスト           | canvas に自前で描く（折り返し・縁取りを実装する手間がある）  | React / CSS で書ける（ただし FontFace API・縦書きは不可）       |
| タイムライン・再生 | 再生ループ・シークを自前で作る                               | `<Player>` で再生・シーク UI が手に入る                         |
| 外部通信           | なし                                                         | 書き出しごとにテレメトリーを送信（無効化不可）                  |
| ライセンス         | Mediabunny は MPL-2.0                                        | 個人なら無料。4 人以上の組織では有料                            |
| 依存の大きさ       | 小さい                                                       | Remotion 一式                                                   |

## 決定: A（Canvas / WebGL + WebCodecs + Mediabunny）

オーナーの判断で推奨案の A を採用した。あわせて、**明るさ・コントラスト・彩度などのフィルター類を含め、エフェクトはすべて GLSL（WebGL2 のフラグメントシェーダー）で実装する**。CSS `filter` や Canvas 2D の `ctx.filter` は使わない。

理由:

1. **主要なエフェクトが canvas 描画になる。** ノイズと色味は WebGL シェーダーで描くのが自然で、その時点で Remotion の「DOM を動画にする」部分はほとんど使わない。Remotion もエンコードには同じ Mediabunny を使っており、A はその下の層を直接使う形になる。
2. **Safari で同じ見た目を出しやすい。** B で CSS filter を使うと Safari の書き出しで効かない。A はシェーダーなのでブラウザ間の差が出にくい。
3. **外部通信をゼロにできる。** 「バックエンドを持たない」方針に対して、B は書き出しのたびにエンドユーザーの IP をテレメトリーとして送る。
4. **ライセンスの前提が変わっても影響を受けない。** 個人開発のうちは B も無料だが、体制が変わると有料になり、5.0 に向けた改定も検討されている。

A のコストとして、再生ループ・シーク、canvas でのテキスト描画（折り返し・縁取り・影）を自前で作る必要がある。写真のスライドショーという用途なら規模は大きくない、と見込んでいる。

### 見直す条件

次の場合は B（Remotion）を再検討する。

- テキストのレイアウトやアニメーションを CSS で凝りたくなった場合
- 書き出し対象が Chrome 中心で、テレメトリー送信を許容できる場合

## 守ること

- **プレビューと書き出しは同じ描画経路を使う**（[architecture.md](../architecture.md)）。「時刻 t のフレームを描く」処理を 1 つにし、書き出し専用の描画を別に作らない。
- 書き出し前に `VideoEncoder.isConfigSupported()` で対応状況を確認し、MP4（H.264）が使えなければ WebM（VP9 など）に切り替える。使えるものがなければ、その旨を表示する。
- 写真・テキスト・エフェクトのデータモデルは描画方式に依存させない。将来 B に移る場合もそのまま使えるようにする。
- 音声（BGM）は扱わない。書き出す動画は映像トラックのみとする。

## 未確認の事項

- ブラウザごとにエンコードできるコーデックの正確な一覧（H.264 / VP9 / AV1）。実装時に主要ブラウザで `isConfigSupported()` の結果を確認する。
- 4K など大きな解像度で書き出すときの速度とメモリ使用量。
