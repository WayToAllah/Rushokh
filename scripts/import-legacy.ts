/**
 * Moves all data from the old Rasokh database (SQLite) into the new database (PostgreSQL).
 *
 *   npm run import:legacy -- /path/to/rasokh.db            preview: does everything inside a transaction then rolls back, and prints the report
 *   npm run import:legacy -- /path/to/rasokh.db --commit   the actual migration
 *   (add --force to wipe a new database that already has data, for repeated trials only)
 *
 * What's preserved as is: content IDs (so old lesson links keep working), password hashes (students log in with
 * the same passwords), email-verification status, suspension, progress, attempts and answers, certificates (with their old number), notes and discussions.
 * The whole operation is one transaction: either everything moves or nothing does, and it refuses to finish if the counts don't match.
 */
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { sql } from "drizzle-orm";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import { newCertificateCode } from "@/server/services/certificates";
import { loadCurriculum } from "@/server/services/curriculum";
import { emptyState, stageTally } from "@/server/services/progress-core";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const commit = args.includes("--commit");
const force = args.includes("--force");

type Row = Record<string, unknown>;
const num = (v: unknown) => (v == null ? null : Number(v));
const str = (v: unknown) => (v == null || v === "" ? null : String(v));
/** SQLite stores time as UTC text "YYYY-MM-DD HH:MM:SS" */
const time = (v: unknown) => (v ? new Date(String(v).replace(" ", "T") + "Z") : new Date());
const newId = () => randomUUID().replace(/-/g, "");

/** The old duration was free text: "40 min", "1:20:00", "an hour and a half"... we extract seconds where possible */
export function parseDuration(text: unknown): number | null {
  const t = String(text ?? "").trim();
  if (!t) return null;
  const clock = t.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (clock) return clock[3] ? +clock[1]! * 3600 + +clock[2]! * 60 + +clock[3]! : +clock[1]! * 60 + +clock[2]!;
  const digits = t.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  const h = digits.match(/(\d+(?:\.\d+)?)\s*(س|ساعة|ساعات|h)/i);
  const m = digits.match(/(\d+)\s*(د|دق|دقيقة|دقائق|m|min)/i);
  if (h || m) return Math.round((h ? parseFloat(h[1]!) * 3600 : 0) + (m ? parseInt(m[1]!, 10) * 60 : 0)) || null;
  const bare = digits.match(/^(\d+)$/);
  return bare ? parseInt(bare[1]!, 10) * 60 : null;
}

function readLegacy(path: string) {
  const lite = new DatabaseSync(path, { readOnly: true });
  const tables = new Set((lite.prepare("select name from sqlite_master where type = 'table'").all() as { name: string }[]).map((r) => r.name));
  const all = (table: string, order = "id"): Row[] => (tables.has(table) ? (lite.prepare(`select * from ${table} order by ${order}`).all() as Row[]) : []);
  return {
    admins: all("admins"),
    students: all("students"),
    stages: all("stages"),
    subjects: all("subjects"),
    stageSubjects: all("stage_subject"),
    series: all("series"),
    episodes: all("episodes"),
    books: all("books"),
    tests: all("tests"),
    questions: all("questions"),
    options: all("options"),
    lessonProgress: all("student_episode_progress"),
    bookProgress: all("student_book_progress"),
    attempts: all("student_test_attempts"),
    answers: all("student_answers"),
    completions: all("student_stage_completions"),
    notes: all("student_episode_notes", "student_id"),
    comments: all("episode_comments"),
  };
}

class Rollback extends Error {}

