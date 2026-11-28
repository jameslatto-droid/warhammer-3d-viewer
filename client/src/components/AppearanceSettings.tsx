import { useAppearance } from "@/contexts/AppearanceContext";
import { defaultAppearance, appearanceSchema } from "@/lib/appearance";
import FactionAppearanceControls from "./FactionAppearanceControls";

export default function AppearanceSettings() {
  const { appearance, updateAppearance } = useAppearance();
  return (
    <section className="rounded-xl border border-border bg-card p-6">
      <h2 className="text-lg font-semibold">Appearance &amp; 3D viewer</h2>
      <p className="mt-1 text-sm text-muted-foreground">Saved automatically in this browser. These settings do not alter your models or library database.</p>
      <div className="mt-6"><FactionAppearanceControls /></div>
      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <label className="space-y-2 text-sm">
          <span className="block font-medium">Neutral accent colour</span>
          <select aria-label="Neutral accent colour" value={appearance.scheme}
            onChange={event => updateAppearance({ scheme: appearanceSchema.shape.scheme.parse(event.target.value) })}
            className="w-full rounded-lg border border-border bg-background p-2">
            <option value="amber">Amber</option><option value="ocean">Ocean blue</option>
            <option value="jade">Jade green</option><option value="violet">Violet</option>
          </select>
        </label>
        <label className="space-y-2 text-sm">
          <span className="block font-medium">Default rendering</span>
          <select aria-label="Default rendering" value={appearance.rendering}
            onChange={event => updateAppearance({ rendering: appearanceSchema.shape.rendering.parse(event.target.value) })}
            className="w-full rounded-lg border border-border bg-background p-2">
            <option value="shaded">Shaded - fast, clear surfaces</option>
            <option value="studio">Studio - shadows &amp; ambient occlusion</option>
            <option value="wireframe">Wireframe - inspect triangles</option>
          </select>
        </label>
        <label className="flex items-center justify-between gap-3 text-sm font-medium">
          Model colour
          <input type="color" aria-label="Model colour" value={appearance.modelColor}
            onChange={event => updateAppearance({ modelColor: event.target.value })} className="h-10 w-16 rounded border border-border bg-background p-1" />
        </label>
        <label className="flex items-center justify-between gap-3 text-sm font-medium">
          Viewer background
          <input type="color" aria-label="Viewer background" value={appearance.viewerBackground}
            onChange={event => updateAppearance({ viewerBackground: event.target.value })} className="h-10 w-16 rounded border border-border bg-background p-1" />
        </label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={appearance.ground} onChange={event => updateAppearance({ ground: event.target.checked })} /> Show ground by default</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={appearance.grid} onChange={event => updateAppearance({ grid: event.target.checked })} /> Show ground grid by default</label>
      </div>
      <p className="mt-6 text-sm text-muted-foreground">The full viewer and quick look have Orbit/Pan tools, view presets, 90-degree rotations and Set base (click a face to place it on the ground). Studio rendering adds real screen-space ambient occlusion; small gallery previews stay lightweight.</p>
      <button type="button" onClick={() => updateAppearance(defaultAppearance)} className="mt-4 rounded-lg border border-border px-3 py-2 text-sm hover:bg-secondary">Reset defaults</button>
    </section>
  );
}
