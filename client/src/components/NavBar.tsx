import { Link, useLocation } from "wouter";
import { Settings, RefreshCw, Clock, Menu } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useAppearance } from "@/contexts/AppearanceContext";
import { FactionEmblem } from "./FactionEmblem";
import FactionPicker from "./FactionPicker";

function timeAgo(date: Date | string | null | undefined): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function NavBar({ children, subtitle }: { children?: ReactNode; subtitle?: string }) {
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const measure = () => document.documentElement.style.setProperty("--app-header-height", `${header.getBoundingClientRect().height}px`);
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    measure();
    return () => observer.disconnect();
  }, []);
  const [location] = useLocation();
  const { appearance } = useAppearance();
  const [scanning, setScanning] = useState(false);
  const utils = trpc.useUtils();

  const { data: scanStatus } = trpc.scan.status.useQuery(undefined, {
    refetchInterval: scanning ? 2000 : 30000,
  });

  const startScan = trpc.scan.start.useMutation({
    onMutate: () => setScanning(true),
    onSuccess: (data) => {
      if (data.success) {
        toast.success("Scanning your library…", {
          description: "New models will appear as the scan progresses.",
        });
        const poll = setInterval(async () => {
          const status = await utils.scan.status.fetch();
          if (!status.inProgress) {
            clearInterval(poll);
            setScanning(false);
            utils.models.list.invalidate();
            utils.categories.list.invalidate();
            const log = status.lastScan;
            if (log?.status === "completed") {
              toast.success("Scan complete!", {
                description: `Found ${log.modelsFound} models in ${log.categoriesFound} collections.`,
              });
            } else if (log?.status === "failed") {
              toast.error("Scan failed", { description: log.errorMessage || "Unknown error" });
            }
          }
        }, 2000);
      } else {
        setScanning(false);
        toast.info(data.message);
      }
    },
    onError: () => {
      setScanning(false);
      toast.error("Failed to start scan");
    },
  });

  const links = [
    ["/", "Library"], ["/resources", "Resources"], ["/about", "About"], ["/changelog", "Changelog"],
  ];
  const navigation = <nav aria-label="Main navigation" className={cn("flex gap-1", children ? "flex-col" : "items-center")}>
    {links.map(([href, label]) => <Link key={href} href={href}
      className={cn("rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
        location === href ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/50 hover:text-foreground")}>
      {label}
    </Link>)}
  </nav>;

  return (
    <header ref={headerRef} className="workbench-header sticky top-0 z-50 border border-border/50">
      <div className={cn("container flex items-center gap-3 py-2", children && "max-w-none")}>
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 shrink-0">
          <FactionEmblem faction={appearance.faction} className="h-8 w-8 text-primary" />
          <div className={children ? "hidden sm:block" : ""}><span className="font-semibold text-sm tracking-wide text-foreground">Warhammer Workbench</span>
            <p className="text-[10px] text-muted-foreground">Powered by My3DLibrary{subtitle && ` · ${subtitle}`}</p>
          </div>
        </Link>

        {/* Nav links */}
        {children ? <details className="relative">
          <summary aria-label="Open navigation menu" title="Navigation menu" className="flex cursor-pointer list-none items-center gap-1 rounded-lg p-2 text-xs text-muted-foreground hover:bg-secondary"><Menu className="size-4" /><span className="hidden 2xl:inline">Menu</span></summary>
          <div className="absolute left-0 top-full mt-2 w-40 rounded-xl border border-border bg-popover p-2 shadow-xl">{navigation}</div>
        </details> : navigation}
        {children && <div className="flex min-w-0 flex-1 items-center gap-2">{children}</div>}
        {!children && <div className="flex-1" />}

        {/* Last synced indicator */}
        {!children && scanStatus?.lastScan?.completedAt && !scanning && (
          <div
            className="hidden md:flex items-center gap-1 text-xs text-muted-foreground/60"
            title={`Last synced: ${new Date(scanStatus.lastScan.completedAt).toLocaleString()}`}
          >
            <Clock className="w-3 h-3" />
            <span>Synced {timeAgo(scanStatus.lastScan.completedAt)}</span>
          </div>
        )}

        {/* Actions */}
        <div className="ml-auto flex items-center gap-1">
          <FactionPicker />
          {/* Scan button */}
          <button
            onClick={() => startScan.mutate()}
            disabled={scanning}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-all",
              "text-muted-foreground hover:text-foreground hover:bg-accent/50",
              scanning && "opacity-60 cursor-not-allowed"
            )}
            title="Re-scan library folder"
          >
            <RefreshCw className={cn("w-4 h-4", scanning && "animate-spin")} />
            <span className={cn("hidden", !children && "sm:inline")}>{scanning ? "Scanning…" : "Scan"}</span>
          </button>

          {/* Settings link */}
          <Link
            href="/settings"
            aria-label="Settings"
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors",
              location === "/settings"
                ? "bg-accent text-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
            )}
          >
            <Settings className="w-4 h-4" />
            <span className={cn("hidden", !children && "sm:inline")}>Settings</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
