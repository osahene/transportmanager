/* YOS Transport Manager - service worker.
 *
 * Keeps the app shell usable on poor or no connectivity:
 *  - /_next/static/* (content-hashed): cache-first
 *  - pages (HTML) and RSC payloads: network-first, falling back to the last copy
 *  - images & fonts: stale-while-revalidate (car photos included)
 * Business data (API responses) is cached separately in IndexedDB by the app.
 */
const VERSION = "v1";
const STATIC_CACHE = `yos-tm-static-${VERSION}`;
const PAGE_CACHE = `yos-tm-pages-${VERSION}`;
const IMAGE_CACHE = `yos-tm-images-${VERSION}`;
const OFFLINE_URL = "/offline";
const MAX_IMAGES = 120;

// Screens pre-cached at install so they open offline even if never visited.
const APP_ROUTES = [
  "/dashboard",
  "/dashboard/bookings",
  "/dashboard/bookings/new",
  "/dashboard/cars",
  "/dashboard/customers",
  "/dashboard/maintenance",
  "/dashboard/staff",
  "/dashboard/settings",
  "/login",
  OFFLINE_URL,
];

const ASSET_RE = /\/_next\/static\/[^"'\s)]+/g;

async function precacheRoute(route, pageCache, staticCache) {
  const res = await fetch(route, { credentials: "same-origin", cache: "no-store" });
  if (!res.ok || res.redirected) return;
  const html = await res.clone().text();
  await pageCache.put(route, res);
  const assets = Array.from(new Set(html.match(ASSET_RE) || []));
  await Promise.allSettled(assets.map((url) => staticCache.add(url)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const [pageCache, staticCache] = await Promise.all([caches.open(PAGE_CACHE), caches.open(STATIC_CACHE)]);
      await Promise.allSettled(APP_ROUTES.map((r) => precacheRoute(r, pageCache, staticCache)));
      await Promise.allSettled(
        ["/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"].map((u) => staticCache.add(u))
      );
      // First install activates immediately; updates wait for the user (see SKIP_WAITING).
      if (!self.registration.active) await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, PAGE_CACHE, IMAGE_CACHE]);
      const names = await caches.keys();
      await Promise.all(names.filter((n) => !keep.has(n)) /* also drops the old Serwist caches */.map((n) => caches.delete(n)));
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

const isRsc = (request, url) => request.headers.get("RSC") === "1" || url.searchParams.has("_rsc");

/** RSC payload URLs carry a random ?_rsc= token; key them by path only. */
function rscKey(url) {
  return `${url.origin}${url.pathname}?__rsc`;
}

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  if (keys.length > max) await Promise.all(keys.slice(0, keys.length - max).map((k) => cache.delete(k)));
}

async function networkFirstPage(event, url) {
  const cache = await caches.open(PAGE_CACHE);
  try {
    const preload = await event.preloadResponse;
    const res = preload || (await fetch(event.request));
    if (res.ok && !res.redirected) cache.put(url.pathname, res.clone());
    return res;
  } catch {
    return (
      (await cache.match(url.pathname)) ||
      (await cache.match(OFFLINE_URL)) ||
      new Response("You are offline.", { status: 503, headers: { "Content-Type": "text/plain" } })
    );
  }
}

async function networkFirstRsc(request, url) {
  const cache = await caches.open(PAGE_CACHE);
  const key = rscKey(url);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(key, res.clone());
    return res;
  } catch {
    const cached = await cache.match(key);
    // Without a cached payload, fail so Next.js falls back to a full page load (served from cache).
    return cached || Response.error();
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  const network = fetch(request)
    .then((res) => {
      if (res.ok || res.type === "opaque") {
        cache.put(request, res.clone());
        if (cacheName === IMAGE_CACHE) trimCache(IMAGE_CACHE, MAX_IMAGES);
      }
      return res;
    })
    .catch(() => hit);
  return hit || network;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // Cross-origin: only cache images (e.g. car photos from the media CDN). API calls pass through.
  if (url.origin !== self.location.origin) {
    if (request.destination === "image") event.respondWith(staleWhileRevalidate(request, IMAGE_CACHE));
    return;
  }

  if (url.pathname === "/sw.js") return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(event, url));
    return;
  }

  if (isRsc(request, url)) {
    event.respondWith(networkFirstRsc(request, url));
    return;
  }

  if (["image", "font", "style", "script"].includes(request.destination) || url.pathname.startsWith("/icons/")) {
    event.respondWith(staleWhileRevalidate(request, request.destination === "image" ? IMAGE_CACHE : STATIC_CACHE));
  }
});
