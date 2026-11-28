import { useState, useMemo, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import {
  Search, Filter, X, Heart, Box, FolderOpen, RefreshCw,
  ArrowUpDown, CheckCheck, ChevronDown, ChevronRight,
  GripVertical, LayoutList, Settings, Archive,
  CheckSquare, Square, Tags, Plus, Sparkles, Eye, Trash2,
  Clock3, Compass, BookmarkPlus, CheckCircle2, CircleDot, XCircle, Dices, PanelLeft, PanelRight, LayoutGrid, Globe2, Shield,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@/components/ui/collapsible";
import STLViewer, { type STLViewerHandle } from "@/components/STLViewer";
import { pickThumbnailSource } from "@/lib/thumbnailSource";
import NavBar from "@/components/NavBar";
import { FactionEmblem, ResinPrinterIcon } from "@/components/FactionEmblem";
import { FactionLanding } from "@/components/FactionLanding";
import { factionEmblemForLabel } from "@/lib/factionLanding";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useAuth } from "@/_core/hooks/useAuth";
import { LibraryTree } from "@/components/LibraryTree";
import {
  buildLibraryTree, collectionParentPath, collectionRole, combineCollectionRoles, groupModelsByCollection, hierarchyPathSchema, hierarchyPathStorageKey, hierarchyStorageKey,
  maxHierarchyFileBytes,
  parseHierarchy, resolveLibraryPath, type LibraryHierarchy,
} from "@/lib/libraryHierarchy";
import {
  addPrintItem, createPrintPlan, createPrintProject, parsePrintPlan, printPlanStorageKey,
  removePrintItem, removePrintProject, selectPrintProject, updatePrintItem,
  type PrintItem, type PrintPlan,
} from "@/lib/printPlan";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// Local version: images served directly from local filesystem
function getModelImageUrl(images: any[] | null | undefined, heroImage: string | null | undefined, _size: number): string | null {
  if (!images || images.length === 0) return null;
  if (heroImage) {
    // If heroImage is already a usable URL (local-files proxy, Drive proxy, or absolute URL), return it directly.
    // This covers local files where heroImage = thumbnailLink = "/local-files/..."
    if (heroImage.startsWith('/local-files/') || heroImage.startsWith('/api/drive-image/') || heroImage.startsWith('http')) {
      return heroImage;
    }
    // Fallback: find the matching image object by any known field
    const hero = images.find((img: any) =>
      img.thumbnailLink === heroImage ||
      img.webContentLink === heroImage ||
      img.localUrl === heroImage ||
      img.thumbnailUrl === heroImage ||
      (img.id && (heroImage.includes(img.id) || heroImage === `/api/drive-image/${img.id}`))
    );
    if (hero) return hero.localUrl || hero.thumbnailUrl || hero.thumbnailLink || null;
  }
  return images[0]?.localUrl || images[0]?.thumbnailUrl || images[0]?.thumbnailLink || null;
}

type SortOption = "name_asc" | "name_desc" | "newest" | "drive_created" | "most_files" | "most_renders";

const SORT_KEY = "printlib_sort_v1";
const WORKBENCH_BROWSE_MODE_KEY = "printlib_workbench_browse_mode_v2";
const RETURN_TO_BROWSE_KEY = "printlib_workbench_return_to_browse";
const VALID_SORTS: SortOption[] = ["name_asc", "name_desc", "newest", "drive_created", "most_files", "most_renders"];

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "name_asc", label: "A → Z" },
  { value: "name_desc", label: "Z → A" },
  { value: "newest", label: "Newest Scanned" },
  { value: "drive_created", label: "Newest on Drive" },
  { value: "most_files", label: "Most Files" },
  { value: "most_renders", label: "Most Renders" },
];

const TAG_COLORS = [
  "#6366f1", "#8b5cf6", "#ec4899", "#f43f5e", "#f97316",
  "#eab308", "#22c55e", "#14b8a6", "#06b6d4", "#3b82f6",
];

type PreviewCardModel = {
  id: number;
  name: string;
  images: { thumbnailLink: string }[] | null;
  heroImage: string | null;
  modelFiles: { name: string; webContentLink: string; mimeType?: string }[] | null;
};
type InspectorModel = PreviewCardModel & { path?: string | null; fileCount?: number | null; imageCount?: number | null; customNotes?: string | null };

const isGeneratedThumbnail = (url: string) => /\/thumbnail_generated_[^/]*\.png$/i.test(decodeURIComponent(url.split("?")[0]));
// Bumped when generated thumbnails are rewritten in place, so browsers do not reuse cached copies.
const generatedThumbnailVersion = "transparent-1";

function ModelPreview({ model, selectMode = false, showControls = false, compact = false }: { model: PreviewCardModel; selectMode?: boolean; showControls?: boolean; compact?: boolean }) {
  const previewRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [show3D, setShow3D] = useState(false);
  const heroThumb = getModelImageUrl(model.images, model.heroImage, 400);
  const thumb = heroThumb && isGeneratedThumbnail(heroThumb) ? `${heroThumb}?v=${generatedThumbnailVersion}` : heroThumb;
  const viewable = model.modelFiles?.filter(file => file.webContentLink && !file.mimeType?.startsWith("image/")) ?? [];
  const firstViewable = viewable.find(file => file.name?.toLowerCase().endsWith(".3mf"))
    ?? viewable.find(file => file.name?.toLowerCase().endsWith(".stl"));
  // Gallery cards stay static unless the user asks for 3D; only quick view auto-loads meshes.
  const showing3D = !!firstViewable && (show3D || (showControls && (!thumb || imgError)));

  useEffect(() => {
    const element = previewRef.current;
    if (!element) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => { setShow3D(false); }, [model.id]);
  useLayoutEffect(() => { setImgLoaded(false); setImgError(false); }, [thumb, visible]);

  return (
    <div ref={previewRef} className="absolute inset-0">
      {visible && <>
      {thumb && !imgLoaded && !imgError && !showing3D && <div className="absolute inset-0 shimmer" />}
      {showing3D && firstViewable ? (
        <div
          className="w-full h-full"
          onClick={event => { if (!selectMode) event.stopPropagation(); }}
          onPointerDown={event => { if (!selectMode) event.stopPropagation(); }}
        >
          <STLViewer
            url={firstViewable.webContentLink}
            fileType={firstViewable.name.toLowerCase().endsWith(".3mf") ? "3mf" : "stl"}
            className="w-full h-full"
            showControls={showControls}
          />
        </div>
      ) : thumb && !imgError ? (
        <div className={cn("relative isolate w-full h-full transition-all duration-300 group-hover:scale-105", imgLoaded ? "opacity-100" : "opacity-0")}>
          <img
            src={thumb}
            alt={model.name}
            className="w-full h-full object-cover"
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgError(true)}
          />
          {isGeneratedThumbnail(thumb) && <span aria-hidden="true" data-testid="thumbnail-tint" className="generated-thumbnail-tint"
            style={{ maskImage: `url("${thumb}")`, WebkitMaskImage: `url("${thumb}")` }} />}
        </div>
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground">
          <Box className={compact ? "w-5 h-5 opacity-30" : "w-10 h-10 opacity-30"} />
          {!compact && <span className="text-xs opacity-50">{firstViewable ? "No image yet" : "No preview"}</span>}
        </div>
      )}
      {firstViewable && !selectMode && !compact && (
        <button
          type="button"
          aria-label={`${showing3D ? "Show image" : "Show 3D"} preview for ${model.name}`}
          onClick={event => { event.stopPropagation(); setShow3D(value => !value); }}
          onPointerDown={event => event.stopPropagation()}
          className={cn("absolute left-2 z-10 rounded-md bg-black/80 px-2 py-1 text-xs font-medium text-white hover:bg-black", showControls ? "top-2" : "bottom-2")}
        >
          {showing3D ? (thumb && !imgError ? "Image" : "Hide 3D") : "3D"}
        </button>
      )}
      </>}
    </div>
  );
}

