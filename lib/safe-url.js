// الروابط لازم تبدأ بـ http:// أو https:// (عشان محدش يحط رابط javascript: يشغّل كود عند الطالب)
function safeUrl(v) {
  if (v === undefined || v === null || String(v).trim() === "") return { ok: true, value: null };
  const s = String(v).trim();
  try {
    const u = new URL(s);
    if (u.protocol === "http:" || u.protocol === "https:") return { ok: true, value: u.toString() };
  } catch (e) { /* رابط غير صالح */ }
  return { ok: false };
}

module.exports = safeUrl;
