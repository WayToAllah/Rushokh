import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gt, isNull, ne, sql } from "drizzle-orm";
import { auth } from "@/server/auth";
import { assignableRoles, isStaff, ROLE_LABELS } from "@/server/auth/permissions";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import type { Role } from "@/server/db/schema";
import { sendEmail } from "@/server/email/send";
import { env } from "@/server/env";
import { UserError } from "@/server/errors";
import { audit } from "./audit";

/**
 * The admin team. Joining is only by invitation to the email: the invitee opens the link and chooses their own password,
 * and nobody else ever sees or sets it. An administrator grants roles below theirs only, and the owner grants everything.
 */

type Actor = { id: string; role: Role };
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const INVITE_DAYS = 7;

export async function staffList() {
  const [members, invites] = await Promise.all([
    db
      .select({
        id: s.users.id,
        name: s.users.name,
        email: s.users.email,
        role: s.users.role,
        status: s.users.status,
        twoFactorEnabled: s.users.twoFactorEnabled,
        lastActive: sql<Date | null>`(select max(updated_at) from sessions where sessions.user_id = "users"."id")`,
      })
      .from(s.users)
      .where(and(ne(s.users.role, "student"), isNull(s.users.deletedAt)))
      .orderBy(s.users.createdAt),
    db
      .select()
      .from(s.staffInvitations)
      .where(and(isNull(s.staffInvitations.acceptedAt), isNull(s.staffInvitations.revokedAt), gt(s.staffInvitations.expiresAt, new Date())))
      .orderBy(desc(s.staffInvitations.createdAt)),
  ]);
  return { members, invites };
}

export async function inviteStaff(actor: Actor, email: string, role: Role) {
  if (!assignableRoles(actor.role).includes(role)) throw new UserError("لا يمكنك منح هذا الدور.");
  const normalized = email.trim().toLowerCase();
  const [existing] = await db
    .select({ role: s.users.role })
    .from(s.users)
    .where(sql`lower(${s.users.email}) = ${normalized}`);
  if (existing && isStaff(existing.role)) throw new UserError("صاحب هذا البريد عضو في الفريق بالفعل.");
  const token = randomBytes(32).toString("base64url");
  await db.transaction(async (tx) => {
    // A new invitation cancels any previous invitation to the same email
    await tx
      .update(s.staffInvitations)
      .set({ revokedAt: new Date() })
      .where(and(sql`lower(${s.staffInvitations.email}) = ${normalized}`, isNull(s.staffInvitations.acceptedAt), isNull(s.staffInvitations.revokedAt)));
    await tx.insert(s.staffInvitations).values({
      id: randomBytes(12).toString("hex"),
      email: normalized,
      role,
      tokenHash: hash(token),
      invitedById: actor.id,
      expiresAt: new Date(Date.now() + INVITE_DAYS * 86400_000),
    });
  });
  await sendEmail(normalized, "staffInvite", { roleLabel: ROLE_LABELS[role], url: new URL(`/invite/${token}`, env.APP_URL).toString() });
  await audit(actor.id, "staff.invite", { type: "invitation", id: normalized }, `دعا ${normalized} للانضمام بصفة ${ROLE_LABELS[role]}`);
}

export async function revokeInvite(actor: Actor, inviteId: string) {
  const [inv] = await db.select().from(s.staffInvitations).where(eq(s.staffInvitations.id, inviteId));
  if (!inv) throw new UserError("الدعوة غير موجودة.");
  await db.update(s.staffInvitations).set({ revokedAt: new Date() }).where(eq(s.staffInvitations.id, inviteId));
  await audit(actor.id, "staff.invite_revoke", { type: "invitation", id: inv.email }, `ألغى دعوة ${inv.email}`);
}

export async function findInvite(token: string) {
  const [inv] = await db
    .select({ invite: s.staffInvitations, inviterName: s.users.name })
    .from(s.staffInvitations)
    .leftJoin(s.users, eq(s.users.id, s.staffInvitations.invitedById))
    .where(eq(s.staffInvitations.tokenHash, hash(token)));
  if (!inv) return { status: "invalid" as const };
  const i = inv.invite;
  if (i.revokedAt || i.acceptedAt || i.expiresAt < new Date()) return { status: "expired" as const };
  const [existing] = await db
    .select({ id: s.users.id })
    .from(s.users)
    .where(sql`lower(${s.users.email}) = ${i.email}`);
  return { status: "ok" as const, invite: i, inviterName: inv.inviterName, hasAccount: !!existing };
}

/**
 * Accepting the invitation:
 * - a new email: we create the account with the password they chose, and the email counts as verified (the link reached them on it)
 * - an existing email (a student for example): they must be signed in as that account, then their role is upgraded
 */
