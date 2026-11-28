# Warhammer Workbench — Powered by My3DLibrary

**A free, self-hosted 3D model library and print planning workbench for Warhammer 40,000 and tabletop miniature enthusiasts.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE) · [Source releases](https://github.com/jameslatto-droid/warhammer-3d-viewer/releases) · [AI library setup guide](docs/AI-WARHAMMER-LIBRARY-SETUP.md) · [Original My3DLibrary](https://github.com/kenny-print-it/My3DLibrary)

**Built on the excellent work of [Kenny Print It?](https://github.com/kenny-print-it), the original creator of [My3DLibrary](https://github.com/kenny-print-it/My3DLibrary).** His application provides a genuinely useful foundation for organising, browsing and managing large 3D printing collections. In particular, its optional AI-powered tagging makes it much easier to find and categorise models that would otherwise take considerable time to catalogue manually. The built-in 3D viewer, thumbnail tools and local library management make it a valuable hobby application in its own right.

Warhammer Workbench builds on that foundation as an independent community fork, retaining the core My3DLibrary capabilities and extending them into a dedicated workspace for Warhammer and tabletop miniature enthusiasts. The aim is to bring large STL and 3MF collections, faction organisation, miniature browsing and print project planning together in one place. Many thanks to Kenny for making the original application available to the community. [Support the original creator on Ko-fi](https://ko-fi.com/kennyprintit).

![Faction home with faction and chapter navigation](docs/screenshots/faction-home.png)

## Features

- **Faction appearance:** nine visual themes (Neutral, Ultramarines, Blood Angels, Dark Angels, Necrons, Adeptus Mechanicus, Chaos, Orks and T'au), each with day/night scenery, matching emblems and adjustable intensity, blur and surface styling. Night is the default; preferences are remembered per faction. Appearance does not filter the library.
- **Organise armies and collections:** browse by game, faction, chapter/clan, unit type, nested folders or role-grouped collections (HQ, Troops, Elites and more). Search, favourites and a collapsible navigation tree help manage large collections.
- **Interactive STL/3MF viewer:** orbit, pan, preset views, temporary model orientation, set base, grid, shaded, studio and wireframe rendering. Switch between individual files without changing the source mesh.
- **Print planning:** drag or pin models into named projects, select files and quantities, add notes and track planning/ready/printed status. The print tray is a planning tool, not a printer controller or slicer.
- **Thumbnail workflow:** static gallery previews, individual and bulk generation, transparent greyscale renders tinted to the selected theme; original kit photographs are not tinted.
- **AI-assisted organisation:** optional local or online tagging, recognition imports with unconfirmed suggestions, reviewed kit indexes and an [AI library preparation guide](docs/AI-WARHAMMER-LIBRARY-SETUP.md).
- **First-run demo:** explore 25 original generic tabletop STL models, dedicated to the public domain under CC0-1.0. The demo is copied into app data only when no library is configured.
- **Local library management:** multiple locations, custom virtual hierarchy, indexed kit boundaries, duplicate grouping without deleting files, and ordinary collection browsing.

## Screenshots

### Space Marines HQ model gallery — Blood Angels theme
![Space Marines HQ gallery with miniature renders](docs/screenshots/model-gallery.png)

### Interactive 3D viewer and AI recognition
![Model detail with 3D viewer controls and AI recognition](docs/screenshots/model-detail.png)

### Collections and print planning — Blood Angels theme
![Role-grouped collections and print tray](docs/screenshots/collection-browser.png)

### HQ collections across factions — T'au day theme
![HQ collections grouped by faction](docs/screenshots/faction-collections.png)

### Necrons theme and appearance controls
![Faction picker and scenery settings](docs/screenshots/appearance-settings.png)

## Getting started

Warhammer Workbench is a source-first community project. Clone the repository or download a source archive from the [releases page](https://github.com/jameslatto-droid/warhammer-3d-viewer/releases) to run, explore and modify the application.

### Requirements

- Node.js 22 LTS
- pnpm 10.4.1 (the version specified in `package.json`)
- Git, if cloning the repository

If pnpm is not installed, run `npm install -g pnpm@10.4.1`.

### Run from source (Windows PowerShell)

```powershell
git clone --branch warhammer-workbench https://github.com/jameslatto-droid/warhammer-3d-viewer.git
cd warhammer-3d-viewer
pnpm install --frozen-lockfile
$env:NODE_ENV = 'development'
pnpm exec tsx watch server/_core/index.ts
```

On Linux or macOS, use the same clone and install commands, followed by `pnpm dev`. Platform-specific packaging is separate from running the source.

Open the local URL printed in the terminal (normally [http://127.0.0.1:3000](http://127.0.0.1:3000)). Choose **Try the 25-model demo** or add your own folder in **Settings → Library**, then start a scan. Press Ctrl+C in the terminal to stop the server.

### Production build

```powershell
pnpm check
pnpm test
pnpm run build
$env:NODE_ENV = 'production'
node dist/index.js
```

On Linux or macOS, use `pnpm start` after building. For development, testing and packaging guidance, see [Development](docs/DEVELOPMENT.md).

The server binds to the local computer by default. Use a separate data directory and an unused port when testing alongside an existing installation.

### Portable distribution

A prebuilt Windows executable is not required. Source archives contain editable application code, not an installed application or a signed executable. The [portable guide](README-PORTABLE.md) describes the optional portable packaging format for anyone who wishes to build it.

## AI and privacy

AI is optional. Local Ollama can analyse models offline; compatible online providers may receive selected thumbnail images or text metadata when deliberately configured. Review provider terms and quotas before enabling them. The library is local; no personal model collection is bundled. The AI setup guide configures tagging, not the separate assistant-driven library preparation workflow. Recognition suggestions remain unconfirmed until reviewed.

## Contributing and support

Report Workbench-specific issues in [this fork](https://github.com/jameslatto-droid/warhammer-3d-viewer/issues). For the original project, visit [Kenny Print It?'s My3DLibrary](https://github.com/kenny-print-it/My3DLibrary).

Thank you to **Kenny Print It?** for creating My3DLibrary and sharing it with the community. Please consider supporting the original creator on [Ko-fi](https://ko-fi.com/kennyprintit), [YouTube](https://www.youtube.com/@hahakenny) or [MakerWorld](https://makerworld.com/en/@hahakenny).

## Licence and affiliation

Application code: [MIT](LICENSE), including the copyright notice declared in
the [upstream README](https://github.com/kenny-print-it/My3DLibrary#license).
The generic demo models are separately [CC0-1.0](client/public/demo-library/LICENSE.txt).
See [third-party notices](THIRD-PARTY-NOTICES.txt) for dependency licences.
User-supplied models are not included or licensed by this project.

Warhammer Workbench is an unofficial, independent fan project, not affiliated with, endorsed by or sponsored by Games Workshop. Warhammer, Warhammer 40,000 and related names and marks belong to their respective owners. Faction scenery is AI-generated fan artwork. No rights to third-party miniature designs or trademarks are granted.

Maintained by [jameslatto-droid](https://github.com/jameslatto-droid). Powered by My3DLibrary.
