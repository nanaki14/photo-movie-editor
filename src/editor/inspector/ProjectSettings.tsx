import {
  DEFAULT_SLIDE_DURATION,
  MAX_SLIDE_DURATION,
  MIN_SLIDE_DURATION,
} from "../../project/constants.ts";
import type { AspectRatio } from "../../project/types.ts";
import { ColorField } from "../../ui/ColorField.tsx";
import { RangeField } from "../../ui/RangeField.tsx";
import { SegmentedControl } from "../../ui/SegmentedControl.tsx";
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
      <ColorField label="余白の色" value={backgroundColor} onChange={setBackgroundColor} />
    </InspectorSection>
  );
}
