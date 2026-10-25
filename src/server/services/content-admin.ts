import "server-only";
import { and, asc, count, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import { UserError } from "@/server/errors";
import { audit } from "./audit";

/**
 * Content management for the admin team. Every change is recorded in the activity log.
 * Nothing that students interact with is deleted: archiving hides it from everyone and keeps progress and certificates.
 */

type Actor = { id: string };

/* ------------------------------------------------------------------ Reading ------------------------------------------------------------------ */

export async function stagesOverview() {
  const stages = await db.select().from(s.stages).where(isNull(s.stages.archivedAt)).orderBy(asc(s.stages.position), asc(s.stages.id));
  const counts = await db.execute<{ stage_id: number; subjects: number; series: number; lessons: number; students: number }>(sql`
    select st.id as stage_id,
      (select count(*)::int from stage_subjects ss where ss.stage_id = st.id and ss.archived_at is null) as subjects,
      (select count(*)::int from series se join stage_subjects ss on ss.id = se.stage_subject_id where ss.stage_id = st.id and ss.archived_at is null and se.archived_at is null) as series,
      (select count(*)::int from lessons l join series se on se.id = l.series_id join stage_subjects ss on ss.id = se.stage_subject_id where ss.stage_id = st.id and ss.archived_at is null and se.archived_at is null and l.archived_at is null) as lessons,
      (select count(*)::int from student_profiles p join users u on u.id = p.user_id where p.current_stage_id = st.id and u.deleted_at is null) as students
    from stages st where st.archived_at is null`);
  const byId = new Map([...counts].map((c) => [c.stage_id, c]));
  return stages.map((st) => ({ ...st, counts: byId.get(st.id) ?? { subjects: 0, series: 0, lessons: 0, students: 0 } }));
}

export async function stageDetail(stageId: number) {
  const [stage] = await db.select().from(s.stages).where(eq(s.stages.id, stageId));
  if (!stage) return null;
  const links = await db
    .select({ linkId: s.stageSubjects.id, position: s.stageSubjects.position, subjectId: s.subjects.id, title: s.subjects.title })
    .from(s.stageSubjects)
    .innerJoin(s.subjects, eq(s.subjects.id, s.stageSubjects.subjectId))
    .where(and(eq(s.stageSubjects.stageId, stageId), isNull(s.stageSubjects.archivedAt)))
    .orderBy(asc(s.stageSubjects.position), asc(s.stageSubjects.id));
  const seriesRows = links.length
    ? await db
        .select({
          id: s.series.id,
          stageSubjectId: s.series.stageSubjectId,
          title: s.series.title,
          status: s.series.status,
          position: s.series.position,
          lessons: sql<number>`(select count(*)::int from lessons l where l.series_id = "series"."id" and l.archived_at is null)`,
          drafts: sql<number>`(select count(*)::int from lessons l where l.series_id = "series"."id" and l.archived_at is null and l.status = 'draft')`,
        })
        .from(s.series)
        .where(
          and(
            inArray(
              s.series.stageSubjectId,
              links.map((l) => l.linkId),
            ),
            isNull(s.series.archivedAt),
          ),
        )
        .orderBy(asc(s.series.position), asc(s.series.id))
    : [];
  const subjects = await db.select().from(s.subjects).where(isNull(s.subjects.archivedAt)).orderBy(asc(s.subjects.title));
  return { stage, links: links.map((l) => ({ ...l, series: seriesRows.filter((x) => x.stageSubjectId === l.linkId) })), allSubjects: subjects };
}

export async function seriesDetail(seriesId: number) {
  const [row] = await db
    .select({ series: s.series, stageId: s.stageSubjects.stageId, stageTitle: s.stages.title, subjectTitle: s.subjects.title })
    .from(s.series)
    .innerJoin(s.stageSubjects, eq(s.stageSubjects.id, s.series.stageSubjectId))
    .innerJoin(s.stages, eq(s.stages.id, s.stageSubjects.stageId))
    .innerJoin(s.subjects, eq(s.subjects.id, s.stageSubjects.subjectId))
    .where(eq(s.series.id, seriesId));
  if (!row) return null;
  const [lessons, books, tests] = await Promise.all([
    db
      .select({
        id: s.lessons.id,
        title: s.lessons.title,
        status: s.lessons.status,
        position: s.lessons.position,
        videoUrl: s.lessons.videoUrl,
        durationSeconds: s.lessons.durationSeconds,
        tests: sql<number>`(select count(*)::int from tests t where t.lesson_id = "lessons"."id" and t.archived_at is null)`,
      })
      .from(s.lessons)
      .where(and(eq(s.lessons.seriesId, seriesId), isNull(s.lessons.archivedAt)))
      .orderBy(asc(s.lessons.position), asc(s.lessons.id)),
    db
      .select()
      .from(s.books)
      .where(and(eq(s.books.seriesId, seriesId), isNull(s.books.archivedAt)))
      .orderBy(asc(s.books.position), asc(s.books.id)),
    db
      .select({
        id: s.tests.id,
        title: s.tests.title,
        status: s.tests.status,
        passPercent: s.tests.passPercent,
        lessonId: s.tests.lessonId,
        questions: sql<number>`(select count(*)::int from questions q where q.test_id = "tests"."id" and q.archived_at is null)`,
      })
      .from(s.tests)
      .where(and(eq(s.tests.seriesId, seriesId), isNull(s.tests.lessonId), isNull(s.tests.archivedAt)))
      .orderBy(asc(s.tests.id)),
  ]);
  return { ...row, lessons, books, tests };
}

export async function lessonDetail(lessonId: number) {
  const [row] = await db
    .select({ lesson: s.lessons, seriesTitle: s.series.title })
    .from(s.lessons)
    .innerJoin(s.series, eq(s.series.id, s.lessons.seriesId))
    .where(eq(s.lessons.id, lessonId));
  if (!row) return null;
  const tests = await db
    .select({
      id: s.tests.id,
      title: s.tests.title,
      status: s.tests.status,
      passPercent: s.tests.passPercent,
      questions: sql<number>`(select count(*)::int from questions q where q.test_id = "tests"."id" and q.archived_at is null)`,
    })
    .from(s.tests)
    .where(and(eq(s.tests.lessonId, lessonId), isNull(s.tests.archivedAt)))
    .orderBy(asc(s.tests.id));
  const [stats] = await db
    .select({ listened: sql<number>`count(*) filter (where ${s.lessonProgress.completedAt} is not null)::int`, opened: count() })
    .from(s.lessonProgress)
    .where(eq(s.lessonProgress.lessonId, lessonId));
  return { ...row, tests, stats: stats ?? { listened: 0, opened: 0 } };
}

export async function subjectsCatalog() {
  return db
    .select({
      id: s.subjects.id,
      title: s.subjects.title,
      description: s.subjects.description,
      stages: sql<number>`(select count(*)::int from stage_subjects ss where ss.subject_id = "subjects"."id" and ss.archived_at is null)`,
    })
    .from(s.subjects)
    .where(isNull(s.subjects.archivedAt))
    .orderBy(asc(s.subjects.title));
}

export async function archivedItems() {
  const [stages, series, lessons, books, tests] = await Promise.all([
    db.select({ id: s.stages.id, title: s.stages.title, archivedAt: s.stages.archivedAt }).from(s.stages).where(isNotNull(s.stages.archivedAt)),
    db.select({ id: s.series.id, title: s.series.title, archivedAt: s.series.archivedAt }).from(s.series).where(isNotNull(s.series.archivedAt)),
    db.select({ id: s.lessons.id, title: s.lessons.title, archivedAt: s.lessons.archivedAt }).from(s.lessons).where(isNotNull(s.lessons.archivedAt)),
    db.select({ id: s.books.id, title: s.books.title, archivedAt: s.books.archivedAt }).from(s.books).where(isNotNull(s.books.archivedAt)),
    db.select({ id: s.tests.id, title: s.tests.title, archivedAt: s.tests.archivedAt }).from(s.tests).where(isNotNull(s.tests.archivedAt)),
  ]);
  return { stages, series, lessons, books, tests };
}

/* ------------------------------------------------------------------ Writing ------------------------------------------------------------------ */

export type Kind = "stage" | "series" | "lesson" | "book" | "test";
const TABLES = { stage: s.stages, series: s.series, lesson: s.lessons, book: s.books, test: s.tests } as const;
const LABELS: Record<Kind, string> = { stage: "مرحلة", series: "سلسلة", lesson: "درس", book: "كتاب", test: "اختبار" };

type Positioned = PgTable & { id: AnyPgColumn; position: AnyPgColumn; archivedAt: AnyPgColumn };

async function nextPosition(table: Positioned, parentCol?: AnyPgColumn, parentId?: number) {
  const [r] = await db
    .select({ n: sql<number>`coalesce(max(${table.position}), 0)::int + 1` })
    .from(table)
    .where(parentCol ? and(eq(parentCol, parentId!), isNull(table.archivedAt)) : isNull(table.archivedAt));
  return r?.n ?? 1;
}

async function titleOf(kind: Kind, id: number) {
  const t = TABLES[kind];
  const [r] = await db.select({ title: t.title }).from(t).where(eq(t.id, id));
  if (!r) throw new UserError(`${LABELS[kind]} غير موجود.`);
  return r.title;
}

export async function setStatus(actor: Actor, kind: Kind, id: number, status: s.ContentStatus) {
  const t = TABLES[kind];
  const title = await titleOf(kind, id);
  if (status === "published" && kind === "test") {
    const [q] = await db
      .select({ n: count() })
      .from(s.questions)
      .where(and(eq(s.questions.testId, id), isNull(s.questions.archivedAt)));
    if (!q?.n) throw new UserError("أضف سؤالًا واحدًا على الأقل قبل نشر الاختبار.");
  }
  await db.update(t).set({ status, updatedAt: new Date() }).where(eq(t.id, id));
  await audit(
    actor.id,
    `content.${status === "published" ? "publish" : "unpublish"}`,
    { type: kind, id },
    `${status === "published" ? "نشر" : "أعاد إلى المسودة"} ${LABELS[kind]} «${title}»`,
  );
}

export async function archive(actor: Actor, kind: Kind, id: number) {
  const t = TABLES[kind];
  const title = await titleOf(kind, id);
  await db.update(t).set({ archivedAt: new Date(), updatedAt: new Date() }).where(eq(t.id, id));
  await audit(actor.id, "content.archive", { type: kind, id }, `أرشف ${LABELS[kind]} «${title}»`);
}

export async function restore(actor: Actor, kind: Kind, id: number) {
  const t = TABLES[kind];
  const title = await titleOf(kind, id);
  await db.update(t).set({ archivedAt: null, status: "draft", updatedAt: new Date() }).where(eq(t.id, id));
  await audit(actor.id, "content.restore", { type: kind, id }, `استعاد ${LABELS[kind]} «${title}» من الأرشيف (كمسودة)`);
}

/** Moves an item up or down among its siblings */
export async function move(actor: Actor, kind: "stage" | "series" | "lesson" | "book" | "link", id: number, dir: "up" | "down") {
  const table = (kind === "link" ? s.stageSubjects : TABLES[kind]) as unknown as Positioned;
  const parentCol: AnyPgColumn | null =
    kind === "series"
      ? s.series.stageSubjectId
      : kind === "lesson"
        ? s.lessons.seriesId
        : kind === "book"
          ? s.books.seriesId
          : kind === "link"
            ? s.stageSubjects.stageId
            : null;
  await db.transaction(async (tx) => {
    let parentId: number | null = null;
    if (parentCol) {
      const [row] = await tx.select({ p: parentCol }).from(table).where(eq(table.id, id));
      if (!row) throw new UserError("العنصر غير موجود.");
      parentId = row.p as number;
    }
    const siblings = await tx
      .select({ id: table.id })
      .from(table)
      .where(parentCol ? and(eq(parentCol, parentId!), isNull(table.archivedAt)) : isNull(table.archivedAt))
      .orderBy(asc(table.position), asc(table.id));
    const ids = siblings.map((r) => r.id as number);
    const i = ids.indexOf(id);
    const j = dir === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    // We renumber all siblings 1..n so the order is unambiguous
    for (const [k, rid] of ids.entries())
      await tx
        .update(table)
        .set({ position: k + 1 } as never)
        .where(eq(table.id, rid));
  });
  await audit(actor.id, "content.reorder", { type: kind, id }, `غيّر ترتيب ${kind === "link" ? "قسم" : LABELS[kind as Kind]}`);
}

/* ---------- Stages ---------- */

export async function createStage(actor: Actor, data: { title: string; description: string | null }) {
  const [row] = await db
    .insert(s.stages)
    .values({ ...data, position: await nextPosition(s.stages) })
    .returning({ id: s.stages.id });
  await audit(actor.id, "content.create", { type: "stage", id: row!.id }, `أنشأ مرحلة «${data.title}»`);
  return row!.id;
}

export async function updateStage(actor: Actor, id: number, data: { title: string; description: string | null }) {
  await db
    .update(s.stages)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(s.stages.id, id));
  await audit(actor.id, "content.update", { type: "stage", id }, `عدّل مرحلة «${data.title}»`);
}

