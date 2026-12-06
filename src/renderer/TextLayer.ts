import type { TextOverlay } from "../project/types.ts";
import { createProgram, getUniformLocation } from "./gl.ts";
import textLayerSource from "./shaders/textLayer.frag.glsl?raw";
import vertexSource from "./shaders/fullscreen.vert.glsl?raw";
import {
  buildFont,
  getOutlineColor,
  getShadowMetrics,
  getTextPassRect,
  hasVisibleText,
  layoutTextBlock,
  OUTLINE_WIDTH_RATIO,
  SHADOW_OPACITY,
  splitLines,
  toTextBounds,
  type PixelRect,
  type TextBlockLayout,
  type TextBounds,
} from "./textLayout.ts";

const UNIFORM_NAMES = ["source", "direction", "sigma", "offset", "tint", "tintColor"] as const;

type Uniforms = Record<(typeof UNIFORM_NAMES)[number], WebGLUniformLocation>;

/** 描画先のテクスチャとフレームバッファ */
interface RenderTarget {
  texture: WebGLTexture;
  framebuffer: WebGLFramebuffer;
}

/**
 * テキストを、乗算済みアルファのテクスチャにまとめて描く。
 * Canvas 2D は文字の形（グリフと縁取り）を画像にするためだけに使う。
 * 影のぼかしと、テキストを重ねる処理はシェーダー（textLayer.frag.glsl）で行う。
 * 表示するテキストと描画サイズが変わったときだけ描き直す。
 *
 * 返すテクスチャは WebGL の描画先と同じく、下の行から並ぶ（Canvas 2D の画像とは上下が逆）。
 */
export class TextLayer {
  readonly #gl: WebGL2RenderingContext;
  readonly #program: WebGLProgram;
  readonly #vao: WebGLVertexArrayObject;
  readonly #uniforms: Uniforms;
  /** 1 つのテキストの形を Canvas 2D から受け取るテクスチャ */
  readonly #glyphTexture: WebGLTexture;
  /** 横方向にぼかした途中の結果 */
  readonly #blurTarget: RenderTarget;
  /** すべてのテキストを重ねた結果 */
  readonly #resultTarget: RenderTarget;
  #canvas: OffscreenCanvas | null = null;
  #context: OffscreenCanvasRenderingContext2D | null = null;
  #width = 0;
  #height = 0;
  #key = "";
  #bounds: readonly TextBounds[] = [];

