import { useId } from "react";
import { Moon, Sun } from "lucide-react";
import { useAppearance } from "@/contexts/AppearanceContext";
import { defaultAppearance } from "@/lib/appearance";
import { factionIds, factions, getFactionPreviewUrl, sceneryModes } from "@/lib/factions";

const surfaceControls = [
  { key: "surfaceRadius", label: "Corner radius", max: 14, unit: "px" },
  { key: "surfaceBorder", label: "Border visibility", max: 40, unit: "%" },
  { key: "surfaceTint", label: "Card tint", max: 25, unit: "%" },
  { key: "surfaceBlur", label: "Panel blur", max: 32, unit: "px" },
] as const;

export default function FactionAppearanceControls() {
  const { appearance, updateAppearance } = useAppearance();
  const id = useId();
  const orderedFactions = [...factionIds.filter(faction => faction !== "neutral"), "neutral" as const];
  return <div className="space-y-5">
    <section>
      <h3 className="text-sm font-semibold">Faction atmosphere</h3>
      <p className="mt-1 text-xs text-muted-foreground">Choose a theme. Day/night and scenery settings are remembered separately for each faction.</p>
      <fieldset className="mt-3">
        <legend className="mb-1 text-xs text-muted-foreground">{factions[appearance.faction].name} scenery</legend>
        <div className="flex gap-2">
          {sceneryModes.map(mode => {
            const Icon = mode === "day" ? Sun : Moon;
            return <button key={mode} type="button" aria-pressed={appearance.sceneryMode === mode}
              onClick={() => updateAppearance({ sceneryMode: mode })}
              className={`flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs ${appearance.sceneryMode === mode ? "border-primary bg-primary/15 text-primary" : "border-border hover:bg-secondary"}`}>
              <Icon className="size-4" aria-hidden="true" />{mode === "day" ? "Day" : "Night"}
            </button>;
          })}
        </div>
      </fieldset>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {orderedFactions.map(faction => {
          const mode = faction === appearance.faction ? appearance.sceneryMode : appearance.sceneryByFaction[faction]?.mode ?? defaultAppearance.sceneryMode;
          return <button key={faction} type="button"
            aria-label={`Use ${factions[faction].name} theme`} aria-pressed={appearance.faction === faction}
            onClick={() => updateAppearance({ faction })}
            className={`min-w-0 overflow-hidden rounded border p-1 text-left text-xs hover:border-primary ${appearance.faction === faction ? "border-primary" : "border-border"}`}>
            <img src={getFactionPreviewUrl(faction, mode)} alt="" loading="lazy" decoding="async" className="aspect-video w-full rounded-sm object-cover" />
            <span className="mt-1 flex gap-1" aria-hidden="true">
              {[factions[faction].base, factions[faction].secondary, factions[faction].accent].map((color, index) =>
                <span key={index} className="size-2 rounded-full border border-white/20" style={{ backgroundColor: color }} />)}
            </span>
            <span className="mt-1 block break-words">{factions[faction].name}</span>
          </button>;
        })}
      </div>
    </section>
    <section className="space-y-3">
      <h3 className="text-sm font-semibold">Background scenery</h3>
      <label htmlFor={`${id}-intensity`} className="block text-xs">
        <span className="flex justify-between"><span>Scenery intensity</span><output>{appearance.sceneryIntensity}%</output></span>
        <input id={`${id}-intensity`} type="range" min="0" max="100" value={appearance.sceneryIntensity}
          onChange={event => updateAppearance({ sceneryIntensity: Number(event.target.value) })} className="mt-1 w-full accent-primary" />
      </label>
      <label htmlFor={`${id}-scenery-blur`} className="block text-xs">
        <span className="flex justify-between"><span>Scenery blur</span><output>{appearance.sceneryBlur}px</output></span>
        <input id={`${id}-scenery-blur`} type="range" min="0" max="12" value={appearance.sceneryBlur}
          onChange={event => updateAppearance({ sceneryBlur: Number(event.target.value) })} className="mt-1 w-full accent-primary" />
      </label>
      <label htmlFor={`${id}-scenery-frost`} className="block text-xs">
        <span className="flex justify-between"><span>Scenery frost</span><output>{appearance.sceneryFrost}%</output></span>
        <input id={`${id}-scenery-frost`} type="range" min="0" max="100" value={appearance.sceneryFrost}
          onChange={event => updateAppearance({ sceneryFrost: Number(event.target.value) })} className="mt-1 w-full accent-primary" />
      </label>
      <button type="button" onClick={() => updateAppearance({ sceneryMode: defaultAppearance.sceneryMode, sceneryIntensity: defaultAppearance.sceneryIntensity, sceneryBlur: defaultAppearance.sceneryBlur, sceneryFrost: defaultAppearance.sceneryFrost })}
        className="rounded border border-border px-2 py-1 text-xs hover:bg-secondary">Reset faction scenery</button>
    </section>
    <section className="space-y-3">
      <h3 className="text-sm font-semibold">Surface precision</h3>
      {surfaceControls.map(({ key, label, max, unit }) => <label key={key} htmlFor={`${id}-${key}`} className="block text-xs">
        <span className="flex justify-between"><span>{label}</span><output>{appearance[key]}{unit}</output></span>
        <input id={`${id}-${key}`} type="range" min="0" max={max} value={appearance[key]}
          onChange={event => updateAppearance({ [key]: Number(event.target.value) })} className="mt-1 w-full accent-primary" />
      </label>)}
      <button type="button" onClick={() => updateAppearance({
        surfaceRadius: defaultAppearance.surfaceRadius, surfaceBorder: defaultAppearance.surfaceBorder,
        surfaceTint: defaultAppearance.surfaceTint, surfaceBlur: defaultAppearance.surfaceBlur,
      })} className="rounded border border-border px-2 py-1 text-xs hover:bg-secondary">Reset surface defaults</button>
    </section>
  </div>;
}
