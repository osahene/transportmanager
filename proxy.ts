import { NextRequest, NextResponse } from "next/server";
import { COOKIE } from "./app/lib/bff/cookies";

/** Route guard: the dashboard needs a session cookie; signed-in users skip the login page. */
export function proxy(req: NextRequest) {
  const signedIn = Boolean(req.cookies.get(COOKIE.refresh)?.value);
  const { pathname, search } = req.nextUrl;
  if (pathname.startsWith("/dashboard") && !signedIn) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  if (pathname === "/login" && signedIn) return NextResponse.redirect(new URL("/dashboard", req.url));
  return NextResponse.next();
}

export const config = { matcher: ["/dashboard/:path*", "/login"] };
