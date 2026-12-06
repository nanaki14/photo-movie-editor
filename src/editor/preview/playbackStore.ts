import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";

interface PlaybackStore {
  /** 再生位置（秒） */
  currentTime: number;
  isPlaying: boolean;
  play: () => void;
  pause: () => void;
  seek: (time: number) => void;
}

/**
 * プレビューの再生状態。毎フレーム更新されるため、プロジェクトのストアとは分けて持つ。
 */
export const playbackStore = createStore<PlaybackStore>()((set) => ({
  currentTime: 0,
  isPlaying: false,
  play: () => set({ isPlaying: true }),
  pause: () => set({ isPlaying: false }),
  seek: (time) => set({ currentTime: Math.max(0, time) }),
}));

export function usePlaybackStore<T>(selector: (state: PlaybackStore) => T): T {
  return useStore(playbackStore, selector);
}