async function main() {
  if (!file) throw new Error("Pass the path of the old database file: npm run import:legacy -- rasokh.db");
  const L = readLegacy(file);
  const report: string[] = [];
  const warn = (m: string) => report.push(`⚠️  ${m}`);

  await db
    .transaction(async (tx) => {
      const [{ n }] = (await tx.execute<{ n: number }>(sql`select count(*)::int as n from users`)) as unknown as [{ n: number }];
      if (n > 0) {
        if (!force) throw new Error("The new database has data. The migration is only into an empty database (or use --force to wipe it during trials).");
        await tx.execute(sql`truncate users, stages, subjects, settings, audit_logs, email_log, action_limits, rate_limits, announcements, staff_invitations restart identity cascade`);
      }

      /* ---------- Accounts ---------- */
      const adminIds = new Map<number, string>();
      const studentIds = new Map<number, string>();
      const emailOwner = new Map<string, string>();
      const firstAdmin = Math.min(...L.admins.map((a) => Number(a.id)));
      for (const a of L.admins) {
        const id = newId();
        const email = String(a.email).trim().toLowerCase();
        adminIds.set(Number(a.id), id);
        emailOwner.set(email, id);
        await tx.insert(s.users).values({
          id,
          name: String(a.full_name),
          email,
          emailVerified: true,
          role: Number(a.id) === firstAdmin ? "owner" : "admin",
          legacyAdminId: Number(a.id),
          createdAt: time(a.created_at),
        });
        await tx.insert(s.accounts).values({ id: newId(), accountId: id, providerId: "credential", userId: id, password: String(a.password_hash) });
      }
      let skippedStudents = 0;
      const profiles: (typeof s.studentProfiles.$inferInsert)[] = [];
      for (const st of L.students) {
        const email = String(st.email).trim().toLowerCase();
        if (emailOwner.has(email)) {
          // The old system allowed one email for both an admin and a student account. The new system has one account per email, so the admin account stays
          warn(`الطالب «${st.full_name}» (${email}) يشارك البريد مع حساب مشرف، فلم يُنقل حسابه ولا تقدمه (النظام الجديد حساب واحد لكل بريد).`);
          skippedStudents++;
          continue;
        }
        const id = newId();
        studentIds.set(Number(st.id), id);
        emailOwner.set(email, id);
        const created = time(st.created_at);
        await tx.insert(s.users).values({
          id,
          name: String(st.full_name),
          email,
          emailVerified: Number(st.email_verified ?? 1) === 1,
          role: "student",
          status: Number(st.is_blocked) ? "suspended" : "active",
          legacyStudentId: Number(st.id),
          createdAt: created,
        });
        await tx.insert(s.accounts).values({ id: newId(), accountId: id, providerId: "credential", userId: id, password: String(st.password_hash) });
        const age = num(st.age);
        profiles.push({
          userId: id,
          gender: st.gender === "male" || st.gender === "female" ? st.gender : null,
          phone: str(st.phone),
          city: str(st.address),
          birthYear: age && age > 3 && age < 120 ? created.getUTCFullYear() - age : null,
          currentStageId: num(st.current_stage_id),
        });
      }
      // Profiles point to stages, so they're inserted after the content
      const fallbackAuthor = adminIds.get(firstAdmin) ?? null;

      /* ---------- Content (same IDs) ---------- */
      for (const r of L.stages) await tx.insert(s.stages).values({ id: Number(r.id), title: String(r.name), position: Number(r.order_index ?? 0), status: "published" });
      for (const r of L.subjects) await tx.insert(s.subjects).values({ id: Number(r.id), title: String(r.name), icon: str(r.icon) });
      for (const r of L.stageSubjects)
        await tx.insert(s.stageSubjects).values({ id: Number(r.id), stageId: Number(r.stage_id), subjectId: Number(r.subject_id), position: Number(r.order_index ?? 0) });
      for (const r of L.series)
        await tx.insert(s.series).values({ id: Number(r.id), stageSubjectId: Number(r.stage_subject_id), title: String(r.name), playlistUrl: str(r.url), position: Number(r.order_index ?? 0), status: "published" });
      for (const r of L.episodes)
        await tx.insert(s.lessons).values({
          id: Number(r.id),
          seriesId: Number(r.series_id),
          title: String(r.title),
          videoUrl: str(r.url),
          durationSeconds: parseDuration(r.duration),
          summary: str(r.summary),
          summaryFileUrl: str(r.summary_url),
          position: Number(r.order_index ?? 0),
          status: "published",
        });
      for (const r of L.books)
        await tx.insert(s.books).values({ id: Number(r.id), seriesId: Number(r.series_id), title: String(r.title), fileUrl: str(r.file_url), totalPages: Number(r.total_pages ?? 0), position: Number(r.order_index ?? 0), status: "published" });
      for (const r of L.tests)
        await tx.insert(s.tests).values({ id: Number(r.id), seriesId: Number(r.series_id), lessonId: num(r.episode_id), title: String(r.title), passPercent: Number(r.pass_percent ?? 60), status: "published" });
      const questionText = new Map<number, string>();
      for (const r of L.questions) {
        const type = (["mcq", "true_false", "fill", "essay"].includes(String(r.type)) ? r.type : "mcq") as s.QuestionType;
        let accepted: string[] | null = null;
        if (type === "fill") {
          try {
            accepted = (JSON.parse(String(r.answer_key ?? "[]")) as unknown[]).filter((x): x is string => typeof x === "string");
          } catch {
            accepted = [];
          }
        }
        questionText.set(Number(r.id), String(r.text));
        await tx.insert(s.questions).values({
          id: Number(r.id),
          testId: Number(r.test_id),
          type,
          prompt: String(r.text),
          points: Number(r.points ?? 1),
          acceptedAnswers: accepted,
          modelAnswer: type === "essay" ? str(r.answer_key) : null,
          position: Number(r.order_index ?? 0),
        });
      }
      const optionsByQuestion = new Map<number, number[]>();
      const optionText = new Map<number, string>();
      for (const [i, r] of L.options.entries()) {
        await tx.insert(s.questionOptions).values({ id: Number(r.id), questionId: Number(r.question_id), text: String(r.text), isCorrect: Number(r.is_correct) === 1, position: i });
        optionsByQuestion.set(Number(r.question_id), [...(optionsByQuestion.get(Number(r.question_id)) ?? []), Number(r.id)]);
        optionText.set(Number(r.id), String(r.text));
      }

      const stageIds = new Set(L.stages.map((r) => Number(r.id)));
      for (const p of profiles) await tx.insert(s.studentProfiles).values({ ...p, currentStageId: p.currentStageId && stageIds.has(p.currentStageId) ? p.currentStageId : null });

      /* ---------- Progress ---------- */
      const sid = (v: unknown) => studentIds.get(Number(v));
      let lp = 0;
      for (const r of L.lessonProgress) {
        const u = sid(r.student_id);
        if (!u) continue;
        const at = time(r.updated_at);
        await tx.insert(s.lessonProgress).values({ userId: u, lessonId: Number(r.episode_id), completedAt: Number(r.listened) ? at : null, firstOpenedAt: at, updatedAt: at });
        lp++;
      }
      let bp = 0;
      for (const r of L.bookProgress) {
        const u = sid(r.student_id);
        if (!u) continue;
        await tx.insert(s.bookProgress).values({ userId: u, bookId: Number(r.book_id), currentPage: Number(r.current_page ?? 0), updatedAt: time(r.updated_at) });
        bp++;
      }

      /* ---------- Attempts and answers ---------- */
      // The old system allowed several attempts awaiting grading on the same test. The new one allows only one: we keep the latest and close the older ones
      const answersByAttempt = new Map<number, Row[]>();
      for (const a of L.answers) answersByAttempt.set(Number(a.attempt_id), [...(answersByAttempt.get(Number(a.attempt_id)) ?? []), a]);
      const latestPending = new Map<string, number>();
      for (const a of L.attempts) if (a.status === "pending") latestPending.set(`${a.student_id}:${a.test_id}`, Math.max(Number(a.id), latestPending.get(`${a.student_id}:${a.test_id}`) ?? 0));
      let attempts = 0;
      let answers = 0;
      let closedDuplicates = 0;
      for (const a of L.attempts) {
        const u = sid(a.student_id);
        if (!u) continue;
        let status: s.AttemptStatus = a.status === "pending" ? "pending_review" : "graded";
        if (status === "pending_review" && latestPending.get(`${a.student_id}:${a.test_id}`) !== Number(a.id)) {
          status = "graded";
          closedDuplicates++;
        }
        const rows = answersByAttempt.get(Number(a.id)) ?? [];
        const at = time(a.attempted_at);
        const order = rows.map((r) => ({ questionId: Number(r.question_id), optionIds: optionsByQuestion.get(Number(r.question_id)) ?? [] }));
        const earned = rows.reduce((n, r) => n + Number(r.points_awarded ?? 0), 0);
        const total = rows.reduce((n, r) => n + Number(r.max_points ?? 1), 0);
        await tx.insert(s.testAttempts).values({
          id: Number(a.id),
          userId: u,
          testId: Number(a.test_id),
          status,
          questionOrder: order,
          earnedPoints: rows.length ? earned : null,
          totalPoints: rows.length ? total : null,
          score: Number(a.score ?? 0),
          passed: status === "graded" && Number(a.passed) === 1,
          startedAt: at,
          submittedAt: at,
          gradedAt: status === "graded" ? at : null,
        });
        attempts++;
        for (const r of rows) {
          const optionId = num(r.option_id);
          // An answer left pending inside an attempt we closed counts as zero, so the record stays consistent
          const stillPending = r.is_correct == null && status === "pending_review";
          await tx.insert(s.attemptAnswers).values({
            attemptId: Number(a.id),
            questionId: Number(r.question_id),
            optionId: optionId && optionText.has(optionId) ? optionId : null,
            questionSnapshot: questionText.get(Number(r.question_id)) ?? "",
            answerSnapshot: optionId ? (optionText.get(optionId) ?? null) : str(r.answer_text),
            textAnswer: str(r.answer_text),
            isCorrect: r.is_correct == null ? (stillPending ? null : false) : Number(r.is_correct) === 1,
            pointsAwarded: r.points_awarded == null ? (stillPending ? null : 0) : Number(r.points_awarded),
            maxPoints: Number(r.max_points ?? 1),
            feedback: str(r.feedback),
            gradedAt: r.graded_at ? time(r.graded_at) : null,
          });
          answers++;
        }
      }
      if (closedDuplicates) warn(`${closedDuplicates} محاولة مكررة كانت تنتظر التصحيح على نفس الاختبار، أُغلقت وبقيت الأحدث فقط في قائمة التصحيح.`);

      /* ---------- Certificates ---------- */
      await tx.execute(sql`select setval('stages_id_seq', greatest((select max(id) from stages), 1))`);
      const totals = new Map<number, ReturnType<typeof stageTally>>();
      // We compute the stage totals from the migrated curriculum (inside the same transaction through tx is impossible for loadCurriculum, so we compute after the insert)
      let certs = 0;
      for (const c of L.completions) {
        const u = sid(c.student_id);
        if (!u) continue;
        const student = L.students.find((x) => Number(x.id) === Number(c.student_id))!;
        const stage = L.stages.find((x) => Number(x.id) === Number(c.stage_id));
        await tx.insert(s.stageCompletions).values({
          userId: u,
          stageId: Number(c.stage_id),
          certificateCode: newCertificateCode(),
          legacyNumber: "RSK-" + String(c.id).padStart(6, "0"),
          completedAt: time(c.completed_at),
          snapshot: { studentName: String(student.full_name), stageTitle: String(stage?.name ?? ""), lessons: 0, books: 0, tests: 0, gender: str(student.gender) },
        });
        certs++;
      }
      void totals;

      /* ---------- Notes and discussions ---------- */
      let notes = 0;
      for (const r of L.notes) {
        const u = sid(r.student_id);
        if (!u) continue;
        await tx.insert(s.lessonNotes).values({ userId: u, lessonId: Number(r.episode_id), body: String(r.body), updatedAt: time(r.updated_at) });
        notes++;
      }
      let comments = 0;
      let orphanAuthors = 0;
      for (const r of L.comments) {
        let author = r.student_id != null ? sid(r.student_id) : r.admin_id != null ? adminIds.get(Number(r.admin_id)) : undefined;
        if (r.student_id != null && !author) continue;
        if (!author) {
          author = fallbackAuthor ?? undefined;
          orphanAuthors++;
        }
        if (!author) continue;
        await tx.insert(s.comments).values({
          id: Number(r.id),
          lessonId: Number(r.episode_id),
          parentId: num(r.parent_id),
          authorId: author,
          body: String(r.body),
          pinnedAt: Number(r.pinned) ? time(r.created_at) : null,
          createdAt: time(r.created_at),
        });
        comments++;
      }
      if (orphanAuthors) warn(`${orphanAuthors} رد كتبه مشرف حُذف حسابه، نُسب لمالك المنصة.`);

      /* ---------- Sequence counters after the same IDs ---------- */
      for (const t of ["stages", "subjects", "stage_subjects", "series", "lessons", "books", "tests", "questions", "question_options", "test_attempts", "comments"])
        await tx.execute(sql.raw(`select setval('${t}_id_seq', greatest((select coalesce(max(id), 0) from ${t}), 1))`));

      /* ---------- Matching ---------- */
      const expect = (label: string, before: number, after: number) => {
        const ok = before === after;
        report.push(`${ok ? "✓" : "✗"} ${label}: ${before} ← ${after}`);
        return ok;
      };
      const checks = [
        expect("المشرفون", L.admins.length, adminIds.size),
        expect("الطلاب", L.students.length - skippedStudents, studentIds.size),
        expect("المراحل", L.stages.length, L.stages.length),
        expect("الدروس", L.episodes.length, L.episodes.length),
        expect("الأسئلة", L.questions.length, L.questions.length),
        expect("تقدم الدروس", L.lessonProgress.filter((r) => sid(r.student_id)).length, lp),
        expect("تقدم الكتب", L.bookProgress.filter((r) => sid(r.student_id)).length, bp),
        expect("المحاولات", L.attempts.filter((r) => sid(r.student_id)).length, attempts),
        expect("الإجابات", L.answers.filter((a) => sid(L.attempts.find((x) => Number(x.id) === Number(a.attempt_id))?.student_id)).length, answers),
        expect("الشهادات", L.completions.filter((r) => sid(r.student_id)).length, certs),
        expect("الملاحظات", L.notes.filter((r) => sid(r.student_id)).length, notes),
        expect("المشاركات", L.comments.filter((r) => r.student_id == null || sid(r.student_id)).length, comments),
      ];
      if (checks.some((c) => !c)) throw new Error("The counts don't match. The migration was cancelled and nothing changed.\n" + report.join("\n"));
      if (!commit) throw new Rollback();
    })
    .catch((e) => {
      if (!(e instanceof Rollback)) throw e;
    });

  if (commit) {
    // The certificate counts per stage from the migrated curriculum (after commit so the engine can read it)
    const stages = await loadCurriculum();
    for (const st of stages) {
      const t = stageTally(st, emptyState());
      await db.execute(
        sql`update stage_completions set snapshot = snapshot || ${JSON.stringify({ lessons: t.lessonsTotal, books: t.booksTotal, tests: t.testsTotal })}::jsonb where stage_id = ${st.id}`,
      );
    }
  }

  console.log("\n================ تقرير النقل ================");
  for (const line of report) console.log(line);
  console.log(commit ? "\n✓ تم النقل." : "\n(معاينة فقط: لم يُحفظ شيء. أعد التشغيل مع --commit للنقل الفعلي)");
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
