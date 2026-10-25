import type { Metadata } from "next";
import { BadgeCheck, CircleAlert } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Brand } from "@/components/brand";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/format";
import { findCertificate } from "@/server/services/certificates";

export const metadata: Metadata = { title: "التحقق من شهادة", robots: { index: false } };

/** A public page: anyone with the certificate code can verify it was really issued by Rasokh */
export default function VerifyCertificate({ params }: PageProps<"/certificates/[code]">) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-5 py-10">
      <Brand />
      <div className="flex flex-1 items-center">
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <Result params={params} />
        </Suspense>
      </div>
    </main>
  );
}

async function Result({ params }: Pick<PageProps<"/certificates/[code]">, "params">) {
  const { code } = await params;
  const c = await findCertificate(decodeURIComponent(code));
  if (!c || c.revokedAt) {
    return (
      <div className="w-full rounded-[var(--radius-lg)] border border-danger/30 bg-surface p-7 text-center">
        <CircleAlert className="mx-auto h-10 w-10 text-danger" />
        <h1 className="mt-3 text-xl font-bold text-ink">{c?.revokedAt ? "هذه الشهادة ملغاة" : "لا توجد شهادة بهذا الرمز"}</h1>
        <p className="mt-2 text-sm text-ink-soft">تأكد من كتابة الرمز كما هو مطبوع على الشهادة.</p>
      </div>
    );
  }
  return (
    <div className="w-full rounded-[var(--radius-lg)] border border-gold bg-surface p-7 text-center">
      <BadgeCheck className="mx-auto h-12 w-12 text-gold" />
      <h1 className="mt-3 text-xl font-bold text-ink">شهادة صحيحة صادرة من أكاديمية رسوخ</h1>
      <dl className="mt-6 space-y-3 text-start text-sm">
        <Row label="الاسم" value={c.snapshot.studentName} />
        <Row label="المرحلة" value={c.snapshot.stageTitle} />
        <Row label="تاريخ الإتمام" value={formatDate(c.completedAt)} />
        <Row label="رمز الشهادة" value={<bdi dir="ltr">{c.code}</bdi>} />
      </dl>
      <p className="mt-6 text-xs text-ink-faint">
        <Link href="/" className="hover:underline">
          تعرّف على أكاديمية رسوخ
        </Link>
      </p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-line pb-3">
      <dt className="text-ink-faint">{label}</dt>
      <dd className="font-semibold text-ink">{value}</dd>
    </div>
  );
}
