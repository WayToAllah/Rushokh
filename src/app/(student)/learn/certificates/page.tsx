import type { Metadata } from "next";
import { Award } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty";
import { PageHeader } from "@/components/ui/panel";
import { PageSkeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/format";
import { requireStudent } from "@/server/auth/session";
import { certificatesOf } from "@/server/services/certificates";

export const metadata: Metadata = { title: "شهاداتي" };

export default function CertificatesRoute() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <List />
    </Suspense>
  );
}

async function List() {
  const v = await requireStudent("/learn/certificates");
  const certs = await certificatesOf(v.id);
  return (
    <div>
      <PageHeader title="شهاداتي" description="شهادة لكل مرحلة تتمها. لكل شهادة رمز تحقق يستطيع أي أحد التأكد منه على موقع رسوخ." />
      {certs.length === 0 ? (
        <EmptyState title="لم تحصل على شهادة بعد">تُصدر الشهادة تلقائيًا عند إتمام كل دروس المرحلة وكتبها واختباراتها.</EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {certs.map((c) => (
            <li key={c.id}>
              <Link
                href={`/learn/certificates/${c.certificateCode}`}
                className="flex items-center gap-4 rounded-[var(--radius-lg)] border border-line bg-surface p-5 hover:border-gold"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gold-100 text-gold">
                  <Award className="h-6 w-6" />
                </span>
                <span>
                  <span className="block font-display text-xl font-bold text-brand">مرحلة {c.snapshot.stageTitle}</span>
                  <span className="block text-sm text-ink-faint">{formatDate(c.completedAt)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
