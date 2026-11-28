import { describe, expect, it } from "vitest";
import { buildLibraryTree } from "./libraryHierarchy";
import { factionLandingLinks } from "./factionLanding";

describe("faction landing links", () => {
  it("uses real branches and counts, including named chapters, without inventing missing factions", () => {
    const models = [
      { driveId: "a", categoryId: null, name: "Captain", path: "40k/Imperium/Space Marines/Blood Angels/Captain" },
      { driveId: "b", categoryId: null, name: "Ork", path: "40k/Xenos/Orks/Ork" },
      { driveId: "c", categoryId: null, name: "Second Ork", path: "40k/Xenos/Orks/Second Ork" },
      { driveId: "d", categoryId: null, name: "Terrain", path: "Bases and Terrain/Terrain" },
    ];
    const links = factionLandingLinks(buildLibraryTree(models, [], null, "factions"));
    expect(links.chapters).toEqual([{ label: "Blood Angels", path: ["Warhammer 40,000", "Space Marines", "Blood Angels"], total: 1, emblem: "blood-angels" }]);
    expect(links.factions.find(item => item.label === "Orks")).toEqual({
      label: "Orks", path: ["Warhammer 40,000", "Orks"], total: 2, emblem: "orks",
    });
    expect(links.factions.some(item => item.label === "Necrons")).toBe(false);
    expect(links.games).toEqual([{ label: "Bases and Terrain", path: ["Bases and Terrain"], total: 1, emblem: "neutral" }]);
  });

  it("handles libraries without a Warhammer 40,000 branch", () => {
    expect(factionLandingLinks(buildLibraryTree([], [], null, "factions"))).toEqual({ chapters: [], factions: [], games: [] });
  });
});
