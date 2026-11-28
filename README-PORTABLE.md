# My3DLibrary Portable

**No installation required.** Extract anywhere — a folder on your PC, an external hard drive, or a USB drive — and double-click `My3DLibrary.exe`.

---

## Quick Start

1. **Extract** this ZIP to any folder (e.g. `D:\My3DLibrary\` or a USB drive)
2. **Double-click `My3DLibrary.exe`**
3. Your browser will open to `http://localhost:3000`
4. Go to **Settings → Library**, click **Add Folder**, and point it at your models folder
5. Click **Start Scan** — your library populates automatically

That's it. No Docker, no installation, no admin rights needed.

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

The browsing workbench adds a searchable collection rail, recently-added and
favourites shortcuts, a random discovery action, and a quick-look panel that
does not leave the current browse position. Pin a model or drag its card into
the **Print tray** to add it to a named project. Projects are saved in this
browser's local storage and track a chosen STL/3MF file, quantity, note, and
planning/ready/printed status; they do not edit the library or its database.
The library has one integrated navigation/toolbar, wrapping collection paths,
and a sticky **right-hand print sidebar**. On smaller screens, the Print tray
button opens a right-side panel. **Recently added** in the exploration rail
opens the latest 20 kits as a gallery instead of an autoplay hero.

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
My3DLibrary-Portable/
  My3DLibrary.exe            ← Double-click to launch
  Download-AI-Model.bat      ← One-click Ollama setup (optional)
  ollama/                    ← Optional: place ollama.exe here for AI tagging
  data/                      ← Created automatically on first run
    library.db               ← Your library database (SQLite)
    ollama-models/           ← AI model files (if Ollama is set up)
  library/                   ← Put your 3D model files here (or point to another folder)
  README-PORTABLE.md         ← This file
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
- **Settings → Appearance** — choose a library colour scheme, model/background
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

1. **Run `Download-AI-Model.bat`** (included in the app folder)
   - Downloads and installs Ollama if needed
   - Asks whether you want **GPU mode** (~7 GB) or **CPU mode** (~3.7 GB)
   - Downloads the correct models and configures the app automatically
2. **Restart `My3DLibrary.exe`**
3. Go to **Settings → AI Status** and click **Check Again** to confirm both models are green

> **Tip:** The models are stored inside the app folder — move the entire folder to another PC or USB drive and it works without re-downloading.

### Option B — Groq (Optional Text-Only Cloud AI)

Groq is no longer recommended for the complete AI workflow. The models previously suggested by My3DLibrary are being retired, and Groq's suggested replacement, `openai/gpt-oss-20b`, does not analyse images. It can provide text-only suggestions from model names and filenames, but not image-based tags or hero-image selection.

Choose the **Ollama** option for free local text-and-image AI. Choose Groq only if you intentionally want cloud text tagging and have confirmed the provider's current API limits and pricing.

---

## Moving the Folder

You can move or copy the entire folder to a new location at any time. The database, settings, and AI models all move with it. Just run `My3DLibrary.exe` from the new location.

---

## Stopping My3DLibrary

Close the console window that opened when you launched `My3DLibrary.exe`, or press **Ctrl+C** inside it.

---

## Troubleshooting

**Port 3000 is already in use:** Another app is using port 3000. Stop that app, or set the environment variable `PORT=3001` and open `http://localhost:3001`.

**Antivirus quarantines the exe:** The `.exe` is a bundled Node.js app — it contains no malware. Add the folder to your antivirus exclusions.

**AI tagging not working:** Ensure `ollama.exe` is in the `ollama\` subfolder and that Ollama started successfully (check for a minimised "Ollama" window in the taskbar). The recommended recovery path is the AI Setup Guide's free local Ollama option; Groq is available only for optional text-only tagging.

**3D viewer shows a blank screen:** The model file may be very large or use an unusual format. Try a different file in the same model folder using the file selector strip.

**Generate Thumbnail button not visible:** The button only appears when a model has no render images and at least one STL or 3MF file. It is only visible to the library owner (logged-in user).

---

Created by Kenny Print It? — https://github.com/kenny-print-it/My3DLibrary
