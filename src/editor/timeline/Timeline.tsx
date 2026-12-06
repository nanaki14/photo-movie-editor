import * as stylex from "@stylexjs/stylex";
import { Button } from "../../ui/Button.tsx";
import { colors, radius, space } from "../../ui/tokens.stylex.ts";
import { projectStore, useProjectStore } from "../projectStore.ts";
import { Thumbnail } from "./Thumbnail.tsx";

/** スライドを順番に並べた一覧 */
export function Timeline() {
  const slides = useProjectStore((state) => state.project.slides);
  const photos = useProjectStore((state) => state.project.photos);
  const bitmaps = useProjectStore((state) => state.bitmaps);
  const { removeSlide } = projectStore.getState();

  if (slides.length === 0) {
    return <p {...stylex.props(styles.empty)}>写真がまだありません</p>;
  }

  return (
    <ol role="list" aria-label="タイムライン" {...stylex.props(styles.list)}>
      {slides.map((slide, index) => {
        const name = photos[slide.photoId]?.name ?? "";
        return (
          <li key={slide.id} {...stylex.props(styles.item)}>
            <Thumbnail bitmap={bitmaps.get(slide.photoId)} label={name} />
            <div {...stylex.props(styles.meta)}>
              <span>{index + 1}</span>
              <span>{slide.duration.toFixed(1)}秒</span>
            </div>
            <Button
              variant="ghost"
              onClick={() => removeSlide(slide.id)}
              aria-label={`${index + 1}枚目を削除`}
            >
              削除
            </Button>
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
    overflowX: "auto",
    listStyle: "none",
  },
  item: {
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    gap: space.xs,
    padding: space.xs,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
  },
  meta: {
    display: "flex",
    justifyContent: "space-between",
    paddingInline: space.xs,
    color: colors.textMuted,
    fontSize: 12,
    fontVariantNumeric: "tabular-nums",
  },
  empty: {
    margin: 0,
    paddingBlock: space.xl,
    color: colors.textMuted,
    fontSize: 13,
    textAlign: "center",
  },
});