/* ---------- Subjects ---------- */

export async function createSubject(actor: Actor, data: { title: string; description: string | null }) {
  const [dup] = await db
    .select({ id: s.subjects.id })
    .from(s.subjects)
    .where(and(sql`lower(${s.subjects.title}) = lower(${data.title})`, isNull(s.subjects.archivedAt)));
  if (dup) throw new UserError("يوجد قسم بهذا الاسم بالفعل.");
  const [row] = await db.insert(s.subjects).values(data).returning({ id: s.subjects.id });
  await audit(actor.id, "content.create", { type: "subject", id: row!.id }, `أنشأ قسم «${data.title}»`);
  return row!.id;
}

export async function updateSubject(actor: Actor, id: number, data: { title: string; description: string | null }) {
  await db
    .update(s.subjects)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(s.subjects.id, id));
  await audit(actor.id, "content.update", { type: "subject", id }, `عدّل قسم «${data.title}»`);
}

export async function linkSubject(actor: Actor, stageId: number, subjectId: number) {
  const [exists] = await db
    .select({ id: s.stageSubjects.id })
    .from(s.stageSubjects)
    .where(and(eq(s.stageSubjects.stageId, stageId), eq(s.stageSubjects.subjectId, subjectId), isNull(s.stageSubjects.archivedAt)));
  if (exists) throw new UserError("هذا القسم مضاف للمرحلة بالفعل.");
  const position = await nextPosition(s.stageSubjects as unknown as Positioned, s.stageSubjects.stageId, stageId);
  await db.insert(s.stageSubjects).values({ stageId, subjectId, position });
  await audit(actor.id, "content.link", { type: "stage", id: stageId }, `أضاف قسمًا إلى مرحلة`);
}

