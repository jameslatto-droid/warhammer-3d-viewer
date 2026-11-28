import { useState } from "react";
import { useAppearance } from "@/contexts/AppearanceContext";
import { factions } from "@/lib/factions";
import { FactionEmblem } from "./FactionEmblem";
import FactionAppearanceControls from "./FactionAppearanceControls";

export default function FactionPicker() {
  const { appearance } = useAppearance();
  const [open, setOpen] = useState(false);
  return <details className="relative" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="faction-chip" aria-label={`My Faction: ${factions[appearance.faction].name}`}>
      <FactionEmblem faction={appearance.faction} className="size-5 text-primary" />
      <span>My Faction</span>
    </summary>
    {open && <div className="absolute right-0 top-full z-50 mt-2 max-h-[calc(100dvh-6rem)] w-[min(420px,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-border bg-popover p-4 shadow-xl max-sm:fixed max-sm:right-2 max-sm:top-[calc(var(--app-header-height,64px)+0.5rem)]">
      <FactionAppearanceControls />
    </div>}
  </details>;
}
