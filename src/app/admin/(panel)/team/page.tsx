import type { Metadata } from "next";
import { Suspense } from "react";
import { InviteButton, RemoveMemberButton, ResetTwoFactorButton, RevokeInviteButton, RoleSelect } from "@/components/admin/team-controls";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/panel";
import { PageSkeleton } from "@/components/ui/skeleton";
import { formatDate, relativeTime } from "@/lib/format";
import { assignableRoles, ROLE_LABELS } from "@/server/auth/permissions";
import { requireStaff } from "@/server/auth/session";
import { staffList } from "@/server/services/staff";

export const metadata: Metadata = { title: "فريق الإدارة" };

export default function TeamPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Team />
    </Suspense>
  );
}

async function Team() {
  const v = await requireStaff("staff.manage");
  const { members, invites } = await staffList();
  const roles = assignableRoles(v.role);
  return (
    <div className="max-w-5xl">
      <PageHeader title="فريق الإدارة" description="الانضمام بالدعوة فقط، وكل عضو يلزمه تفعيل التحقق بخطوتين." actions={<InviteButton roles={roles} />} />
      <div className="overflow-x-auto rounded-[var(--radius-lg)] border border-line bg-surface">
        <table className="data-table">
          <thead>
            <tr>
              <th>العضو</th>
              <th>الدور</th>
              <th>التحقق بخطوتين</th>
              <th>آخر نشاط</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const manageable = m.id !== v.id && roles.includes(m.role);
              return (
                <tr key={m.id}>
                  <td>
                    <p className="font-semibold text-ink">
                      {m.name} {m.id === v.id && <Badge tone="brand">أنت</Badge>}
                    </p>
                    <p className="text-xs text-ink-faint" dir="ltr" style={{ textAlign: "right" }}>
                      {m.email}
                    </p>
                  </td>
                  <td>{manageable ? <RoleSelect userId={m.id} role={m.role} roles={roles} /> : ROLE_LABELS[m.role]}</td>
                  <td>{m.twoFactorEnabled ? <Badge tone="success">مفعّل</Badge> : <Badge tone="warning">لم يُفعّل</Badge>}</td>
                  <td className="text-ink-soft">{m.lastActive ? relativeTime(m.lastActive) : "—"}</td>
                  <td>
                    {manageable && (
                      <div className="flex justify-end gap-1">
                        {m.twoFactorEnabled && <ResetTwoFactorButton userId={m.id} name={m.name} />}
                        <RemoveMemberButton userId={m.id} name={m.name} />
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {invites.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 font-bold text-ink">دعوات لم تُقبل بعد</h2>
          <ul className="divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-surface">
            {invites.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <bdi dir="ltr" className="flex-1 text-ink">
                  {i.email}
                </bdi>
                <Badge>{ROLE_LABELS[i.role]}</Badge>
                <span className="text-ink-faint">تنتهي {formatDate(i.expiresAt)}</span>
                <RevokeInviteButton inviteId={i.id} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
