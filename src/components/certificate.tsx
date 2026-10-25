import { Seal } from "@/components/brand";
import { formatDate } from "@/lib/format";

/** The certificate itself: designed for A4 landscape printing and also shown on screen. The data is from the snapshot at issuance */
export function Certificate({
  code,
  completedAt,
  snapshot,
  signatory,
  verifyUrl,
}: {
  code: string;
  completedAt: Date;
  snapshot: { studentName: string; stageTitle: string; lessons: number; books: number; tests: number; gender: string | null };
  signatory: string;
  verifyUrl: string;
}) {
  const female = snapshot.gender === "female";
  return (
    <div className="certificate relative mx-auto aspect-[1.414] w-full max-w-4xl overflow-hidden bg-[#fffdf6] text-center text-brand shadow-[var(--shadow-raised)] print:shadow-none">
      <div className="absolute inset-3 border-2 border-gold" />
      <div className="absolute inset-5 border border-gold/50" />
      <div className="relative flex h-full flex-col items-center justify-between px-[8%] py-[6%]">
        <div className="flex flex-col items-center">
          <Seal className="h-[clamp(2.5rem,7vw,4.5rem)] w-[clamp(2.5rem,7vw,4.5rem)]" />
          <p className="mt-2 font-display text-[clamp(1rem,2.4vw,1.5rem)] font-bold">أكاديمية رسوخ للعلم الشرعي</p>
        </div>
        <div>
          <p className="font-display text-[clamp(1.6rem,5vw,3.25rem)] font-bold leading-tight">شهادة إتمام مرحلة {snapshot.stageTitle}</p>
          <p className="mt-[3%] text-[clamp(0.8rem,1.8vw,1.1rem)] text-ink-soft">تشهد أكاديمية رسوخ بأن {female ? "الطالبة" : "الطالب"}</p>
          <p className="mt-[2%] font-display text-[clamp(1.5rem,4.5vw,2.9rem)] font-bold text-gold">{snapshot.studentName}</p>
          <p className="mx-auto mt-[2%] max-w-[46ch] text-[clamp(0.8rem,1.8vw,1.1rem)] leading-[2] text-ink-soft">
            {female ? "قد أتمّت" : "قد أتمّ"} بحمد الله جميع متطلبات هذه المرحلة: {snapshot.lessons} درسًا، و{snapshot.books} من الكتب المقررة، والنجاح في{" "}
            {snapshot.tests} من الاختبارات، بتاريخ {formatDate(completedAt)}.
          </p>
        </div>
        <div className="flex w-full items-end justify-between text-[clamp(0.6rem,1.3vw,0.85rem)] text-ink-soft">
          <div className="text-start">
            <p>
              رمز الشهادة:{" "}
              <bdi dir="ltr" className="font-semibold text-brand">
                {code}
              </bdi>
            </p>
            <p className="mt-0.5">
              للتحقق: <bdi dir="ltr">{verifyUrl}</bdi>
            </p>
          </div>
          <div className="text-center">
            <p className="font-display text-[1.3em] text-brand">{signatory}</p>
            <div className="mt-1 h-px w-40 bg-gold" />
          </div>
        </div>
      </div>
    </div>
  );
}
