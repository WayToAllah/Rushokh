"use client";
import { useEffect } from "react";

const LESSON_KEY = "rasokh_legacy_lesson";

function storage<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null; // Storage unavailable (private browsing for example)
  }
}

/**
 * A bridge for students coming from the old version of the site:
 * 1) an old session in localStorage becomes a new session automatically (once), then it's deleted
 * 2) old lesson links (#lesson/12) go to the new page
 *
 * The old token isn't deleted until the server responds: if the page navigates (a redirect to login for example) before the exchange
 * finishes, the attempt repeats on the next page instead of losing the token.
 */
export function LegacyBridge() {
  useEffect(() => {
    const fromHash = location.hash.match(/^#lesson\/(\d+)/)?.[1] ?? null;
    if (fromHash) storage(() => sessionStorage.setItem(LESSON_KEY, fromHash));
    const lesson = fromHash ?? storage(() => sessionStorage.getItem(LESSON_KEY));
    const token = storage(() => localStorage.getItem("rasokh_token"));

    const finish = (role?: string) => {
      storage(() => sessionStorage.removeItem(LESSON_KEY));
      if (lesson) return location.replace(`/learn/lessons/${lesson}`);
      if (!role) return;
      if (location.pathname === "/" || location.pathname === "/login") location.replace(role === "student" ? "/learn" : "/admin");
      else location.reload();
    };

    if (!token) {
      if (lesson) finish();
      return;
    }
    let cancelled = false;
    fetch("/api/auth/legacy-session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }), credentials: "same-origin" })
      .then(async (r) => {
        // The server responded (success or rejection): the old token is no longer useful
        storage(() => {
          localStorage.removeItem("rasokh_token");
          localStorage.removeItem("rasokh_role");
        });
        return r.ok ? ((await r.json()) as { role: string }).role : undefined;
      })
      .then((role) => !cancelled && finish(role))
      .catch(() => {
        // An interruption (navigating to another page): we retry on the next page
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return null;
}
