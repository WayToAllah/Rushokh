/** The first name in a call: compound names like "Abd Allah" and "Abu Bakr" stay together */
export function firstName(full: string): string {
  const parts = full.trim().split(/\s+/);
  if (parts.length > 1 && /^(عبد|عبدال|أبو|ابو|أم|ام)$/.test(parts[0]!)) return `${parts[0]} ${parts[1]}`;
  return parts[0] ?? full;
}
