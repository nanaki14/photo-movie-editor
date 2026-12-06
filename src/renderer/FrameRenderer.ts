import { getVisibleTexts } from "../project/texts.ts";
import { getFrameIndex, getSlideAt } from "../project/timeline.ts";
import type { Project } from "../project/types.ts";
import { createProgram, getUniformLocation, parseHexColor } from "./gl.ts";
import { computeFitRect, getMotionScale, scaleRectFromCenter } from "./layout.ts";
import fragmentSource from "./shaders/composite.frag.glsl?raw";
import vertexSource from "./shaders/fullscreen.vert.glsl?raw";
import type { TextBounds } from "./textLayout.ts";
import { TextLayer } from "./TextLayer.ts";

export type RenderTarget = HTMLCanvasElement | OffscreenCanvas;

/** photoId をキーにした、描画に使う画素データ */
export type PhotoSources = ReadonlyMap<string, TexImageSource>;

const UNIFORM_NAMES = [
  "photo",
  "hasPhoto",
  "photoRect",
  "background",
  "text",
  "hasText",
  "brightness",
  "contrast",
  "saturation",
  "temperature",
  "vignette",
  "grain",
  "grainSize",
  "pixelScale",
  "seed",
] as const;

type Uniforms = Record<(typeof UNIFORM_NAMES)[number], WebGLUniformLocation>;

/** 粒の大きさ（grainSize）の基準にする短辺のピクセル数 */
const GRAIN_REFERENCE_SHORT_SIDE = 1080;

interface CachedTexture {
  source: TexImageSource;
  texture: WebGLTexture;
}

/**
 * プロジェクトと時刻 t を受け取り、1 フレームを描く。
 * プレビューと書き出しの両方がこのクラスを使う。時刻は引数で受け取り、自分では時計を読まない。
 * 描画サイズは描画先 canvas の width / height に従う。
 */
export class FrameRenderer {
  readonly #gl: WebGL2RenderingContext;
  readonly #program: WebGLProgram;
  readonly #vao: WebGLVertexArrayObject;
  readonly #uniforms: Uniforms;
  readonly #textures = new Map<string, CachedTexture>();
  readonly #textLayer: TextLayer;

  constructor(canvas: RenderTarget) {
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
    }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error("WebGL2 を利用できません");
    this.#gl = gl;

    this.#program = createProgram(gl, vertexSource, fragmentSource);
    this.#vao = gl.createVertexArray();
    const program = this.#program;
    this.#uniforms = Object.fromEntries(
      UNIFORM_NAMES.map((name) => [name, getUniformLocation(gl, program, `u_${name}`)]),
    ) as Uniforms;
    this.#textLayer = new TextLayer(gl);
  }

  render(project: Project, time: number, sources: PhotoSources): void {
    const gl = this.#gl;
    const width = gl.drawingBufferWidth;
    const height = gl.drawingBufferHeight;

    this.#pruneTextures(project);

    // テキストは自分のプログラムと描画先で描くため、合成の準備より先に済ませる
    const textTexture = this.#textLayer.update(getVisibleTexts(project, time), width, height);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.#program);
    gl.bindVertexArray(this.#vao);
    gl.uniform3f(this.#uniforms.background, ...parseHexColor(project.backgroundColor));
    this.#setEffectUniforms(project, time, width, height);

    if (textTexture) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, textTexture);
      gl.uniform1i(this.#uniforms.text, 1);
      gl.uniform1i(this.#uniforms.hasText, 1);
    } else {
      gl.uniform1i(this.#uniforms.hasText, 0);
    }

    const current = getSlideAt(project.slides, time);
    const photo = current ? project.photos[current.slide.photoId] : undefined;
    const source = photo ? sources.get(photo.id) : undefined;

    if (current && photo && source) {
      const { slide, localTime } = current;
      const progress = slide.duration > 0 ? localTime / slide.duration : 0;
      const rect = scaleRectFromCenter(
        computeFitRect(photo, { width, height }, slide.fit),
        getMotionScale(slide.motion, progress),
      );
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.#getTexture(photo.id, source));
      gl.uniform1i(this.#uniforms.photo, 0);
      gl.uniform1i(this.#uniforms.hasPhoto, 1);
      gl.uniform4f(this.#uniforms.photoRect, rect.x, rect.y, rect.width, rect.height);
    } else {
      gl.uniform1i(this.#uniforms.hasPhoto, 0);
    }

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** 直前に描いたテキストの範囲（描いた順、後ろほど手前） */
  getTextBounds(): readonly TextBounds[] {
    return this.#textLayer.bounds;
  }

  dispose(): void {
    const gl = this.#gl;
    for (const { texture } of this.#textures.values()) gl.deleteTexture(texture);
    this.#textures.clear();
    this.#textLayer.dispose();
    gl.deleteVertexArray(this.#vao);
    gl.deleteProgram(this.#program);
  }

  #setEffectUniforms(project: Project, time: number, width: number, height: number): void {
    const gl = this.#gl;
    const { effects } = project;
    gl.uniform1f(this.#uniforms.brightness, effects.brightness);
    gl.uniform1f(this.#uniforms.contrast, effects.contrast);
    gl.uniform1f(this.#uniforms.saturation, effects.saturation);
    gl.uniform1f(this.#uniforms.temperature, effects.temperature);
    gl.uniform1f(this.#uniforms.vignette, effects.vignette);
    gl.uniform1f(this.#uniforms.grain, effects.grain);
    gl.uniform1f(this.#uniforms.grainSize, effects.grainSize);
    gl.uniform1f(this.#uniforms.pixelScale, Math.min(width, height) / GRAIN_REFERENCE_SHORT_SIDE);
    // プレビューのシーク位置（frame / fps）と書き出しの時刻（区間の中央）が同じフレーム番号になる
    gl.uniform1ui(this.#uniforms.seed, getFrameIndex(time, project.fps));
  }

  #getTexture(photoId: string, source: TexImageSource): WebGLTexture {
    const cached = this.#textures.get(photoId);
    if (cached?.source === source) return cached.texture;

    const gl = this.#gl;
    const texture = cached?.texture ?? gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    // 大きな写真を縮小表示するため、ミップマップでエイリアシングを抑える
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.#textures.set(photoId, { source, texture });
    return texture;
  }

  /** プロジェクトから消えた写真のテクスチャを解放する */
  #pruneTextures(project: Project): void {
    for (const [photoId, { texture }] of this.#textures) {
      if (!(photoId in project.photos)) {
        this.#gl.deleteTexture(texture);
        this.#textures.delete(photoId);
      }
    }
  }
}
