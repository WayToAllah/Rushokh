import "server-only";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import { isStaff } from "@/server/auth/permissions";
import type { Role } from "@/server/db/schema";
import { sendEmailQuietly } from "@/server/email/send";
import { env } from "@/server/env";
import { UserError } from "@/server/errors";
import { accessibleLesson, getStudentContext } from "./learning";
import { hitLimit } from "./limits";
import { notify, wantsEmail } from "./notifications";
import { getSetting } from "./settings";
import { firstName } from "@/lib/names";

export type CommentView = {
  id: number;
  body: string;
  authorName: string;
  authorIsStaff: boolean;
  mine: boolean;
  pinned: boolean;
  createdAt: Date;
  editedAt: Date | null;
  replies: CommentView[];
};

/** The lesson discussion: pinned first, then oldest to newest, and replies under each comment. Hidden ones don't appear */
export async function lessonComments(lessonId: number, viewerId: string): Promise<CommentView[]> {
  const fullNames = await getSetting("discussionFullNames");
  const rows = await db
    .select({
      id: s.comments.id,
      parentId: s.comments.parentId,
      body: s.comments.body,
      pinnedAt: s.comments.pinnedAt,
      createdAt: s.comments.createdAt,
      editedAt: s.comments.editedAt,
      authorId: s.comments.authorId,
      authorName: s.users.name,
      authorRole: s.users.role,
      authorDeleted: s.users.deletedAt,
    })
    .from(s.comments)
    .innerJoin(s.users, eq(s.users.id, s.comments.authorId))
    .where(and(eq(s.comments.lessonId, lessonId), isNull(s.comments.hiddenAt)))
    .orderBy(asc(s.comments.createdAt), asc(s.comments.id));

  const view = (r: (typeof rows)[number]): CommentView => {
    const staff = isStaff(r.authorRole as Role);
    return {
      id: r.id,
      body: r.body,
      authorName: r.authorDeleted ? "حساب محذوف" : staff ? r.authorName : fullNames ? r.authorName : firstName(r.authorName),
      authorIsStaff: staff,
      mine: r.authorId === viewerId,
      pinned: !!r.pinnedAt,
      createdAt: r.createdAt,
      editedAt: r.editedAt,
      replies: [],
    };
  };
  const top = rows.filter((r) => r.parentId == null).map(view);
  const byId = new Map(top.map((t) => [t.id, t]));
  for (const r of rows) if (r.parentId != null) byId.get(r.parentId)?.replies.push(view(r));
  return top.sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.createdAt.getTime() - b.createdAt.getTime());
}

export async function postComment(author: { id: string; role: Role }, lessonId: number, body: string, parentId: number | null) {
  const text = body.trim();
  if (!text) throw new UserError("اكتب تعليقك أولًا.");
  if (text.length > 3000) throw new UserError("التعليق طويل جدًا (الحد 3000 حرف).");

  const [lesson] = await db.select({ id: s.lessons.id, title: s.lessons.title }).from(s.lessons).where(eq(s.lessons.id, lessonId));
  if (!lesson) throw new UserError("الدرس غير موجود.");
  if (!isStaff(author.role)) {
    await accessibleLesson(await getStudentContext(author.id), lessonId);
    await hitLimit(`comment:${author.id}`, 10, 10 * 60, "كتبت تعليقات كثيرة في وقت قصير.");
  }

  let parent: { id: number; authorId: string; parentId: number | null } | undefined;
  if (parentId != null) {
    [parent] = await db
      .select({ id: s.comments.id, authorId: s.comments.authorId, parentId: s.comments.parentId })
      .from(s.comments)
      .where(and(eq(s.comments.id, parentId), eq(s.comments.lessonId, lessonId), isNull(s.comments.hiddenAt)));
    if (!parent) throw new UserError("التعليق الذي ترد عليه لم يعد موجودًا.");
  }
  // Replies are one level: replying to a reply goes under the main comment
  const rootId = parent ? (parent.parentId ?? parent.id) : null;
  const [created] = await db.insert(s.comments).values({ lessonId, parentId: rootId, authorId: author.id, body: text }).returning({ id: s.comments.id });

  // Notification: the main comment's author (owner of the question) and the author of the comment being replied to, excluding the writer himself.
  // The team doesn't get notifications here: their inbox is the discussions page
  if (parent && rootId != null) {
    const [root] = rootId === parent.id ? [parent] : await db.select({ authorId: s.comments.authorId }).from(s.comments).where(eq(s.comments.id, rootId));
    const recipients = [...new Set([root?.authorId, parent.authorId])].filter((id): id is string => !!id && id !== author.id);
    const href = `/learn/lessons/${lessonId}?tab=discussion#c${rootId}`;
    for (const userId of recipients) {
      const [target] = await db
        .select({ email: s.users.email, name: s.users.name, role: s.users.role, deletedAt: s.users.deletedAt })
        .from(s.users)
        .where(eq(s.users.id, userId));
      if (!target || target.deletedAt || isStaff(target.role as Role)) continue;
      await notify(userId, { type: "comment_reply", title: `رد جديد في نقاش «${lesson.title}»`, href });
      if (await wantsEmail(userId)) void sendEmailQuietly(target.email, "commentReply", { name: target.name, lessonTitle: lesson.title, url: new URL(href, env.APP_URL).toString() });
    }
  }
  return created!.id;
}

