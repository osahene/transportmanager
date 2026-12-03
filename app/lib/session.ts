"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import $axios from "./client";
import { clearOfflineData, getNetworkState } from "./offline";
import type { SessionUser } from "./types";

/**
 * The signed-in staff member, remembered in localStorage so the app can show
 * who is signed in while offline. The real session is the BFF's httpOnly cookie.
 */
const KEY = "yos-tm-user";
const EVENT = "yos:session";

function read(): SessionUser | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
}

let cached: SessionUser | null | undefined;
const snapshot = () => (cached === undefined ? (cached = read()) : cached);

export function rememberUser(user: SessionUser | null) {
  cached = user;
  if (user) localStorage.setItem(KEY, JSON.stringify(user));
  else localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  const onChange = () => {
    cached = undefined;
    cb();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useSession() {
  const user = useSyncExternalStore(subscribe, snapshot, () => null);
  const [checked, setChecked] = useState(false);

  // Refresh the profile from the server when online (also restores it if storage was cleared).
  useEffect(() => {
    let active = true;
    $axios
      .get<SessionUser>("/account/me/")
      .then((res) => active && rememberUser(res.data))
      .catch(() => {})
      .finally(() => active && setChecked(true));
    return () => {
      active = false;
    };
  }, []);

  return { user, checked };
}

export function useSignOut() {
  const router = useRouter();
  return useCallback(async () => {
    const pending = getNetworkState().outbox.length;
    if (pending && !confirm(`${pending} change(s) haven't synced yet and will be lost. Sign out anyway?`)) return;
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    rememberUser(null);
    await clearOfflineData();
    router.replace("/login");
  }, [router]);
}
