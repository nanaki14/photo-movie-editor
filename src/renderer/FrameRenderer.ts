import { getSlideAt } from "../project/timeline.ts";
import type { Project } from "../project/types.ts";
import { createProgram, getUniformLocation, parseHexColor } from "./gl.ts";
import { computeFitRect } from "./layout.ts";
import fragmentSource from "./shaders/composite.frag.glsl?raw";
import vertexSource from "./shaders/fullscreen.vert.glsl?raw";

export type RenderTarget = HTMLCanvasElement | OffscreenCanvas;

/** photoId をキーにした、描画に使う画素データ */
export type PhotoSources = ReadonlyMap<string, TexImageSource>;

interface CachedTexture {
  source: TexImageSource;
  texture: WebGLTexture;
}

/** このブラウザで WebGL2 を使えるか */
export function isWebGL2Supported(): boolean {
  try {
    return new OffscreenCanvas(1, 1).getContext("webgl2") !== null;
  } catch {
    return false;
  }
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
  readonly #uniforms: {
    photo: WebGLUniformLocation;
    hasPhoto: WebGLUniformLocation;
    photoRect: WebGLUniformLocation;
    background: WebGLUniformLocation;
  };
  readonly #textures = new Map<string, CachedTexture>();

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
    this.#uniforms = {
      photo: getUniformLocation(gl, this.#program, "u_photo"),
      hasPhoto: getUniformLocation(gl, this.#program, "u_hasPhoto"),
      photoRect: getUniformLocation(gl, this.#program, "u_photoRect"),
      background: getUniformLocation(gl, this.#program, "u_background"),
    };
  }

  render(project: Project, time: number, sources: PhotoSources): void {
    const gl = this.#gl;
    const width = gl.drawingBufferWidth;
    const height = gl.drawingBufferHeight;

    this.#pruneTextures(project);

    gl.viewport(0, 0, width, height);
    gl.useProgram(this.#program);
    gl.bindVertexArray(this.#vao);
    gl.uniform3f(this.#uniforms.background, ...parseHexColor(project.backgroundColor));

    const current = getSlideAt(project.slides, time);
    const photo = current ? project.photos[current.slide.photoId] : undefined;
    const source = photo ? sources.get(photo.id) : undefined;

    if (current && photo && source) {
      const rect = computeFitRect(photo, { width, height }, current.slide.fit);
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

  dispose(): void {
    const gl = this.#gl;
    for (const { texture } of this.#textures.values()) gl.deleteTexture(texture);
    this.#textures.clear();
    gl.deleteVertexArray(this.#vao);
    gl.deleteProgram(this.#program);
  }

  #getTexture(photoId: string, source: TexImageSource): WebGLTexture {
    const cached = this.#textures.get(photoId);
    if (cached?.source === source) return cached.texture;

    const gl = this.#gl;
    const texture = cached?.texture ?? gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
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
