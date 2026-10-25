import { Check, Lock } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";

type Node = { id: number; title: string; status: "completed" | "current" | "locked"; certified: boolean; percent: number };

/**
 * The stages chain (the "sanad"): the site's distinctive element. Beads on a thread, filled up to the current stage,
 * a stage with a certificate is gold, the current one shows its percentage, and locked ones are faint.
 */
export function SanadChain({ nodes, linkable = true }: { nodes: Node[]; linkable?: boolean }) {
  if (!nodes.length) return null;
  const currentIdx = Math.max(
    0,
    nodes.findIndex((n) => n.status === "current"),
  );
  const fill = nodes.length > 1 ? (currentIdx / (nodes.length - 1)) * 100 : 0;
  return (
    <nav aria-label="مراحل المنهج" className="-mx-4 overflow-x-auto px-4 pb-2">
      <ol className="relative grid items-start" style={{ gridTemplateColumns: `repeat(${nodes.length}, minmax(8.5rem, 1fr))` }}>
        {/* The thread runs from the center of the first bead to the center of the last, and the gold part reaches the current stage */}
        <span
          aria-hidden="true"
          className="absolute top-[1.375rem] h-0.5 bg-line-strong"
          style={{ insetInlineStart: `calc(100% / ${nodes.length * 2})`, insetInlineEnd: `calc(100% / ${nodes.length * 2})` }}
        />
        <span
          aria-hidden="true"
          className="absolute top-[1.375rem] h-0.5 bg-gold transition-[width] duration-700"
          style={{ insetInlineStart: `calc(100% / ${nodes.length * 2})`, width: `calc((100% - 100% / ${nodes.length}) * ${fill / 100})` }}
        />
        {nodes.map((n, i) => {
          const bead = (
            <>
              <span
                className={cn(
                  "relative z-10 flex h-11 w-11 items-center justify-center rounded-full border-2 text-sm font-bold transition-colors",
                  n.status === "completed" && "border-gold bg-gold text-white",
                  n.status === "current" && "border-brand bg-surface text-brand ring-4 ring-brand-100",
                  n.status === "locked" && "border-line-strong bg-paper text-ink-faint",
                )}
              >
                {n.status === "completed" ? <Check className="h-5 w-5" strokeWidth={3} /> : n.status === "locked" ? <Lock className="h-4 w-4" /> : i + 1}
              </span>
              <span className={cn("mt-2 text-center text-sm font-semibold", n.status === "locked" ? "text-ink-faint" : "text-ink")}>{n.title}</span>
              <span className="text-center text-xs text-ink-faint">
                {n.status === "completed" ? (n.certified ? "مكتملة — بشهادة" : "مكتملة") : n.status === "current" ? `${n.percent}% منجز` : "مغلقة"}
              </span>
            </>
          );
          return (
            <li key={n.id} className="flex flex-col items-center" aria-current={n.status === "current" ? "step" : undefined}>
              {linkable && n.status !== "locked" ? (
                <Link href={`/learn/curriculum#stage-${n.id}`} className="flex flex-col items-center rounded-lg px-1 pb-1 hover:bg-sunken/70">
                  {bead}
                </Link>
              ) : (
                <div className="flex flex-col items-center px-1 pb-1" title={n.status === "locked" ? "تُفتح بعد إتمام المرحلة التي قبلها" : undefined}>
                  {bead}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
