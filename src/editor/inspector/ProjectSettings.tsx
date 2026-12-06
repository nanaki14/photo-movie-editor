import * as stylex from "@stylexjs/stylex";
import { useId } from "react";
import {
  DEFAULT_SLIDE_DURATION,
  MAX_SLIDE_DURATION,
  MIN_SLIDE_DURATION,
} from "../../project/constants.ts";
import type { AspectRatio } from "../../project/types.ts";
import { RangeField } from "../../ui/RangeField.tsx";
import { SegmentedControl } from "../../ui/SegmentedControl.tsx";
import { colors, radius, space } from "../../ui/tokens.stylex.ts";
import { projectStore, useProjectStore } from "../projectStore.ts";
import { InspectorSection } from "./InspectorSection.tsx";

const ASPECT_RATIO_OPTIONS: readonly { value: AspectRatio; label: string }[] = [
  { value: "9:16", label: "9:16" },
  { value: "4:5", label: "4:5" },
  { value: "1:1", label: "1:1" },
  { value: "16:9", label: "16:9" },
];

/** 動画全体の設定 */
export function ProjectSettings() {
  const aspectRatio = useProjectStore((state) => state.project.aspectRatio);
  const backgroundColor = useProjectStore((state) => state.project.backgroundColor);
  const uniformDuration = useProjectStore((state) => {
    const durations = new Set(state.project.slides.map((slide) => slide.duration));
    return durations.size === 1 ? [...durations][0]! : null;
  });
  const hasSlides = useProjectStore((state) => state.project.slides.length > 0);
  const { setAspectRatio, setAllSlideDurations, setBackgroundColor } = projectStore.getState();
  const colorId = useId();

  return (
    <InspectorSection title="動画">
      <SegmentedControl
        label="縦横比"
        options={ASPECT_RATIO_OPTIONS}
        value={aspectRatio}
        onChange={setAspectRatio}
      />
      {hasSlides && (
        <RangeField
          label="すべての写真の秒数"
          min={MIN_SLIDE_DURATION}
          max={MAX_SLIDE_DURATION}
          step={0.1}
          value={uniformDuration ?? DEFAULT_SLIDE_DURATION}
          format={(value) => (uniformDuration === null ? "個別に設定中" : `${value.toFixed(1)}秒`)}
          onChange={setAllSlideDurations}
        />
      )}
      <div {...stylex.props(styles.colorField)}>
        <label htmlFor={colorId} {...stylex.props(styles.colorLabel)}>
          余白の色
        </label>
        <input
          id={colorId}
          type="color"
          value={backgroundColor}
          onChange={(e) => setBackgroundColor(e.currentTarget.value)}
          {...stylex.props(styles.colorInput)}
        />
      </div>
    </InspectorSection>
  );
}

const styles = stylex.create({
  colorField: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  colorLabel: {
    color: colors.textMuted,
    fontSize: 12,
  },
  colorInput: {
    width: 40,
    height: 24,
    padding: 0,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colors.border,
    borderRadius: radius.sm,
    backgroundColor: "transparent",
    cursor: "pointer",
  },
});
