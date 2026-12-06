import type { TextBounds } from "../../renderer/textLayout.ts";
import { clampCenter } from "../../renderer/textLayout.ts";
import { projectStore } from "../projectStore.ts";
import { playbackStore } from "./playbackStore.ts";

/** 出力枠の左上を (0, 0)、右下を (1, 1) とする座標 */
export interface NormalizedPoint {
  x: number;
  y: number;
}

/** 小さい文字でもつかみやすいよう、当たり判定を広げる量（出力枠に対する比率） */
const HIT_PADDING = 0.01;

/** `point` にあるテキストのうち、いちばん手前（後に描いたもの）を返す */
export function hitTestText(
  bounds: readonly TextBounds[],
  point: NormalizedPoint,
): TextBounds | null {
  for (let i = bounds.length - 1; i >= 0; i--) {
    const b = bounds[i]!;
    if (
      point.x >= b.x - HIT_PADDING &&
      point.x <= b.x + b.width + HIT_PADDING &&
      point.y >= b.y - HIT_PADDING &&
      point.y <= b.y + b.height + HIT_PADDING
    ) {
      return b;
    }
  }
  return null;
}

/**
 * ドラッグ中のテキストの中心。
 * つかんだ位置とテキストの中心のずれ（`offset`）を保ち、描画と同じく出力枠に収まる範囲に丸める。
 * 丸めた位置を保存するので、保存した位置と描いた位置がずれない。
 */
export function getDraggedCenter(
  pointer: NormalizedPoint,
  offset: NormalizedPoint,
  bounds: Pick<TextBounds, "extentWidth" | "extentHeight">,
): NormalizedPoint {
  return {
    x: clampCenter(pointer.x - offset.x, bounds.extentWidth, 1),
    y: clampCenter(pointer.y - offset.y, bounds.extentHeight, 1),
  };
}

interface DragState {
  pointerId: number;
  textId: string;
  offset: NormalizedPoint;
  bounds: TextBounds;
  gestureId: string;
}

/**
 * プレビューの canvas で、テキストをつかんで動かせるようにする。
 * 当たり判定には、レンダラーが直前に描いたテキストの範囲を使う。戻り値は登録の解除。
 */
export function attachTextDrag(
  canvas: HTMLCanvasElement,
  getBounds: () => readonly TextBounds[],
): () => void {
  let drag: DragState | null = null;

  const toPoint = (event: PointerEvent): NormalizedPoint => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    };
  };

  const handlePointerDown = (event: PointerEvent) => {
    if (drag || event.button !== 0) return;
    const point = toPoint(event);
    const hit = hitTestText(getBounds(), point);
    if (!hit) return;

    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    // 再生中に動かすと、テキストが表示されない写真に切り替わってしまうため止める
    playbackStore.getState().pause();
    projectStore.getState().selectText(hit.id);
    drag = {
      pointerId: event.pointerId,
      textId: hit.id,
      offset: {
        x: point.x - (hit.x + hit.width / 2),
        y: point.y - (hit.y + hit.height / 2),
      },
      bounds: hit,
      gestureId: crypto.randomUUID(),
    };
  };

  const handlePointerMove = (event: PointerEvent) => {
    const point = toPoint(event);
    if (!drag) {
      canvas.style.cursor = hitTestText(getBounds(), point) ? "move" : "";
      return;
    }
    if (event.pointerId !== drag.pointerId) return;
    const center = getDraggedCenter(point, drag.offset, drag.bounds);
    projectStore.getState().moveText(drag.textId, center.x, center.y, drag.gestureId);
  };

  const endDrag = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag = null;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  };

  const handlePointerLeave = () => {
    if (!drag) canvas.style.cursor = "";
  };

  canvas.addEventListener("pointerdown", handlePointerDown);
  canvas.addEventListener("pointerleave", handlePointerLeave);
  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("lostpointercapture", endDrag);
  return () => {
    canvas.removeEventListener("pointerdown", handlePointerDown);
    canvas.removeEventListener("pointerleave", handlePointerLeave);
    canvas.removeEventListener("pointermove", handlePointerMove);
    canvas.removeEventListener("pointerup", endDrag);
    canvas.removeEventListener("pointercancel", endDrag);
    canvas.removeEventListener("lostpointercapture", endDrag);
  };
}
