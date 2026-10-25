"use client";
import { BookMarked, ClipboardCheck, FileClock, Gauge, Layers, MessagesSquare, Settings, UserCog, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { cn } from "@/lib/cn";

const ICONS = {
  gauge: Gauge,
  layers: Layers,
  tests: BookMarked,
  grading: ClipboardCheck,
  discussions: MessagesSquare,
  students: Users,
  team: UserCog,
  audit: FileClock,
  settings: Settings,
};
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; badge?: number; exact?: boolean };

function Items({ items, active }: { items: NavItem[]; active?: (href: string, exact?: boolean) => boolean }) {
  return (
    <>
      {items.map((it) => {
        const Icon = ICONS[it.icon];
        const on = active?.(it.href, it.exact) ?? false;
        return (
          <Link
            key={it.href}
            href={it.href as "/"}
            aria-current={on ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-[var(--radius-md)] px-3 py-2 text-sm font-medium transition-colors",
              on ? "bg-white/12 text-white" : "text-white/70 hover:bg-white/8 hover:text-white",
            )}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" />
            <span className="flex-1">{it.label}</span>
            {it.badge ? <span className="rounded-full bg-gold px-2 text-xs font-bold text-white">{it.badge}</span> : null}
          </Link>
        );
      })}
    </>
  );
}

function ActiveItems({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return <Items items={items} active={(href, exact) => (exact ? path === href : path === href || path.startsWith(href + "/"))} />;
}

export function SidebarNav({ items }: { items: NavItem[] }) {
  return (
    <nav aria-label="لوحة الإدارة" className="flex flex-col gap-0.5">
      <Suspense fallback={<Items items={items} />}>
        <ActiveItems items={items} />
      </Suspense>
    </nav>
  );
}
