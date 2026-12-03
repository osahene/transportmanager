"use client";

import type { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from "axios";
import toast from "react-hot-toast";
import { idb } from "./db";
import { getNetworkState, markUnreachable, setNetworkState, type OutboxSummary } from "./status";

type StoredBody =
  | { kind: "none" }
  | { kind: "text"; value: string; contentType?: string }
  | { kind: "form"; entries: [string, string | Blob, string | undefined][] };

export type OutboxItem = OutboxSummary & {
  params?: unknown;
  body: StoredBody;
};

/** Event fired on window after queued changes reach the server. */
export const DATA_SYNCED_EVENT = "yos:data-synced";

const MAX_ATTEMPTS = 5;
let client: AxiosInstance | null = null;
let running = false;

export function registerReplayClient(instance: AxiosInstance) {
  client = instance;
}

const RESOURCES: Record<string, string> = {
  cars: "car",
  bookings: "booking",
  customers: "customer",
  staff: "staff member",
  "salary-payments": "salary payment",
  reports: "report",
  insurance: "insurance policy",
};

const ACTIONS: Record<string, string> = {
  cancel: "Cancel booking",
  mark_returned: "Mark booking returned",
  suspend: "Suspend staff member",
  terminate: "Terminate staff member",
  reactivate: "Reactivate staff member",
  "update-status": "Update car status",
  bulk_pay: "Pay salaries",
  add_guarantor: "Add guarantor",
  send_bulk_message: "Message customers",
};

function describe(method: string, url: string) {
  const segments = url.split("?")[0].split("/").filter(Boolean);
  const action = segments.find((s) => ACTIONS[s]);
  if (action) return ACTIONS[action];
  const resource = RESOURCES[segments[0]] ?? segments[0] ?? "record";
  const verb = method === "post" ? "Create" : method === "delete" ? "Delete" : "Update";
  return `${verb} ${resource}`;
}

function serializeBody(config: InternalAxiosRequestConfig): StoredBody {
  const { data } = config;
  if (data == null || data === "") return { kind: "none" };
  if (typeof FormData !== "undefined" && data instanceof FormData) {
    const entries: [string, string | Blob, string | undefined][] = [];
    data.forEach((value, key) => {
      entries.push([key, value, typeof value !== "string" && "name" in value ? (value as File).name : undefined]);
    });
    return { kind: "form", entries };
  }
  const contentType = config.headers?.getContentType?.()?.toString() ?? "application/json";
  return { kind: "text", value: typeof data === "string" ? data : JSON.stringify(data), contentType };
}

function rebuildBody(body: StoredBody) {
  if (body.kind === "none") return { data: undefined, headers: undefined };
  if (body.kind === "text") {
    return { data: body.value, headers: { "Content-Type": body.contentType ?? "application/json" } };
  }
  const fd = new FormData();
  body.entries.forEach(([k, v, filename]) =>
    typeof v !== "string" && filename ? fd.append(k, v, filename) : fd.append(k, v)
  );
  return { data: fd, headers: undefined };
}

function errorMessage(err: AxiosError<Record<string, unknown>>) {
  const data = err.response?.data;
  if (data && typeof data === "object") {
    for (const key of ["message", "detail", "error"]) {
      if (typeof data[key] === "string") return data[key] as string;
    }
    const first = Object.entries(data)[0];
    if (first) return `${first[0]}: ${Array.isArray(first[1]) ? first[1][0] : String(first[1])}`;
  }
  return `Request failed (${err.response?.status ?? "network"})`;
}

const toSummary = (item: OutboxItem): OutboxSummary => ({
  id: item.id,
  label: item.label,
  method: item.method,
  url: item.url,
  createdAt: item.createdAt,
  attempts: item.attempts,
  error: item.error,
  failed: item.failed,
});

export async function refreshOutbox() {
  try {
    const items = await idb.getAll<OutboxItem>("outbox");
    items.sort((a, b) => a.createdAt - b.createdAt);
    setNetworkState({ outbox: items.map(toSummary) });
  } catch {
    /* IndexedDB unavailable - nothing queued */
  }
}

export async function enqueue(config: InternalAxiosRequestConfig) {
  const method = (config.method ?? "post").toLowerCase();
  const url = config.url ?? "";
  const item: OutboxItem = {
    id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    label: describe(method, url),
    method,
    url,
    params: config.params,
    body: serializeBody(config),
    createdAt: Date.now(),
    attempts: 0,
  };
  await idb.put("outbox", item);
  await refreshOutbox();
  return item;
}

/** Replay queued changes in the order they were made. */
export async function syncOutbox({ silent = false } = {}) {
  if (running || !client) return { synced: 0, failed: 0 };
  if (typeof navigator !== "undefined" && !navigator.onLine) return { synced: 0, failed: 0 };

  let items: OutboxItem[];
  try {
    items = (await idb.getAll<OutboxItem>("outbox")).filter((i) => !i.failed).sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return { synced: 0, failed: 0 };
  }
  if (!items.length) return { synced: 0, failed: 0 };

  running = true;
  setNetworkState({ syncing: true });
  let synced = 0;
  let failed = 0;

  try {
    for (const item of items) {
      const { data, headers } = rebuildBody(item.body);
      try {
        await client.request({ method: item.method, url: item.url, params: item.params, data, headers, yosReplay: true });
        await idb.delete("outbox", item.id);
        synced++;
      } catch (e) {
        const err = e as AxiosError<Record<string, unknown>>;
        if (!err.response) {
          markUnreachable();
          break; // still can't reach the server - keep the rest in order
        }
        const attempts = item.attempts + 1;
        const permanent = err.response.status < 500 || attempts >= MAX_ATTEMPTS;
        await idb.put("outbox", { ...item, attempts, error: errorMessage(err), failed: permanent });
        if (!permanent) break; // server hiccup - retry later without skipping ahead
        failed++;
      }
    }
  } finally {
    running = false;
    await refreshOutbox();
    setNetworkState({ syncing: false, lastSyncAt: synced ? Date.now() : getNetworkState().lastSyncAt });
  }

  if (synced) {
    window.dispatchEvent(new CustomEvent(DATA_SYNCED_EVENT, { detail: { synced } }));
    if (!silent) toast.success(`${synced} offline change${synced === 1 ? "" : "s"} synced`);
  }
  if (failed && !silent) {
    toast.error(`${failed} change${failed === 1 ? "" : "s"} couldn't be synced. Open the sync panel to review.`);
  }
  return { synced, failed };
}

export async function retryOutboxItem(id: string) {
  const item = await idb.get<OutboxItem>("outbox", id);
  if (!item) return;
  await idb.put("outbox", { ...item, failed: false, attempts: 0, error: undefined });
  await refreshOutbox();
  return syncOutbox();
}

export async function discardOutboxItem(id: string) {
  await idb.delete("outbox", id);
  await refreshOutbox();
}

/** Remove everything stored on this device (used on sign-out). */
export async function clearOfflineData() {
  try {
    await Promise.all([idb.clear("outbox"), idb.clear("responses")]);
  } catch {
    /* ignore */
  }
  await refreshOutbox();
}