export async function acceptInvite(token: string, data: { name?: string; password?: string; currentUserId?: string }) {
  const found = await findInvite(token);
  if (found.status !== "ok") throw new UserError("الدعوة غير صالحة أو انتهت مدتها. اطلب دعوة جديدة.");
  const inv = found.invite;
  const ctx = await auth.$context;

  let userId: string;
  if (found.hasAccount) {
    const [u] = await db
      .select({ id: s.users.id })
      .from(s.users)
      .where(sql`lower(${s.users.email}) = ${inv.email}`);
    if (!data.currentUserId || data.currentUserId !== u!.id) throw new UserError("سجّل الدخول بالحساب المرتبط بهذا البريد أولًا، ثم افتح رابط الدعوة.");
    userId = u!.id;
    await db.update(s.users).set({ role: inv.role, emailVerified: true, updatedAt: new Date() }).where(eq(s.users.id, userId));
  } else {
    if (!data.name || !data.password) throw new UserError("أكمل الاسم وكلمة المرور.");
    const created = await ctx.internalAdapter.createUser({ email: inv.email, name: data.name, emailVerified: true, role: inv.role } as never, {
      method: "admin",
    });
    userId = created.id;
    await ctx.internalAdapter.linkAccount({ userId, providerId: "credential", accountId: userId, password: await ctx.password.hash(data.password) });
  }
  await db.update(s.staffInvitations).set({ acceptedAt: new Date() }).where(eq(s.staffInvitations.id, inv.id));
  await audit(userId, "staff.join", { type: "user", id: userId }, `انضم للفريق بصفة ${ROLE_LABELS[inv.role]} (${inv.email})`);
  return { email: inv.email };
}

export async function changeStaffRole(actor: Actor, userId: string, role: Role) {
  if (userId === actor.id) throw new UserError("لا يمكنك تغيير دورك بنفسك.");
  const [u] = await db.select({ name: s.users.name, role: s.users.role }).from(s.users).where(eq(s.users.id, userId));
  if (!u || !isStaff(u.role)) throw new UserError("العضو غير موجود.");
  const allowed = assignableRoles(actor.role);
  if (!allowed.includes(u.role) || (role !== "student" && !allowed.includes(role))) throw new UserError("لا تملك صلاحية تغيير دور هذا العضو.");
  if (u.role === "owner" && role !== "owner") {
    const [o] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(s.users)
      .where(and(eq(s.users.role, "owner"), isNull(s.users.deletedAt)));
    if ((o?.n ?? 0) <= 1) throw new UserError("لا بد أن يبقى مالك واحد للمنصة على الأقل.");
  }
  await db.transaction(async (tx) => {
    await tx.update(s.users).set({ role, updatedAt: new Date() }).where(eq(s.users.id, userId));
    // Changing the role ends the member's sessions so the new permissions apply immediately
    await tx.delete(s.sessions).where(eq(s.sessions.userId, userId));
  });
  await audit(
    actor.id,
    role === "student" ? "staff.remove" : "staff.role_change",
    { type: "user", id: userId },
    role === "student" ? `أزال ${u.name} من الفريق` : `غيّر دور ${u.name} إلى ${ROLE_LABELS[role]}`,
  );
}

/**
 * A member lost their phone (and their recovery codes): a manager above them disables their two-factor verification.
 * Their sessions end, and on the next login they're asked to set it up again before entering the panel.
 */
export async function resetStaffTwoFactor(actor: Actor, userId: string) {
  if (userId === actor.id) throw new UserError("لا يمكنك إعادة ضبط التحقق بخطوتين لحسابك من هنا. استخدم صفحة الأمان.");
  const [u] = await db.select({ name: s.users.name, email: s.users.email, role: s.users.role }).from(s.users).where(eq(s.users.id, userId));
  if (!u || !isStaff(u.role)) throw new UserError("العضو غير موجود.");
  if (!assignableRoles(actor.role).includes(u.role)) throw new UserError("لا تملك صلاحية إدارة هذا العضو.");
  await db.transaction(async (tx) => {
    await tx.delete(s.twoFactors).where(eq(s.twoFactors.userId, userId));
    await tx.update(s.users).set({ twoFactorEnabled: false, updatedAt: new Date() }).where(eq(s.users.id, userId));
    await tx.delete(s.sessions).where(eq(s.sessions.userId, userId));
  });
  await audit(actor.id, "staff.2fa_reset", { type: "user", id: userId }, `أعاد ضبط التحقق بخطوتين لـ${u.name}`);
}
