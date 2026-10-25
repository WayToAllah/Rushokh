import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import { env } from "@/server/env";
import { UserError } from "@/server/errors";
import { audit } from "./audit";
import { loadCurriculum, loadStudentState } from "./curriculum";
import { stageStatuses, stageTally } from "./progress-core";

type Actor = { id: string };

export type StudentFilter = {
  q?: string;
  stageId?: number;
  status?: "active" | "suspended" | "unverified";
  sort?: "newest" | "name" | "activity";
  page?: number;
};

export const PAGE_SIZE = 25;

export async function listStudents(f: StudentFilter) {
  const where: SQL[] = [eq(s.users.role, "student"), isNull(s.users.deletedAt)];
  if (f.q) {
    const q = `%${f.q.trim().replace(/[%_]/g, "")}%`;
    where.push(or(ilike(s.users.name, q), ilike(s.users.email, q), ilike(s.studentProfiles.phone, q))!);
  }
  if (f.stageId) where.push(eq(s.studentProfiles.currentStageId, f.stageId));
  if (f.status === "suspended") where.push(eq(s.users.status, "suspended"));
  if (f.status === "active") where.push(eq(s.users.status, "active"));
  if (f.status === "unverified") where.push(eq(s.users.emailVerified, false));

  const lastActive = sql<Date | null>`(select max(updated_at) from sessions where sessions.user_id = "users"."id")`;
  const order = f.sort === "name" ? [asc(s.users.name)] : f.sort === "activity" ? [sql`${lastActive} desc nulls last`] : [desc(s.users.createdAt)];
  const page = Math.max(1, f.page ?? 1);

  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: s.users.id,
        name: s.users.name,
        email: s.users.email,
        emailVerified: s.users.emailVerified,
        status: s.users.status,
        createdAt: s.users.createdAt,
        phone: s.studentProfiles.phone,
        gender: s.studentProfiles.gender,
        stageId: s.studentProfiles.currentStageId,
        stageTitle: s.stages.title,
        lastActive,
      })
      .from(s.users)
      .leftJoin(s.studentProfiles, eq(s.studentProfiles.userId, s.users.id))
      .leftJoin(s.stages, eq(s.stages.id, s.studentProfiles.currentStageId))
      .where(and(...where))
      .orderBy(...order)
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db
      .select({ n: count() })
      .from(s.users)
      .leftJoin(s.studentProfiles, eq(s.studentProfiles.userId, s.users.id))
      .where(and(...where)),
  ]);
  return { rows, total: total?.n ?? 0, page, pages: Math.max(1, Math.ceil((total?.n ?? 0) / PAGE_SIZE)) };
}

export async function studentDetail(userId: string) {
  const [u] = await db
    .select({ user: s.users, profile: s.studentProfiles })
    .from(s.users)
    .leftJoin(s.studentProfiles, eq(s.studentProfiles.userId, s.users.id))
    .where(and(eq(s.users.id, userId), eq(s.users.role, "student")));
  if (!u) return null;
  const [stages, state, attempts, certs, sessions, [comments]] = await Promise.all([
    loadCurriculum(),
    loadStudentState(userId),
    db
      .select({
        id: s.testAttempts.id,
        testTitle: s.tests.title,
        status: s.testAttempts.status,
        score: s.testAttempts.score,
        passed: s.testAttempts.passed,
        submittedAt: s.testAttempts.submittedAt,
      })
      .from(s.testAttempts)
      .innerJoin(s.tests, eq(s.tests.id, s.testAttempts.testId))
      .where(and(eq(s.testAttempts.userId, userId), sql`${s.testAttempts.status} <> 'in_progress'`))
      .orderBy(desc(s.testAttempts.submittedAt))
      .limit(50),
    db.select().from(s.stageCompletions).where(eq(s.stageCompletions.userId, userId)).orderBy(asc(s.stageCompletions.completedAt)),
    db
      .select({ id: s.sessions.id, updatedAt: s.sessions.updatedAt, userAgent: s.sessions.userAgent })
      .from(s.sessions)
      .where(eq(s.sessions.userId, userId))
      .orderBy(desc(s.sessions.updatedAt)),
    db.select({ n: count() }).from(s.comments).where(eq(s.comments.authorId, userId)),
  ]);
  const statuses = stageStatuses(stages, u.profile?.currentStageId ?? null);
  return {
    user: u.user,
    profile: u.profile,
    stages: stages.map((st) => ({ id: st.id, title: st.title, status: statuses.get(st.id)!, tally: stageTally(st, state) })),
    attempts,
    certificates: certs,
    sessions,
    commentsCount: comments?.n ?? 0,
  };
}

async function studentRow(userId: string) {
  const [u] = await db
    .select()
    .from(s.users)
    .where(and(eq(s.users.id, userId), eq(s.users.role, "student"), isNull(s.users.deletedAt)));
  if (!u) throw new UserError("الطالب غير موجود.");
  return u;
}

export async function suspendStudent(actor: Actor, userId: string, reason: string) {
  const u = await studentRow(userId);
  await db.transaction(async (tx) => {
    await tx
      .update(s.users)
      .set({ status: "suspended", suspendedReason: reason || null, updatedAt: new Date() })
      .where(eq(s.users.id, userId));
    // Suspension takes effect immediately: we end all their sessions
    await tx.delete(s.sessions).where(eq(s.sessions.userId, userId));
  });
  await audit(actor.id, "student.suspend", { type: "user", id: userId }, `أوقف حساب ${u.name}${reason ? `: ${reason}` : ""}`);
}

