import { can } from "@/server/auth/permissions";
import { getViewer } from "@/server/auth/session";
import { audit } from "@/server/services/audit";
import { studentsWorkbook } from "@/server/services/reports";

export async function GET() {
  const v = await getViewer();
  if (!v || !v.twoFactorEnabled || !can(v.role, "reports.export")) return new Response("غير مصرح", { status: 403 });
  const file = await studentsWorkbook();
  await audit(v.id, "report.export", { type: "report", id: "students" }, "صدّر تقرير الطلاب (Excel)");
  const day = new Date().toISOString().slice(0, 10);
  return new Response(new Uint8Array(file), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="rasokh-students-${day}.xlsx"`,
      "cache-control": "no-store",
    },
  });
}
