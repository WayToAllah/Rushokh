import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * A quick check before rendering: a visitor without a session cookie who opens a protected page goes straight to
 * login, keeping the exact page they asked for so they return to it afterwards.
 * This is only for UX — the real check (valid session, role, 2FA) happens on the server in every page and action.
 */
export function proxy(request: NextRequest) {
  if (getSessionCookie(request, { cookiePrefix: "rasokh" })) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  const url = new URL("/login", request.url);
  url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/learn/:path*", "/admin/:path*"],
};
