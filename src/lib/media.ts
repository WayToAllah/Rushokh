/**
 * Turns video and book links into embeddable media shown inside the site.
 * null = the link isn't supported for in-site viewing (opened in a new tab instead).
 */
export type Media =
  | { kind: "youtube"; videoId: string | null; listId: string | null; start: number; src: string; ratio: "video" }
  | { kind: "iframe"; src: string; ratio: "video" | "doc" }
  | { kind: "video"; src: string; ratio: "video" }
  | { kind: "audio"; src: string; ratio: "audio" };

export function toSafeUrl(raw: string | null | undefined): URL | null {
  if (!raw) return null;
  try {
    const u = new URL(String(raw).trim());
    return u.protocol === "http:" || u.protocol === "https:" ? u : null;
  } catch {
    return null;
  }
}

/** "1h2m3s" or "90" → seconds */
function parseStart(t: string | null): number {
  if (!t) return 0;
  if (/^\d+$/.test(t)) return parseInt(t, 10);
  const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!m) return 0;
  return parseInt(m[1] ?? "0", 10) * 3600 + parseInt(m[2] ?? "0", 10) * 60 + parseInt(m[3] ?? "0", 10);
}

const ID_RE = /^[A-Za-z0-9_-]{6,}$/;

function youtube(u: URL): Media | null {
  const host = u.hostname.replace(/^(www\.|m\.|music\.)/, "");
  let id: string | null = null;
  const list = u.searchParams.get("list");
  if (host === "youtu.be") {
    id = u.pathname.slice(1).split("/")[0] ?? null;
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const parts = u.pathname.split("/").filter(Boolean);
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else if (parts[0] && ["embed", "shorts", "live", "v"].includes(parts[0])) id = parts[1] ?? null;
    else if (parts[0] === "playlist" && list) id = null;
    else return null;
  } else {
    return null;
  }
  if (id === "videoseries") id = null;
  const validList = list && ID_RE.test(list) ? list : null;
  const start = parseStart(u.searchParams.get("t") || u.searchParams.get("start"));
  const params = new URLSearchParams({ rel: "0", modestbranding: "1", hl: "ar" });

  if (id && ID_RE.test(id)) {
    if (validList) params.set("list", validList);
    if (start) params.set("start", String(start));
    return { kind: "youtube", videoId: id, listId: validList, start, src: `https://www.youtube-nocookie.com/embed/${id}?${params}`, ratio: "video" };
  }
  if (validList) {
    params.set("list", validList);
    return { kind: "youtube", videoId: null, listId: validList, start: 0, src: `https://www.youtube-nocookie.com/embed/videoseries?${params}`, ratio: "video" };
  }
  return null;
}

function google(u: URL): Media | null {
  let m: RegExpMatchArray | null;
  if (u.hostname === "drive.google.com") {
    if ((m = u.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)/))) {
      return { kind: "iframe", src: `https://drive.google.com/file/d/${m[1]}/preview`, ratio: "doc" };
    }
    const id = u.searchParams.get("id");
    if (u.pathname === "/open" && id && ID_RE.test(id)) {
      return { kind: "iframe", src: `https://drive.google.com/file/d/${id}/preview`, ratio: "doc" };
    }
  }
  if (u.hostname === "docs.google.com" && (m = u.pathname.match(/^\/(document|presentation|spreadsheets)\/d\/([A-Za-z0-9_-]+)/))) {
    return { kind: "iframe", src: `https://docs.google.com/${m[1]}/d/${m[2]}/preview`, ratio: "doc" };
  }
  return null;
}

function vimeo(u: URL): Media | null {
  const host = u.hostname.replace(/^www\./, "");
  if (host !== "vimeo.com" && host !== "player.vimeo.com") return null;
  const m = u.pathname.match(/(\d{5,})/);
  return m ? { kind: "iframe", src: `https://player.vimeo.com/video/${m[1]}`, ratio: "video" } : null;
}

function direct(u: URL): Media | null {
  const path = u.pathname.toLowerCase();
  if (/\.pdf$/.test(path)) return { kind: "iframe", src: u.href, ratio: "doc" };
  if (/\.(mp4|webm|ogv|mov)$/.test(path)) return { kind: "video", src: u.href, ratio: "video" };
  if (/\.(mp3|m4a|ogg|oga|wav|aac)$/.test(path)) return { kind: "audio", src: u.href, ratio: "audio" };
  return null;
}

export function embedFor(raw: string | null | undefined): Media | null {
  const u = toSafeUrl(raw);
  if (!u) return null;
  return youtube(u) ?? google(u) ?? vimeo(u) ?? direct(u);
}
