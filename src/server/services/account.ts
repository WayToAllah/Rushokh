import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import { sendEmailQuietly } from "@/server/email/send";

export async function getProfile(userId: string) {
  const [row] = await db
    .select({
      name: s.users.name,
      email: s.users.email,
      createdAt: s.users.createdAt,
      gender: s.studentProfiles.gender,
      phone: s.studentProfiles.phone,
      birthYear: s.studentProfiles.birthYear,
      city: s.studentProfiles.city,
      emailNotifications: s.studentProfiles.emailNotifications,
    })
    .from(s.users)
    .leftJoin(s.studentProfiles, eq(s.studentProfiles.userId, s.users.id))
    .where(eq(s.users.id, userId));
  return row ?? null;
}

export async function updateProfile(
  userId: string,
  data: { name: string; gender: s.Gender; phone: string | null; birthYear: number | null; city: string | null; emailNotifications: boolean },
) {
  await db.transaction(async (tx) => {
    await tx.update(s.users).set({ name: data.name, updatedAt: new Date() }).where(eq(s.users.id, userId));
    await tx
      .insert(s.studentProfiles)
      .values({ userId, gender: data.gender, phone: data.phone, birthYear: data.birthYear, city: data.city, emailNotifications: data.emailNotifications })
      .onConflictDoUpdate({
        target: s.studentProfiles.userId,
        set: {
          gender: data.gender,
          phone: data.phone,
          birthYear: data.birthYear,
          city: data.city,
          emailNotifications: data.emailNotifications,
          updatedAt: new Date(),
        },
      });
  });
}

/**
 * Deleting a student account at their request: personal data (name, email, phone, city, notes) is erased immediately,
 * sessions and the password are removed, and the row stays anonymous so academy statistics aren't affected.
 * Issued certificates are revoked because they carry the name.
 */
export async function deleteStudentAccount(userId: string) {
  const [u] = await db.select({ email: s.users.email, name: s.users.name }).from(s.users).where(eq(s.users.id, userId));
  if (!u) return;
  await db.transaction(async (tx) => {
    const now = new Date();
    await tx
      .update(s.users)
      .set({
        name: "حساب محذوف",
        email: `deleted-${userId}@deleted.invalid`,
        emailVerified: false,
        image: null,
        deletedAt: now,
        status: "suspended",
        updatedAt: now,
      })
      .where(eq(s.users.id, userId));
    await tx.update(s.studentProfiles).set({ phone: null, city: null, birthYear: null, emailNotifications: false }).where(eq(s.studentProfiles.userId, userId));
    await tx.delete(s.sessions).where(eq(s.sessions.userId, userId));
    await tx.delete(s.accounts).where(eq(s.accounts.userId, userId));
    await tx.delete(s.twoFactors).where(eq(s.twoFactors.userId, userId));
    await tx.delete(s.lessonNotes).where(eq(s.lessonNotes.userId, userId));
    await tx.delete(s.notifications).where(eq(s.notifications.userId, userId));
    await tx
      .update(s.stageCompletions)
      .set({ revokedAt: now, revokedReason: "حذف الحساب بطلب صاحبه" })
      .where(and(eq(s.stageCompletions.userId, userId)));
  });
  await sendEmailQuietly(u.email, "accountDeleted", { name: u.name });
}
