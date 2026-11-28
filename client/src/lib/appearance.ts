import { z } from "zod";

export const appearanceStorageKey = "printlib_appearance_v1";
export const appearanceSchema = z.object({
  scheme: z.enum(["amber", "ocean", "jade", "violet"]),
  modelColor: z.string().regex(/^#[0-9a-f]{6}$/i),
  viewerBackground: z.string().regex(/^#[0-9a-f]{6}$/i),
  rendering: z.enum(["shaded", "studio", "wireframe"]),
  ground: z.boolean(),
  grid: z.boolean(),
});

export type Appearance = z.infer<typeof appearanceSchema>;
export const defaultAppearance: Appearance = {
  scheme: "amber",
  modelColor: "#e8a020",
  viewerBackground: "#171b22",
  rendering: "shaded",
  ground: true,
  grid: false,
};

export function parseAppearance(text: string): Appearance {
  return appearanceSchema.parse(JSON.parse(text));
}
