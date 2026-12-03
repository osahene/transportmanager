"use client";

import { useEffect } from "react";
import toast from "react-hot-toast";
import { refreshOutbox, syncOutbox } from "@/app/lib/offline/outbox";
import { getNetworkState, setNetworkState } from "@/app/lib/offline/status";

const SYNC_INTERVAL_MS = 30_000;

function promptUpdate(worker: ServiceWorker) {
  toast(
    (t) => (
      <span className="flex items-center gap-3 text-sm">
        A new version of the console is ready.
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => {
            toast.dismiss(t.id);
            worker.postMessage({ type: "SKIP_WAITING" });
          }}
        >
          Update
        </button>
      </span>
    ),
    { duration: Infinity, id: "sw-update" }
  );
}

/**
 * Boots the offline runtime once per app load:
 *  - registers the service worker (production builds)
 *  - tracks browser online/offline events
 *  - replays queued changes on reconnect and periodically while any are pending
 */
export default function AppRuntime() {
  useEffect(() => {
    setNetworkState({ online: navigator.onLine });
    void refreshOutbox().then(() => syncOutbox({ silent: true }));

    const onOnline = () => {
      setNetworkState({ online: true, reachable: true });
      void syncOutbox();
    };
    const onOffline = () => setNetworkState({ online: false });
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const interval = window.setInterval(() => {
      if (getNetworkState().outbox.some((i) => !i.failed)) void syncOutbox();
    }, SYNC_INTERVAL_MS);

    // Service worker
    const swEnabled =
      "serviceWorker" in navigator &&
      (process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_ENABLE_SW === "true");
    let reloading = false;
    const onControllerChange = () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    };

    if (swEnabled) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((reg) => {
          if (reg.waiting && navigator.serviceWorker.controller) promptUpdate(reg.waiting);
          reg.addEventListener("updatefound", () => {
            const installing = reg.installing;
            installing?.addEventListener("statechange", () => {
              if (installing.state === "installed" && navigator.serviceWorker.controller) promptUpdate(installing);
            });
          });
          // Check for a new version whenever the app regains focus.
          window.addEventListener("focus", () => reg.update().catch(() => {}));
        })
        .catch(() => {
          /* SW unsupported or blocked - app still works online */
        });
      navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    }

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.clearInterval(interval);
      if (swEnabled) navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  return null;
}
