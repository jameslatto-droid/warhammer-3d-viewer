import { describe, expect, it } from "vitest";
import { warhammerBrowsePath } from "./warhammerHierarchy";

describe("Warhammer faction browsing", () => {
  it("brings chapters above unit types without changing original paths", () => {
    const model = { name: "Blood Angel Captain", path: "40k/Imperium/Space Marines/chapters/Blood Angels/Kit" };
    expect(warhammerBrowsePath(model)).toEqual([
      "Warhammer 40,000", "Space Marines", "Blood Angels", "Characters & HQ",
    ]);
    expect(model.path).toBe("40k/Imperium/Space Marines/chapters/Blood Angels/Kit");
  });

  it("does not invent a chapter or clan from generic models", () => {
    expect(warhammerBrowsePath({ name: "Rhino", path: "40k/Imperium/Space Marines/06_Transport/Rhino" })).toEqual([
      "Warhammer 40,000", "Space Marines", "Other / unassigned chapter", "Vehicles",
    ]);
    expect(warhammerBrowsePath({ name: "Ork Warboss", path: "40k/Xenos/Orks/01_HQ/Ork Warboss" })).toEqual([
      "Warhammer 40,000", "Orks", "Other / unassigned clan", "Characters & HQ",
    ]);
    expect(warhammerBrowsePath({ name: "Ultramarines successor squad", path: "40k/Imperium/Space Marines/02_Troops/Kit" })?.[2])
      .toBe("Other / unassigned chapter");
    expect(warhammerBrowsePath({ name: "Kit", path: "40k/Imperium/Space Marines/Ultramarines Successors/Kit" })?.[2])
      .toBe("Other / unassigned chapter");
  });

  it("uses explicit clan and legion labels", () => {
    expect(warhammerBrowsePath({ name: "Goffs Boyz", path: "40k/Xenos/Orks/02_Troops/Kit" })).toEqual([
      "Warhammer 40,000", "Orks", "Goffs", "Infantry & troops",
    ]);
    expect(warhammerBrowsePath({ name: "Kit", path: "40k/Chaos/Chaos Space Marines/08_Chapters/Iron Warriors/Kit" })?.[2])
      .toBe("Iron Warriors");
  });

  it("keeps games and scales separate and normalizes known faction synonyms", () => {
    expect(warhammerBrowsePath({ path: "Specialist Games/Epic/Imperial Guard/Vehicles/Kit" })).toEqual([
      "Epic Scale", "Astra Militarum", "Vehicles",
    ]);
    expect(warhammerBrowsePath({ path: "40k/Epic Scale/Space Marines/Vehicles/Kit" })?.[0]).toBe("Epic Scale");
    expect(warhammerBrowsePath({ path: "Horus Heresy - 30k/Mechanicum/Kit" })?.slice(0, 2))
      .toEqual(["Horus Heresy (30k)", "Mechanicum"]);
    expect(warhammerBrowsePath({ path: "Specialist Games/Adeptus Titanicus/Warlord Titan/Kit" }))
      .toEqual(["Specialist Games", "Adeptus Titanicus", "Warlord Titan"]);
    expect(warhammerBrowsePath({ path: "Bases and Terrain/Terrain/Buildings and Ruins/Kit" }))
      .toEqual(["Bases and Terrain", "Terrain", "Buildings and Ruins"]);
  });

  it("does not treat a kit name as a faction folder or classify unrelated libraries", () => {
    expect(warhammerBrowsePath({ name: "Kit", path: "40k/Xenos/Kit" })).toEqual([
      "Warhammer 40,000", "Other / unassigned faction", "Other / unassigned type",
    ]);
    expect(warhammerBrowsePath({ path: "Personal/Orks/Kit" })).toBeNull();
  });

  it("uses the last folder for provisional direct-file groups", () => {
    expect(warhammerBrowsePath({
      name: "[Unreviewed] 03_Elite",
      driveId: "root::indexed::40k/Imperium/Adeptus Custodes/03_Elite::provisional-direct",
      path: "40k/Imperium/Adeptus Custodes/03_Elite",
    })).toEqual(["Warhammer 40,000", "Adeptus Custodes", "Elites"]);
    expect(warhammerBrowsePath({
      name: "[Unreviewed] Flight Stands",
      driveId: "root::indexed::Bases and Terrain/Flight Stands::provisional-direct",
      path: "Bases and Terrain/Flight Stands",
    })).toEqual(["Bases and Terrain", "Flight Stands"]);
  });
});
