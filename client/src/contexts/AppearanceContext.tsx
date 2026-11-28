import { createContext, useContext, useEffect, useLayoutEffect, useState, type CSSProperties, type ReactNode } from "react";
import { toast } from "sonner";
import { appearanceStorageKey, defaultAppearance, parseAppearance, updateAppearancePreferences, type Appearance } from "@/lib/appearance";
import { factions, getFactionSceneryUrl } from "@/lib/factions";

const AppearanceContext = createContext<{
  appearance: Appearance;
  updateAppearance: (patch: Partial<Appearance>) => void;
} | null>(null);

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(() => {
    try {
      const saved = localStorage.getItem(appearanceStorageKey);
      return { value: saved ? parseAppearance(saved) : defaultAppearance, error: false };
    } catch (error) {
      console.error("[Appearance] Could not load preferences:", error);
      return { value: defaultAppearance, error: true };
    }
  });
  const [appearance, setAppearance] = useState(initial.value);

  useEffect(() => {
    if (initial.error) toast.error("Could not load appearance settings. Use Reset defaults in Settings to repair them.");
    const load = () => {
      try {
        const saved = localStorage.getItem(appearanceStorageKey);
        setAppearance(saved ? parseAppearance(saved) : defaultAppearance);
      } catch (error) {
        console.error("[Appearance] Could not load preferences:", error);
        toast.error("Could not load appearance settings. Use Reset defaults in Settings to repair them.");
      }
    };
    const onStorage = (event: StorageEvent) => { if (event.key === appearanceStorageKey || event.key === null) load(); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [initial.error]);

  const faction = factions[appearance.faction];
  const sceneryUrl = getFactionSceneryUrl(appearance.faction, appearance.sceneryMode);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const neutralAccents = { amber: "#e8a020", ocean: "#55b8f0", jade: "#56c9a0", violet: "#b39af5" };
    const accent = appearance.faction === "neutral" ? neutralAccents[appearance.scheme] : faction.accent;
    root.dataset.colorScheme = appearance.scheme;
    root.dataset.faction = appearance.faction;
    root.style.setProperty("--background", faction.base);
    root.style.setProperty("--foreground", faction.text);
    root.style.setProperty("--card", `color-mix(in srgb, ${faction.base} ${faction.panelOpacity}%, transparent)`);
    root.style.setProperty("--card-foreground", faction.text);
    root.style.setProperty("--popover", faction.base);
    root.style.setProperty("--popover-foreground", faction.text);
    root.style.setProperty("--primary", accent);
    root.style.setProperty("--ring", accent);
    root.style.setProperty("--sidebar-primary", accent);
    root.style.setProperty("--sidebar-ring", accent);
    root.style.setProperty("--secondary", `color-mix(in srgb, ${faction.secondary} 34%, ${faction.base})`);
    root.style.setProperty("--muted", `color-mix(in srgb, ${faction.secondary} 24%, ${faction.base})`);
    root.style.setProperty("--muted-foreground", faction.muted);
    root.style.setProperty("--accent", `color-mix(in srgb, ${faction.secondary} ${faction.hoverMix}%, ${faction.base})`);
    root.style.setProperty("--border", `color-mix(in srgb, ${faction.secondary} ${faction.borderMix}%, ${faction.base})`);
    root.style.setProperty("--input", `color-mix(in srgb, ${faction.secondary} 30%, ${faction.base})`);
    root.style.setProperty("--sidebar", faction.base);
    root.style.setProperty("--sidebar-foreground", faction.text);
    root.style.setProperty("--sidebar-accent", `color-mix(in srgb, ${faction.secondary} ${faction.hoverMix}%, ${faction.base})`);
    root.style.setProperty("--sidebar-border", `color-mix(in srgb, ${faction.secondary} ${faction.borderMix}%, ${faction.base})`);
    root.style.setProperty("--radius", `${appearance.surfaceRadius}px`);
    root.style.setProperty("--workbench-border", `rgb(220 233 255 / ${appearance.surfaceBorder}%)`);
    root.style.setProperty("--workbench-tint", `rgb(120 135 155 / ${appearance.surfaceTint}%)`);
    root.style.setProperty("--workbench-blur", `${appearance.surfaceBlur}px`);
  }, [appearance.faction, appearance.scheme, appearance.surfaceRadius, appearance.surfaceBorder, appearance.surfaceTint, appearance.surfaceBlur, faction]);

  const updateAppearance = (patch: Partial<Appearance>) => {
    try {
      const next = updateAppearancePreferences(appearance, patch);
      localStorage.setItem(appearanceStorageKey, JSON.stringify(next));
      setAppearance(next);
    } catch (error) {
      console.error("[Appearance] Could not save preferences:", error);
      toast.error("Could not save appearance settings in this browser.");
    }
  };

  return <AppearanceContext.Provider value={{ appearance, updateAppearance }}>
    <div className="workbench-scenery" aria-hidden="true">
      <img key={`${appearance.faction}-${appearance.sceneryMode}`} src={sceneryUrl} alt=""
        style={{ opacity: appearance.sceneryIntensity / 100, objectPosition: faction.backgroundPosition, filter: `blur(${appearance.sceneryBlur}px)` }}
        onError={() => {
          console.error(`[Appearance] Could not load scenery: ${sceneryUrl}`);
          toast.error(`Could not load ${faction.name} ${appearance.sceneryMode} scenery. The theme colour will be used instead.`);
        }} />
      {appearance.sceneryFrost > 0 && <div className="workbench-scenery-frost" data-testid="scenery-frost"
        style={{ "--scenery-frost": appearance.sceneryFrost / 100 } as CSSProperties} />}
    </div>
    {children}
  </AppearanceContext.Provider>;
}

export function useAppearance() {
  const context = useContext(AppearanceContext);
  if (!context) throw new Error("useAppearance must be used within AppearanceProvider");
  return context;
}
