import * as stylex from "@stylexjs/stylex";
import type { AspectRatio } from "../../project/types.ts";
import { ColorField } from "../../ui/ColorField.tsx";
import { SegmentedControl } from "../../ui/SegmentedControl.tsx";
import { colors } from "../../ui/tokens.stylex.ts";
import { projectStore, useProjectStore } from "../projectStore.ts";
import { SLIDE_DURATION_CHOICES } from "../slideDuration.ts";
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

  return (
    <InspectorSection title="動画">
      <SegmentedControl
        label="縦横比"
        options={ASPECT_RATIO_OPTIONS}
        value={aspectRatio}
        onChange={setAspectRatio}
      />
      {hasSlides && (
        <div>
          {/* 秒数がそろっていないときは、どれも選ばれていない状態にする */}
          <SegmentedControl
            label="すべての写真の秒数"
            options={SLIDE_DURATION_CHOICES}
            value={uniformDuration === null ? "" : String(uniformDuration)}
            onChange={(duration) => setAllSlideDurations(Number(duration))}
          />
          {uniformDuration === null && (
            <p {...stylex.props(styles.hint)}>写真ごとに秒数が異なります</p>
          )}
        </div>
      )}
      <ColorField label="余白の色" value={backgroundColor} onChange={setBackgroundColor} />
    </InspectorSection>
  );
}

const styles = stylex.create({
  hint: {
    marginTop: 6,
    marginBottom: 0,
    color: colors.textMuted,
    fontSize: 12,
  },
});
