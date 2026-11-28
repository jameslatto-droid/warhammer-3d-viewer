import { ChevronRight, FolderOpen, Upload } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { resolveLibraryPath, type LibraryBranch } from "@/lib/libraryHierarchy";

export function LibraryTree<T>({
  tree, path, onNavigate, onImport, onClear, hasCustomPaths, renderModels, allowImport = true, rootLabel = "All folders",
}: {
  tree: LibraryBranch<T>;
  path: string[];
  onNavigate: (path: string[]) => void;
  onImport: (file: File) => void;
  onClear: () => void;
  hasCustomPaths: boolean;
  renderModels: (models: T[]) => ReactNode;
  allowImport?: boolean;
  rootLabel?: string;
}) {
  const { branch, path: currentPath } = resolveLibraryPath(tree, path);
  const input = useRef<HTMLInputElement>(null);
  const folders = Array.from(branch.children).sort(([a], [b]) => a.localeCompare(b));

  return (
    <section aria-label="Library folders" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Library breadcrumbs" className="flex flex-wrap items-center gap-1 text-sm">
          {[rootLabel, ...currentPath].map((label, index) => (
            <span key={index} className="flex items-center gap-1">
              {index > 0 && <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />}
              {index === currentPath.length ? (
                <span aria-current="location" className="px-1 font-semibold">{label}</span>
              ) : (
                <button type="button" className="rounded px-1 text-muted-foreground hover:text-foreground"
                  onClick={() => onNavigate(currentPath.slice(0, index))}>{label}</button>
              )}
            </span>
          ))}
        </nav>
        {allowImport && <div className="flex items-center gap-2">
          {hasCustomPaths && (
            <button type="button" onClick={onClear} className="rounded px-2 py-1 text-sm text-muted-foreground hover:text-foreground">
              Reset hierarchy
            </button>
          )}
          <input ref={input} type="file" accept=".json,application/json" aria-label="Hierarchy JSON file" hidden
            onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) onImport(file);
            }} />
          <button type="button" onClick={() => input.current?.click()}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-secondary px-3 py-2 text-sm">
            <Upload className="size-4" aria-hidden="true" /> Import hierarchy
          </button>
        </div>}
      </div>
      {folders.length > 0 && (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {folders.map(([name, folder]) => (
            <li key={name}>
              <button type="button" onClick={() => onNavigate([...currentPath, name])}
                className="flex w-full items-center gap-2 rounded-lg border border-border bg-card p-3 text-left hover:bg-secondary">
                <FolderOpen className="size-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="flex-1 break-words">{name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{folder.total} {folder.total === 1 ? "kit" : "kits"}</span>
                <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {branch.models.length > 0 && renderModels(branch.models)}
    </section>
  );
}