export async function unlinkSubject(actor: Actor, linkId: number) {
  const [active] = await db
    .select({ n: count() })
    .from(s.series)
    .where(and(eq(s.series.stageSubjectId, linkId), isNull(s.series.archivedAt)));
  if (active?.n) throw new UserError("أرشف سلاسل هذا القسم أولًا، أو انقلها لقسم آخر.");
  await db.update(s.stageSubjects).set({ archivedAt: new Date() }).where(eq(s.stageSubjects.id, linkId));
  await audit(actor.id, "content.unlink", { type: "stage_subject", id: linkId }, "أزال قسمًا من مرحلة");
}

/* ---------- Series ---------- */

export async function createSeries(actor: Actor, data: { stageSubjectId: number; title: string; description: string | null; playlistUrl: string | null }) {
  const position = await nextPosition(s.series, s.series.stageSubjectId, data.stageSubjectId);
  const [row] = await db
    .insert(s.series)
    .values({ ...data, position })
    .returning({ id: s.series.id });
  await audit(actor.id, "content.create", { type: "series", id: row!.id }, `أنشأ سلسلة «${data.title}»`);
  return row!.id;
}

export async function updateSeries(actor: Actor, id: number, data: { title: string; description: string | null; playlistUrl: string | null }) {
  await db
    .update(s.series)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(s.series.id, id));
  await audit(actor.id, "content.update", { type: "series", id }, `عدّل سلسلة «${data.title}»`);
}