/** The author hides their comment, or a moderator hides any comment. The record stays (who hid it and when) */
export async function hideComment(actor: { id: string; canModerate: boolean }, commentId: number) {
  const [c] = await db.select().from(s.comments).where(eq(s.comments.id, commentId));
  if (!c || c.hiddenAt) throw new UserError("التعليق غير موجود.");
  if (c.authorId !== actor.id && !actor.canModerate) throw new UserError("لا يمكنك حذف تعليق غيرك.");
  await db.update(s.comments).set({ hiddenAt: new Date(), hiddenById: actor.id }).where(selfAndReplies(commentId));
  return c;
}

// Hiding a main comment hides its replies with it
const selfAndReplies = (id: number) => sql`${s.comments.id} = ${id} or ${s.comments.parentId} = ${id}`;

export async function setPinned(commentId: number, pinned: boolean) {
  await db
    .update(s.comments)
    .set({ pinnedAt: pinned ? new Date() : null })
    .where(and(eq(s.comments.id, commentId), isNull(s.comments.parentId)));
}

/** For the moderation team: the latest student questions, and which ones haven't had a reply from the team yet */
export async function discussionsInbox({ onlyUnanswered, limit = 50 }: { onlyUnanswered: boolean; limit?: number }) {
  const answered = sql<boolean>`exists (select 1 from comments r join users ru on ru.id = r.author_id where r.parent_id = "comments"."id" and r.hidden_at is null and ru.role <> 'student')`;
  const rows = await db
    .select({
      id: s.comments.id,
      body: s.comments.body,
      createdAt: s.comments.createdAt,
      lessonId: s.lessons.id,
      lessonTitle: s.lessons.title,
      seriesTitle: s.series.title,
      authorName: s.users.name,
      answered,
    })
    .from(s.comments)
    .innerJoin(s.users, eq(s.users.id, s.comments.authorId))
    .innerJoin(s.lessons, eq(s.lessons.id, s.comments.lessonId))
    .innerJoin(s.series, eq(s.series.id, s.lessons.seriesId))
    .where(and(isNull(s.comments.parentId), isNull(s.comments.hiddenAt), eq(s.users.role, "student"), onlyUnanswered ? sql`not ${answered}` : undefined))
    .orderBy(desc(s.comments.createdAt))
    .limit(limit);
  const [counts] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(s.comments)
    .innerJoin(s.users, eq(s.users.id, s.comments.authorId))
    .where(and(isNull(s.comments.parentId), isNull(s.comments.hiddenAt), eq(s.users.role, "student"), sql`not ${answered}`));
  const ids = rows.map((r) => r.id);
  const replies = ids.length
    ? await db
        .select({ parentId: s.comments.parentId, body: s.comments.body, createdAt: s.comments.createdAt, authorName: s.users.name, authorRole: s.users.role })
        .from(s.comments)
        .innerJoin(s.users, eq(s.users.id, s.comments.authorId))
        .where(and(inArray(s.comments.parentId, ids), isNull(s.comments.hiddenAt)))
        .orderBy(asc(s.comments.createdAt))
    : [];
  return {
    unansweredCount: counts?.n ?? 0,
    items: rows.map((r) => ({ ...r, replies: replies.filter((x) => x.parentId === r.id) })),
  };
}
