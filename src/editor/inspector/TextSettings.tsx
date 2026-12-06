import * as stylex from "@stylexjs/stylex";
import { TEXT_FONT_SIZE_RANGE, TEXT_POSITION_PRESETS } from "../../project/texts.ts";
import { getSlideAt, getSlideStartTime } from "../../project/timeline.ts";
import type { Slide, TextDecoration, TextFont, TextOverlay } from "../../project/types.ts";
import { Button } from "../../ui/Button.tsx";
import { ColorField } from "../../ui/ColorField.tsx";
import { RangeField } from "../../ui/RangeField.tsx";
import { SegmentedControl } from "../../ui/SegmentedControl.tsx";
import { SelectField } from "../../ui/SelectField.tsx";
import { TextAreaField } from "../../ui/TextAreaField.tsx";
import { colors, radius, space } from "../../ui/tokens.stylex.ts";
import { playbackStore } from "../preview/playbackStore.ts";
import { projectStore, useProjectStore } from "../projectStore.ts";
import { InspectorSection } from "./InspectorSection.tsx";

const FONT_OPTIONS: readonly { value: TextFont; label: string }[] = [
  { value: "gothic", label: "ゴシック" },
  { value: "mincho", label: "明朝" },
];

const WEIGHT_OPTIONS: readonly { value: "regular" | "bold"; label: string }[] = [
  { value: "regular", label: "標準" },
  { value: "bold", label: "太字" },
];

const DECORATION_OPTIONS: readonly { value: TextDecoration; label: string }[] = [
  { value: "none", label: "なし" },
  { value: "shadow", label: "影" },
  { value: "outline", label: "縁取り" },
];

/** 動画全体に表示することを表す、表示する写真の選択肢の値 */
const ALL_SLIDES = "all";

/** 写真に重ねるテキストの一覧と、選択中のテキストの設定 */
export function TextSettings() {
  const texts = useProjectStore((state) => state.project.texts);
  const slides = useProjectStore((state) => state.project.slides);
  const selectedTextId = useProjectStore((state) => state.selectedTextId);
  const { addText, selectText } = projectStore.getState();
  const selected = texts.find((text) => text.id === selectedTextId);

  return (
    <InspectorSection title="テキスト">
      {texts.length > 0 && (
        <ul aria-label="テキスト一覧" {...stylex.props(styles.list)}>
          {texts.map((text) => (
            <li key={text.id}>
              <button
                type="button"
                aria-pressed={text.id === selectedTextId}
                onClick={() => {
                  selectText(text.id);
                  revealText(text, slides);
                }}
                {...stylex.props(styles.item)}
              >
                <span {...stylex.props(styles.itemText)}>{summarize(text.text)}</span>
                <span {...stylex.props(styles.itemScope)}>{describeScope(text, slides)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button size="sm" onClick={addText}>
        テキストを追加
      </Button>
      {selected && <TextFields text={selected} slides={slides} />}
    </InspectorSection>
  );
}

function TextFields({ text, slides }: { text: TextOverlay; slides: readonly Slide[] }) {
  const { updateText, removeText } = projectStore.getState();
  const update = (patch: Parameters<typeof updateText>[1]) => updateText(text.id, patch);

  const scopeOptions = [
    { value: ALL_SLIDES, label: "すべての写真" },
    ...slides.map((slide, i) => ({ value: slide.id, label: `${i + 1}枚目の写真` })),
  ];

  return (
    <div {...stylex.props(styles.fields)}>
      <TextAreaField label="内容" value={text.text} onChange={(value) => update({ text: value })} />
      <SelectField
        label="表示する写真"
        options={scopeOptions}
        value={text.slideId ?? ALL_SLIDES}
        onChange={(value) => {
          const slideId = value === ALL_SLIDES ? null : value;
          update({ slideId });
          revealText({ ...text, slideId }, slides);
        }}
      />
      <div role="group" aria-label="位置" {...stylex.props(styles.positions)}>
        {TEXT_POSITION_PRESETS.map((preset) => (
          <Button key={preset.id} size="sm" onClick={() => update({ x: 0.5, y: preset.y })}>
            {preset.label}
          </Button>
        ))}
      </div>
      <RangeField
        label="横の位置"
        min={0}
        max={1}
        step={0.01}
        value={text.x}
        format={formatPercent}
        onChange={(x) => update({ x })}
      />
      <RangeField
        label="縦の位置"
        min={0}
        max={1}
        step={0.01}
        value={text.y}
        format={formatPercent}
        onChange={(y) => update({ y })}
      />
      <RangeField
        label="文字の大きさ"
        {...TEXT_FONT_SIZE_RANGE}
        value={text.fontSize}
        onChange={(fontSize) => update({ fontSize })}
      />
      <ColorField label="文字の色" value={text.color} onChange={(color) => update({ color })} />
      <SegmentedControl
        label="書体"
        options={FONT_OPTIONS}
        value={text.font}
        onChange={(font) => update({ font })}
      />
      <SegmentedControl
        label="太さ"
        options={WEIGHT_OPTIONS}
        value={text.bold ? "bold" : "regular"}
        onChange={(weight) => update({ bold: weight === "bold" })}
      />
      <SegmentedControl
        label="装飾"
        options={DECORATION_OPTIONS}
        value={text.decoration}
        onChange={(decoration) => update({ decoration })}
      />
      <div {...stylex.props(styles.actions)}>
        <Button size="sm" variant="ghost" onClick={() => removeText(text.id)}>
          このテキストを削除
        </Button>
      </div>
    </div>
  );
}

/** 写真に結びついたテキストを選んだら、その写真が表示されるところへ移動する */
function revealText(text: Pick<TextOverlay, "slideId">, slides: readonly Slide[]) {
  if (text.slideId === null) return;
  const playback = playbackStore.getState();
  if (getSlideAt(slides, playback.currentTime)?.slide.id === text.slideId) return;
  const index = slides.findIndex((slide) => slide.id === text.slideId);
  if (index >= 0) playback.seek(getSlideStartTime(slides, index));
}

function summarize(text: string): string {
  const firstLine = text.split("\n").find((line) => line.trim().length > 0);
  return firstLine?.trim() ?? "（空のテキスト）";
}

function describeScope(text: TextOverlay, slides: readonly Slide[]): string {
  if (text.slideId === null) return "すべて";
  return `${slides.findIndex((slide) => slide.id === text.slideId) + 1}枚目`;
}

function formatPercent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

const styles = stylex.create({
  list: {
    display: "grid",
    gap: space.xs,
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
  item: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
    width: "100%",
    paddingBlock: space.xs,
    paddingInline: space.sm,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: {
      default: colors.border,
      ":is([aria-pressed=true])": colors.accent,
    },
    borderRadius: radius.sm,
    backgroundColor: {
      default: colors.background,
      ":hover": colors.surfaceRaised,
      ":is([aria-pressed=true])": colors.surfaceRaised,
    },
    outlineOffset: 2,
    outlineStyle: {
      default: "none",
      ":focus-visible": "solid",
    },
    outlineWidth: 2,
    outlineColor: colors.accent,
    color: colors.text,
    fontFamily: "inherit",
    fontSize: 12,
    textAlign: "start",
    cursor: "pointer",
  },
  itemText: {
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  itemScope: {
    flexShrink: 0,
    color: colors.textMuted,
    fontSize: 11,
  },
  fields: {
    display: "grid",
    gap: space.lg,
  },
  positions: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: space.xs,
  },
  actions: {
    display: "flex",
    justifyContent: "flex-end",
  },
});
