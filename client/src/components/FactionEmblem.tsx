import { factions, type FactionId } from "@/lib/factions";
import type { SVGProps } from "react";

export function FactionEmblem({ faction, ...props }: SVGProps<SVGSVGElement> & { faction: FactionId }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    {factions[faction].emblem.map((path, index) => <path key={index} d={path} />)}
  </svg>;
}

export function ResinPrinterIcon(props: SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M4 16V5l2-3h12l2 3v11M3 16h18v6H3zM6 16h12M12 4v4m-4 0h8v2H8zm-3 5h14M10 10l2 3 2-3M15 18h4v2h-4z" />
  </svg>;
}
