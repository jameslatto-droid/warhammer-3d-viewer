export const factionIds = [
  "neutral", "ultramarines", "blood-angels", "dark-angels", "necrons",
  "adeptus-mechanicus", "chaos", "orks", "tau",
] as const;

export type FactionId = typeof factionIds[number];

export const sceneryModes = ["day", "night"] as const;
export type SceneryMode = typeof sceneryModes[number];

type FactionTheme = {
  name: string;
  base: string;
  secondary: string;
  accent: string;
  text: string;
  muted: string;
  panelOpacity: number;
  borderMix: number;
  hoverMix: number;
  background: string;
  backgroundPosition: string;
  emblem: string[];
};

const common = {
  text: "#e6e9ee", muted: "#aeb9c8", backgroundPosition: "center",
  panelOpacity: 86, borderMix: 55, hoverMix: 38,
};

export const factions: Record<FactionId, FactionTheme> = {
  neutral: { ...common, name: "Neutral", base: "#14171d", secondary: "#4a5568", accent: "#c7d0dc", background: "/factions/neutral.png", emblem: ["m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"] },
  ultramarines: { ...common, name: "Ultramarines", base: "#0b141e", secondary: "#395a80", accent: "#d9b577", background: "/factions/ultramarines.png", emblem: ["M4 4h4v4a4 4 0 1 0 8 0V4h4v5a8 8 0 0 1-6 8v3h-4v-3a8 8 0 0 1-6-8z"] },
  "blood-angels": { ...common, name: "Blood Angels", base: "#1a0e13", secondary: "#822a3d", accent: "#e0b36c", background: "/factions/blood-angels.png", emblem: ["M12 2c2 4 5 6 5 10a5 5 0 0 1-10 0c0-4 3-6 5-10zM6 8 2 5v5l4 4m12-6 4-3v5l-4 4M8 19l4 3 4-3"] },
  "dark-angels": { ...common, name: "Dark Angels", base: "#0a1713", secondary: "#315846", accent: "#ded5b8", background: "/factions/dark-angels.png", emblem: ["M12 2v20m-3-5h6M12 2l3 4-3 9-3-9zM7 9 2 6v4l5 5m10-6 5-3v4l-5 5"] },
  necrons: { ...common, name: "Necrons", base: "#0a1511", secondary: "#286247", accent: "#91f69b", background: "/factions/necrons.png", emblem: ["M12 10c-6-1-5-8 0-8s6 7 0 8zm0 0v12M5 12h14m-11 3 4 3 4-3M5 9v6m14-6v6"] },
  "adeptus-mechanicus": { ...common, name: "Adeptus Mechanicus", base: "#1b100d", secondary: "#813d29", accent: "#e69a67", background: "/factions/adeptus-mechanicus.png", emblem: ["M12 2 14 4l2-.5 1 2.5 3 1-.5 3 2 2-2 2 .5 3-3 1-1 2.5-2-.5-2 2-2-2-2 .5L7 18l-3-1 .5-3-2-2 2-2L4 7l3-1 1-2.5 2 .5z", "M8 15v-5a4 4 0 0 1 8 0v5h-2v3h-4v-3zM10 11h.1m4 0h.1M12 7v10"] },
  chaos: { ...common, name: "Chaos", base: "#170f20", secondary: "#664679", accent: "#ceb27c", background: "/factions/chaos.png", emblem: ["M12 2v20M2 12h20M5 5l14 14m0-14L5 19M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3M5 9V5h4m6 0h4v4m0 6v4h-4m-6 0H5v-4"] },
  orks: { ...common, name: "Orks", base: "#171a10", secondary: "#586b33", accent: "#e2bc57", background: "/factions/orks.png", emblem: ["M3 7l4 3 2-4 3 2 3-2 2 4 4-3-2 12-7 3-7-3zM6 13l4 2m8-2-4 2M8 19v-4l3 3m5 1v-4l-3 3"] },
  tau: { ...common, name: "T'au", base: "#111b22", secondary: "#3d6579", accent: "#e9d8b8", background: "/factions/tau.png", emblem: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v6m-9 6 6-2m12 2-6-2"] },
};

export function getFactionSceneryUrl(faction: FactionId, mode: SceneryMode): string {
  return mode === "day" ? factions[faction].background : `/factions/${faction}-night.png`;
}

export function getFactionPreviewUrl(faction: FactionId, mode: SceneryMode): string {
  return `/faction-previews/${faction}${mode === "night" ? "-night" : ""}.jpg`;
}
