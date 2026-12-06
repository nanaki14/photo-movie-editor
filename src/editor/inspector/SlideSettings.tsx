import * as stylex from "@stylexjs/stylex";
import { MAX_SLIDE_DURATION, MIN_SLIDE_DURATION } from "../../project/constants.ts";
import type { FitMode, SlideMotion } from "../../project/types.ts";
import { Button } from "../../ui/Button.tsx";
import { RangeField } from "../../ui/RangeField.tsx";
import { SegmentedControl } from "../../ui/SegmentedControl.tsx";
import { colors } from "../../ui/tokens.stylex.ts";
import { projectStore, useProjectStore } from "../projectStore.ts";
import { InspectorSection } from "./InspectorSection.tsx";

const FIT_OPTIONS: readonly { value: FitMode; label: string }[] = [
  { value: "cover", label: "埋める" },
  { value: "contain", label: "全体を表示" },
];

const MOTION_OPTIONS: readonly { value: SlideMotion; label: string }[] = [
  { value: "none", label: "なし" },
  { value: "zoomIn", label: "ズームイン" },
  { value: "zoomOut", label: "ズームアウト" },
];

/** 選択中のスライドの設定 */
export function SlideSettings() {
  // セレクターで新しいオブジェクトを作ると毎回再レンダリングされるため、参照が安定した値だけを選ぶ
  const slides = useProjectStore((state) => state.project.slides);
  const selectedSlideId = useProjectStore((state) => state.selectedSlideId);
  const { setSlideDuration, setSlideFit, setSlideMotion, setAllSlideMotions } =
    projectStore.getState();

  const index = slides.findIndex((slide) => slide.id === selectedSlideId);
  const slide = slides[index];
  if (!slide) {
    return (
      <InspectorSection title="選択中の写真">
        <p {...stylex.props(styles.hint)}>タイムラインで写真を選ぶと、1 枚ずつ設定できます</p>
      </InspectorSection>
    );
  }

  return (
    <InspectorSection title={`選択中の写真（${index + 1}枚目）`}>
      <RangeField
        label="表示する秒数"
        min={MIN_SLIDE_DURATION}
        max={MAX_SLIDE_DURATION}
        step={0.1}
        value={slide.duration}
        format={(value) => `${value.toFixed(1)}秒`}
        onChange={(duration) => setSlideDuration(slide.id, duration)}
      />
      <SegmentedControl
        label="収め方"
        options={FIT_OPTIONS}
        value={slide.fit}
        onChange={(fit) => setSlideFit(slide.id, fit)}
      />
      <SegmentedControl
        label="動き"
        options={MOTION_OPTIONS}
        value={slide.motion}
        onChange={(motion) => setSlideMotion(slide.id, motion)}
      />
      <div {...stylex.props(styles.actions)}>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setAllSlideMotions(slide.motion)}
          disabled={slides.every((s) => s.motion === slide.motion)}
        >
          動きをすべての写真に適用
        </Button>
      </div>
    </InspectorSection>
  );
}

const styles = stylex.create({
  actions: {
    display: "flex",
    justifyContent: "flex-end",
  },
  hint: {
    margin: 0,
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 1.7,
  },
});
