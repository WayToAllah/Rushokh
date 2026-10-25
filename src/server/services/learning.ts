import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import { sendEmailQuietly } from "@/server/email/send";
import { env } from "@/server/env";
import { UserError } from "@/server/errors";
import { certificatesOf, newCertificateCode } from "./certificates";
import { loadCurriculum, loadStudentState } from "./curriculum";
import { notify, wantsEmail } from "./notifications";
import { canAccessStage, locateBook, locateLesson, planAdvance, resolveCurrentStage, stageTally, type CStage, type StudentState } from "./progress-core";
import { getSetting } from "./settings";
import { embedFor } from "@/lib/media";

export type StudentContext = {
  stages: CStage[];
  state: StudentState;
  currentStageId: number | null;
  certificates: Awaited<ReturnType<typeof certificatesOf>>;
  profile: typeof s.studentProfiles.$inferSelect;
};

async function ensureProfile(userId: string) {
  const [p] = await db.select().from(s.studentProfiles).where(eq(s.studentProfiles.userId, userId));
  if (p) return p;
  const [created] = await db.insert(s.studentProfiles).values({ userId }).onConflictDoNothing().returning();
  return created ?? (await db.select().from(s.studentProfiles).where(eq(s.studentProfiles.userId, userId)))[0]!;
}

/**
 * Everything the student's page needs. On every load we make sure their stage is correct:
 * if the stage was hidden we move them to the right stage, and if it was completed (for example a remaining lesson was hidden) they move on.
 */
export async function getStudentContext(userId: string): Promise<StudentContext> {
  const [stages, state, profile, certificates] = await Promise.all([loadCurriculum(), loadStudentState(userId), ensureProfile(userId), certificatesOf(userId)]);
  const completedIds = new Set(certificates.map((c) => c.stageId));
  let currentStageId = resolveCurrentStage(stages, profile.currentStageId, completedIds);

  if (currentStageId != null) {
    const result = await applyAdvance(userId, stages, state, currentStageId, completedIds);
    currentStageId = result.currentStageId;
    if (result.issued.length) certificates.splice(0, certificates.length, ...(await certificatesOf(userId)));
  }
  if (currentStageId !== profile.currentStageId) {
    await db.update(s.studentProfiles).set({ currentStageId, updatedAt: new Date() }).where(eq(s.studentProfiles.userId, userId));
    profile.currentStageId = currentStageId;
  }
  return { stages, state, currentStageId, certificates, profile };
}

/** Issues certificates for completed stages and moves the student. Safe on repetition and concurrent requests (unique index). */
async function applyAdvance(userId: string, stages: CStage[], state: StudentState, currentStageId: number, alreadyCompleted: ReadonlySet<number>) {
  const plan = planAdvance(stages, currentStageId, state);
  const issued: CStage[] = [];
  if (!plan.completedNow.length) return { currentStageId, issued };

  const [user] = await db
    .select({ name: s.users.name, email: s.users.email, gender: s.studentProfiles.gender })
    .from(s.users)
    .leftJoin(s.studentProfiles, eq(s.studentProfiles.userId, s.users.id))
    .where(eq(s.users.id, userId));

  for (const stage of plan.completedNow) {
    if (alreadyCompleted.has(stage.id)) continue;
    const tally = stageTally(stage, state);
    const [row] = await db
      .insert(s.stageCompletions)
      .values({
        userId,
        stageId: stage.id,
        certificateCode: newCertificateCode(),
        snapshot: {
          studentName: user?.name ?? "",
          stageTitle: stage.title,
          lessons: tally.lessonsTotal,
          books: tally.booksTotal,
          tests: tally.testsTotal,
          gender: user?.gender ?? null,
        },
      })
      .onConflictDoNothing()
      .returning({ code: s.stageCompletions.certificateCode });
    if (!row) continue;
    issued.push(stage);
    await notify(userId, {
      type: "stage_completed",
      title: `مبارك! أتممت مرحلة ${stage.title}`,
      body: "شهادتك جاهزة الآن.",
      href: `/learn/certificates`,
    });
    if (user && (await wantsEmail(userId))) {
      void sendEmailQuietly(user.email, "stageCompleted", {
        name: user.name,
        stageTitle: stage.title,
        url: new URL("/learn/certificates", env.APP_URL).toString(),
      });
    }
  }
  await db.update(s.studentProfiles).set({ currentStageId: plan.newCurrentId, updatedAt: new Date() }).where(eq(s.studentProfiles.userId, userId));
  return { currentStageId: plan.newCurrentId, issued };
}

/** After any progress: did the student complete a stage? Returns the names of the completed stages (to congratulate them) */
export async function advance(userId: string): Promise<string[]> {
  const before = await db
    .select({ stageId: s.stageCompletions.stageId })
    .from(s.stageCompletions)
    .where(and(eq(s.stageCompletions.userId, userId), isNull(s.stageCompletions.revokedAt)));
  const ctx = await getStudentContext(userId);
  const prior = new Set(before.map((b) => b.stageId));
  return ctx.certificates.filter((c) => !prior.has(c.stageId)).map((c) => c.snapshot.stageTitle);
}

/** Is the student allowed to access this lesson? Returns its location in the tree, or a clear error */
export async function accessibleLesson(ctx: StudentContext, lessonId: number) {
  const loc = locateLesson(ctx.stages, lessonId);
  if (!loc) throw new UserError("الدرس غير موجود أو لم يعد متاحًا.");
  if (!canAccessStage(ctx.stages, ctx.currentStageId, loc.stage.id)) throw new UserError("هذا الدرس في مرحلة لم تُفتح لك بعد.");
  return loc;
}

