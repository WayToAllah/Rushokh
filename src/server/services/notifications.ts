import "server-only";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import type { NotificationType } from "@/server/db/schema";

export async function notify(userId: string, n: { type: NotificationType; title: string; body?: string; href?: string; meta?: Record<string, unknown> }) {
  await db.insert(s.notifications).values({ userId, ...n });
}

export async function listNotifications(userId: string, limit = 30) {
  return db.select().from(s.notifications).where(eq(s.notifications.userId, userId)).orderBy(desc(s.notifications.createdAt)).limit(limit);
}

export async function unreadCount(userId: string) {
  const [r] = await db
    .select({ n: count() })
    .from(s.notifications)
    .where(and(eq(s.notifications.userId, userId), isNull(s.notifications.readAt)));
  return r?.n ?? 0;
}

export async function markAllRead(userId: string) {
  await db
    .update(s.notifications)
    .set({ readAt: new Date() })
    .where(and(eq(s.notifications.userId, userId), isNull(s.notifications.readAt)));
}

/** Does the student want notification emails? (stored in their profile, on by default) */
export async function wantsEmail(userId: string) {
  const [p] = await db.select({ on: s.studentProfiles.emailNotifications }).from(s.studentProfiles).where(eq(s.studentProfiles.userId, userId));
  return p?.on ?? true;
}
