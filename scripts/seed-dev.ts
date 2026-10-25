/**
 * Demo data for development only (never on the server): a curriculum, an owner account and a student account.
 *   npm run db:seed
 * Refuses to run on a database that already has users unless --force is passed.
 */
import { hashPassword } from "better-auth/crypto";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";

const force = process.argv.includes("--force");
const yt = (id: string) => `https://www.youtube.com/watch?v=${id}`;

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Demo data isn't allowed in production");
  const [{ n }] = (await db.execute<{ n: number }>(sql`select count(*)::int as n from users`)) as unknown as [{ n: number }];
  if (n > 0 && !force) throw new Error("The database has users. Use --force to wipe it and fill demo data");

  await db.execute(sql`truncate users, stages, subjects, settings, audit_logs, email_log, action_limits, rate_limits, announcements restart identity cascade`);

  const pw = await hashPassword("password123");
  const mkUser = async (name: string, email: string, role: s.Role) => {
    const id = randomUUID().replace(/-/g, "");
    await db.insert(s.users).values({ id, name, email, role, emailVerified: true });
    await db.insert(s.accounts).values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: pw });
    return id;
  };

  // Stages
  const stageRows = await db
    .insert(s.stages)
    .values([
      { title: "التمهيدية", description: "مدخل إلى طلب العلم وأدبه، وأساسيات كل فن.", position: 1, status: "published" },
      { title: "الأولى", description: "متون المرحلة الأولى في العقيدة والفقه والحديث.", position: 2, status: "published" },
      { title: "الثانية", description: "التوسع في الشروح وربط المسائل بأدلتها.", position: 3, status: "published" },
    ])
    .returning();
  const subj = await db
    .insert(s.subjects)
    .values([{ title: "العقيدة" }, { title: "الفقه" }, { title: "الحديث" }, { title: "السيرة" }])
    .returning();

  let lessonSeq = 0;
  for (const [si, stage] of stageRows.entries()) {
    for (const [ji, subject] of subj.slice(0, si === 0 ? 3 : 4).entries()) {
      const [link] = await db.insert(s.stageSubjects).values({ stageId: stage.id, subjectId: subject.id, position: ji }).returning();
      const [series] = await db
        .insert(s.series)
        .values({ stageSubjectId: link!.id, title: `${["شرح", "دروس", "مجالس"][ji % 3]} ${subject.title} — ${stage.title}`, position: 0, status: "published" })
        .returning();
      const count = si === 0 ? 3 : 4;
      const lessons = [];
      for (let k = 1; k <= count; k++) {
        lessonSeq++;
        const [l] = await db
          .insert(s.lessons)
          .values({
            seriesId: series!.id,
            title: `المجلس ${["الأول", "الثاني", "الثالث", "الرابع"][k - 1]}`,
            videoUrl: yt(`Rk${String(lessonSeq).padStart(9, "0")}`),
            durationSeconds: 45 * 60,
            summary: k === 1 ? "في هذا المجلس: مقدمة الفن، وتعريفه، وثمرته، وأشهر المصنفات فيه.\nثم شرح أول مسائل المتن مع الأدلة." : null,
            position: k,
            status: "published",
          })
          .returning();
        lessons.push(l!);
      }
      await db.insert(s.books).values({ seriesId: series!.id, title: `متن ${subject.title}`, totalPages: 40 + ji * 10, position: 0, status: "published" });

      // A lesson test on the first lesson
      const [lt] = await db
        .insert(s.tests)
        .values({ seriesId: series!.id, lessonId: lessons[0]!.id, title: `أسئلة ${lessons[0]!.title}`, passPercent: 60, status: "published", feedbackMode: "after_pass" })
        .returning();
      const q1 = await db.insert(s.questions).values({ testId: lt!.id, type: "mcq", prompt: `ما ثمرة دراسة علم ${subject.title}؟`, position: 1, explanation: "ثمرة العلم العمل به." }).returning();
      await db.insert(s.questionOptions).values([
        { questionId: q1[0]!.id, text: "العمل بالعلم وتصحيح العبادة", isCorrect: true, position: 0 },
        { questionId: q1[0]!.id, text: "المراء والجدال", isCorrect: false, position: 1 },
        { questionId: q1[0]!.id, text: "لا ثمرة له", isCorrect: false, position: 2 },
      ]);
      const q2 = await db.insert(s.questions).values({ testId: lt!.id, type: "true_false", prompt: "طلب العلم يكون بالتدرج من الأصغر إلى الأكبر.", position: 2 }).returning();
      await db.insert(s.questionOptions).values([
        { questionId: q2[0]!.id, text: "صح", isCorrect: true, position: 0 },
        { questionId: q2[0]!.id, text: "خطأ", isCorrect: false, position: 1 },
      ]);
      await db.insert(s.questions).values({ testId: lt!.id, type: "fill", prompt: "أكمل: العلم قبل القول و…", acceptedAnswers: ["العمل"], position: 3 });

      // A series test with an essay question in the first subject only
      if (ji === 0) {
        const [st] = await db
          .insert(s.tests)
          .values({ seriesId: series!.id, title: `الاختبار الختامي — ${subject.title}`, passPercent: 60, status: "published", cooldownMinutes: 30, maxAttempts: 3 })
          .returning();
        const q = await db.insert(s.questions).values({ testId: st!.id, type: "mcq", prompt: "أول واجب على المكلف:", position: 1 }).returning();
        await db.insert(s.questionOptions).values([
          { questionId: q[0]!.id, text: "معرفة الله وتوحيده", isCorrect: true, position: 0 },
          { questionId: q[0]!.id, text: "تعلم النحو", isCorrect: false, position: 1 },
          { questionId: q[0]!.id, text: "حفظ الشعر", isCorrect: false, position: 2 },
        ]);
        await db.insert(s.questions).values({ testId: st!.id, type: "essay", prompt: "اشرح باختصار معنى التدرج في طلب العلم.", points: 4, modelAnswer: "البدء بالمختصرات ثم الشروح...", position: 2 });
      }
    }
  }

  // In browser tests there's no real video playback, so we disable the watching condition
  if (process.argv.includes("--e2e")) await db.insert(s.settings).values({ key: "lessonWatchThreshold", value: 0 });

  const ownerId = await mkUser("مدير المنصة", "owner@rasokh.test", "owner");
  const studentId = await mkUser("عبد الله محمد", "student@rasokh.test", "student");
  await db.insert(s.studentProfiles).values({ userId: studentId, gender: "male", currentStageId: stageRows[0]!.id });
  // A separate account for the password-reset test
  const resetId = await mkUser("طالب الاستعادة", "reset@rasokh.test", "student");
  await db.insert(s.studentProfiles).values({ userId: resetId, gender: "male", currentStageId: stageRows[0]!.id });
  void ownerId;

  console.log("✓ Demo data is ready");
  console.log("  Owner:   owner@rasokh.test / password123  (will be asked to enable two-step verification on first sign-in)");
  console.log("  Student: student@rasokh.test / password123");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