/**
 * Marking a lesson as listened. If the "watch inside the site" condition is enabled and the lesson's duration is known,
 * the student must have actually watched the required share of it (measured from the player, not from the button).
 */
export async function setLessonCompleted(userId: string, lessonId: number, completed: boolean) {
  const ctx = await getStudentContext(userId);
  const loc = await accessibleLesson(ctx, lessonId);

  if (completed) {
    const threshold = await getSetting("lessonWatchThreshold");
    const [p] = await db
      .select()
      .from(s.lessonProgress)
      .where(and(eq(s.lessonProgress.userId, userId), eq(s.lessonProgress.lessonId, lessonId)));
    const duration = loc.lesson.durationSeconds;
    // The condition only applies to media whose watching we can measure (YouTube and direct video/audio files)
    const kind = embedFor(loc.lesson.videoUrl)?.kind;
    const trackable = kind === "youtube" || kind === "video" || kind === "audio";
    if (trackable && threshold > 0 && duration && duration > 60 && (p?.watchedSeconds ?? 0) < duration * threshold) {
      const pct = Math.round(threshold * 100);
      throw new UserError(`شاهد ${pct}% من الدرس على الأقل داخل الموقع قبل أن تعلّمه مسموعًا.`);
    }
  }

  await db
    .insert(s.lessonProgress)
    .values({ userId, lessonId, completedAt: completed ? new Date() : null })
    .onConflictDoUpdate({
      target: [s.lessonProgress.userId, s.lessonProgress.lessonId],
      set: { completedAt: completed ? sql`coalesce(${s.lessonProgress.completedAt}, now())` : null, updatedAt: new Date() },
    });
  return advance(userId);
}

/** Opening a lesson: we remember it for "continue where you left off" */
export async function recordLessonOpen(userId: string, lessonId: number) {
  await Promise.all([
    db.update(s.studentProfiles).set({ lastLessonId: lessonId, updatedAt: new Date() }).where(eq(s.studentProfiles.userId, userId)),
    db.insert(s.lessonProgress).values({ userId, lessonId }).onConflictDoNothing(),
  ]);
}

const HEARTBEAT_MAX_SECONDS = 20;

/**
 * The player sends a "heartbeat" every ~15 seconds while the video plays.
 * Watch time only increases by the real time since the last heartbeat (at most 20 seconds), so it can't be inflated by spamming requests.
 */
export async function recordWatch(userId: string, lessonId: number, positionSeconds: number, durationSeconds: number | null) {
  const ctx = await getStudentContext(userId);
  const loc = await accessibleLesson(ctx, lessonId);
  const pos = Math.max(0, Math.floor(positionSeconds));
  await db
    .insert(s.lessonProgress)
    .values({ userId, lessonId, lastPositionSeconds: pos })
    .onConflictDoUpdate({
      target: [s.lessonProgress.userId, s.lessonProgress.lessonId],
      set: {
        watchedSeconds: sql`${s.lessonProgress.watchedSeconds} + least(${HEARTBEAT_MAX_SECONDS}, greatest(0, extract(epoch from (now() - ${s.lessonProgress.updatedAt}))::int))`,
        lastPositionSeconds: pos,
        updatedAt: new Date(),
      },
    });
  // The lesson's duration as reported by the player, if the admin didn't enter it
  if (!loc.lesson.durationSeconds && durationSeconds && durationSeconds > 0 && durationSeconds < 6 * 3600) {
    await db
      .update(s.lessons)
      .set({ durationSeconds: Math.round(durationSeconds) })
      .where(and(eq(s.lessons.id, lessonId), isNull(s.lessons.durationSeconds)));
  }
}

export async function setBookPage(userId: string, bookId: number, page: number) {
  const ctx = await getStudentContext(userId);
  const loc = locateBook(ctx.stages, bookId);
  if (!loc) throw new UserError("الكتاب غير موجود أو لم يعد متاحًا.");
  if (!canAccessStage(ctx.stages, ctx.currentStageId, loc.stage.id)) throw new UserError("هذا الكتاب في مرحلة لم تُفتح لك بعد.");
  const clamped = Math.max(0, Math.min(loc.book.totalPages, Math.floor(page)));
  await db
    .insert(s.bookProgress)
    .values({ userId, bookId, currentPage: clamped })
    .onConflictDoUpdate({ target: [s.bookProgress.userId, s.bookProgress.bookId], set: { currentPage: clamped, updatedAt: new Date() } });
  return { page: clamped, completedStages: await advance(userId) };
}

export async function getNote(userId: string, lessonId: number) {
  const [n] = await db
    .select()
    .from(s.lessonNotes)
    .where(and(eq(s.lessonNotes.userId, userId), eq(s.lessonNotes.lessonId, lessonId)));
  return n ?? null;
}

export async function saveNote(userId: string, lessonId: number, body: string) {
  const ctx = await getStudentContext(userId);
  await accessibleLesson(ctx, lessonId);
  const text = body.slice(0, 20000);
  if (!text.trim()) {
    await db.delete(s.lessonNotes).where(and(eq(s.lessonNotes.userId, userId), eq(s.lessonNotes.lessonId, lessonId)));
    return null;
  }
  const [row] = await db
    .insert(s.lessonNotes)
    .values({ userId, lessonId, body: text })
    .onConflictDoUpdate({ target: [s.lessonNotes.userId, s.lessonNotes.lessonId], set: { body: text, updatedAt: new Date() } })
    .returning({ updatedAt: s.lessonNotes.updatedAt });
  return row?.updatedAt ?? null;
}
