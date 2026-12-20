const db = require("../../db/database");
const safeUrl = require("../../lib/safe-url");

const valid = (s, max) => typeof s === "string" && !!s.trim() && s.length <= max;

function validateLesson(body, cleanQuestion) {
  const { series_id, episode_id, pass_percent, lesson, url } = body;
  if (!Number.isSafeInteger(series_id) || !db.prepare("SELECT id FROM series WHERE id=?").get(series_id))
    return { error: "اختار السلسلة." };
  if (!Number.isInteger(pass_percent) || pass_percent < 1 || pass_percent > 100)
    return { error: "نسبة النجاح لازم تكون عدد صحيح من 1 لـ 100." };
  if (!valid(lesson?.title, 200) || !valid(lesson.summary, 50000))
    return { error: "مطلوب عنوان حتى 200 حرف وملخص حتى 50000 حرف." };
  const link = safeUrl(url);
  if (!link.ok || (url != null && typeof url !== "string")) return { error: "اكتب رابط حلقة صالح يبدأ بـ http:// أو https://" };
  let title = lesson.title.trim();
  let number;
  if (episode_id != null) {
    const ep = Number.isSafeInteger(episode_id) && db.prepare("SELECT * FROM episodes WHERE id=? AND series_id=?").get(episode_id, series_id);
    if (!ep) return { error: "الحلقة مش موجودة في السلسلة دي." };
    if (ep.summary || db.prepare("SELECT id FROM tests WHERE episode_id=?").get(ep.id))
      return { error: "الحلقة فيها ملخص أو اختبار بالفعل. محتواها محفوظ." };
    title = ep.title;
  } else {
    if (db.prepare("SELECT id FROM episodes WHERE series_id=? AND (trim(title)=? OR url=?)").get(series_id, title, link.value))
      return { error: "العنوان أو الرابط موجود بالفعل في السلسلة. اختار الحلقة الموجودة أو راجع البيانات." };
    number = db.prepare("SELECT coalesce(max(order_index),0)+1 AS n FROM episodes WHERE series_id=?").get(series_id).n;
    if (number > 9999) return { error: "وصلت لآخر رقم حلقة في السلسلة." };
  }
  if (!Array.isArray(lesson.questions) || !lesson.questions.length || lesson.questions.length > 100)
    return { error: "مطلوب من 1 إلى 100 سؤال في questions." };
  const questions = [];
  for (const q of lesson.questions) {
    const fail = message => ({ error: "السؤال " + (questions.length + 1) + " — " + message });
    if (!valid(q?.text, 1000) || typeof q.type !== "string") return fail("راجع النص والنوع.");
    if (q.type === "mcq" && (!Array.isArray(q.options) ||
      q.options.some(o => !valid(o?.text, 300) || typeof o.is_correct !== "boolean") ||
      new Set(q.options.map(o => o.text.trim())).size !== q.options.length))
      return fail("اكتب اختيارات مختلفة، ومع كل اختيار is_correct بقيمة true أو false.");
    if (q.type === "fill" && (!Array.isArray(q.accepted_answers) || q.accepted_answers.length > 20 ||
      q.accepted_answers.some(a => !valid(a, 300)))) return fail("راجع الإجابات المقبولة.");
    if (q.type === "essay" && q.model_answer != null && !valid(q.model_answer, 3000))
      return fail("راجع الإجابة النموذجية.");
    if (q.points !== undefined && !Number.isInteger(q.points)) return fail("الدرجة لازم تكون عدد صحيح.");
    const cleaned = cleanQuestion(q, null);
    if (cleaned.error) return fail(cleaned.error);
    questions.push({ ...cleaned, text: q.text.trim() });
  }
  return { title, number, summary: lesson.summary.trim(), questions, url: link.value };
}

module.exports = function registerImport(router, cleanQuestion, insertQuestion) {
  router.post("/lesson-import", (req, res) => {
    const body = req.body || {};
    db.exec("BEGIN IMMEDIATE");
    try {
      const data = validateLesson(body, cleanQuestion);
      if (data.error || body.publish !== true) {
        db.exec("ROLLBACK");
        return res.status(data.error ? 400 : 200).json(data);
      }
      const { series_id, pass_percent } = body;
      let episodeId = body.episode_id;
      if (episodeId == null) {
        episodeId = Number(db.prepare("INSERT INTO episodes(series_id,title,url,summary,order_index) VALUES(?,?,?,?,?)")
          .run(series_id, data.title, data.url, data.summary, data.number).lastInsertRowid);
      } else {
        db.prepare("UPDATE episodes SET summary=? WHERE id=?").run(data.summary, episodeId);
      }
      const testId = Number(db.prepare("INSERT INTO tests(series_id,episode_id,title,pass_percent) VALUES(?,?,?,?)")
        .run(series_id, episodeId, ("اختبار " + data.title).slice(0, 200), pass_percent).lastInsertRowid);
      data.questions.forEach((q, i) => insertQuestion(testId, q.text, q, i));
      db.exec("COMMIT");
      return res.status(201).json({ episodeId, testId });
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  });
};
