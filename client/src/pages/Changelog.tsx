import { ExternalLink } from "lucide-react";

const changes = [
  "Browse by faction, chapter, folder or collection role, with day and night faction scenery.",
  "Plan named print projects with file selection, quantities, notes and statuses.",
  "View STL and 3MF models, adjust their orientation and generate transparent thumbnails.",
  "Explore the optional library of 25 original generic demo models.",
  "Use reviewed nested-kit indexes and optional AI-assisted classification.",
  "The server listens locally by default; network access requires explicit configuration.",
];

export default function Changelog() {
  return (
    <div className="min-h-screen text-foreground">
      <div className="max-w-2xl mx-auto px-4 py-10">
        <h1 className="text-2xl font-bold mb-1">Changelog</h1>
        <p className="text-muted-foreground text-sm">
          Warhammer Workbench — Powered by My3DLibrary
        </p>
        <a
          href="https://github.com/jameslatto-droid/warhammer-3d-viewer/releases"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 mt-2"
        >
          View Workbench releases <ExternalLink className="w-3 h-3" />
        </a>
        <h2 className="text-lg font-semibold mt-8 mb-4">v1.0 Community Edition</h2>
        <ul className="space-y-2.5 list-disc pl-5 text-sm text-muted-foreground">
          {changes.map(change => <li key={change}>{change}</li>)}
        </ul>
        <p className="text-xs text-muted-foreground mt-12">
          Built on{" "}
          <a className="text-primary underline" href="https://github.com/kenny-print-it/My3DLibrary" target="_blank" rel="noopener noreferrer">
            My3DLibrary by Kenny Print It?
          </a>
          . Report Workbench issues in{" "}
          <a className="text-primary underline" href="https://github.com/jameslatto-droid/warhammer-3d-viewer/issues" target="_blank" rel="noopener noreferrer">
            this repository
          </a>.
        </p>
      </div>
    </div>
  );
}
