import type { FactionId } from "./factions";
import type { LibraryBranch } from "./libraryHierarchy";

export type FactionLandingLink = {
  label: string;
  path: string[];
  total: number;
  emblem: FactionId;
};

const chapterEmblems: Record<string, FactionId> = {
  "Ultramarines": "ultramarines",
  "Blood Angels": "blood-angels",
  "Dark Angels": "dark-angels",
};

const factionEmblems: Record<string, FactionId> = {
  "Adeptus Mechanicus": "adeptus-mechanicus",
  "Necrons": "necrons",
  "Orks": "orks",
  "T'au Empire": "tau",
  "Chaos (unspecified)": "chaos",
  "Chaos Space Marines": "chaos",
  "Chaos Daemons": "chaos",
  "Chaos Knights": "chaos",
  "Death Guard": "chaos",
  "Thousand Sons": "chaos",
};

export function factionEmblemForLabel(label: string): FactionId | null {
  return chapterEmblems[label] ?? factionEmblems[label] ?? null;
}

export function factionLandingLinks<T>(root: LibraryBranch<T>) {
  const game = "Warhammer 40,000";
  const gameBranch = root.children.get(game);
  const chapters = gameBranch?.children.get("Space Marines")?.children;
  const links = (entries: Iterable<[string, LibraryBranch<T>]>, prefix: string[], emblems: Record<string, FactionId>) =>
    Array.from(entries, ([label, branch]) => ({
      label, path: [...prefix, label], total: branch.total, emblem: emblems[label] ?? "neutral",
    })).sort((a, b) => a.label.localeCompare(b.label));

  return {
    chapters: links(
      Array.from(chapters ?? []).filter(([label]) => Object.hasOwn(chapterEmblems, label)),
      [game, "Space Marines"], chapterEmblems,
    ),
    factions: links(gameBranch?.children ?? [], [game], factionEmblems),
    games: links(Array.from(root.children).filter(([label]) => label !== game), [], {}),
  };
}
