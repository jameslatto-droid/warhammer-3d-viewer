import { describe, expect, it } from "vitest";
import { defaultAppearance, parseAppearance, updateAppearancePreferences } from "./appearance";

describe("saved appearance", () => {
  it("restores custom colours and rendering controls", () => {
    const preferences = { ...defaultAppearance, scheme: "jade", modelColor: "#aAbBcC", rendering: "studio", grid: true };
    expect(parseAppearance(JSON.stringify(preferences))).toEqual(preferences);
  });

  it("rejects unsupported rendering and invalid colours", () => {
    for (const patch of [{ modelColor: "red" }, { viewerBackground: "#fff" }, { rendering: "unknown" }, { grid: "true" }]) {
      expect(() => parseAppearance(JSON.stringify({ ...defaultAppearance, ...patch }))).toThrow();
    }
  });

  it("migrates existing preferences without changing viewer settings", () => {
    const { faction, sceneryIntensity, sceneryBlur, ...oldPreferences } = defaultAppearance;
    expect(parseAppearance(JSON.stringify({ ...oldPreferences, rendering: "studio" }))).toEqual({
      ...defaultAppearance, rendering: "studio",
    });
  });

  it("rejects unknown factions and out-of-range scenery settings", () => {
    for (const patch of [{ faction: "unknown" }, { sceneryIntensity: 101 }, { sceneryBlur: -1 }]) {
      expect(() => parseAppearance(JSON.stringify({ ...defaultAppearance, ...patch }))).toThrow();
    }
  });

  it("remembers scenery separately for each faction and migrates existing settings", () => {
    const old = parseAppearance(JSON.stringify({ ...defaultAppearance, faction: "orks", sceneryIntensity: 45, sceneryBlur: 3, sceneryByFaction: undefined }));
    const neutral = updateAppearancePreferences(old, { faction: "neutral" });
    expect([neutral.sceneryIntensity, neutral.sceneryBlur]).toEqual([80, 0]);
    const adjusted = updateAppearancePreferences(neutral, { sceneryIntensity: 72 });
    const restored = updateAppearancePreferences(adjusted, { faction: "orks" });
    expect([restored.sceneryIntensity, restored.sceneryBlur]).toEqual([45, 3]);
    expect(updateAppearancePreferences(restored, { faction: "neutral" }).sceneryIntensity).toBe(72);
    expect(updateAppearancePreferences(restored, defaultAppearance)).toEqual(defaultAppearance);
  });

  it("remembers frost per faction and treats older saved settings as unfrosted", () => {
    const legacy = parseAppearance(JSON.stringify({ ...defaultAppearance, sceneryFrost: undefined, sceneryByFaction: { orks: { intensity: 50, blur: 2 } } }));
    expect(legacy.sceneryFrost).toBe(0);
    const frosted = updateAppearancePreferences(legacy, { sceneryFrost: 60 });
    const orks = updateAppearancePreferences(frosted, { faction: "orks" });
    expect([orks.sceneryIntensity, orks.sceneryFrost]).toEqual([50, 0]);
    expect(updateAppearancePreferences(orks, { faction: "neutral" }).sceneryFrost).toBe(60);
    expect(() => updateAppearancePreferences(defaultAppearance, { sceneryFrost: 101 })).toThrow();
  });

  it("defaults older scenery preferences to night without changing their other settings", () => {
    const old = {
      ...defaultAppearance, faction: "orks", sceneryMode: undefined,
      sceneryIntensity: 45, sceneryBlur: 3, sceneryFrost: 20,
      sceneryByFaction: { orks: { intensity: 45, blur: 3, frost: 20 } },
    };
    const migrated = parseAppearance(JSON.stringify(old));
    expect([migrated.sceneryMode, migrated.sceneryByFaction.orks?.mode]).toEqual(["night", "night"]);
    expect([migrated.sceneryIntensity, migrated.sceneryBlur, migrated.sceneryFrost]).toEqual([45, 3, 20]);
    expect(() => parseAppearance(JSON.stringify({ ...old, sceneryMode: "dusk" }))).toThrow();
  });

  it("preserves explicitly saved day choices while unconfigured themes default to night", () => {
    const savedDay = parseAppearance(JSON.stringify({
      ...defaultAppearance, sceneryMode: "day",
      sceneryByFaction: { neutral: { intensity: 80, blur: 0, frost: 0, mode: "day" } },
    }));
    const orks = updateAppearancePreferences(savedDay, { faction: "orks" });
    expect(orks.sceneryMode).toBe("night");
    expect(updateAppearancePreferences(orks, { faction: "neutral" }).sceneryMode).toBe("day");
    expect(updateAppearancePreferences(savedDay, defaultAppearance).sceneryMode).toBe("night");
  });

  it("remembers day or night independently for each faction without resetting scenery controls", () => {
    const neutral = updateAppearancePreferences(defaultAppearance, { sceneryMode: "night", sceneryIntensity: 72, sceneryFrost: 30 });
    const orks = updateAppearancePreferences(neutral, { faction: "orks" });
    expect([orks.sceneryMode, orks.sceneryIntensity, orks.sceneryFrost]).toEqual(["night", 80, 0]);
    const orksNight = updateAppearancePreferences(orks, { sceneryMode: "night", sceneryBlur: 2 });
    const restored = updateAppearancePreferences(orksNight, { faction: "neutral" });
    expect([restored.sceneryMode, restored.sceneryIntensity, restored.sceneryFrost]).toEqual(["night", 72, 30]);
    const neutralDay = updateAppearancePreferences(restored, { sceneryMode: "day" });
    expect([neutralDay.sceneryIntensity, neutralDay.sceneryFrost]).toEqual([72, 30]);
    const restoredOrks = updateAppearancePreferences(neutralDay, { faction: "orks" });
    expect([restoredOrks.sceneryMode, restoredOrks.sceneryBlur]).toEqual(["night", 2]);
  });

  it("rejects invalid surface and saved faction settings", () => {
    for (const patch of [{ surfaceBlur: 33 }, { surfaceBorder: -1 }, { sceneryByFaction: { orks: { intensity: 101, blur: 0 } } }]) {
      expect(() => updateAppearancePreferences(defaultAppearance, patch)).toThrow();
    }
  });
});
