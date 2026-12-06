import * as stylex from "@stylexjs/stylex";
import { getTotalDuration } from "../../project/timeline.ts";
import { Button } from "../../ui/Button.tsx";
import { colors, space } from "../../ui/tokens.stylex.ts";
import { useProjectStore } from "../projectStore.ts";
import { playbackStore, usePlaybackStore } from "./playbackStore.ts";

export function PlaybackControls() {
  const totalDuration = useProjectStore((state) => getTotalDuration(state.project.slides));
  const fps = useProjectStore((state) => state.project.fps);
  const currentTime = usePlaybackStore((state) => Math.min(state.currentTime, totalDuration));
  const isPlaying = usePlaybackStore((state) => state.isPlaying);
  // アクションは不変なので購読せずに取り出す（再生中の毎フレーム再レンダリングを避ける）
  const { play, pause, seek } = playbackStore.getState();
  const disabled = totalDuration <= 0;

  return (
    <div {...stylex.props(styles.root)}>
      <Button
        variant="primary"
        onClick={isPlaying ? pause : play}
        disabled={disabled}
        aria-label={isPlaying ? "一時停止" : "再生"}
      >
        {isPlaying ? "一時停止" : "再生"}
      </Button>
      <input
        type="range"
        aria-label="再生位置"
        min={0}
        max={totalDuration}
        step={1 / fps}
        value={currentTime}
        disabled={disabled}
        onChange={(e) => seek(e.currentTarget.valueAsNumber)}
        {...stylex.props(styles.seekBar)}
      />
      <span {...stylex.props(styles.time)}>
        {formatSeconds(currentTime)} / {formatSeconds(totalDuration)}
      </span>
    </div>
  );
}

/** 秒数を「分:秒.1桁」で表す（例: 0:03.5） */
function formatSeconds(seconds: number): string {
  const tenths = Math.round(seconds * 10);
  const minutes = Math.floor(tenths / 600);
  const rest = (tenths % 600) / 10;
  return `${minutes}:${rest.toFixed(1).padStart(4, "0")}`;
}

const styles = stylex.create({
  root: {
    display: "flex",
    alignItems: "center",
    gap: space.md,
    paddingBlock: space.sm,
  },
  seekBar: {
    flexGrow: 1,
    accentColor: colors.accent,
  },
  time: {
    minWidth: 96,
    color: colors.textMuted,
    fontSize: 13,
    fontVariantNumeric: "tabular-nums",
    textAlign: "right",
  },
});
