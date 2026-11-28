type WarhammerModel = { path?: string | null; name?: string; driveId?: string | null };

const factions: Record<string, string> = {
  "space marines": "Space Marines",
  "space marines (horus heresy)": "Space Marines (Horus Heresy)",
  "astra militarum": "Astra Militarum",
  "astra millitarum": "Astra Militarum",
  "imperial guard": "Astra Militarum",
  "adepta sororitas": "Adepta Sororitas",
  "adeptus custodes": "Adeptus Custodes",
  "custodes": "Adeptus Custodes",
  "adeptus mechanicus": "Adeptus Mechanicus",
  "imperial knights": "Imperial Knights",
  "imperial agents": "Imperial Agents",
  "grey knights": "Grey Knights",
  "titans": "Titans",
  "orks": "Orks",
  "necrons": "Necrons",
  "tyranids": "Tyranids",
  "genestealer cults": "Genestealer Cults",
  "aeldari": "Aeldari",
  "eldar": "Aeldari",
  "drukhari": "Drukhari",
  "dark eldar": "Drukhari",
  "t'au empire": "T'au Empire",
  "tau empire": "T'au Empire",
  "chaos": "Chaos (unspecified)",
  "chaos space marines": "Chaos Space Marines",
  "chaos daemons": "Chaos Daemons",
  "death guard": "Death Guard",
  "thousand sons": "Thousand Sons",
  "chaos knights": "Chaos Knights",
  "mechanicum": "Mechanicum",
};

const subfactions: Record<string, { label: string; names: string[]; other: string }> = {
  "Space Marines": {
    label: "chapter",
    names: ["Blood Angels", "Black Templars", "Dark Angels", "Space Wolves", "Salamanders", "Iron Hands",
      "Deathwatch", "Ultramarines", "Imperial Fists", "Raven Guard", "White Scars", "Flesh Tearers",
      "Minotaurs", "Carcharodons", "Legion of the Damned"],
    other: "Other / unassigned chapter",
  },
  "Chaos Space Marines": {
    label: "legion",
    names: ["Emperor's Children", "Iron Warriors", "World Eaters", "Alpha Legion", "Night Lords",
      "Black Legion", "Word Bearers"],
    other: "Other / unassigned legion",
  },
  "Orks": {
    label: "clan",
    names: ["Goffs", "Bad Moons", "Evil Sunz", "Deathskulls", "Blood Axes", "Snakebites", "Freebooterz"],
    other: "Other / unassigned clan",
  },
};

function words(value: string) {
  return ` ${value.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim()} `;
}

function findSubfaction(faction: string, folders: string[], name: string) {
  const config = subfactions[faction];
  if (!config) return null;
  const find = (text: string) => {
    const normalized = words(text);
    return config.names.filter(item => normalized.includes(words(item)));
  };
  if (/\bsuccessors?\b/i.test([name, ...folders].join(" "))) return config.other;
  const inFolders = find(folders.join(" "));
  if (inFolders.length === 1) return inFolders[0];
  if (inFolders.length > 1) return config.other;
  const inName = find(name);
  return inName.length === 1 ? inName[0] : config.other;
}

function unitType(folders: string[], name: string) {
  const normalized = folders.map(part => part.toLowerCase().replace(/^\d+[_\s-]*/, "").trim());
  if (normalized.some(part => /\b(parts|bits|upgrades|weapons)\b/.test(part)) ||
      /\b(parts|bits|upgrades|shoulder pads)\b/i.test(name)) return "Parts & upgrades";
  if (normalized.some(part => /\b(vehicles|tanks)\b/.test(part)) ||
      /\b(rhino|land raider|predator tank|battlewagon|leman russ|baneblade)\b/i.test(name)) return "Vehicles";
  if (normalized.some(part => /^(hq|characters|character)$/.test(part)) ||
      /\b(captain|chaplain|librarian|warboss|commander)\b/i.test(name)) return "Characters & HQ";
  if (normalized.some(part => /^(troops|infantry)$/.test(part))) return "Infantry & troops";
  if (normalized.some(part => /^elites?$/.test(part))) return "Elites";
  if (normalized.some(part => /^fast attack$/.test(part))) return "Fast attack";
  if (normalized.some(part => /^heavy support$/.test(part))) return "Heavy support";
  if (normalized.some(part => /^(dedicated transport|transport|transports)$/.test(part))) return "Transports";
  if (normalized.some(part => /^(flyers?|aircraft)$/.test(part))) return "Flyers";
  return "Other / unassigned type";
}

export function warhammerBrowsePath(model: WarhammerModel): string[] | null {
  const parts = model.path?.split(/[\\/]/).filter(Boolean);
  if (!parts || parts.length < 2) return null;
  const folders = model.driveId?.endsWith("::provisional-direct") ? parts : parts.slice(0, -1);
  const root = folders[0]?.toLowerCase();
  const second = folders[1]?.toLowerCase();
  if (root === "bases and terrain") return ["Bases and Terrain", ...folders.slice(1)];
  if (root === "misc") return ["Other and unassigned", ...folders.slice(1)];

  let game: string;
  let factionIndex: number;
  if (root === "40k" && second === "epic scale") {
    game = "Epic Scale";
    factionIndex = 2;
  } else if (root === "specialist games" && second === "epic") {
    game = "Epic Scale";
    factionIndex = 2;
  } else if (root === "horus heresy - 30k" && second === "epic scale") {
    game = "Epic Scale";
    factionIndex = 2;
  } else if (root === "40k" && ["imperium", "chaos", "xenos"].includes(second ?? "")) {
    game = "Warhammer 40,000";
    factionIndex = 2;
  } else if (root === "horus heresy - 30k") {
    game = "Horus Heresy (30k)";
    factionIndex = 1;
  } else if (root === "specialist games") {
    return ["Specialist Games", ...folders.slice(1)];
  } else if (root === "40k") {
    return ["Warhammer 40,000", "Other / unassigned faction", ...folders.slice(1)];
  } else {
    return null;
  }

  const rawFaction = folders[factionIndex];
  const faction = rawFaction ? factions[rawFaction.toLowerCase()] : undefined;
  const remaining = faction ? folders.slice(factionIndex + 1) : folders.slice(factionIndex);
  const branch = [game, faction ?? "Other / unassigned faction"];
  const subfaction = faction && findSubfaction(faction, remaining, model.name ?? "");
  if (subfaction) branch.push(subfaction);
  branch.push(unitType(remaining, model.name ?? ""));
  return branch;
}
