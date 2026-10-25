import Link from "next/link";
import { Brand } from "@/components/brand";
import { ButtonLink } from "@/components/ui/button";

export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Brand />
          <nav className="flex items-center gap-2" aria-label="الحساب">
            <ButtonLink href="/login" variant="ghost" size="sm">
              تسجيل الدخول
            </ButtonLink>
            <ButtonLink href="/register" size="sm">
              إنشاء حساب
            </ButtonLink>
          </nav>
        </div>
      </header>
      <div className="flex-1">{children}</div>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-ink-faint sm:px-6">
          <p>© رسوخ — أكاديمية العلم الشرعي</p>
          <nav className="flex gap-4" aria-label="روابط">
            <Link href="/privacy" className="hover:text-ink">
              سياسة الخصوصية
            </Link>
            <Link href="/terms" className="hover:text-ink">
              شروط الاستخدام
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
