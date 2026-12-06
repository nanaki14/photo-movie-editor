import * as stylex from "@stylexjs/stylex";
import { Pause, Play } from "lucide-react";
import { getFrameCount, getTotalDuration } from "../../project/timeline.ts";
import { Button } from "../../ui/Button.tsx";
import { colors, space } from "../../ui/tokens.stylex.ts";
import { useProjectStore } from "../projectStore.ts";
import { playbackStore, usePlaybackStore } from "./playbackStore.ts";

export function PlaybackControls() {
  const totalDuration = useProjectStore((state) => getTotalDuration(state.project.slides));
  const fps = useProjectStore((state) => state.project.fps);
  const currentTime = usePlaybackStore((state) => Math.min(state.currentTime, totalDuration));
  const isPlaying = usePlaybackStore((state) => state.isPlaying);
  // アクションは不変なので購読しない
  const { play, pause, seek } = playbackStore.getState();
  const disabled = totalDuration <= 0;
  const timeText = `${formatSeconds(currentTime)} / ${formatSeconds(totalDuration)}`;

  return (
    <div {...stylex.props(styles.root)}>
      <Button
        variant="primary"
        size="icon"
        onClick={isPlaying ? pause : play}
        disabled={disabled}
        aria-label={isPlaying ? "一時停止" : "再生"}
        title={isPlaying ? "一時停止" : "再生"}
      >
        {isPlaying ? (
          <Pause size={18} fill="currentColor" aria-hidden />
        ) : (
          // 三角形は重心が左に寄って見えるため、少し右へずらす
          <Play size={18} fill="currentColor" aria-hidden {...stylex.props(styles.playIcon)} />
        )}
      </Button>
      {/* 小数の step は丸め誤差が出るため、フレーム単位の整数で扱う */}
      <input
        type="range"
        aria-label="再生位置"
        aria-valuetext={timeText}
        min={0}
        max={getFrameCount(totalDuration, fps)}
        step={1}
        value={Math.round(currentTime * fps)}
        disabled={disabled}
        onChange={(e) => seek(e.currentTarget.valueAsNumber / fps)}
        {...stylex.props(styles.seekBar)}
      />
      <span {...stylex.props(styles.time)}>{timeText}</span>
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
  playIcon: {
    marginLeft: 2,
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
