// Keeps Taka working without internet. It only stores the app's own files, never your entries.
const CACHE = "taka-app-1";
const HOME = new URL("./", self.registration.scope).href;

self.addEventListener("install", (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const res = await fetch(HOME, { cache: "no-store" });
      if (!res.ok) throw new Error("app page not available");
      const html = await res.clone().text();
      await cache.put(HOME, res);
      const files = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => new URL(m[1], HOME).href);
      await cache.addAll([...new Set(files)]);
      // Fonts are named inside the stylesheet
      for (const css of files.filter((f) => f.endsWith(".css"))) {
        const text = await (await cache.match(css)).text();
        await cache.addAll([...text.matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)].map((m) => new URL(m[1], css).href));
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith("taka-app-") && k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin || !url.href.startsWith(HOME)) return;
  if (request.mode === "navigate") {
    // Newest page first, saved page when offline. The address is fetched WITHOUT its "?text=",
    // so a message shared into Taka never reaches the web server.
    e.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        try {
          const res = await fetch(HOME);
          if (res.ok) await cache.put(HOME, res.clone());
          return res;
        } catch {
          return (await cache.match(HOME)) || Response.error();
        }
      })()
    );
    return;
  }
  // Built files have a unique name per version, so the saved copy is always right.
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(request);
      if (hit && url.pathname.includes("/assets/")) return hit;
      try {
        const res = await fetch(request);
        if (res.ok) await cache.put(request, res.clone());
        return res;
      } catch {
        return hit || Response.error();
      }
    })()
  );
});
