import { z } from "zod";
import { warhammerBrowsePath } from "./warhammerHierarchy";

export const hierarchyStorageKey = "printlib_library_hierarchy_v1";
export const hierarchyViewStorageKey = "printlib_library_hierarchy_view";
export const hierarchyPathStorageKey = "printlib_library_hierarchy_path";
export const hierarchyBrowseModeStorageKey = "printlib_library_browse_mode_v1";
export const maxHierarchyFileBytes = 1024 * 1024;

export const hierarchyPathSchema = z.array(z.string().trim().min(1).max(256)).max(12);
const hierarchySchema = z.object({
  version: z.literal(1),
  paths: z.record(
    z.string().min(1),
    hierarchyPathSchema.min(1),
  ),
});

export type LibraryHierarchy = z.infer<typeof hierarchySchema>;

export function collectionParentPath(category: { driveId?: string | null; path?: string | null; name: string }): string | null {
  const marker = "::indexed-category::";
  const markerIndex = category.driveId?.indexOf(marker) ?? -1;
  const indexedPath = markerIndex >= 0 ? category.driveId?.slice(markerIndex + marker.length) : null;
  const segments = (indexedPath || category.path || "").split(/[\\/]/).filter(Boolean);
  if (!indexedPath && segments[segments.length - 1] !== category.name) return null;
  return segments.length > 1 ? segments.slice(0, -1).join(" / ") : null;
}

type CollectionCategory = {
  id: number;
  name: string;
  customLabel?: string | null;
  driveId?: string | null;
  path?: string | null;
};

export function groupModelsByCollection<T extends { categoryId: number | null }>(
  models: readonly T[],
  categories: readonly CollectionCategory[],
) {
  const map = new Map(categories.map(category => [category.id, { category, models: [] as T[] }]));
  const uncategorized: T[] = [];
  for (const model of models) {
    const group = model.categoryId == null ? undefined : map.get(model.categoryId);
    if (group) group.models.push(model);
    else uncategorized.push(model);
  }
  const groups = Array.from(map.values()).filter(group => group.models.length > 0);
  if (uncategorized.length) {
    groups.push({ category: { id: -1, name: "Uncategorized", customLabel: null }, models: uncategorized });
  }
  return groups;
}

const roleLabels: Record<string, string> = {
  hq: "HQ", troops: "Troops", elite: "Elites", elites: "Elites",
  "fast attack": "Fast Attack", "heavy support": "Heavy Support", "heavy supports": "Heavy Support",
  transport: "Transports", transports: "Transports", "dedicated transport": "Transports",
  flyer: "Flyers", flyers: "Flyers", fortifications: "Fortifications",
  "lord of war": "Lords of War", "lords of war": "Lords of War",
  "non codex models": "Non-Codex Models",
};
const roleOrder = ["HQ", "Troops", "Elites", "Fast Attack", "Heavy Support", "Transports", "Flyers", "Fortifications", "Lords of War"];

export function collectionRole(category: CollectionCategory) {
  const name = (category.customLabel || category.name).trim()
    .replace(/^\d{1,2}[\s_-]+/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  const key = name.toLowerCase();
  return { key: (roleLabels[key] || name).toLowerCase(), label: roleLabels[key] || name };
}

export function combineCollectionRoles<T>(collections: readonly { category: CollectionCategory; models: T[] }[]) {
  const roles = new Map<string, {
    key: string; label: string; collections: { category: CollectionCategory; models: T[] }[]; total: number;
  }>();
  for (const collection of collections) {
    const role = collectionRole(collection.category);
    let group = roles.get(role.key);
    if (!group) {
      group = { ...role, collections: [], total: 0 };
      roles.set(role.key, group);
    }
    group.collections.push(collection);
    group.total += collection.models.length;
  }
  return Array.from(roles.values()).sort((a, b) => {
    const rank = (label: string) => {
      const index = roleOrder.indexOf(label);
      return index < 0 ? roleOrder.length : index;
    };
    return rank(a.label) - rank(b.label) || a.label.localeCompare(b.label);
  });
}

export function parseHierarchy(text: string): LibraryHierarchy {
  const result = hierarchySchema.safeParse(JSON.parse(text));
  if (!result.success || Object.keys(result.data.paths).length === 0) {
    throw new Error("Expected version 1 and a non-empty map of model IDs to folder paths.");
  }
  return result.data;
}

export type LibraryBranch<T> = {
  children: Map<string, LibraryBranch<T>>;
  models: T[];
  total: number;
};

type TreeModel = { driveId: string | null; categoryId: number | null; path?: string | null; name?: string };
type TreeCategory = { id: number; name: string; customLabel: string | null };

export function buildLibraryTree<T extends TreeModel>(
  models: readonly T[],
  categories: readonly TreeCategory[],
  hierarchy: LibraryHierarchy | null,
  mode: "folders" | "factions" = "folders",
): LibraryBranch<T> {
  const root: LibraryBranch<T> = { children: new Map(), models: [], total: 0 };
  const labels = new Map(categories.map(c => [c.id, c.customLabel || c.name]));
  for (const model of models) {
    const id = model.driveId;
    const indexedPath = id?.includes("::indexed::") && model.path
      ? model.path.split(/[\\/]/).filter(Boolean).slice(0, -1)
      : null;
    const folderPath = (mode === "factions" ? warhammerBrowsePath(model) : null) ?? (id && hierarchy && Object.hasOwn(hierarchy.paths, id)
      ? hierarchy.paths[id]
      : indexedPath ?? [labels.get(model.categoryId ?? -1) || "Uncategorized"]);
    let branch = root;
    branch.total++;
    for (const segment of folderPath) {
      let child = branch.children.get(segment);
      if (!child) {
        child = { children: new Map(), models: [], total: 0 };
        branch.children.set(segment, child);
      }
      child.total++;
      branch = child;
    }
    branch.models.push(model);
  }
  return root;
}

export function resolveLibraryPath<T>(root: LibraryBranch<T>, path: readonly string[]) {
  let branch = root;
  let depth = 0;
  for (const segment of path) {
    const child = branch.children.get(segment);
    if (!child) break;
    branch = child;
    depth++;
  }
  return { branch, path: path.slice(0, depth) };
}
