import type { TextOverlay } from "../project/types.ts";
import {
  buildFont,
  getOutlineColor,
  hasVisibleText,
  layoutTextBlock,
  OUTLINE_WIDTH_RATIO,
  SHADOW_BLUR_RATIO,
  SHADOW_OFFSET_RATIO,
  splitLines,
  toTextBounds,
  type TextBlockLayout,
  type TextBounds,
} from "./textLayout.ts";

/**
 * テキストを Canvas 2D で画像にし、WebGL のテクスチャとして持つ。
 * Canvas 2D は文字の形（グリフ・縁取り・影）を描くためだけに使い、合成と色の処理はシェーダーで行う。
 * 表示するテキストと描画サイズが変わったときだけ描き直す。
 */
export class TextLayer {
  readonly #gl: WebGL2RenderingContext;
  #canvas: OffscreenCanvas | null = null;
  #context: OffscreenCanvasRenderingContext2D | null = null;
  #texture: WebGLTexture | null = null;
  #key = "";
  #bounds: readonly TextBounds[] = [];

  constructor(gl: WebGL2RenderingContext) {
    this.#gl = gl;
  }

  /** `texts` を描いたテクスチャを返す。描くものがなければ null */
  update(texts: readonly TextOverlay[], width: number, height: number): WebGLTexture | null {
    const visible = texts.filter((text) => hasVisibleText(text.text));
    if (visible.length === 0) {
      // 範囲と一緒にキャッシュも捨てる（次に描くときに範囲を作り直す）
      this.#bounds = [];
      this.#key = "";
      return null;
    }

    const key = JSON.stringify([width, height, visible]);
    if (key === this.#key && this.#texture) return this.#texture;

    const context = this.#getContext(width, height);
    context.clearRect(0, 0, width, height);
    this.#bounds = visible.map((text) =>
      toTextBounds(text.id, drawText(context, text, width, height), { width, height }),
    );

    const gl = this.#gl;
    this.#texture ??= gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.#texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    // シェーダーでは乗算済みアルファとして合成する
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.#canvas!);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    // 描画バッファと同じ大きさなので、拡大・縮小はしない
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.#key = key;
    return this.#texture;
  }

  /** 直前に描いたテキストの範囲（描いた順） */
  get bounds(): readonly TextBounds[] {
    return this.#bounds;
  }

  dispose(): void {
    if (this.#texture) this.#gl.deleteTexture(this.#texture);
    this.#texture = null;
    this.#canvas = null;
    this.#context = null;
    this.#key = "";
    this.#bounds = [];
  }

  #getContext(width: number, height: number): OffscreenCanvasRenderingContext2D {
    if (!this.#canvas || !this.#context) {
      this.#canvas = new OffscreenCanvas(width, height);
      const context = this.#canvas.getContext("2d");
      if (!context) throw new Error("テキストの描画に Canvas 2D を利用できません");
      this.#context = context;
    } else if (this.#canvas.width !== width || this.#canvas.height !== height) {
      // サイズを変えると描画状態もリセットされる
      this.#canvas.width = width;
      this.#canvas.height = height;
    }
    return this.#context;
  }
}

function drawText(
  context: OffscreenCanvasRenderingContext2D,
  text: TextOverlay,
  width: number,
  height: number,
): TextBlockLayout {
  const lines = splitLines(text.text);
  // 先に大きさを決めるため、基準サイズで測ってから倍率を掛ける
  const { fontPx: provisionalPx } = layoutTextBlock(text, lines.length, 0, { width, height });
  context.font = buildFont(text, provisionalPx);
  const blockWidth = Math.max(...lines.map((line) => context.measureText(line).width));
  const layout = layoutTextBlock(text, lines.length, blockWidth, { width, height });
  const { fontPx } = layout;

  context.save();
  context.font = buildFont(text, fontPx);
  context.textAlign = "center";
  context.textBaseline = "middle";

  if (text.decoration === "outline") {
    // 角が尖らないよう丸く結ぶ。縁取りを先に描き、文字で内側半分を覆う
    context.lineJoin = "round";
    context.lineWidth = fontPx * OUTLINE_WIDTH_RATIO * 2;
    context.strokeStyle = getOutlineColor(text.color);
    lines.forEach((line, i) => {
      context.strokeText(line, layout.centerX, layout.firstLineY + layout.lineHeight * i);
    });
  } else if (text.decoration === "shadow") {
    // 影の大きさは canvas の変換を受けないため、描画解像度のピクセルで指定する
    context.shadowColor = "rgba(0, 0, 0, 0.6)";
    context.shadowBlur = fontPx * SHADOW_BLUR_RATIO;
    context.shadowOffsetY = fontPx * SHADOW_OFFSET_RATIO;
  }

  context.fillStyle = text.color;
  lines.forEach((line, i) => {
    context.fillText(line, layout.centerX, layout.firstLineY + layout.lineHeight * i);
  });
  context.restore();
  return layout;
}
