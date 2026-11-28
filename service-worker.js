const CACHE_NAME = "fintrack-expense-v18.3";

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
  // Cache each asset on its own so one failed CDN request cannot block install
  e.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((c) =>
        Promise.all(APP_SHELL.map((url) => c.add(url).catch(() => null))),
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
  const host = new URL(e.request.url).hostname;
  if (
    host.endsWith("googletagmanager.com") ||
    host.endsWith("google-analytics.com") ||
    host.endsWith("analytics.google.com")
  )
    return; // analytics goes straight to the network

  // Pages: network first, cached copy when offline
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, copy));
          return res;
        })
        .catch(() =>
          caches
            .match(e.request, { ignoreSearch: true })
            .then((r) => r || caches.match("/index.html")),
        ),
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
      return cached || fresh;
    }),
  );
});