  constructor(gl: WebGL2RenderingContext) {
    this.#gl = gl;
    this.#program = createProgram(gl, vertexSource, textLayerSource);
    this.#vao = gl.createVertexArray();
    const program = this.#program;
    this.#uniforms = Object.fromEntries(
      UNIFORM_NAMES.map((name) => [name, getUniformLocation(gl, program, `u_${name}`)]),
    ) as Uniforms;
    this.#glyphTexture = createTexture(gl);
    this.#blurTarget = createRenderTarget(gl);
    this.#resultTarget = createRenderTarget(gl);
  }

  /**
   * `texts` を描いたテクスチャを返す。描くものがなければ null。
   * 自分のプログラムと描画先を使うため、呼んだあとは描画先・プログラム・viewport などを設定し直すこと。
   */
  update(texts: readonly TextOverlay[], width: number, height: number): WebGLTexture | null {
    const visible = texts.filter((text) => hasVisibleText(text.text));
    if (visible.length === 0) {
      // 範囲と一緒にキャッシュも捨てる（次に描くときに範囲を作り直す）
      this.#bounds = [];
      this.#key = "";
      return null;
    }

    const key = JSON.stringify([width, height, visible]);
    if (key === this.#key) return this.#resultTarget.texture;

    const gl = this.#gl;
    const frame = { width, height };
    const context = this.#getContext(width, height);
    // 描画先の確保でもテクスチャを bind するため、先にユニットを決める
    gl.activeTexture(gl.TEXTURE0);
    this.#resizeTargets(width, height);

    gl.useProgram(this.#program);
    gl.bindVertexArray(this.#vao);
    gl.viewport(0, 0, width, height);
    gl.uniform1i(this.#uniforms.source, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#resultTarget.framebuffer);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // 描いた順に重ねる（後のテキストの影は、前のテキストにも落ちる）
    this.#bounds = visible.map((text) => {
      context.clearRect(0, 0, width, height);
      const layout = drawGlyphs(context, text, width, height);
      this.#uploadGlyphs();
      const withShadow = text.decoration === "shadow";
      const rect = getTextPassRect(layout, withShadow, frame);
      if (rect.width > 0 && rect.height > 0) {
        if (withShadow) this.#drawShadow(layout, rect);
        this.#drawPass(this.#glyphTexture, this.#resultTarget, rect, { blend: true });
      }
      return toTextBounds(text.id, layout, frame);
    });

    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.#key = key;
    return this.#resultTarget.texture;
  }

  /** 直前に描いたテキストの範囲（描いた順） */
  get bounds(): readonly TextBounds[] {
    return this.#bounds;
  }

  dispose(): void {
    const gl = this.#gl;
    for (const target of [this.#blurTarget, this.#resultTarget]) {
      gl.deleteFramebuffer(target.framebuffer);
      gl.deleteTexture(target.texture);
    }
    gl.deleteTexture(this.#glyphTexture);
    gl.deleteVertexArray(this.#vao);
    gl.deleteProgram(this.#program);
    this.#canvas = null;
    this.#context = null;
    this.#key = "";
    this.#bounds = [];
  }

  /** 文字の形を横・縦の順にぼかし、下にずらして黒で塗る */
  #drawShadow(layout: TextBlockLayout, rect: PixelRect): void {
    const gl = this.#gl;
    const { sigma, offsetY } = getShadowMetrics(layout.fontPx);

    // 縦にぼかすときに範囲の外も読むため、前のテキストの結果が残らないよう全体を消す
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#blurTarget.framebuffer);
    gl.disable(gl.SCISSOR_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.#drawPass(this.#glyphTexture, this.#blurTarget, rect, {
      blend: false,
      direction: [1, 0],
      sigma,
    });
    // y は下から数えるため、上の画素を読むと影が下にずれる
    this.#drawPass(this.#blurTarget.texture, this.#resultTarget, rect, {
      blend: true,
      direction: [0, 1],
      sigma,
      offset: [0, offsetY],
      tintColor: [0, 0, 0, SHADOW_OPACITY],
    });
  }

  #drawPass(
    source: WebGLTexture,
    target: RenderTarget,
    rect: PixelRect,
    options: {
      blend: boolean;
      direction?: [number, number];
      sigma?: number;
      offset?: [number, number];
      /** 乗算済みの色。指定すると不透明度だけを使ってこの色で塗る */
      tintColor?: [number, number, number, number];
    },
  ): void {
    const gl = this.#gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(rect.x, rect.y, rect.width, rect.height);
    if (options.blend) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    } else {
      gl.disable(gl.BLEND);
    }

    gl.bindTexture(gl.TEXTURE_2D, source);
    gl.uniform2f(this.#uniforms.direction, ...(options.direction ?? [0, 0]));
    gl.uniform1f(this.#uniforms.sigma, options.sigma ?? 0);
    gl.uniform2f(this.#uniforms.offset, ...(options.offset ?? [0, 0]));
    gl.uniform1i(this.#uniforms.tint, options.tintColor ? 1 : 0);
    gl.uniform4f(this.#uniforms.tintColor, ...(options.tintColor ?? [0, 0, 0, 0]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  #uploadGlyphs(): void {
    const gl = this.#gl;
    gl.bindTexture(gl.TEXTURE_2D, this.#glyphTexture);
    // 描画先（フレームバッファ）と同じく下の行から並べる
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.#canvas!);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }

  #resizeTargets(width: number, height: number): void {
    if (width === this.#width && height === this.#height) return;
    const gl = this.#gl;
    for (const target of [this.#blurTarget, this.#resultTarget]) {
      gl.bindTexture(gl.TEXTURE_2D, target.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        target.texture,
        0,
      );
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw new Error("テキストの描画先を作成できません");
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.#width = width;
    this.#height = height;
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

/**
 * 描画バッファと同じ大きさで読み書きするテクスチャ。
 * ぼかしで間隔を広げて読むときは、線形補間で間を埋める。
 */
function createTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

function createRenderTarget(gl: WebGL2RenderingContext): RenderTarget {
  return { texture: createTexture(gl), framebuffer: gl.createFramebuffer() };
}

/** 1 つのテキストの文字の形（と縁取り）を描く。影は描かない */
function drawGlyphs(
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
  }

  context.fillStyle = text.color;
  lines.forEach((line, i) => {
    context.fillText(line, layout.centerX, layout.firstLineY + layout.lineHeight * i);
  });
  context.restore();
  return layout;
}
