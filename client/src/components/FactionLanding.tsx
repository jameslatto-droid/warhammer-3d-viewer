import { ChevronRight, Shield } from "lucide-react";
import { FactionEmblem } from "@/components/FactionEmblem";
import { factions } from "@/lib/factions";
import { factionLandingLinks, type FactionLandingLink } from "@/lib/factionLanding";
import type { LibraryBranch } from "@/lib/libraryHierarchy";

export function FactionLanding<T>({ tree, onNavigate }: { tree: LibraryBranch<T>; onNavigate: (path: string[]) => void }) {
  const sections = factionLandingLinks(tree);
  const renderSection = (title: string, links: FactionLandingLink[]) => links.length > 0 && (
    <section aria-label={title}>
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{title}</h2>
      <div className="faction-landing-grid">
        {links.map(link => <button key={link.path.join("\u0000")} type="button" onClick={() => onNavigate(link.path)}
          aria-label={`Browse ${link.label}, ${link.total} ${link.total === 1 ? "kit" : "kits"}`}
          className="faction-landing-card group">
          <span className="faction-landing-crest" style={{ color: factions[link.emblem].accent }}>
            {link.emblem === "neutral" ? <Shield className="size-10" aria-hidden="true" /> : <FactionEmblem faction={link.emblem} className="size-10" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block break-words font-semibold text-foreground">{link.label}</span>
            <span className="mt-1 block text-xs text-muted-foreground">{link.total} {link.total === 1 ? "kit" : "kits"}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1" />
        </button>)}
      </div>
    </section>
  );
  return <div className="space-y-7">
    {renderSection("Space Marine chapters", sections.chapters)}
    {renderSection("Warhammer 40,000 factions", sections.factions)}
    {renderSection("Other game worlds", sections.games)}
  </div>;
}
