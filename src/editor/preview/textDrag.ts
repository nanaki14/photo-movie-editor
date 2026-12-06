import { TEXT_POSITION_PRESETS } from "../../project/texts.ts";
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

/** テキストの中心を吸い付かせる位置。横は中央、縦は位置のプリセット（上・中央・下） */
export const SNAP_TARGETS: { readonly x: readonly number[]; readonly y: readonly number[] } = {
  x: [0.5],
  y: TEXT_POSITION_PRESETS.map((preset) => preset.y),
};

/** 吸い付く距離（画面上の CSS ピクセル）。指では細かく合わせにくいため広げる */
const SNAP_DISTANCE_PX = { mouse: 8, touch: 14 } as const;

/** ドラッグ中に表示する補助線の位置（出力枠に対する比率）。なければ null */
export interface SnapGuides {
  x: number | null;
  y: number | null;
}

export const NO_SNAP_GUIDES: SnapGuides = { x: null, y: null };

/** `value` から `distance` 以内にある、いちばん近い吸い付く位置。なければ `value` のまま */
export function snapToTargets(value: number, targets: readonly number[], distance: number): number {
  let snapped = value;
  let best = distance;
  for (const target of targets) {
    const gap = Math.abs(target - value);
    if (gap <= best) {
      snapped = target;
      best = gap;
    }
  }
  return snapped;
}

/** 中心が吸い付く位置にちょうど重なっていれば、その補助線を返す */
export function getSnapGuides(center: NormalizedPoint): SnapGuides {
  return {
    x: findMatchingTarget(center.x, SNAP_TARGETS.x),
    y: findMatchingTarget(center.y, SNAP_TARGETS.y),
  };
}

function findMatchingTarget(value: number, targets: readonly number[]): number | null {
  return targets.find((target) => Math.abs(target - value) < 1e-9) ?? null;
}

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
 * `snapDistance`（出力枠に対する比率）を渡すと、その距離以内の吸い付く位置に合わせる。
 */
export function getDraggedCenter(
  pointer: NormalizedPoint,
  offset: NormalizedPoint,
  bounds: Pick<TextBounds, "extentWidth" | "extentHeight">,
  snapDistance: NormalizedPoint | null = null,
): NormalizedPoint {
  let x = pointer.x - offset.x;
  let y = pointer.y - offset.y;
  if (snapDistance) {
    x = snapToTargets(x, SNAP_TARGETS.x, snapDistance.x);
    y = snapToTargets(y, SNAP_TARGETS.y, snapDistance.y);
  }
  return {
    x: clampCenter(x, bounds.extentWidth, 1),
    y: clampCenter(y, bounds.extentHeight, 1),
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
 * 中心が中央や位置のプリセットに近づくと吸い付き、`onGuidesChange` で補助線の位置を知らせる。
 * Alt（Option）キーを押している間は吸い付かない。
 */
export function attachTextDrag(
  canvas: HTMLCanvasElement,
  getBounds: () => readonly TextBounds[],
  onGuidesChange: (guides: SnapGuides) => void = () => {},
): () => void {
  let drag: DragState | null = null;
  let guides = NO_SNAP_GUIDES;

  const setGuides = (next: SnapGuides) => {
    if (next.x === guides.x && next.y === guides.y) return;
    guides = next;
    onGuidesChange(next);
  };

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
    const rect = canvas.getBoundingClientRect();
    const distance =
      event.pointerType === "touch" ? SNAP_DISTANCE_PX.touch : SNAP_DISTANCE_PX.mouse;
    const snapDistance = event.altKey
      ? null
      : { x: distance / rect.width, y: distance / rect.height };
    const center = getDraggedCenter(point, drag.offset, drag.bounds, snapDistance);
    setGuides(getSnapGuides(center));
    projectStore.getState().moveText(drag.textId, center.x, center.y, drag.gestureId);
  };

  const endDrag = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag = null;
    setGuides(NO_SNAP_GUIDES);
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
