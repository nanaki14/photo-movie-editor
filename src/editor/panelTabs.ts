/** スマホ（compact）の下部パネルで切り替える表示 */
export type PanelTab = "photos" | "text" | "effects" | "video";

export const PANEL_TABS: readonly { value: PanelTab; label: string }[] = [
  { value: "photos", label: "写真" },
  { value: "text", label: "テキスト" },
  { value: "effects", label: "エフェクト" },
  { value: "video", label: "動画" },
];
