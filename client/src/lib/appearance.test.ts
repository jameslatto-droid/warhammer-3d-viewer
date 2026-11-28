import { describe, expect, it } from "vitest";
import { defaultAppearance, parseAppearance } from "./appearance";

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
});
