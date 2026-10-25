"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A navigation link that knows when it's on its own page (aria-current) */
export function NavLink({
  href,
  children,
  exact,
  className,
  activeClassName,
}: {
  href: string;
  children: ReactNode;
  exact?: boolean;
  className?: string;
  activeClassName?: string;
}) {
  const path = usePathname();
  const active = exact ? path === href : path === href || path.startsWith(href + "/");
  return (
    <Link href={href as "/"} aria-current={active ? "page" : undefined} className={cn(className, active && activeClassName)}>
      {children}
    </Link>
  );
}

type Item = { href: string; label: ReactNode; exact?: boolean };

/** A list of navigation links. The current path is only known at runtime, so the links are wrapped in Suspense with a static version */
export function NavLinks({ items, className, activeClassName }: { items: Item[]; className: string; activeClassName: string }) {
  const plain = items.map((n) => (
    <Link key={n.href} href={n.href as "/"} className={className}>
      {n.label}
    </Link>
  ));
  return (
    <Suspense fallback={plain}>
      {items.map((n) => (
        <NavLink key={n.href} href={n.href} exact={n.exact} className={className} activeClassName={activeClassName}>
          {n.label}
        </NavLink>
      ))}
    </Suspense>
  );
}
