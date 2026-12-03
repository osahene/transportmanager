"use client";

import { useEffect, useState } from "react";
import { DATA_SYNCED_EVENT } from "./offline/outbox";

/** Re-render every `ms` so relative times ("12s ago") stay current. */
export function useNow(ms = 10_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

/** Run `callback` after offline changes have been synced to the server. */
export function useOnDataSynced(callback: () => void) {
  useEffect(() => {
    window.addEventListener(DATA_SYNCED_EVENT, callback);
    return () => window.removeEventListener(DATA_SYNCED_EVENT, callback);
  }, [callback]);
}
