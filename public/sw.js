/* outchoke.lol service worker — installability + minimal offline shell.
   NEVER touches /api/* — SSE and money paths stay untouched.
   The app lives under a base path (/outchoke); every path here is derived
   from the registration scope, so this file holds no hardcoded prefix. */
const BASE = new URL(self.registration.scope).pathname.replace(/\/$/, ""); // "/outchoke"
const CACHE = "outchoke-shell-v2";
const HOME = `${BASE}/`;
const SHELL = [HOME];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;
  if (!url.pathname.startsWith(`${BASE}/`) && url.pathname !== BASE) return;
  const path = url.pathname.slice(BASE.length) || "/";
  if (path.startsWith("/api/")) return;

  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(HOME, copy));
          return res;
        })
        .catch(() =>
          caches.match(HOME).then((hit) => hit || Response.error())
        )
    );
    return;
  }

  const cacheFirst =
    path.startsWith("/_next/static/") ||
    path.startsWith("/icons/") ||
    path === "/icon" ||
    path === "/apple-icon" ||
    path.startsWith("/_next/image");

  if (cacheFirst && event.request.method === "GET") {
    event.respondWith(
      caches.match(event.request).then(
        (hit) =>
          hit ||
          fetch(event.request).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, copy));
            return res;
          })
      )
    );
  }
});

// ── deploy watchdog ──────────────────────────────────────────────────────────
// The ONLY survivor across old documents. Tabs running yesterday's bundle
// have no self-invalidation code, so the SW drags them forward: poll the
// board's deploy stamp; on change, navigate every open tab onto its URL.
let deploySha = null;
setInterval(async () => {
  try {
    const res = await fetch(`${BASE}/api/projects`, { cache: "no-store" });
    const sha = res.headers.get("x-deploy-id");
    if (!sha) return;
    if (deploySha && deploySha !== sha) {
      const clientsList = await self.clients.matchAll({ type: "window" });
      clientsList.forEach((c) => c.navigate(c.url));
    }
    deploySha = sha;
  } catch {
    /* offline — retry next tick */
  }
}, 60_000);
