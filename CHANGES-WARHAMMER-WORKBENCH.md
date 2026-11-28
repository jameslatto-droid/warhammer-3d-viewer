# Warhammer Workbench changes

This branch is a community fork of
[kenny-print-it/My3DLibrary](https://github.com/kenny-print-it/My3DLibrary).
It was built on upstream commit `e90cd08` ("Record portable AI release
publication", 2026-08-14) for browsing a large, deeply nested Warhammer STL
collection (about 2,800 kits). Upstream has moved on since then, so this branch
is not merged with newer upstream work.

The changes fall into two groups: general improvements that could benefit any
My3DLibrary user, and features specific to the Warhammer collection.

## Visual baseline: 28 November 2026

These screenshots show the workbench as it looked on this date, for comparison
with future changes. They are not screenshots of the original upstream app.
The print-tray model thumbnail is masked in the public images.

### Collections and print tray

![Role-grouped Collections and the right-hand print tray](docs/screenshots/2026-11-28/collections-overview.png)

### Faction collections within HQ

![HQ collections grouped by faction, with breadcrumbs](docs/screenshots/2026-11-28/hq-collections.png)

### Faction overview

![Faction browsing overview and print tray](docs/screenshots/2026-11-28/faction-overview.png)

## General improvements

### Browsing
- **Folder view:** drill down through nested folders using folder cards,
  breadcrumbs and a collapsible tree (`LibraryTree.tsx`, `libraryHierarchy.ts`).
- **Hierarchy import:** a JSON hierarchy can be imported without moving or
  rescanning files.
- **Collections:** collection cards show the parent path, so repeated names
  such as `01_HQ` can be told apart.
- **Scroll position:** expanding or collapsing a collection keeps your place on
  the page.
- **Exploration sidebar:** search collections, jump to recently added kits or
  favourites, or pick a random kit.
- **Quick view:** inspect a kit without leaving the current browse position.
- **Top bar:** the two top bars are merged into one, and the autoplay "Recently
  added" hero has been removed.

### Print planning
- **Print tray:** a sticky right-hand print tray, or a slide-out panel on small
  screens (`printPlan.ts`).
- **Adding models:** pin a model or drag its card into the tray.
- **Projects:** named print projects record the chosen STL/3MF file, quantity,
  a note and a status (planning, ready or printed). They are saved in browser
  local storage and never modify the library.

### 3D viewer (`STLViewer.tsx`, `viewerGeometry.ts`)
- **Navigation:** Orbit and Pan tools, view presets (front, back, right, top,
  three-quarter), Fit, Reset and auto-orbit.
- **Orientation:**
  - 90° rotations about X, Y and Z.
  - **Set base:** click the face that should rest on the ground.
  - Orientation changes are temporary and don't edit the file.
- **Ground and grid:** optional ground and grid references.
- **Rendering modes:**
  - Shaded.
  - Studio, which adds soft shadows and screen-space ambient occlusion.
  - Wireframe.
- **Fake files:** image files disguised as `.stl` or `.3mf` are excluded from
  3D selection.

### Appearance (`AppearanceSettings.tsx`, `AppearanceContext.tsx`)
- **Settings → Appearance:** pick a colour scheme, model and background colours,
  and the viewer's default rendering, ground and grid settings.

### Thumbnails and performance (`thumbnailSource.ts`)
- **Static thumbnails:** library cards show static thumbnail images instead of
  loading a live 3D model for every card. The full 3D model loads only in quick
  view or on the detail page, or when you click **3D** on a card.
- **Bulk generator:** generated thumbnails are saved as PNGs in each kit folder.
- **Source file:** the generator renders the largest STL/3MF file of 60 MB or
  less. If every file is larger, it uses the smallest one.

### Windows portable
- **Shortcuts:** `scripts/install-shortcuts.ps1` creates desktop and Start menu
  shortcuts that launch silently through `Start.vbs`.

## Warhammer-specific features
These are probably too specialised for upstream.

- **Indexed scan mode:** kits are defined by a reviewed
  `Admin/My3DLibrary Kit Folders.json` index instead of folder heuristics. It
  supports provisional entries, safety checks on paths and symlinks, and
  read-only handling of indexed kits (`localScanner.ts`, `modelFolder.ts`).
- **Faction view:** a virtual hierarchy by game, faction, chapter or clan, and
  unit type (`warhammerHierarchy.ts`).
- **Role-grouped Collections:** numbered role folders from every faction
  (`01_HQ`, `02_Troops`…) are combined into a single HQ, Troops or Elites group.
  You open a role, pick a faction's collection, then browse its models.
- **Duplicate collapse:** kits whose complete contents are identical by
  SHA-256 are shown once in browsing. No files or database records are
  deleted.
- **AI recognition import:** `scripts/import_warhammer_recognition.py` imports
  local AI recognition suggestions as searchable, unconfirmed metadata. Original
  kit names are kept. The script requires `--root`, `--inventory`, `--results`
  and `--database`, and changes nothing unless `--apply` is given.

## Tests
New Vitest suites cover:
- hierarchy, faction and role grouping;
- print plans;
- appearance settings;
- viewer geometry;
- thumbnail source selection;
- indexed scanning;
- model folders;
- the local file proxy.

Run them with `npx vitest run`.
