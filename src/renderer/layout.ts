import type { FitMode, Size } from "../project/types.ts";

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
