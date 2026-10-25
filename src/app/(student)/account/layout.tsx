import { NavLinks } from "@/components/shell/nav-link";

export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-[2rem] font-bold text-brand">حسابي</h1>
      <nav aria-label="أقسام الحساب" className="mb-8 mt-4 flex gap-1 border-b border-line">
        <NavLinks
          items={[
            { href: "/account", label: "بياناتي", exact: true },
            { href: "/account/security", label: "الأمان والأجهزة" },
          ]}
          className="-mb-px border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-ink-soft hover:text-ink"
          activeClassName="border-brand text-brand"
        />
      </nav>
      {children}
    </div>
  );
}
