import axios, {
  AxiosError,
  type AxiosAdapter,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import toast from "react-hot-toast";
import { idb } from "./offline/db";
import { enqueue, registerReplayClient } from "./offline/outbox";
import { markReachable, markUnreachable, noteServedFromCache } from "./offline/status";

declare module "axios" {
  interface AxiosRequestConfig {
    /** Internal: request is an outbox replay, never queue it again. */
    yosReplay?: boolean;
    /** Opt out of offline caching / queueing for this request. */
    yosNoOffline?: boolean;
  }
}

/** Requests that must never be cached or queued (auth, OTP, password reset). */
const NEVER_OFFLINE = /^\/?account\//; // session/auth calls must always hit the server

type CachedResponse = { data: unknown; status: number; savedAt: number };

/** Stable key for a GET request: url + sorted params. */
function cacheKey(config: InternalAxiosRequestConfig) {
  const params = config.params
    ? Object.keys(config.params)
        .sort()
        .filter((k) => config.params[k] !== undefined && config.params[k] !== null && config.params[k] !== "")
        .map((k) => `${k}=${encodeURIComponent(String(config.params[k]))}`)
        .join("&")
    : "";
  return `GET ${config.url ?? ""}${params ? `?${params}` : ""}`;
}

/** No response at all = we never reached the server (offline, DNS, refused, CORS). */
const isConnectionError = (err: unknown) =>
  err instanceof AxiosError && !err.response && err.code !== AxiosError.ERR_CANCELED;

function queuedError(config: InternalAxiosRequestConfig) {
  const err = new AxiosError(
    "You're offline. This change has been saved on this device and will sync automatically when the connection returns.",
    "ERR_YOS_QUEUED_OFFLINE",
    config
  );
  return err;
}

export const isQueuedOfflineError = (err: unknown) =>
  (err instanceof AxiosError && err.code === "ERR_YOS_QUEUED_OFFLINE") ||
  (typeof err === "string" && err.startsWith("You're offline. This change has been saved"));

/**
 * All API calls go to this app's own BFF (same origin). It holds the session
 * in httpOnly cookies and forwards to Django - the browser never sees a token.
 */
const $axios = axios.create({ baseURL: "/api/proxy" });

const networkAdapter = axios.getAdapter(axios.defaults.adapter);

/**
 * Offline-first adapter:
 *  - GET: network first; successful responses are saved on the device and
 *    served back when the API can't be reached.
 *  - POST/PUT/PATCH/DELETE while offline: saved to the outbox and replayed
 *    automatically once the connection returns.
 */
const offlineAdapter: AxiosAdapter = async (config) => {
  if (typeof window === "undefined" || config.yosNoOffline || NEVER_OFFLINE.test(config.url ?? "")) {
    return networkAdapter(config);
  }

  const method = (config.method ?? "get").toLowerCase();

  if (method === "get") {
    const key = cacheKey(config);
    try {
      const res = await networkAdapter(config);
      markReachable();
      if (res.status >= 200 && res.status < 300) {
        idb.put("responses", { data: res.data, status: res.status, savedAt: Date.now() } satisfies CachedResponse, key).catch(() => {});
      }
      return res;
    } catch (err) {
      if (!isConnectionError(err)) throw err;
      markUnreachable();
      const cached = await idb.get<CachedResponse>("responses", key).catch(() => undefined);
      if (!cached) throw err;
      noteServedFromCache(cached.savedAt);
      return {
        data: cached.data,
        status: cached.status,
        statusText: "OK (offline copy)",
        headers: { "x-yos-offline-copy": String(cached.savedAt) },
        config,
        request: null,
      } as AxiosResponse;
    }
  }

  if (config.yosReplay) return networkAdapter(config);

  const queue = async () => {
    await enqueue(config);
    toast("Saved offline - will sync when you're back online", { icon: "📥", id: "yos-queued" });
    throw queuedError(config);
  };

  if (typeof navigator !== "undefined" && !navigator.onLine) return queue();

  try {
    const res = await networkAdapter(config);
    markReachable();
    return res;
  } catch (err) {
    // Only queue when the request clearly never reached the server.
    if (err instanceof AxiosError && err.code === AxiosError.ERR_NETWORK && !err.response) {
      markUnreachable();
      return queue();
    }
    throw err;
  }
};

$axios.defaults.adapter = offlineAdapter;
registerReplayClient($axios);

// Session ended (expired, signed out elsewhere, or access revoked): back to sign-in.
$axios.interceptors.response.use(undefined, (error) => {
  if (error instanceof AxiosError && error.response?.status === 401 && typeof window !== "undefined") {
    localStorage.removeItem("yos-tm-user");
    if (!window.location.pathname.startsWith("/login")) {
      window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
    }
  }
  return Promise.reject(error);
});

export default $axios;
