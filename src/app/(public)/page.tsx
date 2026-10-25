import { BookOpen, FileCheck2, GraduationCap, PlayCircle } from "lucide-react";
import { Suspense } from "react";
import { VerifyCertificateForm } from "@/components/verify-certificate-form";
import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { lessonsWord } from "@/lib/format";
import { publishedCurriculum } from "@/server/services/curriculum";

export default function Home() {
  return (
    <main>
      <section className="relative overflow-hidden border-b border-line">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <h1 className="font-display text-[clamp(2.4rem,6vw,4rem)] font-bold leading-[1.3] text-brand">
              العلم الشرعي
              <br />
              على منهجٍ متدرّج
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-9 text-ink-soft">
              رسوخ أكاديمية تعلّمك فنون الشريعة مرحلةً بعد مرحلة: دروس مسجلة لأهل العلم، وكتب مقررة، واختبارات تثبّت الفهم، وشهادة موثّقة عند إتمام كل مرحلة.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/register" size="lg">
                ابدأ من المرحلة الأولى
              </ButtonLink>
              <ButtonLink href="/login" size="lg" variant="secondary">
                لديّ حساب
              </ButtonLink>
            </div>
          </div>
          <Suspense fallback={<Skeleton className="h-80" />}>
            <StagesPreview />
          </Suspense>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="how">
        <h2 id="how" className="font-display text-3xl font-bold text-brand">
          كيف تسير الدراسة
        </h2>
        <ol className="mt-8 grid gap-6 md:grid-cols-4">
          {[
            { icon: PlayCircle, title: "تسمع الدرس", body: "دروس مرتبة في سلاسل لكل فن، تتابعها من حيث توقفت." },
            { icon: BookOpen, title: "تقرأ المقرر", body: "كتب ومتون لكل سلسلة، وتسجّل الصفحة التي وصلت إليها." },
            { icon: FileCheck2, title: "تُختبر", body: "أسئلة بعد الدروس واختبار ختامي، والمقالي يصححه مختصون." },
            { icon: GraduationCap, title: "تنتقل وتُجاز", body: "عند إتمام المرحلة تُفتح التالية، وتصدر لك شهادة برمز تحقق." },
          ].map((s, i) => (
            <li key={s.title} className="relative border-t-2 border-gold pt-5">
              <span className="absolute -top-3.5 end-0 bg-paper ps-2 font-display text-xl font-bold text-gold">{i + 1}</span>
              <s.icon className="h-6 w-6 text-brand-500" />
              <h3 className="mt-3 font-bold text-ink">{s.title}</h3>
              <p className="mt-1 text-sm leading-7 text-ink-soft">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-t border-line bg-surface" aria-labelledby="verify">
        <div className="mx-auto grid max-w-6xl items-center gap-6 px-4 py-12 sm:px-6 md:grid-cols-2">
          <div>
            <h2 id="verify" className="text-xl font-bold text-ink">
              التحقق من شهادة
            </h2>
            <p className="mt-1 text-sm text-ink-soft">اكتب رمز الشهادة المطبوع عليها للتأكد من صحتها.</p>
          </div>
          <VerifyCertificateForm />
        </div>
      </section>
    </main>
  );
}

async function StagesPreview() {
  const stages = await publishedCurriculum();
  if (!stages.length) return <div />;
  return (
    <div className="rounded-[var(--radius-lg)] bg-brand p-7 text-white">
      <p className="text-sm text-white/60">مراحل المنهج</p>
      <ol className="relative mt-5 space-y-5 border-s border-gold-300/40 ps-6">
        {stages.map((st, i) => {
          const lessons = st.subjects.flatMap((s) => s.series).reduce((n, se) => n + se.lessons.length, 0);
          return (
            <li key={st.id} className="relative">
              <span
                className={`absolute -start-[1.95rem] top-1.5 h-3.5 w-3.5 rounded-full border-2 border-gold-300 ${i === stages.length - 1 ? "bg-gold" : "bg-brand"}`}
                aria-hidden="true"
              />
              <p className="font-display text-xl font-bold">مرحلة {st.title}</p>
              <p className="text-sm text-white/65">
                {st.subjects.map((s) => s.title).join("، ")}
                {lessons ? ` — ${lessonsWord(lessons)}` : ""}
              </p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
