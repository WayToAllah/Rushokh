// routes/account.js
// حساب الطالب: بياناته الشخصية وتغيير كلمة المرور.
const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("../db/database");
const { requireAuth, requireRole } = require("../middleware/auth");
const { MIN_PASSWORD, GENDERS, cleanText } = require("./auth");

const router = express.Router();
router.use(requireAuth, requireRole("student"));

function studentProfile(id) {
  return db.prepare(`SELECT full_name, email, phone, age, gender, address, governorate FROM students WHERE id = ?`).get(id);
}

router.get("/me", (req, res) => {
  res.set("Cache-Control", "no-store").json(studentProfile(req.user.id));
});

// الطالب يقدر يحدّث بيانات التواصل والعمر في حسابه هو فقط.
router.patch("/me", (req, res) => {
  const body = req.body || {};
  const updates = {};
  const textFields = [
    ["phone", 30, "رقم الهاتف مطلوب."],
    ["address", 200, "العنوان مطلوب."],
    ["governorate", 100, "المحافظة مطلوبة."],
  ];
  for (const [field, max, error] of textFields) {
    if (!Object.hasOwn(body, field)) continue;
    const value = cleanText(body[field], max);
    if (!value) return res.status(400).json({ error });
    updates[field] = value;
  }
  if (Object.hasOwn(body, "age")) {
    const age = typeof body.age === "string" || typeof body.age === "number" ? Number(body.age) : NaN;
    if (!Number.isInteger(age) || age < 5 || age > 120) {
      return res.status(400).json({ error: "العمر مطلوب، ويجب أن يكون رقمًا صحيحًا من 5 إلى 120 سنة." });
    }
    updates.age = age;
  }
  const fields = Object.keys(updates);
  if (!fields.length) return res.status(400).json({ error: "لا توجد بيانات قابلة للتعديل." });
  db.prepare(`UPDATE students SET ${fields.map(field => `${field} = ?`).join(", ")} WHERE id = ?`)
    .run(...fields.map(field => updates[field]), req.user.id);
  res.set("Cache-Control", "no-store").json(studentProfile(req.user.id));
});

router.post("/password", (req, res) => {
  const { current_password, new_password } = req.body;
  const me = db.prepare(`SELECT id, password_hash FROM students WHERE id = ?`).get(req.user.id);
  if (!me || typeof current_password !== "string" || !bcrypt.compareSync(current_password, me.password_hash)) {
    return res.status(400).json({ error: "كلمة المرور الحالية غير صحيحة." });
  }
  if (typeof new_password !== "string" || new_password.length < MIN_PASSWORD) {
    return res.status(400).json({ error: `كلمة المرور الجديدة يجب أن تكون ${MIN_PASSWORD} أحرف على الأقل.` });
  }
  db.prepare(`UPDATE students SET password_hash = ? WHERE id = ?`).run(bcrypt.hashSync(new_password, 10), me.id);
  res.json({ ok: true });
});

// النوع (للحسابات القديمة اللي اتسجلت قبل ما الخانة تتضاف): { gender: "male" | "female" }
router.post("/gender", (req, res) => {
  if (!GENDERS.includes(req.body.gender)) return res.status(400).json({ error: "اختار النوع: ذكر أو أنثى." });
  db.prepare(`UPDATE students SET gender = ? WHERE id = ?`).run(req.body.gender, req.user.id);
  res.json({ ok: true });
});

module.exports = router;
