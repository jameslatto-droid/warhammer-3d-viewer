import { z } from "zod";
import { factionIds, sceneryModes } from "./factions";

export const appearanceStorageKey = "printlib_appearance_v1";
export const appearanceSchema = z.object({
  scheme: z.enum(["amber", "ocean", "jade", "violet"]),
  modelColor: z.string().regex(/^#[0-9a-f]{6}$/i),
  viewerBackground: z.string().regex(/^#[0-9a-f]{6}$/i),
  rendering: z.enum(["shaded", "studio", "wireframe"]),
  ground: z.boolean(),
  grid: z.boolean(),
  faction: z.enum(factionIds).default("neutral"),
  sceneryMode: z.enum(sceneryModes).default("night"),
  sceneryIntensity: z.number().min(0).max(100).default(80),
  sceneryBlur: z.number().min(0).max(12).default(0),
  sceneryFrost: z.number().min(0).max(100).default(0),
  sceneryByFaction: z.partialRecord(z.enum(factionIds), z.object({
    intensity: z.number().min(0).max(100),
    blur: z.number().min(0).max(12),
    frost: z.number().min(0).max(100).default(0),
    mode: z.enum(sceneryModes).default("night"),
  })).default({}),
  surfaceRadius: z.number().min(0).max(14).default(5),
  surfaceBorder: z.number().min(0).max(40).default(12),
  surfaceTint: z.number().min(0).max(25).default(6),
  surfaceBlur: z.number().min(0).max(32).default(20),
});

export type Appearance = z.infer<typeof appearanceSchema>;
export const defaultAppearance: Appearance = {
  scheme: "amber",
  modelColor: "#e8a020",
  viewerBackground: "#171b22",
  rendering: "shaded",
  ground: true,
  grid: false,
  faction: "neutral",
  sceneryMode: "night",
  sceneryIntensity: 80,
  sceneryBlur: 0,
  sceneryFrost: 0,
  sceneryByFaction: {},
  surfaceRadius: 5,
  surfaceBorder: 12,
  surfaceTint: 6,
  surfaceBlur: 20,
};

export function parseAppearance(text: string): Appearance {
  return appearanceSchema.parse(JSON.parse(text));
}

export function updateAppearancePreferences(current: Appearance, patch: Partial<Appearance>): Appearance {
  const next = { ...current, ...patch };
  if (patch.sceneryByFaction === undefined) {
    if (patch.faction && patch.faction !== current.faction) {
      const saved = current.sceneryByFaction[patch.faction];
      next.sceneryByFaction = {
        ...current.sceneryByFaction,
        [current.faction]: { intensity: current.sceneryIntensity, blur: current.sceneryBlur, frost: current.sceneryFrost, mode: current.sceneryMode },
      };
      next.sceneryIntensity = patch.sceneryIntensity ?? saved?.intensity ?? 80;
      next.sceneryBlur = patch.sceneryBlur ?? saved?.blur ?? 0;
      next.sceneryFrost = patch.sceneryFrost ?? saved?.frost ?? 0;
      next.sceneryMode = patch.sceneryMode ?? saved?.mode ?? defaultAppearance.sceneryMode;
    } else if (patch.sceneryIntensity !== undefined || patch.sceneryBlur !== undefined || patch.sceneryFrost !== undefined || patch.sceneryMode !== undefined) {
      next.sceneryByFaction = {
        ...current.sceneryByFaction,
        [current.faction]: { intensity: next.sceneryIntensity, blur: next.sceneryBlur, frost: next.sceneryFrost, mode: next.sceneryMode },
      };
    }
  }
  return appearanceSchema.parse(next);
}
