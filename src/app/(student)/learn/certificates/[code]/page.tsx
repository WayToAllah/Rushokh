import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Certificate } from "@/components/certificate";
import { CopyButton } from "@/components/copy-button";
import { PrintButton } from "@/components/print-button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireStudent } from "@/server/auth/session";
import { env } from "@/server/env";
import { certificatesOf } from "@/server/services/certificates";
import { getSetting } from "@/server/services/settings";

export const metadata: Metadata = { title: "الشهادة" };

export default function CertificateRoute({ params }: PageProps<"/learn/certificates/[code]">) {
  return (
    <Suspense fallback={<Skeleton className="aspect-[1.414] w-full" />}>
      <View params={params} />
    </Suspense>
  );
}

async function View({ params }: Pick<PageProps<"/learn/certificates/[code]">, "params">) {
  const { code } = await params;
  const v = await requireStudent("/learn/certificates");
  const cert = (await certificatesOf(v.id)).find((c) => c.certificateCode === code);
  if (!cert) notFound();
  const verifyUrl = new URL(`/certificates/${cert.certificateCode}`, env.APP_URL).toString();
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="font-display text-2xl font-bold text-brand">شهادة مرحلة {cert.snapshot.stageTitle}</h1>
        <div className="flex gap-2">
          <CopyButton text={verifyUrl} label="نسخ رابط التحقق" />
          <PrintButton />
        </div>
      </div>
      <Certificate
        code={cert.certificateCode}
        completedAt={cert.completedAt}
        snapshot={cert.snapshot}
        signatory={await getSetting("certificateSignatory")}
        verifyUrl={verifyUrl.replace(/^https?:\/\//, "")}
      />
    </div>
  );
}