export async function reactivateStudent(actor: Actor, userId: string) {
  const u = await studentRow(userId);
  await db.update(s.users).set({ status: "active", suspendedReason: null, updatedAt: new Date() }).where(eq(s.users.id, userId));
  await audit(actor.id, "student.reactivate", { type: "user", id: userId }, `أعاد تفعيل حساب ${u.name}`);
}

/** The admin never sets anyone's password: they send a reset link to the student's own email */
export async function sendPasswordReset(actor: Actor, userId: string) {
  const u = await studentRow(userId);
  await auth.api.requestPasswordReset({ body: { email: u.email, redirectTo: "/reset-password" } });
  await audit(actor.id, "student.password_reset_sent", { type: "user", id: userId }, `أرسل رابط إعادة تعيين كلمة المرور إلى ${u.name}`);
}

export async function resendVerification(actor: Actor, userId: string) {
  const u = await studentRow(userId);
  if (u.emailVerified) throw new UserError("بريد الطالب مؤكد بالفعل.");
  await auth.api.sendVerificationEmail({ body: { email: u.email, callbackURL: "/verified" } });
  await audit(actor.id, "student.verification_sent", { type: "user", id: userId }, `أعاد إرسال رابط تأكيد البريد إلى ${u.name}`);
}

/** Confirming email manually: only after the admin verifies, through another channel, that the email belongs to the student. Recorded in the log */
export async function markEmailVerified(actor: Actor, userId: string) {
  const u = await studentRow(userId);
  await db.update(s.users).set({ emailVerified: true, updatedAt: new Date() }).where(eq(s.users.id, userId));
  await audit(actor.id, "student.email_verified_manually", { type: "user", id: userId }, `أكّد بريد ${u.name} يدويًا (${u.email})`);
}

export async function revokeAllSessions(actor: Actor, userId: string) {
  const u = await studentRow(userId);
  await db.delete(s.sessions).where(eq(s.sessions.userId, userId));
  await audit(actor.id, "student.sessions_revoked", { type: "user", id: userId }, `سجّل خروج ${u.name} من كل الأجهزة`);
}

/**
 * Moving the student to a stage manually.
 * - Forward: allowed (for example a student examined outside the platform), and no certificate is issued for skipped stages.
 * - Back to a stage they completed: requires resetting their progress in it and every stage after (otherwise the system moves them forward again immediately because it's complete),
 *   and the certificates of those stages are revoked. This needs explicit confirmation.
 */
export async function moveStudentToStage(actor: Actor, userId: string, stageId: number, opts: { reset: boolean }) {
  const u = await studentRow(userId);
  const stages = await loadCurriculum();
  const target = stages.findIndex((st) => st.id === stageId);
  if (target < 0) throw new UserError("المرحلة غير موجودة أو غير منشورة.");
  const state = await loadStudentState(userId);
  const affected = stages.slice(target);
  const needsReset = stageTally(stages[target]!, state).complete;
  if (needsReset && !opts.reset) {
    throw new UserError(`أتم الطالب مرحلة ${stages[target]!.title}. لإعادته إليها يجب مسح تقدمه فيها وفيما بعدها وإلغاء شهاداتها.`, { needsReset: "1" });
  }

  await db.transaction(async (tx) => {
    if (opts.reset) {
      const lessonIds = affected.flatMap((st) => st.subjects.flatMap((su) => su.series.flatMap((se) => se.lessons.map((l) => l.id))));
      const bookIds = affected.flatMap((st) => st.subjects.flatMap((su) => su.series.flatMap((se) => se.books.map((b) => b.id))));
      const testIds = affected.flatMap((st) =>
        st.subjects.flatMap((su) => su.series.flatMap((se) => [...se.tests, ...se.lessons.flatMap((l) => l.tests)].map((t) => t.id))),
      );
      if (lessonIds.length) await tx.delete(s.lessonProgress).where(and(eq(s.lessonProgress.userId, userId), inArray(s.lessonProgress.lessonId, lessonIds)));
      if (bookIds.length) await tx.delete(s.bookProgress).where(and(eq(s.bookProgress.userId, userId), inArray(s.bookProgress.bookId, bookIds)));
      if (testIds.length) await tx.delete(s.testAttempts).where(and(eq(s.testAttempts.userId, userId), inArray(s.testAttempts.testId, testIds)));
      await tx
        .update(s.stageCompletions)
        .set({ revokedAt: new Date(), revokedReason: "إعادة المرحلة بقرار إداري" })
        .where(
          and(
            eq(s.stageCompletions.userId, userId),
            inArray(
              s.stageCompletions.stageId,
              affected.map((a) => a.id),
            ),
            isNull(s.stageCompletions.revokedAt),
          ),
        );
    }
    await tx
      .insert(s.studentProfiles)
      .values({ userId, currentStageId: stageId })
      .onConflictDoUpdate({ target: s.studentProfiles.userId, set: { currentStageId: stageId, updatedAt: new Date() } });
  });
  await audit(
    actor.id,
    "student.stage_change",
    { type: "user", id: userId },
    `نقل ${u.name} إلى مرحلة ${stages[target]!.title}${opts.reset ? " مع إعادة تقدمه فيها وما بعدها" : ""}`,
  );
}

export const verifyUrl = (code: string) => new URL(`/certificates/${code}`, env.APP_URL).toString();
