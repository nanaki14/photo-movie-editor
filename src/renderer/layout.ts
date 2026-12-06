import type { FitMode, Size, SlideMotion } from "../project/types.ts";

/** ゆっくり拡大・縮小するときの拡大率の変化量（1.0 → 1.1） */
export const MOTION_ZOOM_AMOUNT = 0.1;

/** 出力枠に対する写真の配置。枠の左上を原点、枠の幅・高さを 1 とした正規化座標 */
export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 写真を出力枠の中央に、`fit` の方法で収めたときの配置を返す */
export function computeFitRect(source: Size, target: Size, fit: FitMode): NormalizedRect {
  if (source.width <= 0 || source.height <= 0 || target.width <= 0 || target.height <= 0) {
    return { x: 0, y: 0, width: 1, height: 1 };
  }

  const scaleX = target.width / source.width;
  const scaleY = target.height / source.height;
  const scale = fit === "cover" ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY);

  const width = (source.width * scale) / target.width;
  const height = (source.height * scale) / target.height;
  return { x: (1 - width) / 2, y: (1 - height) / 2, width, height };
}

/**
 * スライドの進み具合 `progress`（0〜1）での拡大率。
 * 時刻から決まる値なので、プレビューと書き出しで同じ動きになる。
 */
export function getMotionScale(motion: SlideMotion, progress: number): number {
  const p = Math.min(1, Math.max(0, progress));
  switch (motion) {
    case "zoomIn":
      return 1 + MOTION_ZOOM_AMOUNT * p;
    case "zoomOut":
      return 1 + MOTION_ZOOM_AMOUNT * (1 - p);
    case "none":
      return 1;
  }
}

/** 配置を出力枠の中央を中心に `scale` 倍する */
export function scaleRectFromCenter(rect: NormalizedRect, scale: number): NormalizedRect {
  if (scale === 1) return rect;
  const width = rect.width * scale;
  const height = rect.height * scale;
  return {
    x: 0.5 + (rect.x - 0.5) * scale,
    y: 0.5 + (rect.y - 0.5) * scale,
    width,
    height,
  };
}
