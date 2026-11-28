import { describe, expect, it } from "vitest";
import { buildLibraryTree, collectionParentPath, collectionRole, combineCollectionRoles, groupModelsByCollection, parseHierarchy, resolveLibraryPath } from "./libraryHierarchy";

describe("library folder view", () => {
  const kit = { id: 17, driveId: "original-kit", categoryId: 9, heroImage: "/existing.jpg" };
  const second = { id: 18, driveId: "second-kit", categoryId: 9 };
  const categories = [{ id: 9, name: "Elites", customLabel: "Existing collection" }];

  it("shows meaningful collection parent paths without inventing missing context", () => {
    expect(collectionParentPath({ name: "01_HQ", path: "01_HQ", driveId: "root::indexed-category::40k/Chaos/Death Guard/01_HQ" }))
      .toBe("40k / Chaos / Death Guard");
    expect(collectionParentPath({ name: "01_HQ", path: "01_HQ", driveId: "root::indexed-category::40k\\Xenos\\Orks\\01_HQ" }))
      .toBe("40k / Xenos / Orks");
    expect(collectionParentPath({ name: "HQ", path: "Library/Space Marines/HQ", driveId: "other" }))
      .toBe("Library / Space Marines");
    expect(collectionParentPath({ name: "HQ", path: "HQ", driveId: "other" })).toBeNull();
    expect(collectionParentPath({ name: "HQ", path: "Library/Other", driveId: "other" })).toBeNull();
  });

  it("drills through nested folders and returns the unchanged model record", () => {
    const path = ["Imperium", "Space Marines", "Elites", "Dreadnoughts", "Contemptor"];
    const hierarchy = parseHierarchy(JSON.stringify({ version: 1, paths: { "original-kit": path } }));
    const root = buildLibraryTree([kit, second], categories, hierarchy);
    expect(root.total).toBe(2);
    expect(resolveLibraryPath(root, path.slice(0, -1)).branch.total).toBe(1);
    expect(resolveLibraryPath(root, path).branch.models[0]).toBe(kit);
    expect(root.children.get("Existing collection")?.models).toEqual([second]);
  });

  it("combines numbered and unnumbered roles across factions without losing collection or model identities", () => {
    const cats = [
      { id: 1, name: "01_HQ", path: "40k/Chaos/Death Guard/01_HQ" },
      { id: 2, name: "01_hq", path: "40k/Xenos/Orks/01_hq" },
      { id: 3, name: "HQ", path: "30k/Mechanicum/HQ" },
      { id: 4, name: "03_Elite" },
      { id: 5, name: "03_Elites" },
    ];
    const kits = cats.map(category => ({ id: category.id + 10, categoryId: category.id }));
    const roles = combineCollectionRoles(groupModelsByCollection(kits, cats));
    expect(roles.map(role => [role.label, role.total])).toEqual([["HQ", 3], ["Elites", 2]]);
    expect(roles[0].collections.map(group => group.category)).toEqual(cats.slice(0, 3));
    expect(roles.flatMap(role => role.collections.flatMap(group => group.models))).toEqual(kits);
    expect(roles[0].collections[0].models[0]).toBe(kits[0]);
    expect(collectionParentPath(roles[0].collections[0].category)).toBe("40k / Chaos / Death Guard");
  });

  it("normalizes role variants while retaining custom groups and uncategorized models", () => {
    expect(collectionRole({ id: 1, name: "05_Heavy Supports" }).label).toBe("Heavy Support");
    expect(collectionRole({ id: 2, name: "06_Dedicated Transport" }).key)
      .toBe(collectionRole({ id: 3, name: "07_Transport" }).key);
    expect(collectionRole({ id: 4, name: "01_HQ", customLabel: "My display pieces" }).label).toBe("My display pieces");
    const orphan = { id: 99, categoryId: 42 };
    const groups = groupModelsByCollection([orphan], [{ id: 1, name: "Empty" }]);
    expect(groups).toEqual([{ category: { id: -1, name: "Uncategorized", customLabel: null }, models: [orphan] }]);
  });

  it("uses the nearest existing breadcrumb if a branch disappears", () => {
    const root = buildLibraryTree([kit], categories, null);
    expect(resolveLibraryPath(root, ["Existing collection", "Missing"]).path).toEqual(["Existing collection"]);
  });

  it("derives indexed folder paths from disk while preserving custom mappings", () => {
    const indexed = {
      id: 21, driveId: "root::indexed::40k/Chaos/Daemons/Kit",
      path: "40k/Chaos/Daemons/Kit", categoryId: 9,
    };
    const root = buildLibraryTree([indexed], categories, null);
    expect(resolveLibraryPath(root, ["40k", "Chaos", "Daemons"]).branch.models).toEqual([indexed]);
    const custom = parseHierarchy(JSON.stringify({ version: 1, paths: { [indexed.driveId]: ["Custom"] } }));
    expect(resolveLibraryPath(buildLibraryTree([indexed], categories, custom), ["Custom"]).branch.models).toEqual([indexed]);
  });

  it("uses the virtual faction hierarchy only when requested and keeps every model", () => {
    const marine = { id: 21, name: "Kit", driveId: "root::indexed::kit", path: "40k/Imperium/Space Marines/chapters/Blood Angels/Kit", categoryId: 9 };
    const other = { id: 22, name: "Other", driveId: "other", path: "Personal/Other", categoryId: 9 };
    const factions = buildLibraryTree([marine, other], categories, null, "factions");
    expect(factions.total).toBe(2);
    expect(resolveLibraryPath(factions, ["Warhammer 40,000", "Space Marines", "Blood Angels", "Other / unassigned type"]).branch.models).toEqual([marine]);
    expect(resolveLibraryPath(buildLibraryTree([marine, other], categories, null), ["40k", "Imperium", "Space Marines", "chapters", "Blood Angels"]).branch.models).toEqual([marine]);
  });

  it.each([
    "not JSON",
    '{"version":2,"paths":{"kit":["Elites"]}}',
    '{"version":1,"paths":{"kit":[" "]}}',
    '{"version":1,"paths":{}}',
  ])("rejects invalid manifests: %s", text => {
    expect(() => parseHierarchy(text)).toThrow();
  });
});
