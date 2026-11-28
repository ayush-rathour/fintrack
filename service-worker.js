const CACHE_NAME = "fintrack-expense-v19.0";

const APP_SHELL = [
  "/",
  "/index.html",
  "/transactions.html",
  "/insights.html",
  "/analytics.html",
  "/settings.html",
  "/css/styles.css",
  "/js/shell.js",
  "/js/script.js",
  "/js/home.js",
  "/manifest.json",
  "/assets/icons/icon.png",
  "https://cdn.jsdelivr.net/npm/chart.js",
  "https://cdn.jsdelivr.net/npm/@phosphor-icons/web@2.1.1/src/duotone/style.css",
  "https://cdn.jsdelivr.net/npm/@phosphor-icons/web@2.1.1/src/duotone/Phosphor-Duotone.woff2",
  "https://cdn.jsdelivr.net/npm/@phosphor-icons/web@2.1.1/src/bold/style.css",
  "https://cdn.jsdelivr.net/npm/@phosphor-icons/web@2.1.1/src/bold/Phosphor-Bold.woff2",
  "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.4.0/jspdf.umd.min.js",
  "https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.25/jspdf.plugin.autotable.min.js",
  "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Figtree:wght@400..800&display=swap",
];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  // Cache each asset on its own so one failed request cannot block install.
  // Same-origin files bypass the HTTP cache so a new version never precaches
  // stale copies. Redirected responses are skipped (they cannot be served
  // to a navigation request).
  e.waitUntil(
    caches.open(CACHE_NAME).then((c) =>
      Promise.all(
        APP_SHELL.map((url) => {
          const sameOrigin = url.startsWith("/");
          return fetch(url, sameOrigin ? { cache: "reload" } : undefined)
            .then((res) => {
              if (res && (res.ok || res.type === "opaque") && !res.redirected)
                return c.put(url, res);
            })
            .catch(() => null);
        }),
      ),
    ),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)),
        ),
      ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  const host = url.hostname;
  if (
    host.endsWith("googletagmanager.com") ||
    host.endsWith("google-analytics.com") ||
    host.endsWith("analytics.google.com")
  )
    return; // analytics goes straight to the network

  // Pages: serve the cached copy instantly (this is what makes page changes
  // feel immediate) and refresh it in the background for next time.
  if (e.request.mode === "navigate") {
    // One cache entry per page, whatever the query string (?source=pwa ...)
    const key = new Request(url.origin + url.pathname);
    e.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(key, { ignoreSearch: true });

        const refresh = fetch(e.request)
          .then((res) => {
            if (res && res.ok && !res.redirected) cache.put(key, res.clone());
            return res;
          })
          .catch(() => null);

        if (cached) {
          e.waitUntil(refresh);
          return cached;
        }
        const res = await refresh;
        return (
          res ||
          (await cache.match("/index.html")) ||
          new Response("Offline", { status: 503 })
        );
      })(),
    );
    return;
  }

  // Assets: cached copy instantly, refreshed in the background
  e.respondWith(
    caches.match(e.request).then((cached) => {
      const fresh = fetch(e.request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() => cached);
      if (cached) {
        e.waitUntil(fresh.catch(() => null));
        return cached;
      }
      return fresh;
    }),
  );
});
