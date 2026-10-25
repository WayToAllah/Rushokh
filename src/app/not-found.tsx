import { Brand } from "@/components/brand";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center gap-6 px-5 text-center">
      <Brand />
      <div>
        <p className="font-display text-7xl font-bold text-gold">404</p>
        <h1 className="mt-2 text-2xl font-bold text-brand">الصفحة غير موجودة</h1>
        <p className="mt-2 text-ink-soft">ربما نُقل الرابط أو حُذف المحتوى. تأكد من العنوان، أو ارجع للصفحة الرئيسية.</p>
      </div>
      <ButtonLink href="/">الصفحة الرئيسية</ButtonLink>
    </main>
  );
}
