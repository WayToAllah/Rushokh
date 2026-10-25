import type { Role } from "@/server/db/schema/auth";

/**
 * Permissions. Every role's actions are defined here in one place, and every server operation checks a permission, not a role name.
 *
 *  student  student
 *  grader   grader: grades essays and moderates discussions
 *  editor   content editor: curriculum, tests and discussions
 *  admin    administrator: everything above + students, team (except owners), reports and settings
 *  owner    owner: everything, including managing administrators
 */
export const PERMISSIONS = [
  "admin.access",
  "content.manage",
  "tests.manage",
  "grading.review",
  "discussions.moderate",
  "students.view",
  "students.manage",
  "reports.export",
  "staff.manage",
  "settings.manage",
  "audit.view",
  "announcements.publish",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const STAFF_BASE: Permission[] = ["admin.access", "students.view", "discussions.moderate"];

const MATRIX: Record<Role, readonly Permission[]> = {
  student: [],
  grader: [...STAFF_BASE, "grading.review"],
  editor: [...STAFF_BASE, "content.manage", "tests.manage", "grading.review"],
  admin: [...PERMISSIONS],
  owner: [...PERMISSIONS],
};

export function can(role: Role, permission: Permission): boolean {
  return MATRIX[role].includes(permission);
}

export function isStaff(role: Role): boolean {
  return role !== "student";
}

/** Who can grant which role: an owner grants everything, an administrator grants roles below admin */
export function assignableRoles(actor: Role): Role[] {
  if (actor === "owner") return ["grader", "editor", "admin", "owner"];
  if (actor === "admin") return ["grader", "editor"];
  return [];
}

export const ROLE_LABELS: Record<Role, string> = {
  student: "طالب",
  grader: "مصحح",
  editor: "محرر محتوى",
  admin: "مدير",
  owner: "مالك المنصة",
};