/* ---------- Lessons ---------- */

type LessonInput = { title: string; videoUrl: string | null; durationSeconds: number | null; summary: string | null; summaryFileUrl: string | null };

export async function createLesson(actor: Actor, seriesId: number, data: LessonInput) {
  const position = await nextPosition(s.lessons, s.lessons.seriesId, seriesId);
  const [row] = await db
    .insert(s.lessons)
    .values({ ...data, seriesId, position })
    .returning({ id: s.lessons.id });
  await audit(actor.id, "content.create", { type: "lesson", id: row!.id }, `أضاف درس «${data.title}»`);
  return row!.id;
}

export async function updateLesson(actor: Actor, id: number, data: LessonInput) {
  await db
    .update(s.lessons)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(s.lessons.id, id));
  await audit(actor.id, "content.update", { type: "lesson", id }, `عدّل درس «${data.title}»`);
}

/* ---------- Books ---------- */

type BookInput = { title: string; author: string | null; fileUrl: string | null; totalPages: number };

export async function createBook(actor: Actor, seriesId: number, data: BookInput) {
  const position = await nextPosition(s.books, s.books.seriesId, seriesId);
  const [row] = await db
    .insert(s.books)
    .values({ ...data, seriesId, position })
    .returning({ id: s.books.id });
  await audit(actor.id, "content.create", { type: "book", id: row!.id }, `أضاف كتاب «${data.title}»`);
  return row!.id;
}

