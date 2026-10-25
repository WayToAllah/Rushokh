/**
 * Normalizes Arabic writing for comparing "fill-in" answers and for search:
 * no diacritics or tatweel, all hamza forms are one, alif maqsura = ya, ta marbuta = ha,
 * no punctuation at the start or end, and repeated spaces collapse to one.
 */
export function normalizeArabic(input: string | null | undefined): string {
  return String(input ?? "")
    .normalize("NFKC")
    .replace(/[ً-ٰۖ-ۭ]/g, "")
    .replace(/ـ/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .toLowerCase()
    .replace(/[\s ]+/g, " ")
    .replace(/^[\s.,،؛;:!?؟"'«»()\-]+|[\s.,،؛;:!?؟"'«»()\-]+$/g, "")
    .trim();
}

export function matchesAccepted(answer: string, accepted: readonly string[]): boolean {
  const given = normalizeArabic(answer);
  return !!given && accepted.some((a) => normalizeArabic(a) === given);
}
