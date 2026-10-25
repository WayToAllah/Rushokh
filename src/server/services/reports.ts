import "server-only";
import ExcelJS from "exceljs";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/server/db";
import * as s from "@/server/db/schema";
import { loadCurriculum, loadStudentState } from "./curriculum";
import { resolveCurrentStage, stageStatuses, stageTally, subjectTally } from "./progress-core";

const BRAND = "FF0E332F";
const GOLD = "FFA9813F";

function styleHeader(ws: ExcelJS.Worksheet) {
  const row = ws.getRow(1);
  row.height = 30;
  row.eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND } };
    c.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    c.border = { bottom: { style: "medium", color: { argb: GOLD } } };
  });
  ws.views = [{ rightToLeft: true, state: "frozen", ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columnCount } };
}

/** The students report: a summary row per student, and a progress sheet per subject. Computed with the same progress engine the site uses */
export async function studentsWorkbook(): Promise<Buffer> {
  const [stages, students] = await Promise.all([
    loadCurriculum(),
    db
      .select({
        id: s.users.id,
        name: s.users.name,
        email: s.users.email,
        verified: s.users.emailVerified,
        status: s.users.status,
        createdAt: s.users.createdAt,
        phone: s.studentProfiles.phone,
        gender: s.studentProfiles.gender,
        birthYear: s.studentProfiles.birthYear,
        city: s.studentProfiles.city,
        currentStageId: s.studentProfiles.currentStageId,
        lastActive: sql<Date | null>`(select max(updated_at) from sessions where sessions.user_id = "users"."id")`,
        certificates: sql<number>`(select count(*)::int from stage_completions c where c.user_id = "users"."id" and c.revoked_at is null)`,
      })
      .from(s.users)
      .leftJoin(s.studentProfiles, eq(s.studentProfiles.userId, s.users.id))
      .where(and(eq(s.users.role, "student"), isNull(s.users.deletedAt)))
      .orderBy(s.users.name),
  ]);

  const wb = new ExcelJS.Workbook();
  wb.creator = "رسوخ";
  wb.created = new Date();
  const summary = wb.addWorksheet("ملخص الطلاب");
  summary.columns = [
    { header: "الطالب", key: "name", width: 28 },
    { header: "البريد", key: "email", width: 30 },
    { header: "الهاتف", key: "phone", width: 16 },
    { header: "النوع", key: "gender", width: 8 },
    { header: "سنة الميلاد", key: "birthYear", width: 10 },
    { header: "المدينة", key: "city", width: 14 },
    { header: "الحالة", key: "status", width: 10 },
    { header: "البريد مؤكد", key: "verified", width: 10 },
    { header: "تاريخ التسجيل", key: "createdAt", width: 14, style: { numFmt: "yyyy-mm-dd" } },
    { header: "آخر نشاط", key: "lastActive", width: 14, style: { numFmt: "yyyy-mm-dd" } },
    { header: "المرحلة الحالية", key: "stage", width: 16 },
    { header: "إنجاز المرحلة", key: "pct", width: 12, style: { numFmt: "0%" } },
    { header: "الدروس", key: "lessons", width: 10 },
    { header: "الكتب", key: "books", width: 10 },
    { header: "الاختبارات", key: "tests", width: 10 },
    { header: "الشهادات", key: "certs", width: 10 },
  ];
  const bySubject = wb.addWorksheet("التقدم حسب المادة");
  bySubject.columns = [
    { header: "الطالب", key: "name", width: 28 },
    { header: "البريد", key: "email", width: 30 },
    { header: "المرحلة", key: "stage", width: 14 },
    { header: "المادة", key: "subject", width: 16 },
    { header: "الدروس المكتملة", key: "ld", width: 12 },
    { header: "من", key: "lt", width: 8 },
    { header: "الكتب المكتملة", key: "bd", width: 12 },
    { header: "من", key: "bt", width: 8 },
    { header: "الاختبارات الناجحة", key: "td", width: 12 },
    { header: "من", key: "tt", width: 8 },
    { header: "الإنجاز", key: "pct", width: 10, style: { numFmt: "0%" } },
  ];

  for (const st of students) {
    const state = await loadStudentState(st.id);
    const currentId = resolveCurrentStage(stages, st.currentStageId, new Set());
    const current = stages.find((x) => x.id === currentId);
    const t = current ? stageTally(current, state) : null;
    const statuses = stageStatuses(stages, currentId);
    summary.addRow({
      name: st.name,
      email: st.email,
      phone: st.phone ?? "",
      gender: st.gender === "female" ? "أنثى" : st.gender === "male" ? "ذكر" : "",
      birthYear: st.birthYear ?? "",
      city: st.city ?? "",
      status: st.status === "suspended" ? "موقوف" : "فعّال",
      verified: st.verified ? "نعم" : "لا",
      createdAt: st.createdAt,
      lastActive: st.lastActive ? new Date(st.lastActive) : null,
      stage: current?.title ?? "",
      pct: t ? t.percent / 100 : 0,
      lessons: t ? `${t.lessonsDone} / ${t.lessonsTotal}` : "",
      books: t ? `${t.booksDone} / ${t.booksTotal}` : "",
      tests: t ? `${t.testsPassed} / ${t.testsTotal}` : "",
      certs: st.certificates,
    });
    for (const stage of stages) {
      if (statuses.get(stage.id) === "locked") continue;
      for (const su of stage.subjects) {
        const x = subjectTally(su, state);
        bySubject.addRow({
          name: st.name,
          email: st.email,
          stage: stage.title,
          subject: su.title,
          ld: x.lessonsDone,
          lt: x.lessonsTotal,
          bd: x.booksDone,
          bt: x.booksTotal,
          td: x.testsPassed,
          tt: x.testsTotal,
          pct: x.percent / 100,
        });
      }
    }
  }
  styleHeader(summary);
  styleHeader(bySubject);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