export async function updateBook(actor: Actor, id: number, data: BookInput) {
  await db
    .update(s.books)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(s.books.id, id));
  await audit(actor.id, "content.update", { type: "book", id }, `عدّل كتاب «${data.title}»`);
}

/* ---------- Tests (settings only, questions are in tests-admin) ---------- */

export async function createTest(actor: Actor, data: { seriesId: number; lessonId: number | null; title: string }) {
  if (data.lessonId) {
    const [l] = await db.select({ seriesId: s.lessons.seriesId }).from(s.lessons).where(eq(s.lessons.id, data.lessonId));
    if (!l || l.seriesId !== data.seriesId) throw new UserError("الدرس ليس من هذه السلسلة.");
  }
  const [row] = await db.insert(s.tests).values(data).returning({ id: s.tests.id });
  await audit(actor.id, "content.create", { type: "test", id: row!.id }, `أنشأ اختبار «${data.title}»`);
  return row!.id;
}

/** How many students have activity on this item (shown before archiving so the admin knows the impact) */
export async function activityCount(kind: Kind, id: number): Promise<number> {
  if (kind === "lesson") {
    const [r] = await db.select({ n: count() }).from(s.lessonProgress).where(eq(s.lessonProgress.lessonId, id));
    return r?.n ?? 0;
  }
  if (kind === "test") {
    const [r] = await db
      .select({ n: sql<number>`count(distinct ${s.testAttempts.userId})::int` })
      .from(s.testAttempts)
      .where(eq(s.testAttempts.testId, id));
    return r?.n ?? 0;
  }
  if (kind === "book") {
    const [r] = await db
      .select({ n: count() })
      .from(s.bookProgress)
      .where(and(eq(s.bookProgress.bookId, id), ne(s.bookProgress.currentPage, 0)));
    return r?.n ?? 0;
  }
  if (kind === "stage") {
    const [r] = await db.select({ n: count() }).from(s.studentProfiles).where(eq(s.studentProfiles.currentStageId, id));
    return r?.n ?? 0;
  }
  return 0;
}
