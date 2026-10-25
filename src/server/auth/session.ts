import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/server/auth";
import type { Role } from "@/server/db/schema";
import { can, isStaff, type Permission } from "./permissions";

/**
 * Data Access Layer: every page and every action learns who the user is from here only.
 * The session is checked against the database on every request (no stale copy), so suspension and logout apply immediately.
 */

export type Viewer = {
  id: string;
  name: string;
  email: string;
  role: Role;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  sessionId: string;
};

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const result = await auth.api.getSession({ headers: await headers() });
  if (!result) return null;
  const u = result.user as typeof result.user & { role?: Role; status?: string; twoFactorEnabled?: boolean | null };
  if (u.status === "suspended") return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: (u.role ?? "student") as Role,
    emailVerified: u.emailVerified,
    twoFactorEnabled: !!u.twoFactorEnabled,
    sessionId: result.session.id,
  };
});

/** A page that requires login: if there's no session, redirect to login with the return path */
export async function requireViewer(returnTo?: string): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect(returnTo ? `/login?next=${encodeURIComponent(returnTo)}` : "/login");
  return v;
}

/** The student area: the admin team has its own panel */
export async function requireStudent(returnTo?: string): Promise<Viewer> {
  const v = await requireViewer(returnTo);
  if (isStaff(v.role)) redirect("/admin");
  return v;
}

/**
 * The admin panel: requires a role with the permission, and two-factor authentication enabled.
 * Before enabling it, a staff member only sees the setup page.
 */
export async function requireStaff(permission: Permission = "admin.access", opts: { allowWithout2fa?: boolean } = {}): Promise<Viewer> {
  const v = await requireViewer("/admin");
  if (!isStaff(v.role)) redirect("/learn");
  if (!v.twoFactorEnabled && !opts.allowWithout2fa) redirect("/admin/setup-2fa");
  if (!can(v.role, permission)) redirect("/admin?denied=1");
  return v;
}

/** The same checks for actions (no redirect: an error the action wrapper returns as a message) */
export class AuthError extends Error {
  constructor(
    message: string,
    readonly code: "UNAUTHENTICATED" | "FORBIDDEN" | "NEEDS_2FA",
  ) {
    super(message);
  }
}

export async function assertViewer(): Promise<Viewer> {
  const v = await getViewer();
  if (!v) throw new AuthError("انتهت جلستك. سجّل الدخول من جديد.", "UNAUTHENTICATED");
  return v;
}

export async function assertStudent(): Promise<Viewer> {
  const v = await assertViewer();
  if (isStaff(v.role)) throw new AuthError("هذه العملية متاحة للطلاب فقط.", "FORBIDDEN");
  return v;
}

export async function assertPermission(permission: Permission): Promise<Viewer> {
  const v = await assertViewer();
  if (!isStaff(v.role) || !can(v.role, permission)) throw new AuthError("ليست لديك صلاحية لهذه العملية.", "FORBIDDEN");
  if (!v.twoFactorEnabled) throw new AuthError("فعّل التحقق بخطوتين أولًا.", "NEEDS_2FA");
  return v;
}
