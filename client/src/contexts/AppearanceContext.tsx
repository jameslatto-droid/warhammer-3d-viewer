import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { appearanceSchema, appearanceStorageKey, defaultAppearance, parseAppearance, type Appearance } from "@/lib/appearance";

const AppearanceContext = createContext<{
  appearance: Appearance;
  updateAppearance: (patch: Partial<Appearance>) => void;
} | null>(null);

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [appearance, setAppearance] = useState(defaultAppearance);

  useEffect(() => {
    const load = () => {
      try {
        const saved = localStorage.getItem(appearanceStorageKey);
        setAppearance(saved ? parseAppearance(saved) : defaultAppearance);
      } catch (error) {
        console.error("[Appearance] Could not load preferences:", error);
        toast.error("Could not load appearance settings. Use Reset defaults in Settings to repair them.");
      }
    };
    load();
    const onStorage = (event: StorageEvent) => { if (event.key === appearanceStorageKey || event.key === null) load(); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.colorScheme = appearance.scheme;
  }, [appearance.scheme]);

  const updateAppearance = (patch: Partial<Appearance>) => {
    try {
      const next = appearanceSchema.parse({ ...appearance, ...patch });
      localStorage.setItem(appearanceStorageKey, JSON.stringify(next));
      setAppearance(next);
    } catch (error) {
      console.error("[Appearance] Could not save preferences:", error);
      toast.error("Could not save appearance settings in this browser.");
    }
  };

  return <AppearanceContext.Provider value={{ appearance, updateAppearance }}>{children}</AppearanceContext.Provider>;
}

export function useAppearance() {
  const context = useContext(AppearanceContext);
  if (!context) throw new Error("useAppearance must be used within AppearanceProvider");
  return context;
}
