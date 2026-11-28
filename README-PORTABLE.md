# Warhammer Workbench — Portable User Guide

Powered by My3DLibrary. An independent community edition for tabletop miniature collectors.

**No installation required.** Extract anywhere — a folder on your PC, an external hard drive, or a USB drive — and double-click `My3DLibrary.exe`.

---

## Quick Start

1. **Extract** this ZIP to any folder (e.g. `D:\My3DLibrary\` or a USB drive)
2. **Double-click `My3DLibrary.exe`**
3. Your browser will open to `http://localhost:3000`
4. On first run, choose **Try the 25-model demo** to explore the app, or open Settings to add your own models folder
5. To use your own library, go to **Settings → Library**, click **Add Folder**, and point it at your models folder; then click **Start Scan**

That's it. No Docker, no installation, no admin rights needed.

The portable server listens on this computer only by default. To deliberately
make it available to other devices on your network, set `HOST=0.0.0.0` before
launching it and configure your firewall appropriately.

The bundled demo contains 25 original, generic tabletop models. Choosing it copies
them into the app's data folder and registers that copy as the library; it never
changes or replaces a user's existing library. The demo assets are dedicated to
the public domain under CC0-1.0.

### Upgrading an existing portable installation

1. Close the app with its **Stop** shortcut or `Stop.bat`. It refuses to stop a
   listener it cannot verify as this installation's server.
2. Back up the entire existing `My3DLibrary-Portable\data` folder. Never replace
   or copy a database while the app is running.
3. Extract the new release into a new folder, then copy the backed-up `data`
   folder into its `My3DLibrary-Portable` folder. Keep your model library where
   it is; its configured path is stored in the database.
4. Launch the new app. Confirm the model and collection counts and open a few
   models. Keep the old folder and backup until the new copy is verified.
5. Appearance settings and print projects live in browser-local storage. Use
   the same browser and `http://localhost:3000` origin to retain them. Do not
   run both installations on that port at once.

---

## Indexed nested libraries

The **Indexed** scan mode uses reviewed kit boundaries from
`Admin/My3DLibrary Kit Folders.json` inside the selected library root. The JSON
must have version `1` and a `kitFolders` array of relative folder paths. A
fully reviewed index uses `verifiedComplete: true`. For an intentionally
provisional import, set `verifiedComplete: false`, `allowProvisional: true`,
and list unreviewed directories in `provisionalDirectFolders`. Each provisional
entry includes only its direct files and is labelled `[Unreviewed]`; its ZIP
download also excludes subfolders. A draft without explicit provisional
authorization is rejected. Reviewed kit paths must not overlap, and no path
may escape the root, contain links, or point into `Admin`.

Each listed folder becomes one kit, with its nested files kept together. In
**Folder view**, the directory hierarchy above each kit is shown automatically.
Files outside the index are not imported, so update and review the index when
adding kits. Indexed scans do not automatically delete existing database
records or start AI tagging/thumbnail selection.
Single-kit refresh and in-app deletion are disabled for indexed kits; rescan
the library after reviewing the index when kits change.

For the Warhammer import, recognition suggestions are searchable and shown on
the kit page as unconfirmed AI output; original kit names are retained.
Unchanged kits whose complete contents matched the inventory's SHA-256 hashes
are collapsed in browsing, without deleting their files or database records.
The retained kit lists the other folder names. If a later scan detects changes
to a duplicate group's file or image list, the whole group is shown again.

**Faction view** presents a virtual hierarchy by game, faction, named
chapter/clan where explicit, and unit type where identifiable. It does not
change files or database categories. Ambiguous chapters, clans and unit types
remain in an unassigned branch. **Folder view** retains the original directory
hierarchy and any imported custom hierarchy. **Collections** combines matching
roles across factions: numbered names such as `01_HQ` share one **HQ** group,
with **Troops**, **Elites**, and other roles alongside it. Open a role, choose a
faction-labelled collection, then browse its models. Breadcrumbs return to the
role or all roles; the searchable sidebar follows the same grouping. Original
collection IDs, folders, and model records remain unchanged. Administrators can
still open **Reorder collections** to manage the original collection order.

The workbench opens on **Faction home**, showing crests and counts for branches
in your library without loading model previews. Select a faction or chapter to
explore it, or use **All models** to open the full gallery. A collapsible
navigation rail, search bar and right-hand model inspector provide further
navigation. Select a model to inspect its overview, files or notes; use **Quick
look** or **Open full details and 3D viewer** for more. Gallery/list buttons and
the thumbnail-size slider change how models are displayed. Folder and collection
views remain available in the browse-mode selector.

The navigation includes recently-added and favourites shortcuts, a random
discovery action, and a searchable collection rail. Pin a model or drag its card into
the **Print tray** to add it to a named project. Projects are saved in this
browser's local storage and track a chosen STL/3MF file, quantity, note, and
planning/ready/printed status; they do not edit the library or its database.
The right-hand inspector can be replaced by the **Print tray**. On smaller screens,
either panel opens as an overlay. **Recently added** in the navigation rail
opens the latest 20 kits as a gallery instead of an autoplay hero.

### Faction appearance

**My Faction** in the header selects one of nine visual themes. It changes the
emblem, accent and full-resolution scenery, but does not filter or modify the
library. Each theme has a **Day / Night** choice, remembered separately and initially
set to Night. Saved Day choices are preserved; resetting scenery restores Night.
Both versions use the same per-faction scenery controls.
The visual picker and **Settings → Appearance** offer scenery intensity
(default 80%), blur (default 0 px) and frost — a dark frosted-glass veil (default 0%) —
remembered separately for each faction,
plus corner radius, border visibility, card tint and panel blur controls. Faction,
scenery, surface and viewer preferences are saved in this browser. The colour-scheme
setting controls the neutral theme's accent. Cards and menus have dark translucent
surfaces to make text readable against the scenery. The selected background is
loaded on demand; if it is unavailable, the application reports the error and
uses the faction's base colour. Artwork fills the viewport without bars; it may
be enlarged or cropped at the edges when the screen's aspect ratio differs.
Small selection previews are derived from the approved artwork.

The day and night scenery artwork is bundled in the application. The print tray is a planning tool, not a printer-control integration.

For a protected Windows development preview, install the project's dependencies
and start the source server from PowerShell with a separate SQLite database
copy and data directory:

```powershell
$env:NODE_ENV = 'development'
$env:HOST = '127.0.0.1'
$env:PORT = '4317'
$env:READ_ONLY_PREVIEW = '1'
$env:DB_PATH = 'D:\Path\To\Preview\library.db'
$env:DATA_DIR = 'D:\Path\To\Preview'
npx tsx server\_core\index.ts
```

Choose an unused port and make the database copy with SQLite's backup API. In
this mode, API writes and external file-opening actions are blocked, except
guest login; browser-local appearance and print-plan changes still work.
The copied database can still refer to the real model files for viewing. Clear
AI configuration in the copy if it should not contact the configured provider.
These environment variables apply only to that server process; the normal
portable installation is unaffected.

For this Windows portable installation, `Start.vbs` launches silently. Create
current-user desktop and Start menu shortcuts with:

```powershell
.\scripts\install-shortcuts.ps1 -PortableRoot 'D:\Path\To\My3DLibrary-Portable'
```

Run this from the source checkout. Shortcuts use the portable application's
icon and launcher; moving the portable folder requires recreating them.

---

## Folder Structure

```
My3DLibrary.exe              ← Double-click to launch
My3DLibrary-Portable/
  Download-AI-Model.bat      ← Optional downloads for an existing Ollama service
  data/                      ← Created automatically on first run
    library-warhammer.db     ← Your library database (SQLite)
  library/                   ← Optional location for your 3D model files
```

---

## 3D Viewer

My3DLibrary includes a built-in interactive 3D viewer for **STL** and **3MF** files — no external software needed.

- When a kit has both an image and a viewable file, use **3D** on its library
  card or **3D model** on its detail page. Use **Image** or **Images** to switch
  back; neither option modifies your files.
- **Orbit / Pan** — choose a tool and drag; right-drag also pans.
- **Zoom** — scroll wheel or pinch on touchscreen
- **View / Fit / Reset** — front, back, right, top or three-quarter camera
  views, fit the model, or restore its original orientation and view.
- **Rotate X / Y / Z** — turn the model 90 degrees without editing the file.
- **Set base** — click the surface you want facing downward; the model rests
  on the ground. Click Set base again to cancel.
- **Ground / Grid** — optional reference floor and grid (not a printer bed
  and not a millimetre scale). Orientation is temporary viewer state.
- **Rendering** — Shaded, Wireframe, or Studio with soft ground shadows and
  screen-space ambient occlusion for extra depth. Full detail and quick look
  have these controls; small library previews use lightweight shaded rendering.
- **Settings → Appearance** — choose a faction and neutral accent, model/background
  colours and default rendering/ground/grid. Preferences are browser-local.
- **Multiple files** — a file selector appears below the viewer so you can
  switch between individual STL or 3MF files; they are not assembled together.
- Image files disguised as STL or 3MF are excluded from 3D selection.

### Generate Thumbnail

If a model has no render images but has an STL or 3MF file, a **"Generate Thumbnail"** button appears below the viewer.

Clicking it:
1. Samples **28 camera angles** around the model to find the most informative view
2. Renders a high-quality **512×512 PNG** at the best angle
3. Saves the PNG directly into the model's folder
4. Sets it as the hero image on the library card — no rescan needed

If you have multiple 3D files, select the one you want in the file selector strip first, then click Generate Thumbnail.

---

## AI Auto-Tagging (Optional)

AI tagging automatically describes and tags your 3D models by analysing their thumbnail images. It is completely optional — the library works fully without it.

| Option | Cost | GPU Required | Best For |
|--------|------|-------------|---------|
| **Ollama (local)** ⭐ Recommended | Free after download | Optional | Full text + image AI, offline, private |
| **Groq** | Provider-controlled quota/pricing | No | Optional text-only tags only |
| **OpenAI** | ~$0.01/model | No | Highest quality |
| **LM Studio** | Free | Recommended | Local, any OpenAI-compatible model |

### Using the AI Setup Guide

In **Settings → AI / LLM Configuration**, click **"AI Setup Guide"** to open the interactive setup wizard.

Each option (A–D) is a collapsible card. Click any card to expand it and read the instructions. At the bottom of each card is a **"Use This Option — Auto-fill Settings"** button that:
- Fills in the API URL, text model, and vision model fields automatically
- Opens the settings form in edit mode so you can review the values
- Leaves the API key blank for options that need one (Groq, OpenAI)

### Option A — Ollama (Free Local AI, Offline)

1. Install Ollama separately from its official website and start the service yourself.
2. Run `Download-AI-Model.bat` in the portable folder. After confirmation it downloads
   `llama3.2` and your choice of `gemma3:4b` or the smaller `moondream`.
   It does not install, start or stop Ollama.
3. In **Settings → AI / LLM Configuration**, review the API URL and model names,
   save them if needed, and use **AI Status → Check Again**.

Ollama stores models in its own configured storage, not necessarily in the portable folder.

### Option B — Groq (Optional Text-Only Cloud AI)

Groq is no longer recommended for the complete AI workflow. The models previously suggested by My3DLibrary are being retired, and Groq's suggested replacement, `openai/gpt-oss-20b`, does not analyse images. It can provide text-only suggestions from model names and filenames, but not image-based tags or hero-image selection.

Choose the **Ollama** option for free local text-and-image AI. Choose Groq only if you intentionally want cloud text tagging and have confirmed the provider's current API limits and pricing.

---

## Moving the Folder

After stopping the app, you can copy the portable folder and launcher. Database
paths may still point to the original library location; check them in Settings.
Ollama models and browser-local preferences are not included in the folder.

---

## Stopping My3DLibrary

Run `Stop.bat` in the portable folder. It only stops a server it can verify as
belonging to that installation, and does not stop Ollama.

---

## Troubleshooting

**Port 3000 is already in use:** Do not stop an unrelated application. The
portable launcher uses port 3000; close the conflicting app only if it is yours
and safe to do so.

**Antivirus quarantines the exe:** Verify the package source and checksum, and investigate the detection before running it. Do not disable antivirus protection.

**AI tagging not working:** Check that your separately managed Ollama service
is running and that the configured URL and model names match the installed
models. The AI Setup Guide provides local configuration guidance.

**3D viewer shows a blank screen:** The model file may be very large or use an unusual format. Try a different file in the same model folder using the file selector strip.

**Generate Thumbnail button not visible:** The button only appears when a model has no render images and at least one STL or 3MF file. It is only visible to the library owner (logged-in user).

---

Warhammer Workbench is maintained by jameslatto-droid, based on My3DLibrary by Kenny Print It? — https://github.com/kenny-print-it/My3DLibrary

Unofficial fan project; not affiliated with or endorsed by Games Workshop. Warhammer names and marks belong to their respective owners. The original generic demo models are CC0-1.0.
