"use client";

import { AlertCircle, CheckCircle2, CloudOff, RefreshCw, RotateCcw, Trash2, Wifi } from "lucide-react";
import Popover from "./Popover";
import { isOffline, useNetworkState } from "@/app/lib/offline/status";
import { discardOutboxItem, retryOutboxItem, syncOutbox } from "@/app/lib/offline/outbox";
import { formatDateTime, timeAgo } from "@/app/lib/format";
import { useNow } from "@/app/lib/time";

/** Pill in the top bar showing connection + sync state, with a panel to manage queued changes. */
export default function ConnectionStatus() {
  const net = useNetworkState();
  useNow(15_000);
  const offline = isOffline(net);
  const pending = net.outbox.filter((i) => !i.failed);
  const failed = net.outbox.filter((i) => i.failed);

  let tone = "bg-success-soft text-success-text";
  let label = "Online";
  let Icon = Wifi;
  if (offline) {
    tone = "bg-warning-soft text-warning-text";
    label = "Offline";
    Icon = CloudOff;
  } else if (net.syncing) {
    tone = "bg-info-soft text-info-text";
    label = "Syncing";
    Icon = RefreshCw;
  } else if (failed.length) {
    tone = "bg-danger-soft text-danger-text";
    label = `${failed.length} failed`;
    Icon = AlertCircle;
  } else if (pending.length) {
    tone = "bg-info-soft text-info-text";
    label = `${pending.length} to sync`;
    Icon = RefreshCw;
  }

  return (
    <Popover
      label="Connection and sync"
      width="w-80"
      trigger={({ toggle, open }) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-opacity hover:opacity-90 ${tone}`}
        >
          <Icon className={`size-3.5 ${net.syncing ? "animate-spin" : ""}`} aria-hidden />
          <span className="hidden sm:inline">{label}</span>
          {(pending.length > 0 || failed.length > 0) && (
            <span className="tabular sm:hidden">{pending.length + failed.length}</span>
          )}
        </button>
      )}
    >
      {() => (
        <div className="p-4">
          <div className="flex items-start gap-3">
            <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${tone}`}>
              <Icon className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-foreground">
                {offline ? "Working offline" : "Connected"}
              </p>
              <p className="mt-0.5 text-muted">
                {offline
                  ? net.showingCachedSince
                    ? `Showing data saved ${timeAgo(net.showingCachedSince)}. Changes are kept on this device.`
                    : "Changes you make are kept on this device and sync automatically."
                  : net.lastSyncAt
                    ? `Last synced ${timeAgo(net.lastSyncAt)}`
                    : "All changes are saved to the server."}
              </p>
            </div>
          </div>

          {net.outbox.length > 0 ? (
            <>
              <p className="mt-4 mb-2 text-xs font-semibold tracking-wide text-muted uppercase">
                Waiting to sync ({net.outbox.length})
              </p>
              <ul className="max-h-64 space-y-2 overflow-y-auto">
                {net.outbox.map((item) => (
                  <li key={item.id} className="rounded-lg border border-border p-2.5 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{item.label}</p>
                        <p className="text-xs text-muted">Saved {formatDateTime(item.createdAt)}</p>
                      </div>
                      {item.failed ? (
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            className="btn-icon size-7"
                            title="Retry"
                            aria-label="Retry"
                            onClick={() => retryOutboxItem(item.id)}
                          >
                            <RotateCcw className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            className="btn-icon size-7 hover:text-danger-text"
                            title="Discard change"
                            aria-label="Discard change"
                            onClick={() => {
                              if (confirm(`Discard "${item.label}"? This change will not be sent.`)) discardOutboxItem(item.id);
                            }}
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="shrink-0 text-xs text-muted">Pending</span>
                      )}
                    </div>
                    {item.error && <p className="mt-1.5 text-xs text-danger-text">{item.error}</p>}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="btn btn-primary mt-3 w-full"
                disabled={offline || net.syncing || pending.length === 0}
                onClick={() => syncOutbox()}
              >
                <RefreshCw className={`size-4 ${net.syncing ? "animate-spin" : ""}`} />
                {net.syncing ? "Syncing…" : offline ? "Will sync when online" : "Sync now"}
              </button>
            </>
          ) : (
            <p className="mt-4 flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2 text-sm text-muted">
              <CheckCircle2 className="size-4 text-success-text" aria-hidden />
              Nothing waiting to sync
            </p>
          )}
        </div>
      )}
    </Popover>
  );
}
