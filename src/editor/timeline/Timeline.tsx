import * as stylex from "@stylexjs/stylex";
import { useState, type DragEvent } from "react";
import { getSlideStartTime } from "../../project/timeline.ts";
import { Button } from "../../ui/Button.tsx";
import { colors, radius, space } from "../../ui/tokens.stylex.ts";
import { playbackStore } from "../preview/playbackStore.ts";
import { projectStore, useProjectStore } from "../projectStore.ts";
import { Thumbnail } from "./Thumbnail.tsx";

/** タイムライン内のドラッグで運ぶデータの種類。ファイルのドロップと区別する */
const SLIDE_DRAG_TYPE = "application/x-photo-movie-slide";

/** スライドを順番に並べた一覧。選択・並べ替え・削除ができる */
export function Timeline() {
  const slides = useProjectStore((state) => state.project.slides);
  const photos = useProjectStore((state) => state.project.photos);
  const bitmaps = useProjectStore((state) => state.bitmaps);
  const selectedSlideId = useProjectStore((state) => state.selectedSlideId);
  const { removeSlide, selectSlide, moveSlide } = projectStore.getState();
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  if (slides.length === 0) {
    return <p {...stylex.props(styles.empty)}>写真がまだありません</p>;
  }

  const select = (slideId: string, index: number) => {
    selectSlide(slideId);
    playbackStore.getState().pause();
    playbackStore.getState().seek(getSlideStartTime(slides, index));
  };

  const handleDragOver = (e: DragEvent, slideId: string) => {
    if (!e.dataTransfer.types.includes(SLIDE_DRAG_TYPE)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDropTargetId(slideId);
  };

  const handleDrop = (e: DragEvent, index: number) => {
    const slideId = e.dataTransfer.getData(SLIDE_DRAG_TYPE);
    if (!slideId) return;
    e.preventDefault();
    setDropTargetId(null);
    moveSlide(slideId, index);
  };

  return (
    <ol role="list" aria-label="タイムライン" {...stylex.props(styles.list)}>
      {slides.map((slide, index) => {
        const name = photos[slide.photoId]?.name ?? "";
        const position = `${index + 1}枚目`;
        const isSelected = slide.id === selectedSlideId;
        return (
          <li
            key={slide.id}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(SLIDE_DRAG_TYPE, slide.id);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => handleDragOver(e, slide.id)}
            onDragLeave={() => setDropTargetId((id) => (id === slide.id ? null : id))}
            onDrop={(e) => handleDrop(e, index)}
            onDragEnd={() => setDropTargetId(null)}
            {...stylex.props(
              styles.item,
              isSelected && styles.selected,
              dropTargetId === slide.id && styles.dropTarget,
            )}
          >
            <button
              type="button"
              aria-pressed={isSelected}
              aria-label={`${position}を選択（${name}）`}
              onClick={() => select(slide.id, index)}
              {...stylex.props(styles.selectButton)}
            >
              <Thumbnail bitmap={bitmaps.get(slide.photoId)} label={name} />
            </button>
            <div {...stylex.props(styles.meta)}>
              <span>{index + 1}</span>
              <span>{slide.duration.toFixed(1)}秒</span>
            </div>
            <div {...stylex.props(styles.actions)}>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => moveSlide(slide.id, index - 1)}
                disabled={index === 0}
                aria-label={`${position}を前へ移動`}
              >
                ←
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => moveSlide(slide.id, index + 1)}
                disabled={index === slides.length - 1}
                aria-label={`${position}を後ろへ移動`}
              >
                →
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => removeSlide(slide.id)}
                aria-label={`${position}を削除`}
              >
                ×
              </Button>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const styles = stylex.create({
  list: {
    display: "flex",
    gap: space.sm,
    margin: 0,
    padding: 0,
    paddingBottom: space.xs,
    overflowX: "auto",
    listStyle: "none",
  },
  item: {
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    gap: space.xs,
    padding: space.xs,
    borderWidth: 2,
    borderStyle: "solid",
    borderColor: "transparent",
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
    cursor: "grab",
  },
  selected: {
    borderColor: colors.accent,
  },
  dropTarget: {
    borderColor: colors.textMuted,
    borderStyle: "dashed",
  },
  selectButton: {
    display: "block",
    padding: 0,
    borderWidth: 0,
    borderRadius: radius.sm,
    backgroundColor: "transparent",
    cursor: "pointer",
    outlineOffset: 2,
  },
  meta: {
    display: "flex",
    justifyContent: "space-between",
    paddingInline: space.xs,
    color: colors.textMuted,
    fontSize: 12,
    fontVariantNumeric: "tabular-nums",
  },
  actions: {
    display: "flex",
    justifyContent: "space-between",
  },
  empty: {
    margin: 0,
    paddingBlock: space.xl,
    color: colors.textMuted,
    fontSize: 13,
    textAlign: "center",
  },
});
