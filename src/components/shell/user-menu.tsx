"use client";
import * as M from "@radix-ui/react-dropdown-menu";
import { ChevronDown, LogOut, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { logoutAction } from "@/server/actions/auth";

export function UserMenu({
  name,
  email,
  subtitle,
  links,
}: {
  name: string;
  email: string;
  subtitle?: string;
  links: { href: string; label: string; icon?: "user" | "shield" }[];
}) {
  const initial = name.trim().charAt(0);
  return (
    <M.Root dir="rtl">
      <M.Trigger
        className="flex items-center gap-2 rounded-full py-1 pe-2 ps-1 text-sm text-ink hover:bg-sunken data-[state=open]:bg-sunken"
        aria-label="قائمة الحساب"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white">{initial}</span>
        <span className="hidden max-w-40 text-start leading-tight sm:block">
          <span className="block truncate font-medium">{name}</span>
          {subtitle && <span className="block truncate text-xs text-ink-faint">{subtitle}</span>}
        </span>
        <ChevronDown className="h-4 w-4 text-ink-faint" />
      </M.Trigger>
      <M.Portal>
        <M.Content
          align="end"
          sideOffset={8}
          className="z-50 min-w-60 rounded-[var(--radius-md)] border border-line bg-surface p-1.5 shadow-[var(--shadow-raised)] animate-pop-in"
        >
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold text-ink">{name}</p>
            <p className="truncate text-xs text-ink-faint" dir="ltr" style={{ textAlign: "right" }}>
              {email}
            </p>
          </div>
          <M.Separator className="my-1 h-px bg-line" />
          {links.map((l) => (
            <M.Item key={l.href} asChild>
              <Link
                href={l.href as "/"}
                className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-ink outline-none data-[highlighted]:bg-brand-50"
              >
                <Icon kind={l.icon} />
                {l.label}
              </Link>
            </M.Item>
          ))}
          <M.Separator className="my-1 h-px bg-line" />
          <form action={logoutAction}>
            <M.Item asChild>
              <button
                type="submit"
                className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-danger outline-none data-[highlighted]:bg-danger-100"
              >
                <LogOut className="h-4 w-4" />
                تسجيل الخروج
              </button>
            </M.Item>
          </form>
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}

function Icon({ kind }: { kind?: "user" | "shield" }): ReactNode {
  if (kind === "shield") return <ShieldCheck className="h-4 w-4 text-ink-faint" />;
  return <UserRound className="h-4 w-4 text-ink-faint" />;
}
