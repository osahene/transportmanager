"use client";

import Script from "next/script";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarCheck, Loader2, ShieldCheck, WifiOff } from "lucide-react";
import { rememberUser } from "@/app/lib/session";
import { useTheme } from "@/app/lib/theme";
import type { SessionUser } from "@/app/lib/types";

/* Minimal typing for Google Identity Services. */
type GoogleId = {
  initialize: (o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string }) => void;
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
};
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

const DEV_LOGIN = process.env.NEXT_PUBLIC_DEV_LOGIN === "true";

const highlights = [
  { icon: CalendarCheck, text: "Bookings, returns and receipts in one place" },
  { icon: WifiOff, text: "Keeps working offline and syncs when you reconnect" },
  { icon: ShieldCheck, text: "Sign in with the Google account the CEO registered for you" },
];

function LoginForm({ clientId }: { clientId: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next")?.startsWith("/dashboard") ? params.get("next")! : "/dashboard";
  const { isDark } = useTheme();
  const buttonRef = useRef<HTMLDivElement>(null);
  const [gsiReady, setGsiReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [devEmail, setDevEmail] = useState("");

  const finish = useCallback(
    async (url: string, body: Record<string, string>) => {
      setBusy(true);
      setError(null);
      try {
        const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.detail || "Sign-in failed. Please try again.");
        rememberUser(data.user as SessionUser);
        router.replace(next);
      } catch (err) {
        setError(
          err instanceof TypeError
            ? "You're offline. Signing in needs an internet connection."
            : err instanceof Error
              ? err.message
              : "Sign-in failed."
        );
        setBusy(false);
      }
    },
    [router, next]
  );

  useEffect(() => {
    if (!gsiReady || !clientId || !window.google || !buttonRef.current) return;
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: ({ credential }) => void finish("/api/auth/google", { credential }),
    });
    buttonRef.current.innerHTML = "";
    window.google.accounts.id.renderButton(buttonRef.current, {
      theme: isDark ? "filled_black" : "outline",
      size: "large",
      shape: "pill",
      text: "signin_with",
      width: 320,
    });
  }, [gsiReady, isDark, finish, clientId]);

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-[#0b1f4d] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 -right-32 size-[520px] rounded-full bg-[radial-gradient(circle,rgba(59,130,246,0.35),transparent_65%)]"
        />
        <div className="relative flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-white text-sm font-extrabold text-[#1d4ed8]">YOS</span>
          <span className="text-lg font-semibold">YOS Car Rentals</span>
        </div>
        <div className="relative max-w-md">
          <h1 className="text-4xl leading-tight font-semibold tracking-tight">The transport desk for every rental.</h1>
          <ul className="mt-10 space-y-5">
            {highlights.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-blue-100">
                <span className="flex size-9 items-center justify-center rounded-lg bg-white/10">
                  <Icon className="size-[18px]" aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-blue-200/70">© {new Date().getFullYear()} YOS Car Rentals · Kumasi, Ghana</p>
      </aside>

      <main className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-xs font-extrabold text-primary-foreground">YOS</span>
            <span className="font-semibold text-foreground">YOS Transport</span>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">Sign in</h2>
          <p className="mt-1.5 text-sm text-muted">Use the Google account the CEO registered for you as staff.</p>

          <div className="mt-8 flex min-h-11 flex-col items-center gap-3">
            {clientId ? (
              <>
                <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onReady={() => setGsiReady(true)} />
                <div ref={buttonRef} className={busy ? "pointer-events-none opacity-50" : ""} />
                {!gsiReady && <p className="text-xs text-muted">Loading Google sign-in…</p>}
              </>
            ) : (
              <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-text">
                Google sign-in isn&apos;t configured. Set <code>GOOGLE_CLIENT_ID</code> and redeploy.
              </p>
            )}
            {busy && (
              <p className="flex items-center gap-2 text-sm text-muted">
                <Loader2 className="size-4 animate-spin" /> Checking your account…
              </p>
            )}
          </div>

          {error && (
            <p role="alert" className="mt-4 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2.5 text-sm text-danger-text">
              {error}
            </p>
          )}

          {DEV_LOGIN && (
            <form
              className="mt-10 rounded-xl border border-dashed border-warning/50 p-4"
              onSubmit={(e) => {
                e.preventDefault();
                void finish("/api/auth/dev-login", { email: devEmail });
              }}
            >
              <p className="text-xs font-semibold tracking-wide text-warning-text uppercase">Local testing only</p>
              <label htmlFor="dev-email" className="label mt-2">
                Staff e-mail
              </label>
              <input id="dev-email" type="email" required className="input" value={devEmail} onChange={(e) => setDevEmail(e.target.value)} />
              <button type="submit" disabled={busy} className="btn btn-secondary mt-3 w-full">
                Sign in without Google
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}

export default function LoginClient({ clientId }: { clientId: string }) {
  return (
    <Suspense fallback={null}>
      <LoginForm clientId={clientId} />
    </Suspense>
  );
}
