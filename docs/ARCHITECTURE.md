# Architecture

Warhammer Workbench builds on My3DLibrary's local Express and tRPC server,
SQLite database, React client and model library scanner.

Library roots and model metadata live in the database; source models remain in
their folders. Folder hierarchy imports and print projects are browser-local.
Faction browsing derives a virtual hierarchy and does not move files.
Role-grouped collections combine matching category roles for navigation.

Indexed scanning uses a reviewed kit-boundary index within a library root.
It validates paths and avoids following links outside the root; indexed kits
are not deleted by ordinary scan reconciliation. Recognition records are
unconfirmed suggestions, separate from tags and physical folder layout.
See the [AI preparation guide](AI-WARHAMMER-LIBRARY-SETUP.md) for safeguards.

Gallery cards use stored images rather than loading every mesh. The viewer and
thumbnail generator share STL/3MF geometry parsing. Generated thumbnails have
transparent backgrounds and can be tinted by the selected theme. The print tray
is a browser-local plan and does not control a printer or change source meshes.

Faction appearance is independent of library filtering. Day and night scenery
assets and their picker previews are bundled with the client. Appearance
preferences are stored in the browser.
