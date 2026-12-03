"use client";

import { CloudOff } from "lucide-react";
import { isOffline, useNetworkState } from "@/app/lib/offline/status";
import { formatDateTime } from "@/app/lib/format";

/** Thin banner under the top bar while the API can't be reached. */
export default function OfflineBanner() {
  const net = useNetworkState();
  if (!isOffline(net)) return null;
  const pending = net.outbox.length;

  return (
    <div role="status" className="border-b border-warning/30 bg-warning-soft">
      <div className="flex items-start gap-2.5 px-4 py-2.5 text-sm text-warning-text sm:items-center sm:px-6 lg:px-8">
        <CloudOff className="mt-0.5 size-4 shrink-0 sm:mt-0" aria-hidden />
        <p>
          <span className="font-semibold">You&apos;re offline.</span>{" "}
          {net.showingCachedSince
            ? `Showing information saved on ${formatDateTime(net.showingCachedSince)}.`
            : "Showing the last information saved on this device."}{" "}
          {pending > 0
            ? `${pending} change${pending === 1 ? "" : "s"} will sync automatically when you reconnect.`
            : "Any changes you make will sync automatically when you reconnect."}
        </p>
      </div>
    </div>
  );
}