function ModelCard({ model, onClick, selectMode = false, isSelected = false, inspected = false, listView = false, onToggleSelect, onQuickView, onAddToPrint }: {
  model: any;
  onClick: () => void;
  selectMode?: boolean;
  isSelected?: boolean;
  inspected?: boolean;
  listView?: boolean;
  onToggleSelect?: (id: number) => void;
  onQuickView?: (model: any) => void;
  onAddToPrint?: (model: any) => void;
}) {
  const hasZip = (model.modelFiles as any[] | null)?.some((f: any) => f.name?.toLowerCase().endsWith(".zip"));

  return (
    <div
      className={cn(
        "model-card group relative overflow-hidden border cursor-pointer transition-colors",
        listView && "model-card-list",
        (selectMode && isSelected) || inspected ? "border-primary" : "border-border/50"
      )}
      onClick={() => selectMode ? onToggleSelect?.(model.id) : onClick()}
      onKeyDown={event => {
        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          selectMode ? onToggleSelect?.(model.id) : onClick();
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`Select ${model.name}`}
      draggable={!selectMode}
      onDragStart={event => {
        event.dataTransfer.setData("application/x-print-model-id", String(model.id));
        event.dataTransfer.effectAllowed = "copy";
      }}
    >
      {/* Selection checkbox overlay */}
      {selectMode && (
        <div className="absolute top-2 right-2 z-10">
          {isSelected
            ? <CheckSquare className="w-5 h-5 text-primary drop-shadow" />
            : <Square className="w-5 h-5 text-white/80 drop-shadow" />}
        </div>
      )}
      <div className="model-card-thumb relative aspect-[1.18] overflow-hidden bg-muted/30">
        <ModelPreview model={model} selectMode={selectMode} />
        <div className="pointer-events-none absolute inset-0 card-gradient opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
        {model.isFavorite && (
          <div className="absolute top-2 right-2">
            <Heart className="w-4 h-4 fill-primary text-primary" />
          </div>
        )}
        {!selectMode && (
          <div className="absolute right-2 top-2 z-10 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
            {onQuickView && (
              <button type="button" aria-label={`Quick view ${model.name}`}
                onClick={event => { event.stopPropagation(); onQuickView(model); }}
                onPointerDown={event => event.stopPropagation()}
                className="rounded-md bg-black/75 p-2 text-white hover:bg-black">
                <Eye className="size-4" />
              </button>
            )}
            {onAddToPrint && (
              <button type="button" aria-label={`Add ${model.name} to print tray`}
                onClick={event => { event.stopPropagation(); onAddToPrint(model); }}
                onPointerDown={event => event.stopPropagation()}
                className="rounded-md bg-primary/90 p-2 text-primary-foreground hover:bg-primary">
                <BookmarkPlus className="size-4" />
              </button>
            )}
          </div>
        )}
        {hasZip && (
          <div className="absolute top-2 left-2 group-hover:opacity-0 transition-opacity duration-200 pointer-events-none">
            <span className="flex items-center gap-1 bg-amber-500/80 backdrop-blur-sm text-white text-[10px] px-1.5 py-0.5 rounded-full">
              <Archive className="w-2.5 h-2.5" />
              ZIP
            </span>
          </div>
        )}

        <div className="absolute bottom-2 right-2">
          <span className="rounded bg-background/90 px-1 py-0.5 text-[10px] text-muted-foreground">
            {model.fileCount} file{model.fileCount !== 1 ? "s" : ""}
          </span>
        </div>
      </div>
      <div className="model-card-text border-t border-border/50 px-2.5 py-2">
        <h3 className="truncate text-xs font-semibold text-foreground">{model.name}</h3>
        <div className="mt-1 truncate text-[10px] text-muted-foreground">{model.path || `${model.imageCount} previews`}</div>
        {model.tags && model.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {model.tags.slice(0, 3).map((tag: any) => (
              <span
                key={tag.id}
                className="text-xs px-1.5 py-0.5 rounded-full"
                style={{ backgroundColor: tag.color + "33", color: tag.color }}
              >{tag.name}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ModelQuickView({ model, onClose, onOpen, onAddToPrint }: {
  model: any;
  onClose: () => void;
  onOpen: () => void;
  onAddToPrint: (model: any) => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const fileTypes = Array.from(new Set<string>((model.modelFiles ?? []).map((file: any) =>
    file.name?.split(".").pop()?.toUpperCase()).filter((type: unknown): type is string => typeof type === "string" && type.length > 0)));
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="quick-view-title"
        className="grid max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-2xl border border-border bg-popover shadow-2xl md:grid-cols-[1.15fr_1fr]">
        <div className="relative min-h-64 bg-muted md:min-h-[28rem]">
          <ModelPreview model={model} showControls />
        </div>
        <div className="flex min-h-0 flex-col">
          <div className="flex items-start gap-4 border-b border-border/60 p-5">
            <div className="min-w-0 flex-1">
              <p className="mb-1 text-xs font-medium uppercase tracking-[0.18em] text-primary">Model quick look</p>
              <h2 id="quick-view-title" className="text-xl font-semibold leading-tight">{model.name}</h2>
              <p className="mt-2 break-words text-sm text-muted-foreground">{model.path}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close quick view" className="rounded-lg p-2 text-muted-foreground hover:bg-secondary hover:text-foreground">
              <X className="size-4" />
            </button>
          </div>
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-secondary/60 p-3"><p className="text-lg font-semibold">{model.fileCount ?? model.modelFiles?.length ?? 0}</p><p className="text-xs text-muted-foreground">Files</p></div>
              <div className="rounded-xl bg-secondary/60 p-3"><p className="text-lg font-semibold">{model.imageCount ?? model.images?.length ?? 0}</p><p className="text-xs text-muted-foreground">Previews</p></div>
              <div className="rounded-xl bg-secondary/60 p-3"><p className="text-lg font-semibold">{fileTypes.length || "—"}</p><p className="text-xs text-muted-foreground">File types</p></div>
            </div>
            {fileTypes.length > 0 && <div className="flex flex-wrap gap-2">{fileTypes.map(type =>
              <span key={type} className="rounded-full border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground">{type}</span>)}</div>}
            {(model.tags?.length ?? 0) > 0 && <div><p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Tags</p><div className="flex flex-wrap gap-1.5">{model.tags.map((tag: any) =>
              <span key={tag.id} className="rounded-full px-2 py-1 text-xs" style={{ backgroundColor: `${tag.color ?? "#d97706"}25`, color: tag.color ?? "#d97706" }}>{tag.name}</span>)}</div></div>}
          </div>
          <div className="flex flex-wrap gap-2 border-t border-border/60 p-5">
            <button type="button" onClick={() => onAddToPrint(model)} className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90">
              <ResinPrinterIcon className="size-4" /> Add to print tray
            </button>
            <button type="button" onClick={onOpen} className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-secondary">Full details</button>
          </div>
        </div>
      </section>
    </div>
  );
}

function ModelInspector({ model, onClose, onOpen, onQuickView, onAddToPrint, onShowTray }: {
  model: InspectorModel | null;
  onClose: () => void;
  onOpen: () => void;
  onQuickView: () => void;
  onAddToPrint: () => void;
  onShowTray: () => void;
}) {
  const [tab, setTab] = useState<"overview" | "files" | "notes">("overview");
  useEffect(() => setTab("overview"), [model?.id]);
  return <aside aria-label="Model inspector" className="workbench-panel workbench-inspector">
    <div className="flex items-center justify-between border-b border-border/60 px-3 py-3">
      <h2 className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Model inspector</h2>
      <button type="button" onClick={onClose} aria-label="Hide inspector" className="text-muted-foreground hover:text-foreground"><X className="size-4" /></button>
    </div>
    {model ? <>
      <div className="relative h-56 border-b border-border/60 bg-muted/20"><ModelPreview model={model} /></div>
      <div className="space-y-4 p-3">
        <div><h3 className="break-words text-base font-semibold">{model.name}</h3>
          <p className="mt-1 break-words text-xs text-muted-foreground">{model.path}</p></div>
        <div role="tablist" aria-label="Model inspector sections" className="flex gap-4 border-b border-border/60">
          {(["overview", "files", "notes"] as const).map(section =>
            <button key={section} type="button" role="tab" aria-selected={tab === section} onClick={() => setTab(section)}
              className={cn("border-b px-0 py-2 text-xs capitalize", tab === section ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>{section}</button>)}
        </div>
        {tab === "overview" && <div role="tabpanel" className="space-y-2 text-xs">
          <div className="flex justify-between gap-3"><span className="text-muted-foreground">Model files</span><span>{model.fileCount ?? model.modelFiles?.length ?? 0}</span></div>
          <div className="flex justify-between gap-3"><span className="text-muted-foreground">Preview images</span><span>{model.imageCount ?? model.images?.length ?? 0}</span></div>
        </div>}
        {tab === "files" && <div role="tabpanel" className="max-h-40 space-y-2 overflow-auto text-xs text-muted-foreground">
          {model.modelFiles?.length ? model.modelFiles.map((file, index) => <p key={`${file.webContentLink}-${index}`} className="break-words">{file.name}</p>) : "No model files."}
        </div>}
        {tab === "notes" && <div role="tabpanel" className="whitespace-pre-wrap break-words text-xs text-muted-foreground">{model.customNotes || "No notes yet. Open full details to add notes."}</div>}
        <button type="button" onClick={onQuickView} className="w-full rounded border border-border px-3 py-2 text-left text-xs hover:bg-secondary">Quick look</button>
        <button type="button" onClick={onOpen} className="w-full rounded border border-border px-3 py-2 text-left text-xs hover:bg-secondary">Open full details and 3D viewer</button>
      </div>
      <div className="mt-auto grid gap-2 border-t border-border/60 p-3">
        <button type="button" onClick={onAddToPrint} className="flex items-center justify-center gap-2 rounded border border-primary/50 bg-primary/10 px-3 py-2 text-xs text-primary hover:bg-primary/20"><ResinPrinterIcon className="size-4" /> Add to print project</button>
        <button type="button" onClick={onShowTray} className="text-xs text-muted-foreground hover:text-foreground">Open print tray</button>
      </div>
    </> : <div className="p-4 text-xs text-muted-foreground">Select a model to inspect it here.
      <button type="button" onClick={onShowTray} className="mt-4 block text-primary hover:underline">Open print tray</button>
    </div>}
  </aside>;
}

function PrintTray({ plan, project, models, onSelectProject, onCreateProject, onRemoveProject, onAddModel, onRemoveModel, onUpdateItem, onOpenModel }: {
  plan: PrintPlan;
  project: PrintPlan["projects"][number];
  models: any[];
  onSelectProject: (id: string) => void;
  onCreateProject: (name: string) => void;
  onRemoveProject: () => void;
  onAddModel: (id: number) => void;
  onRemoveModel: (id: number) => void;
  onUpdateItem: (id: number, patch: Partial<PrintItem>) => void;
  onOpenModel: (id: number) => void;
}) {
  const [name, setName] = useState("");
  const [dropActive, setDropActive] = useState(false);
  const [expanded, setExpanded] = useState(true);
  const entries = Object.entries(project.items).map(([id, item]) => ({
    id: Number(id), item, model: models.find(model => model.id === Number(id)),
  })).filter((entry): entry is typeof entry & { model: any } => !!entry.model);
  const done = entries.filter(entry => entry.item.status === "printed").length;
  const ready = entries.filter(entry => entry.item.status === "ready").length;
  const sections: Array<{ status: PrintItem["status"]; label: string; icon: typeof CircleDot }> = [
    { status: "planning", label: "Planning", icon: CircleDot },
    { status: "ready", label: "Ready to print", icon: CheckCircle2 },
    { status: "printed", label: "Printed", icon: CheckCircle2 },
  ];

  return (
    <aside id="print-tray" aria-label="Print project tray"
      onDragOver={event => { if (event.dataTransfer.types.includes("application/x-print-model-id")) { event.preventDefault(); setDropActive(true); } }}
      onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropActive(false); }}
      onDrop={event => {
        const id = Number(event.dataTransfer.getData("application/x-print-model-id"));
        if (Number.isInteger(id) && id > 0) { event.preventDefault(); onAddModel(id); }
        setDropActive(false);
      }}
      className={cn("rounded-2xl border bg-card shadow-lg transition-colors sticky top-[calc(var(--app-header-height,64px)+1rem)] max-h-[calc(100dvh-var(--app-header-height,64px)-2rem)] overflow-y-auto max-lg:fixed max-lg:right-3 max-lg:z-40 max-lg:w-[min(320px,calc(100vw-1.5rem))]",
        expanded && "lg:min-h-[calc(100dvh-var(--app-header-height,64px)-2rem)]",
        dropActive ? "border-primary bg-primary/10 ring-2 ring-primary/30" : "border-border/70")}>
      <div className="border-b border-border/60 p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2"><div className="rounded-lg bg-primary/15 p-2 text-primary"><ResinPrinterIcon className="size-4" /></div><div><h2 className="font-semibold">Print tray</h2><p className="text-xs text-muted-foreground">Your next project, gathered</p></div></div>
          <button type="button" onClick={() => setExpanded(value => !value)} aria-expanded={expanded} aria-label={expanded ? "Collapse print tray" : "Expand print tray"} className="rounded-lg p-2 text-muted-foreground hover:bg-secondary"><ChevronDown className={cn("size-4 transition-transform", !expanded && "-rotate-90")} /></button>
        </div>
        {expanded && <>
          <select aria-label="Active print project" value={project.id} onChange={event => onSelectProject(event.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm">
            {plan.projects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <form className="mt-2 flex gap-2" onSubmit={event => { event.preventDefault(); if (name.trim()) { onCreateProject(name); setName(""); } }}>
            <input aria-label="New print project name" value={name} onChange={event => setName(event.target.value)} placeholder="New project…" maxLength={80}
              className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground" />
            <button type="submit" disabled={!name.trim() || plan.projects.length >= 50} aria-label="Create print project" className="rounded-lg bg-secondary px-3 text-sm font-medium hover:bg-secondary/80 disabled:opacity-40"><Plus className="size-4" /></button>
          </form>
          {plan.projects.length > 1 && <button type="button" onClick={onRemoveProject} className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive"><Trash2 className="size-3" /> Delete this project</button>}
        </>}
      </div>
      {expanded && <div className="p-4">
        <div className="mb-3 grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-lg bg-secondary/60 p-2"><p className="font-semibold">{entries.length}</p><p className="text-[10px] text-muted-foreground">Models</p></div>
          <div className="rounded-lg bg-secondary/60 p-2"><p className="font-semibold">{ready}</p><p className="text-[10px] text-muted-foreground">Ready</p></div>
          <div className="rounded-lg bg-secondary/60 p-2"><p className="font-semibold">{done}</p><p className="text-[10px] text-muted-foreground">Printed</p></div>
        </div>
        <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${entries.length ? done / entries.length * 100 : 0}%` }} /></div>
        {entries.length === 0 ? (
          <div className={cn("rounded-xl border border-dashed p-5 text-center", dropActive ? "border-primary" : "border-border")}>
            <BookmarkPlus className="mx-auto mb-2 size-6 text-primary" /><p className="text-sm font-medium">Start your print list</p>
            <p className="mt-1 text-xs text-muted-foreground">Drag a model here or use its pin button.</p>
          </div>
        ) : <div className="space-y-4">
          {sections.map(section => {
            const items = entries.filter(entry => entry.item.status === section.status);
            if (!items.length) return null;
            const Icon = section.icon;
            return <section key={section.status}><h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"><Icon className="size-3.5" />{section.label}<span className="ml-auto">{items.length}</span></h3>
              <div className="space-y-2">{items.map(({ id, model, item }) => {
                const printableFiles = (model.modelFiles ?? []).filter((file: any) =>
                  /\.(stl|3mf)$/i.test(file.name ?? "") && !file.mimeType?.startsWith("image/"));
                return <article key={id} className="rounded-xl border border-border/70 bg-background/70 p-2.5">
                <div className="flex gap-2">
                  <div className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-muted"><ModelPreview model={model} compact /></div>
                  <div className="min-w-0 flex-1"><button type="button" onClick={() => onOpenModel(id)} className="line-clamp-2 text-left text-xs font-medium hover:text-primary">{model.name}</button><p className="mt-1 text-[10px] text-muted-foreground">{item.quantity} planned</p></div>
                  <button type="button" onClick={() => onRemoveModel(id)} aria-label={`Remove ${model.name} from print tray`} className="self-start rounded p-1 text-muted-foreground hover:bg-secondary hover:text-destructive"><XCircle className="size-3.5" /></button>
                </div>
                <div className="mt-2 grid grid-cols-[1fr_64px] gap-2">
                  <select aria-label={`Print status for ${model.name}`} value={item.status} onChange={event => onUpdateItem(id, { status: event.target.value as PrintItem["status"] })} className="min-w-0 rounded-md border border-border bg-card px-2 py-1.5 text-xs">
                    <option value="planning">Planning</option><option value="ready">Ready</option><option value="printed">Printed</option>
                  </select>
                  <input aria-label={`Quantity for ${model.name}`} type="number" min={1} max={999} value={item.quantity} onChange={event => onUpdateItem(id, { quantity: Math.min(999, Math.max(1, Number(event.target.value) || 1)) })} className="w-full rounded-md border border-border bg-card px-2 py-1.5 text-xs" />
                </div>
                {printableFiles.length > 0 && <select aria-label={`File to print for ${model.name}`} value={item.fileName ?? ""}
                  onChange={event => onUpdateItem(id, { fileName: event.target.value || null })}
                  className="mt-2 w-full rounded-md border border-border bg-card px-2 py-1.5 text-xs">
                  <option value="">Choose a 3D file…</option>
                  {printableFiles.map((file: any, index: number) => <option key={`${file.name}-${index}`} value={file.name}>{file.name}</option>)}
                </select>}
                <input aria-label={`Note for ${model.name}`} value={item.note} maxLength={500} onChange={event => onUpdateItem(id, { note: event.target.value })} placeholder="Add a note…"
                  className="mt-2 w-full rounded-md border border-border bg-card px-2 py-1.5 text-xs placeholder:text-muted-foreground" />
              </article>;
              })}</div>
            </section>;
          })}
        </div>}
      </div>}
    </aside>
  );
}

function ModelCardSkeleton() {
  return (
    <div className="rounded-xl overflow-hidden bg-card border border-border/50">
      <div className="aspect-[4/3] shimmer" />
      <div className="p-3 space-y-2">
        <Skeleton className="h-4 w-3/4 bg-muted" />
        <Skeleton className="h-3 w-1/2 bg-muted" />
      </div>
    </div>
  );
}

const FILE_TYPES = ["stl", "3mf", "obj", "step"];

const COLLAPSED_KEY = "printlib_collapsed_categories";

function useCategoryCollapse() {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(COLLAPSED_KEY);
      return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
    } catch {
      return new Set();
    }
  });

  const persist = (next: Set<string>) => {
    try { localStorage.setItem(COLLAPSED_KEY, JSON.stringify(Array.from(next))); } catch {}
  };

  const toggle = useCallback((id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      persist(next);
      return next;
    });
  }, []);

  const collapseAll = useCallback((ids: string[]) => {
    const next = new Set(ids);
    persist(next);
    setCollapsed(next);
  }, []);

  const expandAll = useCallback(() => {
    const next = new Set<string>();
    persist(next);
    setCollapsed(next);
  }, []);

  return { collapsed, toggle, collapseAll, expandAll };
}

// Responsive column count hook
function useColumnCount(container: React.RefObject<HTMLDivElement | null>, tileSize: number, listView: boolean) {
  const [cols, setCols] = useState(2);
  useEffect(() => {
    function update() {
      const width = container.current?.clientWidth ?? 0;
      setCols(listView ? 1 : Math.max(1, Math.floor((width + 10) / (tileSize + 10))));
    }
    update();
    const observer = new ResizeObserver(update);
    if (container.current) observer.observe(container.current);
    return () => observer.disconnect();
  }, [container, tileSize, listView]);
  return cols;
}

// Virtual scrolling grid for large model lists
function VirtualModelGrid({
  models,
  isReordering,
  onNavigate,
  selectMode = false,
  selectedModels,
  onToggleSelect,
  onQuickView,
  onAddToPrint,
  onInspect,
  inspectedId,
  listView = false,
  tileSize = 190,
}: {
  models: any[];
  isReordering: boolean;
  onNavigate: (path: string) => void;
  selectMode?: boolean;
  selectedModels?: Set<number>;
  onToggleSelect?: (id: number) => void;
  onQuickView?: (model: any) => void;
  onAddToPrint?: (model: any) => void;
  onInspect?: (model: any) => void;
  inspectedId?: number;
  listView?: boolean;
  tileSize?: number;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const cols = useColumnCount(parentRef, tileSize, listView);
  const CARD_HEIGHT = listView ? 80 : tileSize + 50;
  const GAP = 10;
  const rows = Math.ceil(models.length / cols);
  const [scrollMargin, setScrollMargin] = useState(0);
  useLayoutEffect(() => {
    if (parentRef.current) setScrollMargin(parentRef.current.getBoundingClientRect().top + window.scrollY);
  });
  const rowVirtualizer = useWindowVirtualizer({
    count: rows,
    estimateSize: () => CARD_HEIGHT + GAP,
    overscan: 3,
    scrollMargin,
  });
  const totalHeight = rowVirtualizer.getTotalSize();
  return (
    <div ref={parentRef} style={{ position: "relative", height: `${totalHeight}px` }}>
      {rowVirtualizer.getVirtualItems().map((virtualRow) => {
        const startIdx = virtualRow.index * cols;
        const rowModels = models.slice(startIdx, startIdx + cols);
        return (
          <div
            key={virtualRow.key}
            data-index={virtualRow.index}
            ref={rowVirtualizer.measureElement}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              transform: `translateY(${virtualRow.start - scrollMargin}px)`,
              display: "grid",
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              gap: `${GAP}px`,
              paddingBottom: `${GAP}px`,
            }}
          >
            {rowModels.map((model) => (
              <ModelCard
                key={model.id}
                model={model}
                onClick={() => !isReordering && (onInspect ? onInspect(model) : onNavigate(`/model/${model.id}`))}
                selectMode={selectMode}
                isSelected={selectedModels?.has(model.id) ?? false}
                inspected={model.id === inspectedId}
                listView={listView}
                onToggleSelect={onToggleSelect}
                onQuickView={onQuickView}
                onAddToPrint={onAddToPrint}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}

function SortableCategoryRow({
  group,
  isReordering,
  collapsed,
  toggle,
  onNavigate,
  onViewAll,
  selectMode = false,
  selectedModels,
  onToggleSelect,
  onQuickView,
  onAddToPrint,
  onInspect,
  inspectedId,
  listView,
  tileSize,
}: {
  group: { category: any; models: any[] };
  isReordering: boolean;
  collapsed: Set<string>;
  toggle: (id: string) => void;
  onNavigate: (path: string) => void;
  onViewAll: (id: number) => void;
  selectMode?: boolean;
  selectedModels?: Set<number>;
  onToggleSelect?: (id: number) => void;
  onQuickView?: (model: any) => void;
  onAddToPrint?: (model: any) => void;
  onInspect?: (model: any) => void;
  inspectedId?: number;
  listView?: boolean;
  tileSize?: number;
}) {
  const catKey = String(group.category.id);
  const isCollapsed = collapsed.has(catKey);
  const parentPath = collectionParentPath(group.category);
  const label = group.category.customLabel || group.category.name;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: group.category.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };

  return (
    <div ref={setNodeRef} style={style} className="mb-10">
      <Collapsible open={!isCollapsed} onOpenChange={() => !isReordering && toggle(catKey)}>
        <div className="flex items-center gap-3 mb-4">
          {/* Drag handle — only visible in reorder mode */}
          {isReordering && (
            <button
              {...attributes}
              {...listeners}
              className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground p-1 rounded touch-none"
              aria-label="Drag to reorder"
            >
              <GripVertical className="w-4 h-4" />
            </button>
          )}
          <CollapsibleTrigger asChild>
            <button
              className="flex min-w-0 items-center gap-2 text-left group/trigger focus:outline-none"
              aria-label={`${isCollapsed ? "Expand" : "Collapse"} collection ${label}${parentPath ? ` in ${parentPath}` : ""}`}
              disabled={isReordering}
            >
              <span className={cn("transition-transform duration-200 text-muted-foreground group-hover/trigger:text-foreground", isCollapsed ? "rotate-0" : "rotate-90")}>
                <ChevronRight className="w-4 h-4" />
              </span>
              <h2 className="min-w-0 text-lg font-semibold text-foreground group-hover/trigger:text-foreground/80 transition-colors">
                {label}
                {parentPath && <span className="block text-xs font-normal text-muted-foreground break-words">{parentPath}</span>}
              </h2>
            </button>
          </CollapsibleTrigger>
          <span className={cn("text-xs font-medium px-2 py-0.5 rounded-full transition-colors", isCollapsed ? "bg-primary/15 text-primary" : "text-muted-foreground")}>
            {group.models.length} model{group.models.length !== 1 ? "s" : ""}
          </span>
          <div className="flex-1 h-px bg-border/50" />
          {!isReordering && (
            <button onClick={() => onViewAll(group.category.id)} className="text-xs text-primary hover:text-primary/80 transition-colors">
              View all
            </button>
          )}
        </div>
        <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-none">
          <VirtualModelGrid models={group.models} isReordering={isReordering} onNavigate={onNavigate} selectMode={selectMode} selectedModels={selectedModels} onToggleSelect={onToggleSelect} onQuickView={onQuickView} onAddToPrint={onAddToPrint} onInspect={onInspect} inspectedId={inspectedId} listView={listView} tileSize={tileSize} />
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}

function CategoryGallery({
  groups,
  onNavigate,
  onViewAll,
  isAdmin,
  selectMode = false,
  selectedModels,
  onToggleSelect,
  onQuickView,
  onAddToPrint,
  onInspect,
  inspectedId,
  listView,
  tileSize,
}: {
  groups: { category: any; models: any[] }[];
  onNavigate: (path: string) => void;
  onViewAll: (id: number) => void;
  isAdmin: boolean;
  selectMode?: boolean;
  selectedModels?: Set<number>;
  onToggleSelect?: (id: number) => void;
  onQuickView?: (model: any) => void;
  onAddToPrint?: (model: any) => void;
  onInspect?: (model: any) => void;
  inspectedId?: number;
  listView?: boolean;
  tileSize?: number;
}) {
  const utils = trpc.useUtils();
  const allCategoryIds = useMemo(() => groups.map((g) => String(g.category.id)), [groups]);
  const { collapsed, toggle, collapseAll, expandAll } = useCategoryCollapse();
  const allCollapsed = allCategoryIds.length > 0 && allCategoryIds.every((id) => collapsed.has(id));

  const [isReordering, setIsReordering] = useState(false);
  const [localGroups, setLocalGroups] = useState(groups);
  useEffect(() => { if (!isReordering) setLocalGroups(groups); }, [groups, isReordering]);

  const reorder = trpc.categories.reorder.useMutation({
    onSuccess: () => utils.categories.list.invalidate(),
  });

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setLocalGroups((prev) => {
      const oldIndex = prev.findIndex((g) => g.category.id === active.id);
      const newIndex = prev.findIndex((g) => g.category.id === over.id);
      return arrayMove(prev, oldIndex, newIndex);
    });
  }

  function handleSaveOrder() {
    reorder.mutate({ orderedIds: localGroups.map((g) => g.category.id) });
    setIsReordering(false);
  }

  function handleCancelReorder() {
    setLocalGroups(groups);
    setIsReordering(false);
  }

  return (
    <>
      {/* Toolbar: Collapse All / Expand All + Reorder toggle */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          {isAdmin && !isReordering && (
            <button
              onClick={() => setIsReordering(true)}
              className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors px-2 py-1 rounded-md hover:bg-secondary border border-transparent hover:border-border/50"
            >
              <LayoutList className="w-3.5 h-3.5" />
              Reorder
            </button>
          )}
          {isReordering && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Drag sections to reorder</span>
              <button
                onClick={handleSaveOrder}
                disabled={reorder.isPending}
                className="flex items-center gap-1.5 text-xs px-3 py-1 rounded-md bg-primary text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {reorder.isPending ? <RefreshCw className="w-3 h-3 animate-spin" /> : null}
                Save Order
              </button>
              <button
                onClick={handleCancelReorder}
                className="flex items-center gap-1.5 text-xs px-2 py-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
        {!isReordering && (
          <button
            onClick={() => allCollapsed ? expandAll() : collapseAll(allCategoryIds)}
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors px-2 py-1 rounded-md hover:bg-secondary"
          >
            <ChevronDown className={cn("w-3.5 h-3.5 transition-transform duration-200", allCollapsed ? "-rotate-90" : "")} />
            {allCollapsed ? "Expand All" : "Collapse All"}
          </button>
        )}
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={localGroups.map((g) => g.category.id)} strategy={verticalListSortingStrategy}>
          {localGroups.map((group) => (
            <SortableCategoryRow
              key={group.category.id}
              group={group}
              isReordering={isReordering}
              collapsed={collapsed}
              toggle={toggle}
              onNavigate={onNavigate}
              onViewAll={onViewAll}
              selectMode={selectMode}
              selectedModels={selectedModels}
              onToggleSelect={onToggleSelect}
              onQuickView={onQuickView}
              onAddToPrint={onAddToPrint}
              onInspect={onInspect}
              inspectedId={inspectedId}
              listView={listView}
              tileSize={tileSize}
            />
          ))}
        </SortableContext>
      </DndContext>
    </>
  );
}

function CollectionRoleGallery({
  selectedRole, onSelectRole, ...gallery
}: React.ComponentProps<typeof CategoryGallery> & {
  selectedRole: string | null;
  onSelectRole: (key: string | null) => void;
}) {
  const roles = useMemo(() => combineCollectionRoles(gallery.groups), [gallery.groups]);
  const [manageOrder, setManageOrder] = useState(false);
  useEffect(() => setManageOrder(false), [selectedRole]);
  if (manageOrder) {
    return <>
      <button type="button" onClick={() => setManageOrder(false)} className="mb-4 text-sm text-primary hover:underline">Back to collection roles</button>
      <CategoryGallery {...gallery} />
    </>;
  }
  const active = roles.find(role => role.key === selectedRole);
  if (active?.key === "uncategorized") {
    return <VirtualModelGrid models={active.collections.flatMap(group => group.models)} isReordering={false}
      onNavigate={gallery.onNavigate} selectMode={gallery.selectMode} selectedModels={gallery.selectedModels}
      onToggleSelect={gallery.onToggleSelect} onQuickView={gallery.onQuickView} onAddToPrint={gallery.onAddToPrint}
      onInspect={gallery.onInspect} inspectedId={gallery.inspectedId} listView={gallery.listView} tileSize={gallery.tileSize} />;
  }
  return <section aria-label="Collection roles">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h1 className="text-lg font-semibold">{active ? `${active.label} - all factions` : "Browse by collection role"}</h1>
        <p className="text-xs text-muted-foreground">
          {active ? `${active.total} models in ${active.collections.length} collections` : "Matching collections combined across games and factions."}
        </p>
      </div>
      {gallery.isAdmin && !active && <button type="button" onClick={() => setManageOrder(true)} className="rounded-lg border px-3 py-2 text-xs text-muted-foreground hover:bg-secondary">Reorder collections</button>}
    </div>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
      {active ? active.collections.map(({ category, models }) => {
        const parent = collectionParentPath(category);
        const label = parent?.split(" / ").at(-1) || category.customLabel || category.name;
        return <button key={category.id} type="button" onClick={() => gallery.onViewAll(category.id)}
          aria-label={`Open collection ${parent || label} in ${active.label}`}
          className="flex min-w-0 items-start gap-3 rounded-xl border border-border/70 bg-card p-4 text-left transition-colors hover:border-primary/50 hover:bg-secondary/40">
          <FolderOpen className="mt-0.5 size-5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            <span className="block break-words font-semibold">{label}</span>
            {parent && <span className="mt-1 block break-words text-xs text-muted-foreground">{parent}</span>}
            <span className="mt-2 block text-xs text-muted-foreground">{models.length} models · {category.customLabel || category.name}</span>
          </span>
          <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground" />
        </button>;
      }) : roles.map(role => <button key={role.key} type="button" onClick={() => onSelectRole(role.key)}
        aria-label={`Browse ${role.label} across all factions`}
        className="flex min-w-0 items-center gap-3 rounded-xl border border-border/70 bg-card p-4 text-left transition-colors hover:border-primary/50 hover:bg-secondary/40">
        <FolderOpen className="size-6 shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block break-words font-semibold">{role.label}</span>
          <span className="mt-1 block text-xs text-muted-foreground">{role.total} models · {role.collections.length} collections</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      </button>)}
    </div>
  </section>;
}

export default function Home() {
  const [, navigate] = useLocation();
  const [hierarchy, setHierarchy] = useState<LibraryHierarchy | null>(null);
  const [browseMode, setBrowseMode] = useState<"all" | "factions" | "folders" | "collections">("all");
  const [showLanding, setShowLanding] = useState(true);
  const [selectedCollectionRole, setSelectedCollectionRole] = useState<string | null>(null);
  const [folderPath, setFolderPath] = useState<string[]>([]);
  const [printPlan, setPrintPlan] = useState<PrintPlan>(() => createPrintPlan(crypto.randomUUID()));
  const [printPlanReady, setPrintPlanReady] = useState(false);
  const [printTrayOpen, setPrintTrayOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectedModel, setInspectedModel] = useState<InspectorModel | null>(null);
  const [navigationExpanded, setNavigationExpanded] = useState(() => window.innerWidth >= 1024);
  const [listView, setListView] = useState(false);
  const [tileSize, setTileSize] = useState(190);
  const [recentOnly, setRecentOnly] = useState(false);
  const [quickViewModel, setQuickViewModel] = useState<any>(null);
  const [navigationSearch, setNavigationSearch] = useState("");
  const treeView = browseMode === "factions" || browseMode === "folders";
  useEffect(() => {
    try {
      const saved = localStorage.getItem(hierarchyStorageKey);
      if (saved) setHierarchy(parseHierarchy(saved));
      const savedMode = localStorage.getItem(WORKBENCH_BROWSE_MODE_KEY);
      if (savedMode === "all" || savedMode === "factions" || savedMode === "folders" || savedMode === "collections") setBrowseMode(savedMode);
      const savedPath = savedMode && sessionStorage.getItem(hierarchyPathStorageKey);
      if (savedPath) setFolderPath(hierarchyPathSchema.parse(JSON.parse(savedPath)));
      const returnToBrowse = sessionStorage.getItem(RETURN_TO_BROWSE_KEY);
      if (returnToBrowse) {
        sessionStorage.removeItem(RETURN_TO_BROWSE_KEY);
        if (returnToBrowse === "browse") setShowLanding(false);
      }
    } catch {
      toast.error("Could not load the saved library hierarchy.");
    }
    try {
      const savedPlan = localStorage.getItem(printPlanStorageKey);
      if (savedPlan) setPrintPlan(parsePrintPlan(savedPlan));
    } catch (error) {
      toast.error(`Could not load print projects: ${error instanceof Error ? error.message : "Invalid saved data"}`);
    } finally {
      setPrintPlanReady(true);
    }
  }, []);
  useEffect(() => {
    if (!printPlanReady) return;
    try {
      localStorage.setItem(printPlanStorageKey, JSON.stringify(printPlan));
    } catch {
      toast.error("Could not save your print projects in this browser.");
    }
  }, [printPlan, printPlanReady]);
  const changeFolder = (path: string[]) => {
    setFolderPath(path);
    try {
      sessionStorage.setItem(hierarchyPathStorageKey, JSON.stringify(path));
    } catch {
      toast.error("Could not remember the current library folder.");
    }
  };
  const changeBrowseMode = (next: "all" | "factions" | "folders" | "collections") => {
    setShowLanding(false);
    setRecentOnly(false);
    setSelectedCollectionRole(null);
    try {
      localStorage.setItem(WORKBENCH_BROWSE_MODE_KEY, next);
    } catch {
      toast.error("Could not save the library view preference.");
    }
    setBrowseMode(next);
    changeFolder([]);
  };
  const importHierarchy = async (file: File) => {
    try {
      if (file.size > maxHierarchyFileBytes) throw new Error("The hierarchy file must be 1 MB or smaller.");
      const next = parseHierarchy(await file.text());
      localStorage.setItem(hierarchyStorageKey, JSON.stringify(next));
      setHierarchy(next);
      changeFolder([]);
      toast.success("Library hierarchy imported.");
    } catch (error) {
      toast.error(`Could not import hierarchy: ${error instanceof Error ? error.message : "Unknown error"}`);
    }
  };
  const clearHierarchy = () => {
    try {
      localStorage.removeItem(hierarchyStorageKey);
      setHierarchy(null);
      changeFolder([]);
    } catch {
      toast.error("Could not reset the library hierarchy.");
    }
  };
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const [selectedFileType, setSelectedFileType] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedModels, setSelectedModels] = useState<Set<number>>(new Set());
  const [showBulkTagDialog, setShowBulkTagDialog] = useState(false);
  const [bulkAddTags, setBulkAddTags] = useState<number[]>([]);
  const [bulkRemoveTags, setBulkRemoveTags] = useState<number[]>([]);
  const [bulkTagSearch, setBulkTagSearch] = useState("");
  const [bulkNewTagName, setBulkNewTagName] = useState("");
  const [bulkNewTagColor, setBulkNewTagColor] = useState(TAG_COLORS[0]);
  const [bulkShowNewTag, setBulkShowNewTag] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>(() => {
    try {
      const saved = localStorage.getItem(SORT_KEY);
      if (saved && VALID_SORTS.includes(saved as SortOption)) return saved as SortOption;
    } catch {}
    return "name_asc";
  });
  const handleSortChange = (v: string) => {
    setRecentOnly(false);
    const sort = v as SortOption;
    setSortBy(sort);
    try { localStorage.setItem(SORT_KEY, sort); } catch {}
  };
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const { data: categories = [] } = trpc.categories.list.useQuery();
  const { data: allTags = [] } = trpc.tags.list.useQuery();
  const { data: scanStatus } = trpc.scan.status.useQuery(undefined, { refetchInterval: 2000 });
  const { data: recentModels = [], isLoading: recentLoading } = trpc.models.recent.useQuery({ limit: 20 }, { enabled: recentOnly });
  const { data: libraryModels = [], isLoading: libraryModelsLoading } = trpc.models.list.useQuery(
    {
      search: search || undefined,
      categoryId: selectedCategory ?? undefined,
      tagIds: selectedTags.length > 0 ? selectedTags : undefined,
      fileType: selectedFileType ?? undefined,
      sortBy,
      favoritesOnly: favoritesOnly || undefined,
    },
    { keepPreviousData: true } as any
  );
  const filteredIds = useMemo(() => new Set(libraryModels.map(model => model.id)), [libraryModels]);
  const models = recentOnly ? recentModels.filter(model => filteredIds.has(model.id)) : libraryModels;
  const modelsLoading = libraryModelsLoading || (recentOnly && recentLoading);
  const { data: allModels = [], isLoading: allModelsLoading } = trpc.models.list.useQuery({ sortBy: "name_asc" });

  const topCategories = useMemo(
    () => categories.filter((c) => !c.parentDriveId),
    [categories]
  );

  const isFiltered = !!(recentOnly || search || selectedCategory || selectedTags.length > 0 || selectedFileType || favoritesOnly);
  const isLanding = showLanding && !isFiltered;
  const libraryTree = useMemo(
    () => treeView && !isFiltered && !isLanding ? buildLibraryTree(models, categories, hierarchy, browseMode === "factions" ? "factions" : "folders") : null,
    [treeView, isFiltered, isLanding, models, categories, hierarchy, browseMode],
  );
  const factionNavigationTree = useMemo(
    () => buildLibraryTree(allModels, categories, hierarchy, "factions"),
    [allModels, categories, hierarchy],
  );
  const browseNavigationTree = useMemo(
    () => browseMode === "folders" && !isLanding ? buildLibraryTree(allModels, categories, hierarchy, "folders") : factionNavigationTree,
    [allModels, categories, hierarchy, browseMode, isLanding, factionNavigationTree],
  );
  const activeFilterCount = (selectedCategory ? 1 : 0) + selectedTags.length + (selectedFileType ? 1 : 0);

  const grouped = useMemo(() => {
    if (isFiltered) return null;
    return groupModelsByCollection(models, topCategories);
  }, [models, topCategories, isFiltered]);
  const navigationRoles = useMemo(
    () => combineCollectionRoles(groupModelsByCollection(allModels, topCategories)),
    [allModels, topCategories],
  );
  const selectableModels = isLanding ? [] : libraryTree ? resolveLibraryPath(libraryTree, folderPath).branch.models
    : selectedCollectionRole && !isFiltered
      ? navigationRoles.find(role => role.key === selectedCollectionRole)?.collections.flatMap(group => group.models) ?? []
      : models;
  const activePrintProject = printPlan.projects.find(project => project.id === printPlan.activeProjectId) ?? printPlan.projects[0];
  const plannedModelCount = Object.keys(activePrintProject?.items ?? {}).length;
  const inspectModel = (model: InspectorModel) => { setShowLanding(false); setInspectedModel(model); setPrintTrayOpen(false); setInspectorOpen(true); };
  const openModel = (path: string) => {
    try {
      sessionStorage.setItem(RETURN_TO_BROWSE_KEY, isLanding || isFiltered ? "home" : "browse");
    } catch (error) {
      console.error("[Workbench] Could not remember the browsing view:", error);
      toast.error("Could not remember the browsing view.");
    }
    navigate(path);
  };
  const updatePrintPlan = (update: (current: PrintPlan) => PrintPlan) => setPrintPlan(current => update(current));
  const addModelToPrint = (model: any) => {
    let duplicate = false;
    updatePrintPlan(current => {
      const project = current.projects.find(item => item.id === current.activeProjectId);
      duplicate = !!project?.items[String(model.id)];
      return addPrintItem(current, model.id);
    });
    toast[duplicate ? "info" : "success"](duplicate ? "Already in this print project." : "Added to your print project.");
  };
  const createProject = (name: string) => {
    if (printPlan.projects.length >= 50) {
      toast.error("You can keep up to 50 print projects.");
      return;
    }
    updatePrintPlan(current => createPrintProject(current, crypto.randomUUID(), name));
  };
  const removeActiveProject = () => {
    if (!activePrintProject || printPlan.projects.length < 2) return;
    const fallback = printPlan.projects.find(project => project.id !== activePrintProject.id);
    if (!fallback) return;
    updatePrintPlan(current => removePrintProject(current, activePrintProject.id, fallback.id));
  };
  const navigationQuery = navigationSearch.trim().toLowerCase();
  const filteredNavigationRoles = navigationRoles
    .map(role => ({
      ...role,
      collections: role.collections.filter(({ category }) =>
        `${role.label} ${category.customLabel || category.name} ${collectionParentPath(category) || ""}`
          .toLowerCase().includes(navigationQuery)),
    }))
    .filter(role => role.collections.length > 0);
  const showAllLibrary = () => {
    setSearch("");
    setSelectedCategory(null);
    setSelectedTags([]);
    setSelectedFileType(null);
    setFavoritesOnly(false);
    changeBrowseMode("all");
  };
  const showFactionLanding = () => {
    setSearch("");
    setSelectedCategory(null);
    setSelectedTags([]);
    setSelectedFileType(null);
    setFavoritesOnly(false);
    setBulkMode(false);
    setSelectedModels(new Set());
    setPrintTrayOpen(false);
    setInspectorOpen(false);
    setInspectedModel(null);
    changeBrowseMode("factions");
    setShowLanding(true);
  };
  const openFactionPath = (path: string[]) => {
    changeBrowseMode("factions");
    changeFolder(path);
  };
  const showFavorites = () => {
    setSearch("");
    setSelectedCategory(null);
    setSelectedTags([]);
    setSelectedFileType(null);
    setFavoritesOnly(true);
    changeBrowseMode("collections");
  };
  const showCollection = (categoryId: number) => {
    if (categoryId === -1) {
      showCollectionRole("uncategorized");
      return;
    }
    setSearch("");
    setSelectedTags([]);
    setSelectedFileType(null);
    setFavoritesOnly(false);
    setSelectedCategory(categoryId);
    changeBrowseMode("collections");
    const category = topCategories.find(item => item.id === categoryId);
    setSelectedCollectionRole(category ? collectionRole(category).key : "uncategorized");
  };
  const showCollectionRole = (key: string | null) => {
    setSearch("");
    setSelectedTags([]);
    setSelectedFileType(null);
    setFavoritesOnly(false);
    setSelectedCategory(null);
    changeBrowseMode("collections");
    setSelectedCollectionRole(key);
  };
  const showBrowseBranch = (label: string) => {
    setShowLanding(false);
    setRecentOnly(false);
    setSearch("");
    setSelectedCategory(null);
    setSelectedTags([]);
    setSelectedFileType(null);
    setFavoritesOnly(false);
    if (!treeView || isLanding) changeBrowseMode("factions");
    changeFolder([label]);
  };
  const surpriseMe = () => {
    if (allModels.length === 0) {
      toast.info("Your library is still loading.");
      return;
    }
    setQuickViewModel(allModels[Math.floor(Math.random() * allModels.length)]);
  };
  const showRecent = () => {
    showAllLibrary();
    changeBrowseMode("collections");
    setRecentOnly(true);
  };

  // isConfigured: false means no library paths set up yet (first-run state)
  const isConfigured = scanStatus?.isConfigured !== false; // default true until data loads

  // isFirstScan: true only when the DB has zero models (regardless of scan log history)
  const isFirstScan = !modelsLoading && models.length === 0;
  const isScanning = scanStatus?.inProgress;
  const progress = scanStatus?.progress;

  // Auto-scan on first load: trigger automatically when the library is genuinely empty.
  // Only fires when the library is configured (has paths set up).
  const autoScanFired = useRef(false);
  // Bulk thumbnail generation state
  const [bulkThumbState, setBulkThumbState] = useState<{
    running: boolean;
    queue: Array<{ id: number; name: string; fileUrl: string; fileType: "stl" | "3mf" }>;
    current: number;
    done: number;
    failed: number;
    total: number;
    currentName: string;
  } | null>(null);
  const bulkViewerRef = useRef<STLViewerHandle>(null);
  const bulkThumbResolveRef = useRef<((loaded: boolean) => void) | null>(null);
  const utils = trpc.useUtils();

  // Bulk thumbnail: save PNG blob for a model
  const saveThumbnailBlob = async (modelId: number, blob: Blob) => {
    const resp = await fetch(`/api/save-thumbnail?modelId=${modelId}`, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: blob,
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => resp.statusText);
      let errMsg = `HTTP ${resp.status}`;
      try { const p = JSON.parse(text); errMsg = p.error || p.message || errMsg; } catch { errMsg = text.slice(0, 80) || errMsg; }
      throw new Error(errMsg);
    }
    return resp.json();
  };

  // Start bulk thumbnail generation for all models missing renders that have STL/3MF files
  const startBulkThumbnails = () => {
    const queue = (models as any[])
      .filter((m: any) => m.imageCount === 0)
      .flatMap((m: any) => {
        const source = pickThumbnailSource(m.modelFiles);
        return source ? [{ id: m.id, name: m.name, ...source }] : [];
      });
    if (!queue.length) { toast.info("All models already have thumbnails."); return; }
    setBulkThumbState({ running: true, queue, current: 0, done: 0, failed: 0, total: queue.length, currentName: queue[0]?.name || "" });
  };

  const bulkCreateTagMutation = trpc.tags.create.useMutation({
    onSuccess: (tag) => {
      if (tag) {
        setBulkAddTags((prev) => prev.includes(tag.id) ? prev : [...prev, tag.id]);
        utils.tags.list.invalidate();
      }
      setBulkNewTagName("");
      setBulkShowNewTag(false);
    },
    onError: () => toast.error("Failed to create tag"),
  });

  const bulkTagMutation = trpc.models.bulkTag.useMutation({
    onSuccess: (data) => {
      toast.success(`Tags updated for ${data.count} model${data.count !== 1 ? "s" : ""}`);
      utils.models.list.invalidate();
      setShowBulkTagDialog(false);
      setBulkMode(false);
      setSelectedModels(new Set());
      setBulkAddTags([]);
      setBulkRemoveTags([]);
    },
    onError: () => toast.error("Failed to update tags"),
  });

  const toggleModelSelection = (id: number) => {
    setSelectedModels((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const exitBulkMode = () => {
    setBulkMode(false);
    setSelectedModels(new Set());
    setShowBulkTagDialog(false);
    setBulkAddTags([]);
    setBulkRemoveTags([]);
    setBulkTagSearch("");
    setBulkNewTagName("");
    setBulkShowNewTag(false);
  };

  const startScanMutation = trpc.scan.start.useMutation({
    onSuccess: () => {
      // Refresh models periodically while the scan runs so cards appear as they are indexed
      const poll = setInterval(async () => {
        utils.models.list.invalidate();
        utils.categories.list.invalidate();
        utils.models.recent.invalidate();
        const status = await utils.scan.status.fetch();
        if (!status.inProgress) {
          clearInterval(poll);
          // Show scan summary toast
          const log = status.lastScan;
          if (log?.status === "completed") {
            const parts: string[] = [];
            if (log.modelsFound != null) parts.push(`${log.modelsFound} model${log.modelsFound !== 1 ? "s" : ""}`);
            if (log.categoriesFound != null) parts.push(`${log.categoriesFound} collection${log.categoriesFound !== 1 ? "s" : ""}`);
            const summary = parts.length > 0 ? parts.join(", ") : "library updated";
            toast.success(`Scan complete — ${summary} found. AI tagging & thumbnails running in background.`, { duration: 6000 });
          } else if (log?.status === "failed") {
            toast.error(`Scan failed: ${log.errorMessage || "Unknown error"}`, { duration: 8000 });
          }
        }
      }, 4000);
    },
  });
  const loadDemoMutation = trpc.settings.loadDemo.useMutation({
    onSuccess: () => {
      toast.success("Demo library added — starting its scan.");
      startScanMutation.mutate();
    },
    onError: (error) => toast.error(`Could not load the demo library: ${error.message}`),
  });
  useEffect(() => {
    if (autoScanFired.current) return;
    if (isScanning) return; // a scan is already running — don't double-trigger
    if (modelsLoading || scanStatus === undefined) return; // still loading initial data
    if (isFirstScan && isConfigured) {
      autoScanFired.current = true;
      startScanMutation.mutate();
    }
  }, [isFirstScan, isScanning, modelsLoading, scanStatus, isConfigured]);

  // Bulk thumbnail processing: when bulkThumbState advances, process next item
  useEffect(() => {
    if (!bulkThumbState?.running) return;
    const { queue, current } = bulkThumbState;
    if (current >= queue.length) {
      // All done
      setBulkThumbState((s) => s ? { ...s, running: false } : null);
      utils.models.list.invalidate();
      utils.models.recent.invalidate();
      return;
    }
    const item = queue[current];
    setBulkThumbState((s) => s ? { ...s, currentName: item.name } : null);
    // Wait for the hidden viewer to signal it's loaded via the resolve ref
    const timeout = setTimeout(() => {
      if (bulkThumbResolveRef.current) {
        bulkThumbResolveRef.current(false); // timed out
        bulkThumbResolveRef.current = null;
      }
    }, 30000); // 30s timeout per model
    const loadPromise = new Promise<boolean>((resolve) => {
      bulkThumbResolveRef.current = resolve;
    });
    loadPromise.then(async (loaded) => {
      clearTimeout(timeout);
      if (!loaded) {
        setBulkThumbState((s) => s ? { ...s, current: s.current + 1, failed: s.failed + 1 } : null);
        return;
      }
      try {
        const blob = await bulkViewerRef.current?.captureScreenshot();
        if (!blob) throw new Error("No canvas data");
        await saveThumbnailBlob(item.id, blob);
        setBulkThumbState((s) => s ? { ...s, current: s.current + 1, done: s.done + 1 } : null);
      } catch {
        setBulkThumbState((s) => s ? { ...s, current: s.current + 1, failed: s.failed + 1 } : null);
      }
    });
  }, [bulkThumbState?.current, bulkThumbState?.running]);

  const toolbar = <>
          {/* Sort dropdown */}
          <div className="flex items-center gap-1.5">
            <ArrowUpDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <Select value={sortBy} onValueChange={handleSortChange}>
              <SelectTrigger aria-label="Sort models" className="h-9 w-28 bg-secondary border-border/50 text-xs text-foreground focus:ring-ring">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SORT_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <select aria-label="Browse mode" value={isLanding ? "home" : browseMode} onChange={event => {
            const mode = event.target.value;
            if (mode === "home") showFactionLanding();
            else if (mode === "all" || mode === "factions" || mode === "folders" || mode === "collections") changeBrowseMode(mode);
          }} className="h-9 rounded-lg border border-primary/30 bg-primary/10 px-2 text-xs font-medium text-primary">
            <option value="home">Faction home</option><option value="all">All models</option><option value="factions">Faction view</option><option value="folders">Folder view</option><option value="collections">Collections</option>
          </select>

          <button type="button" onClick={() => setPrintTrayOpen(value => !value)} aria-pressed={printTrayOpen}
            className={cn("flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium",
              printTrayOpen ? "border-primary/40 bg-primary/10 text-primary" : "border-border/50 bg-secondary text-muted-foreground hover:text-foreground")}>
            <ResinPrinterIcon className="size-4" /> Print tray
            {plannedModelCount > 0 && <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] text-primary-foreground">{plannedModelCount}</span>}
          </button>

          {/* Active tag chips shown inline when filters panel is closed */}
          {selectedTags.length > 0 && !showFilters && (
            <div className="flex flex-wrap gap-1.5">
              {selectedTags.map((tagId) => {
                const tag = allTags.find((t) => t.id === tagId);
                if (!tag) return null;
                return (
                  <button
                    key={tagId}
                    onClick={() => setSelectedTags((prev) => prev.filter((t) => t !== tagId))}
                    className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border transition-colors"
                    style={{ backgroundColor: (tag.color ?? "#6366f1") + "33", color: tag.color ?? "#6366f1", borderColor: (tag.color ?? "#6366f1") + "66" }}
                  >
                    {tag.name} <X className="w-2.5 h-2.5" />
                  </button>
                );
              })}
            </div>
          )}

          {/* Favorites toggle */}
          <button
            onClick={() => { setRecentOnly(false); setFavoritesOnly(!favoritesOnly); }}
            title={favoritesOnly ? "Showing favorites only — click to show all" : "Show favorites only"}
            className={cn(
              "flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border transition-colors",
              favoritesOnly
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-secondary text-muted-foreground border-border/50 hover:text-foreground"
            )}
          >
            <Heart className={cn("w-4 h-4", favoritesOnly ? "fill-primary-foreground" : "")} />
          </button>

          {/* Generate All Thumbnails button */}
          {isAdmin && !isLanding && (
            <button
              onClick={startBulkThumbnails}
              title="Generate thumbnails for all models missing renders"
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border transition-colors bg-secondary text-muted-foreground border-border/50 hover:text-foreground"
            >
              <Sparkles className="w-4 h-4" />
            </button>
          )}

          {/* Bulk select toggle */}
          {isAdmin && !isLanding && (
            <button
              onClick={() => bulkMode ? exitBulkMode() : setBulkMode(true)}
              aria-label={bulkMode ? "Exit Select" : "Select"}
              title={bulkMode ? "Exit Select" : "Select"}
              className={cn(
                "flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border transition-colors",
                bulkMode
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary text-muted-foreground border-border/50 hover:text-foreground"
              )}
            >
              <CheckSquare className="w-4 h-4" />
              <span className="xl:hidden 2xl:inline">{bulkMode ? "Exit Select" : "Select"}</span>
            </button>
          )}

          {/* Filters toggle */}
          <button
            onClick={() => setShowFilters(!showFilters)}
            aria-label="Filters"
            title="Filters"
            className={cn(
              "flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border transition-colors",
              showFilters
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-secondary text-muted-foreground border-border/50 hover:text-foreground"
            )}
          >
            <Filter className="w-4 h-4" />
            <span className="xl:hidden 2xl:inline">Filters</span>
            {activeFilterCount > 0 && (
              <span className="ml-1 w-4 h-4 rounded-full bg-primary-foreground/20 text-xs flex items-center justify-center">{activeFilterCount}</span>
            )}
          </button>
          {!isLanding && <button type="button" onClick={() => { setPrintTrayOpen(false); setInspectorOpen(value => !value); }}
            aria-label={inspectorOpen && !printTrayOpen ? "Hide inspector" : "Show inspector"}
            title="Toggle inspector" className="rounded border border-border/50 p-2 text-muted-foreground hover:bg-secondary">
            <PanelRight className="size-4" />
          </button>}
          {!isLanding && <div className="ml-auto flex items-center gap-1">
            <button type="button" aria-label="Gallery view" aria-pressed={!listView} title="Gallery view" onClick={() => setListView(false)}
              className={cn("rounded p-2 text-muted-foreground hover:bg-secondary", !listView && "bg-primary/10 text-primary")}><LayoutGrid className="size-4" /></button>
            <button type="button" aria-label="List view" aria-pressed={listView} title="List view" onClick={() => setListView(true)}
              className={cn("rounded p-2 text-muted-foreground hover:bg-secondary", listView && "bg-primary/10 text-primary")}><LayoutList className="size-4" /></button>
            <input aria-label="Thumbnail size" title="Thumbnail size" type="range" min="140" max="280" step="10" value={tileSize} disabled={listView}
              onChange={event => setTileSize(Number(event.target.value))} className="w-16 accent-primary sm:w-20" />
          </div>}
  </>;

  return (
    <>
      <NavBar subtitle={`${allModels.length} models · ${topCategories.length} collections`}>
        <div className="relative w-full max-w-[500px]">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input type="text" placeholder="Find a model, faction or tag..." value={search}
            onChange={event => { setRecentOnly(false); setSearch(event.target.value); }}
            className="h-9 w-full rounded border border-border/60 bg-black/20 pl-9 pr-9 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring" />
          {search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"><X className="size-4" /></button>}
        </div>
      </NavBar>
      <div className="container workbench-content max-w-none py-3">

      {/* Bulk action bar */}
      {bulkMode && (
        <div className="mb-4 p-3 rounded-xl bg-primary/10 border border-primary/30 flex items-center gap-3 flex-wrap">
          <span className="text-sm font-medium text-primary">
            {selectedModels.size} model{selectedModels.size !== 1 ? "s" : ""} selected
          </span>
          <button
            onClick={() => setSelectedModels(new Set(selectableModels.map(m => m.id)))}
            disabled={selectableModels.length === 0}
            className="text-xs px-2 py-1 rounded-lg bg-secondary text-muted-foreground hover:text-foreground border border-border/50 transition-colors"
          >Select All</button>
          <button
            onClick={() => setSelectedModels(new Set())}
            className="text-xs px-2 py-1 rounded-lg bg-secondary text-muted-foreground hover:text-foreground border border-border/50 transition-colors"
          >Clear</button>
          <div className="flex-1" />
          <button
            disabled={selectedModels.size === 0}
            onClick={() => setShowBulkTagDialog(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-primary text-primary-foreground disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Tags className="w-4 h-4" />
            Tag Selected
          </button>
        </div>
      )}

      {/* Bulk Tag Dialog */}
      {showBulkTagDialog && (() => {
        const filteredTags = bulkTagSearch.trim()
          ? allTags.filter((t) => t.name.toLowerCase().includes(bulkTagSearch.toLowerCase()))
          : allTags;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setShowBulkTagDialog(false)}>
            <div className="bg-card border border-border rounded-xl w-full max-w-lg shadow-xl flex flex-col" style={{ maxHeight: "90vh" }} onClick={(e) => e.stopPropagation()}>
              {/* Header */}
              <div className="p-5 pb-3 border-b border-border/50 shrink-0">
                <div className="flex items-center justify-between mb-1">
                  <h2 className="text-lg font-semibold text-foreground">Bulk Tag</h2>
                  <button onClick={() => setShowBulkTagDialog(false)} className="text-muted-foreground hover:text-foreground transition-colors"><X className="w-4 h-4" /></button>
                </div>
                <p className="text-sm text-muted-foreground mb-3">
                  Apply tag changes to {selectedModels.size} selected model{selectedModels.size !== 1 ? "s" : ""}.
                </p>
                {/* Search + New Tag */}
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                    <input
                      type="text"
                      placeholder="Search tags…"
                      value={bulkTagSearch}
                      onChange={(e) => setBulkTagSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-sm rounded-lg bg-secondary border border-border/50 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                  </div>
                  <button
                    onClick={() => setBulkShowNewTag((v) => !v)}
                    className={cn("flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors", bulkShowNewTag ? "bg-primary text-primary-foreground border-primary" : "bg-secondary text-muted-foreground border-border/50 hover:text-foreground")}
                  >
                    <Plus className="w-3.5 h-3.5" /> New Tag
                  </button>
                </div>
                {/* Inline new-tag form */}
                {bulkShowNewTag && (
                  <div className="mt-3 p-3 rounded-lg bg-secondary/60 border border-border/50 space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Tag name…"
                        value={bulkNewTagName}
                        onChange={(e) => setBulkNewTagName(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter" && bulkNewTagName.trim()) bulkCreateTagMutation.mutate({ name: bulkNewTagName.trim(), color: bulkNewTagColor }); }}
                        className="flex-1 px-2.5 py-1.5 text-xs rounded-md bg-card border border-border/50 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                        autoFocus
                      />
                      <button
                        onClick={() => { if (bulkNewTagName.trim()) bulkCreateTagMutation.mutate({ name: bulkNewTagName.trim(), color: bulkNewTagColor }); }}
                        disabled={!bulkNewTagName.trim() || bulkCreateTagMutation.isPending}
                        className="px-2.5 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium disabled:opacity-40 transition-opacity"
                      >
                        {bulkCreateTagMutation.isPending ? "…" : "Add"}
                      </button>
                    </div>
                    <div className="flex gap-1.5 flex-wrap">
                      {TAG_COLORS.map((c) => (
                        <button key={c} onClick={() => setBulkNewTagColor(c)} className={cn("w-5 h-5 rounded-full transition-all", bulkNewTagColor === c ? "ring-2 ring-white ring-offset-1 ring-offset-card scale-110" : "")} style={{ backgroundColor: c }} />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Scrollable body */}
              <div className="overflow-y-auto flex-1 p-5 space-y-5">
                {/* Add tags */}
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Add Tags</p>
                  <div className="flex flex-wrap gap-2">
                    {filteredTags.map((tag) => (
                      <button
                        key={tag.id}
                        onClick={() => setBulkAddTags((prev) => prev.includes(tag.id) ? prev.filter((t) => t !== tag.id) : [...prev, tag.id])}
                        className="px-3 py-1 rounded-full text-sm transition-colors border"
                        style={bulkAddTags.includes(tag.id)
                          ? { backgroundColor: tag.color ?? "#6366f1", color: "#fff", borderColor: tag.color ?? "#6366f1" }
                          : { backgroundColor: (tag.color ?? "#6366f1") + "22", color: tag.color ?? "#6366f1", borderColor: (tag.color ?? "#6366f1") + "44" }}
                      >{tag.name}</button>
                    ))}
                    {filteredTags.length === 0 && <p className="text-sm text-muted-foreground">{bulkTagSearch ? `No tags match "${bulkTagSearch}"` : "No tags yet. Use the New Tag button above."}</p>}
                  </div>
                </div>

                {/* Remove tags */}
                <div>
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Remove Tags</p>
                  <div className="flex flex-wrap gap-2">
                    {filteredTags.map((tag) => (
                      <button
                        key={tag.id}
                        onClick={() => setBulkRemoveTags((prev) => prev.includes(tag.id) ? prev.filter((t) => t !== tag.id) : [...prev, tag.id])}
                        className="px-3 py-1 rounded-full text-sm transition-colors border"
                        style={bulkRemoveTags.includes(tag.id)
                          ? { backgroundColor: "#ef444433", color: "#ef4444", borderColor: "#ef444466" }
                          : { backgroundColor: "transparent", color: "var(--muted-foreground)", borderColor: "var(--border)" }}
                      >{tag.name}</button>
                    ))}
                    {filteredTags.length === 0 && <p className="text-sm text-muted-foreground">{bulkTagSearch ? `No tags match "${bulkTagSearch}"` : "No tags available."}</p>}
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="p-4 border-t border-border/50 flex gap-3 justify-end shrink-0">
                <button
                  onClick={() => setShowBulkTagDialog(false)}
                  className="px-4 py-2 rounded-lg text-sm bg-secondary text-muted-foreground hover:text-foreground border border-border/50 transition-colors"
                >Cancel</button>
                <button
                  disabled={(bulkAddTags.length === 0 && bulkRemoveTags.length === 0) || bulkTagMutation.isPending}
                  onClick={() => bulkTagMutation.mutate({ modelIds: Array.from(selectedModels), addTagIds: bulkAddTags, removeTagIds: bulkRemoveTags })}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-primary text-primary-foreground disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {bulkTagMutation.isPending ? "Applying…" : "Apply Tags"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Filter Panel */}
      {showFilters && (
        <div className="mb-6 p-4 rounded-xl bg-card border border-border/50 space-y-4">
          {/* Collection filter */}
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Collection</p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setSelectedCategory(null)}
                className={cn("px-3 py-1 rounded-full text-sm transition-colors", !selectedCategory ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground")}
              >All</button>
              {topCategories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(selectedCategory === cat.id ? null : cat.id)}
                  className={cn("px-3 py-1 rounded-full text-sm transition-colors", selectedCategory === cat.id ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground")}
                >{cat.customLabel || cat.name}</button>
              ))}
            </div>
          </div>

          {/* File type filter */}
          <div>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">File Type</p>
            <div className="flex flex-wrap gap-2">
              {FILE_TYPES.map((ft) => (
                <button
                  key={ft}
                  onClick={() => setSelectedFileType(selectedFileType === ft ? null : ft)}
                  className={cn("px-3 py-1 rounded-full text-sm font-mono uppercase tracking-wide transition-colors", selectedFileType === ft ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground")}
                >{ft}</button>
              ))}
            </div>
          </div>

          {/* Tags filter */}
          {allTags.length > 0 && (
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Tags</p>
              <div className="flex flex-wrap gap-2">
                {allTags.map((tag) => (
                  <button
                    key={tag.id}
                    onClick={() => setSelectedTags((prev) => prev.includes(tag.id) ? prev.filter((t) => t !== tag.id) : [...prev, tag.id])}
                    className="px-3 py-1 rounded-full text-sm transition-colors border"
                    style={selectedTags.includes(tag.id)
                      ? { backgroundColor: tag.color ?? "#6366f1", color: "#fff", borderColor: tag.color ?? "#6366f1" }
                      : { backgroundColor: (tag.color ?? "#6366f1") + "22", color: tag.color ?? "#6366f1", borderColor: (tag.color ?? "#6366f1") + "44" }}
                  >{tag.name}</button>
                ))}
              </div>
            </div>
          )}

          {(selectedCategory || selectedTags.length > 0 || selectedFileType) && (
            <button
              onClick={() => { setSelectedCategory(null); setSelectedTags([]); setSelectedFileType(null); }}
              className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
            >
              <X className="w-3 h-3" /> Clear all filters
            </button>
          )}
        </div>
      )}

      {/* Live scan progress banner */}
      {isScanning && (
        <div className="mb-6 rounded-xl bg-primary/10 border border-primary/20 overflow-hidden">
          <div className="flex items-center gap-3 p-4">
            <RefreshCw className="w-4 h-4 animate-spin shrink-0 text-primary" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-primary">Scanning library folder…</p>
              {progress && (
                <p className="text-xs text-primary/70 mt-0.5 truncate">
                  {progress.modelsFound > 0
                    ? `${progress.modelsFound} model${progress.modelsFound !== 1 ? "s" : ""} found · ${progress.categoriesFound} collection${progress.categoriesFound !== 1 ? "s" : ""}`
                    : progress.currentFolder}
                </p>
              )}
            </div>
            {progress && progress.modelsFound > 0 && (
              <div className="shrink-0 flex items-center gap-1.5 text-primary/80">
                <CheckCheck className="w-3.5 h-3.5" />
                <span className="text-sm font-semibold tabular-nums">{progress.modelsFound}</span>
              </div>
            )}
          </div>
          {/* Animated progress bar */}
          <div className="h-0.5 bg-primary/20">
            <div className="h-full bg-primary/60 animate-pulse" style={{ width: "100%" }} />
          </div>
        </div>
      )}

      <div className={cn("workbench-layout", navigationExpanded && "nav-expanded", (printTrayOpen || (inspectorOpen && !isLanding)) && "side-open")}>
        <aside aria-label="Explore library" className="workbench-panel workbench-navigation sticky top-[calc(var(--app-header-height,64px)+1rem)] max-h-[calc(100dvh-var(--app-header-height,64px)-2rem)] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-border/60 px-3 py-3">
            <p className="workbench-nav-label text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Navigation</p>
            <button type="button" onClick={() => setNavigationExpanded(value => !value)} aria-label={navigationExpanded ? "Collapse navigation" : "Expand navigation"} className="text-muted-foreground hover:text-foreground"><PanelLeft className="size-4" /></button>
          </div>
          <section className="p-2">
            <p className="workbench-nav-label mb-2 px-2 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">Library</p>
            <nav className="space-y-1">
              <button type="button" title="Faction home" onClick={showFactionLanding} className={cn("workbench-nav-item flex w-full items-center gap-2 rounded px-2 py-2 text-left text-xs", isLanding ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-secondary")}>
                <Compass className="size-4 shrink-0" /><span className="workbench-nav-label">Faction home</span>
              </button>
              <button type="button" title="All models" onClick={showAllLibrary} className={cn("workbench-nav-item flex w-full items-center gap-2 rounded px-2 py-2 text-left text-xs", browseMode === "all" && !isFiltered && !isLanding ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-secondary")}>
                <LayoutGrid className="size-4 shrink-0" /><span className="workbench-nav-label">All models</span>
              </button>
              <button type="button" title="Recently added" onClick={showRecent}
                className={cn("workbench-nav-item flex w-full items-center gap-2 rounded px-2 py-2 text-left text-xs", recentOnly ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-secondary hover:text-foreground")}>
                <Clock3 className="size-4 shrink-0" /><span className="workbench-nav-label">Recently added</span>
              </button>
              <button type="button" title="Surprise me" onClick={surpriseMe} className="workbench-nav-item flex w-full items-center gap-2 rounded px-2 py-2 text-left text-xs text-muted-foreground hover:bg-secondary hover:text-foreground">
                <Dices className="size-4 shrink-0" /><span className="workbench-nav-label">Surprise me</span>
              </button>
              <button type="button" title="Favourites" onClick={showFavorites} className="workbench-nav-item flex w-full items-center gap-2 rounded px-2 py-2 text-left text-xs text-muted-foreground hover:bg-secondary hover:text-foreground">
                <Heart className="size-4 shrink-0" /><span className="workbench-nav-label">Favourites</span>
              </button>
              <button type="button" title="Print project" onClick={() => setPrintTrayOpen(true)}
                className="workbench-nav-item flex w-full items-center gap-2 rounded px-2 py-2 text-left text-xs text-muted-foreground hover:bg-secondary hover:text-foreground">
                <ResinPrinterIcon className="size-4 shrink-0" /><span className="workbench-nav-label">Print project</span><span className="workbench-nav-label ml-auto text-[10px]">{plannedModelCount}</span>
              </button>
            </nav>
          </section>
            <section className="workbench-nav-label border-t border-border/60 p-2">
              <p className="mb-2 px-2 text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                {browseMode === "folders" && !isLanding ? "Folders" : "Game worlds"}
              </p>
              <nav className="max-h-[45vh] space-y-1 overflow-y-auto">
                {Array.from(browseNavigationTree.children).sort(([a], [b]) => a.localeCompare(b)).map(([label, branch]) => {
                  const active = folderPath[0] === label && !isFiltered && !isLanding;
                  return <div key={label}>
                    <button type="button" onClick={() => showBrowseBranch(label)}
                      className={cn("flex w-full items-center justify-between gap-2 rounded px-2.5 py-2 text-left text-xs transition-colors",
                        active ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-secondary hover:text-foreground")}>
                      <span className="flex min-w-0 items-center gap-2"><Globe2 className="size-4 shrink-0" /><span className="min-w-0 whitespace-normal break-words">{label}</span></span><span className="shrink-0 text-[10px] opacity-70">{branch.total}</span>
                    </button>
                    {active && Array.from(branch.children).sort(([a], [b]) => a.localeCompare(b)).map(([child, subtree]) => {
                      const emblem = browseMode === "folders" ? null : factionEmblemForLabel(child);
                      return <button key={child} type="button" onClick={() => changeFolder([label, child])}
                        className={cn("ml-2 flex w-[calc(100%-0.5rem)] items-center justify-between gap-2 rounded px-2.5 py-2 text-left text-xs",
                          folderPath[1] === child ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-secondary")}>
                        <span className="flex min-w-0 items-center gap-2">{emblem ? <FactionEmblem faction={emblem} className="size-4 shrink-0" /> : browseMode === "folders" ? <FolderOpen className="size-4 shrink-0" /> : <Shield className="size-4 shrink-0" />}<span className="min-w-0 break-words">{child}</span></span><span className="shrink-0 text-[10px] opacity-70">{subtree.total}</span>
                      </button>;
                    })}
                  </div>;
                })}
              </nav>
            </section>
          {browseMode === "collections" && !isLanding && (
            <section className="rounded-2xl border border-border/70 bg-card/70 p-3">
              <label htmlFor="collection-nav-search" className="mb-2 block px-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Collections</label>
              <input id="collection-nav-search" value={navigationSearch} onChange={event => setNavigationSearch(event.target.value)} placeholder="Find a collection…"
                className="mb-2 w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs placeholder:text-muted-foreground" />
              <nav className="max-h-[45vh] space-y-1 overflow-y-auto">
                <button type="button" onClick={() => showCollectionRole(null)} className="w-full rounded-lg px-2.5 py-2 text-left text-xs text-primary hover:bg-secondary">All collection roles</button>
                {filteredNavigationRoles.map(role => <div key={role.key}>
                  <button type="button" onClick={() => showCollectionRole(role.key)}
                    className={cn("flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors", selectedCollectionRole === role.key ? "bg-primary/10 font-medium text-primary" : "hover:bg-secondary")}>
                    <span className="min-w-0 whitespace-normal break-words">{role.label}</span>
                    <span className="shrink-0 text-[10px] text-muted-foreground">{role.total}</span>
                  </button>
                  {(selectedCollectionRole === role.key || navigationQuery) && role.collections.map(({ category }) => <button key={category.id} type="button" onClick={() => showCollection(category.id)}
                    className={cn("ml-2 block w-[calc(100%-0.5rem)] rounded-lg px-2.5 py-2 text-left text-[10px] transition-colors", selectedCategory === category.id ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-secondary")}>
                    <span className="block whitespace-normal break-words">{collectionParentPath(category) || category.customLabel || category.name}</span>
                  </button>)}
                </div>)}
                {filteredNavigationRoles.length === 0 && <p className="px-2.5 py-2 text-xs text-muted-foreground">No matching collections.</p>}
              </nav>
            </section>
          )}
        </aside>
        <section aria-label="Model gallery" className="min-w-0">
          <div className="workbench-page-heading px-3 py-3">
            <p className="text-xs text-muted-foreground">Library / {isLanding ? "Faction home" : browseMode === "all" ? "All models" : browseMode === "factions" ? "Factions" : browseMode === "folders" ? "Folders" : "Collections"}</p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight">{isLanding ? "Choose your faction" : search ? "Search results" : recentOnly ? "Recently added" : favoritesOnly ? "Favourites" : browseMode === "all" ? "All models" : browseMode === "factions" ? "Factions" : browseMode === "folders" ? "Folders" : "Collections"}</h1>
            <p className="mt-1 text-xs text-muted-foreground">{isLanding ? "Explore your collection by faction, chapter or game world." : `${models.length} models`}</p>
          </div>
          <div className="workbench-toolbar mb-3 flex flex-wrap items-center gap-2 border-b border-border/60 px-3 pb-2">{toolbar}</div>
      {browseMode === "collections" && selectedCollectionRole && !isLanding && (
        <nav aria-label="Collection breadcrumbs" className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <button type="button" onClick={() => showCollectionRole(null)} className="text-primary hover:underline">All collection roles</button>
          <ChevronRight className="size-3 text-muted-foreground" />
          <button type="button" onClick={() => showCollectionRole(selectedCollectionRole)} className="font-medium hover:text-primary">
            {navigationRoles.find(role => role.key === selectedCollectionRole)?.label}
          </button>
          {selectedCategory != null && <>
            <ChevronRight className="size-3 text-muted-foreground" />
            <span className="break-words text-muted-foreground">{collectionParentPath(topCategories.find(category => category.id === selectedCategory) || { name: "Uncategorized" }) || "Uncategorized"}</span>
          </>}
        </nav>
      )}

      {/* First-run onboarding — not configured yet (no library paths) */}
      {isFirstScan && !isScanning && !isConfigured && (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/10 flex items-center justify-center mb-4">
            <FolderOpen className="w-8 h-8 text-amber-500" />
          </div>
          <h2 className="text-xl font-semibold text-foreground mb-2">Welcome to Warhammer Workbench!</h2>
          <p className="text-muted-foreground text-sm max-w-sm mb-6">
            To get started, add your 3D model library folders in Settings → Library Paths. The app will scan them and index all your models.
          </p>
          {isAdmin && (
            <div className="flex flex-col items-center gap-3">
              <button
                onClick={() => loadDemoMutation.mutate()}
                disabled={loadDemoMutation.isPending || startScanMutation.isPending}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                <FolderOpen className="w-4 h-4" />
                {loadDemoMutation.isPending ? "Loading demo…" : "Try the 25-model demo"}
              </button>
              <button
                onClick={() => navigate("/settings")}
                className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Or open Settings to add your own library
              </button>
            </div>
          )}
        </div>
      )}

      {/* Empty state — configured, auto-scan is firing */}
      {isFirstScan && !isScanning && isConfigured && (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
            <RefreshCw className="w-8 h-8 text-primary animate-spin" />
          </div>
          <h2 className="text-xl font-semibold text-foreground mb-2">Starting your library scan…</h2>
          <p className="text-muted-foreground text-sm max-w-sm mb-6">
            Scanning your library folder and indexing your 3D models. This may take a minute.
          </p>
        </div>
      )}

      {/* Loading skeletons */}
      {(modelsLoading || (isLanding && allModelsLoading)) && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {Array.from({ length: 12 }).map((_, i) => <ModelCardSkeleton key={i} />)}
        </div>
      )}
      {!modelsLoading && !allModelsLoading && isLanding && allModels.length > 0 && <FactionLanding tree={factionNavigationTree} onNavigate={openFactionPath} />}

      {/* Filtered results (search, category, tags, file type, or favorites) */}
      {!modelsLoading && isFiltered && (
        <div>
          <p className="text-sm text-muted-foreground mb-4">
            {recentOnly ? `Recently added · latest ${models.length} models` : favoritesOnly && !search && !selectedFileType
              ? `${models.length} favorite${models.length !== 1 ? "s" : ""}`
              : `${models.length} result${models.length !== 1 ? "s" : ""}`}
            {search && <span> for "<span className="text-foreground">{search}</span>"</span>}
            {selectedFileType && <span className="ml-1 font-mono uppercase text-primary">.{selectedFileType}</span>}
          </p>
          {models.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              {favoritesOnly ? (
                <>
                  <Heart className="w-10 h-10 text-muted-foreground/30 mb-3" />
                  <p className="text-muted-foreground">No favorites yet. Open a model and tap the heart icon to save it here.</p>
                </>
              ) : (
                <>
                  <Search className="w-10 h-10 text-muted-foreground/30 mb-3" />
                  <p className="text-muted-foreground">No models match your filters.</p>
                </>
              )}
            </div>
          ) : (
            <VirtualModelGrid models={models} isReordering={false} onNavigate={openModel} selectMode={bulkMode} selectedModels={selectedModels} onToggleSelect={toggleModelSelection} onQuickView={setQuickViewModel} onAddToPrint={addModelToPrint}
              onInspect={inspectModel} inspectedId={inspectedModel?.id} listView={listView} tileSize={tileSize} />
          )}
        </div>
      )}

      {/* Hidden STLViewer for bulk thumbnail generation */}
      {bulkThumbState?.running && bulkThumbState.current < bulkThumbState.queue.length && (
        <div style={{ position: "fixed", left: -9999, top: -9999, width: 512, height: 512, pointerEvents: "none", opacity: 0 }}>
          <STLViewer
            ref={bulkViewerRef}
            url={bulkThumbState.queue[bulkThumbState.current]?.fileUrl}
            fileType={bulkThumbState.queue[bulkThumbState.current]?.fileType}
            className="w-full h-full"
            bgColor="#0d0d0d"
            onLoaded={() => {
              if (bulkThumbResolveRef.current) {
                bulkThumbResolveRef.current(true);
                bulkThumbResolveRef.current = null;
              }
            }}
          />
        </div>
      )}

      {/* Bulk thumbnail progress dialog */}
      {bulkThumbState && (
        <div className="fixed bottom-6 right-6 z-50 w-80 bg-card border border-border rounded-xl shadow-2xl p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              <span className="text-sm font-semibold text-foreground">
                {bulkThumbState.running ? "Generating Thumbnails…" : "Thumbnails Complete"}
              </span>
            </div>
            {!bulkThumbState.running && (
              <button onClick={() => setBulkThumbState(null)} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
            )}
          </div>
          <div className="text-xs text-muted-foreground mb-2 truncate">
            {bulkThumbState.running ? `Processing: ${bulkThumbState.currentName}` : `Done — ${bulkThumbState.done} saved, ${bulkThumbState.failed} skipped`}
          </div>
          <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-300"
              style={{ width: `${Math.round(((bulkThumbState.done + bulkThumbState.failed) / bulkThumbState.total) * 100)}%` }}
            />
          </div>
          <div className="text-xs text-muted-foreground mt-1.5 text-right">
            {bulkThumbState.done + bulkThumbState.failed} / {bulkThumbState.total}
          </div>
        </div>
      )}
      {!modelsLoading && libraryTree && libraryTree.total > 0 && (
        <LibraryTree
          tree={libraryTree}
          path={folderPath}
          onNavigate={changeFolder}
          onImport={importHierarchy}
          onClear={clearHierarchy}
          hasCustomPaths={hierarchy !== null}
          allowImport={browseMode === "folders"}
          rootLabel={browseMode === "factions" ? "All factions" : "All folders"}
          renderModels={folderModels => (
            <VirtualModelGrid key={JSON.stringify(resolveLibraryPath(libraryTree, folderPath).path)}
              models={folderModels} isReordering={false} onNavigate={openModel}
              selectMode={bulkMode} selectedModels={selectedModels} onToggleSelect={toggleModelSelection}
              onQuickView={setQuickViewModel} onAddToPrint={addModelToPrint}
              onInspect={inspectModel} inspectedId={inspectedModel?.id} listView={listView} tileSize={tileSize} />
          )}
        />
      )}
      {!modelsLoading && browseMode === "all" && !isFiltered && !isLanding && models.length > 0 && <VirtualModelGrid
        models={models} isReordering={false} onNavigate={openModel} selectMode={bulkMode} selectedModels={selectedModels}
        onToggleSelect={toggleModelSelection} onQuickView={setQuickViewModel} onAddToPrint={addModelToPrint}
        onInspect={inspectModel} inspectedId={inspectedModel?.id} listView={listView} tileSize={tileSize} />}
      {!modelsLoading && browseMode === "collections" && !isLanding && grouped && <CollectionRoleGallery groups={grouped} selectedRole={selectedCollectionRole} onSelectRole={showCollectionRole} onNavigate={openModel} onViewAll={showCollection} isAdmin={isAdmin} selectMode={bulkMode} selectedModels={selectedModels} onToggleSelect={toggleModelSelection} onQuickView={setQuickViewModel} onAddToPrint={addModelToPrint} onInspect={inspectModel} inspectedId={inspectedModel?.id} listView={listView} tileSize={tileSize} />}
        </section>
        {!printTrayOpen && inspectorOpen && !isLanding && <ModelInspector
          model={inspectedModel}
          onClose={() => setInspectorOpen(false)}
          onOpen={() => { if (inspectedModel) openModel(`/model/${inspectedModel.id}`); }}
          onQuickView={() => { if (inspectedModel) setQuickViewModel(inspectedModel); }}
          onAddToPrint={() => { if (inspectedModel) addModelToPrint(inspectedModel); }}
          onShowTray={() => setPrintTrayOpen(true)}
        />}
        {printTrayOpen && activePrintProject && <PrintTray
          plan={printPlan}
          project={activePrintProject}
          models={allModels}
          onSelectProject={id => updatePrintPlan(current => selectPrintProject(current, id))}
          onCreateProject={createProject}
          onRemoveProject={removeActiveProject}
          onAddModel={id => {
            const model = allModels.find(item => item.id === id);
            if (model) addModelToPrint(model);
            else toast.error("That model is not available in the current library.");
          }}
          onRemoveModel={id => updatePrintPlan(current => removePrintItem(current, id))}
          onUpdateItem={(id, patch) => updatePrintPlan(current => updatePrintItem(current, id, patch))}
          onOpenModel={id => openModel(`/model/${id}`)}
        />}
      </div>
      <nav aria-label="Workspace shortcuts" className="workbench-dock">
        <button type="button" onClick={showFactionLanding} aria-label="Faction home" title="Faction home"><Compass className="size-4" /></button>
        <button type="button" onClick={showAllLibrary} aria-label="Browse all models" title="All models"><LayoutGrid className="size-4" /></button>
        <button type="button" onClick={showFavorites} aria-label="Browse favourites" title="Favourites"><Heart className="size-4" /></button>
        <button type="button" onClick={surpriseMe} aria-label="Surprise me" title="Surprise me"><Dices className="size-4" /></button>
        <span className="h-6 w-px bg-border" />
        <button type="button" onClick={() => setPrintTrayOpen(value => !value)} aria-label="Toggle print project" title="Print project"><ResinPrinterIcon className="size-4" /><span className="text-[10px] text-primary">{plannedModelCount}</span></button>
        {!isLanding && <button type="button" onClick={() => { setPrintTrayOpen(false); setInspectorOpen(value => !value); }} aria-label="Toggle model inspector" title="Inspector"><PanelRight className="size-4" /></button>}
        <span className="px-1 text-[10px] text-muted-foreground">Workspace</span>
      </nav>
      {quickViewModel && <ModelQuickView
        model={quickViewModel}
        onClose={() => setQuickViewModel(null)}
        onOpen={() => { const id = quickViewModel.id; setQuickViewModel(null); openModel(`/model/${id}`); }}
        onAddToPrint={model => { addModelToPrint(model); }}
      />}
    </div>
    </>
  );
}
