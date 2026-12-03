/**
 * Backend-for-frontend (BFF) helpers - SERVER ONLY (route handlers / proxy.ts).
 *
 * The browser only ever talks to this Next.js app. Tokens issued by the Django
 * API live in httpOnly cookies on this app's own domain, so page JavaScript can
 * never read them. Route handlers attach them as a Bearer token when calling
 * Django, refreshing the access token transparently when it expires.
 */
import { NextRequest, NextResponse } from "next/server";

/** Which Django "app" this frontend signs users into. */
export const APP_ID = "transport" as const;

export const BACKEND_URL = (process.env.BACKEND_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

import { COOKIE } from "./cookies";

export { COOKIE };

const SECURE_COOKIES = process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false";

type Tokens = { access: string; refresh: string };

/** Expiry (ms epoch) from a JWT's payload. Only used to decide when to refresh; Django verifies. */
function jwtExpiry(token: string | undefined): number {
  if (!token) return 0;
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    return typeof payload.exp === "number" ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

const isFresh = (token?: string) => jwtExpiry(token) - 30_000 > Date.now();

export function setSession(res: NextResponse, tokens: Tokens) {
  const base = { httpOnly: true, secure: SECURE_COOKIES, sameSite: "lax" as const, path: "/" };
  const maxAge = (token: string, fallback: number) =>
    Math.max(60, Math.floor((jwtExpiry(token) - Date.now()) / 1000) || fallback);
  res.cookies.set(COOKIE.access, tokens.access, { ...base, maxAge: maxAge(tokens.access, 900) });
  res.cookies.set(COOKIE.refresh, tokens.refresh, { ...base, maxAge: maxAge(tokens.refresh, 7 * 86400) });
}

export function clearSession(res: NextResponse) {
  res.cookies.set(COOKIE.access, "", { path: "/", maxAge: 0 });
  res.cookies.set(COOKIE.refresh, "", { path: "/", maxAge: 0 });
}

/** Headers Django should see: the real client IP (rate limits) and a request id. */
function forwardHeaders(req: NextRequest): Record<string, string> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const ip = req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip");
  if (ip) headers["X-Forwarded-For"] = ip;
  headers["X-Request-ID"] = req.headers.get("x-request-id") || crypto.randomUUID().slice(0, 16);
  return headers;
}

/** CSRF defence for state-changing requests: they must come from this site. */
export function isSameOrigin(req: NextRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return true;
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") !== "cross-site";
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status });
}

/** POST JSON to a public Django auth endpoint. */
export async function backendPost(path: string, req: NextRequest, body: unknown) {
  const res = await fetch(`${BACKEND_URL}${path}`, {
    method: "POST",
    headers: { ...forwardHeaders(req), "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

async function refreshTokens(req: NextRequest, refresh: string): Promise<Tokens | null> {
  const { ok, data } = await backendPost("/account/token/refresh/", req, { refresh });
  return ok && data?.tokens?.access ? (data.tokens as Tokens) : null;
}

/**
 * Sign-in endpoints: call Django, then move the returned tokens into cookies.
 * The response body only contains the user - never the tokens.
 */
export async function signIn(req: NextRequest, path: string, body: Record<string, unknown>) {
  if (!isSameOrigin(req)) return json({ detail: "Cross-site request blocked." }, 403);
  try {
    const { ok, status, data } = await backendPost(path, req, { ...body, app: APP_ID });
    if (!ok || !data?.tokens) return json(data && Object.keys(data).length ? data : { detail: "Sign-in failed." }, status || 502);
    const res = json({ user: data.user });
    setSession(res, data.tokens);
    return res;
  } catch {
    return json({ detail: "The server can't be reached. Check your connection and try again." }, 503);
  }
}

/** Paths the generic proxy refuses (they hand out tokens and have dedicated routes). */
const BLOCKED = /^\/account\/(login|google|dev-login|token|logout|password-reset)\b/;

/**
 * Forward a browser request to Django with the user's Bearer token,
 * refreshing it once if it has expired.
 */
export async function proxyToBackend(req: NextRequest, segments: string[]) {
  if (!isSameOrigin(req)) return json({ detail: "Cross-site request blocked." }, 403);

  const path = `/${segments.map(encodeURIComponent).join("/")}/`;
  if (BLOCKED.test(path)) return json({ detail: "Not found." }, 404);

  let access = req.cookies.get(COOKIE.access)?.value;
  const refresh = req.cookies.get(COOKIE.refresh)?.value;
  let refreshed: Tokens | null = null;

  if (!isFresh(access) && refresh) {
    refreshed = await refreshTokens(req, refresh).catch(() => null);
    access = refreshed?.access;
  }
  if (!access) {
    const res = json({ detail: "Your session has ended. Please sign in again." }, 401);
    clearSession(res);
    return res;
  }

  const hasBody = !["GET", "HEAD"].includes(req.method);
  const body = hasBody ? await req.arrayBuffer() : undefined;
  const headers: Record<string, string> = forwardHeaders(req);
  const contentType = req.headers.get("content-type");
  if (contentType) headers["Content-Type"] = contentType; // keeps multipart boundaries intact

  const send = (token: string) =>
    fetch(`${BACKEND_URL}${path}${req.nextUrl.search}`, {
      method: req.method,
      headers: { ...headers, Authorization: `Bearer ${token}` },
      body: body && body.byteLength ? body : undefined,
      cache: "no-store",
      redirect: "manual",
    });

  let upstream: Response;
  try {
    upstream = await send(access);
    // Token revoked/expired early: refresh once and retry.
    if (upstream.status === 401 && refresh && !refreshed) {
      refreshed = await refreshTokens(req, refresh).catch(() => null);
      if (refreshed) upstream = await send(refreshed.access);
    }
  } catch {
    return json({ detail: "The server can't be reached." }, 502);
  }

  const payload = upstream.status === 204 ? null : await upstream.arrayBuffer();
  const res = new NextResponse(payload, {
    status: upstream.status,
    headers: { "Content-Type": upstream.headers.get("content-type") || "application/json" },
  });
  if (upstream.status === 401) clearSession(res);
  else if (refreshed) setSession(res, refreshed);
  return res;
}

export async function signOut(req: NextRequest) {
  const refresh = req.cookies.get(COOKIE.refresh)?.value;
  if (refresh) await backendPost("/account/logout/", req, { refresh }).catch(() => null);
  const res = json({ detail: "Signed out." });
  clearSession(res);
  return res;
}
