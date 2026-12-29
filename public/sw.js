// Keeps the app usable offline, and receives bills shared from other apps.
// The page registers sw.js?build=...&engine=..., so every new version of the app installs a new worker.
const asked = new URL(location).searchParams;
const CACHE = `ownly-app-${asked.get("build")}`;
const ENGINE = `ownly-engine-${asked.get("engine")}`; // the reading engines, about 40 MB: kept until they really change
const INBOX = "ownly-inbox";
const BASE = new URL(self.registration.scope).pathname; // "/" or "/repo-name/"

const PAGES = ["", "privacy/", "home/", "add/", "review/", "transactions/", "transactions/view/", "transactions/edit/", "products/", "products/view/", "products/edit/", "recurring/", "reports/", "import/", "settings/"];

// Save every page and the scripts it needs, so the app opens offline after one visit.
async function precache() {
  const cache = await caches.open(CACHE);
  const files = new Set();
  await Promise.allSettled(PAGES.map(async (p) => {
    const res = await fetch(BASE + p, { cache: "no-cache" });
    if (!res.ok) return;
    for (const m of (await res.clone().text()).matchAll(/(?:src|href)="([^"]*\/_next\/static\/[^"]+)"/g)) files.add(m[1].replaceAll("&amp;", "&"));
    await cache.put(BASE + p, res);
  }));
  await Promise.allSettled([...files].map((f) => cache.add(f)));
}

self.addEventListener("install", (e) => e.waitUntil(precache().then(() => self.skipWaiting())));
// Keep the version before this one too: a tab that is still open may need its files.
async function tidy() {
  const names = (await caches.keys()).filter((k) => k !== CACHE && k !== ENGINE && k !== INBOX);
  const last = names.filter((k) => !k.startsWith("ownly-engine-")).at(-1);
  await Promise.all(names.filter((k) => k !== last).map((k) => caches.delete(k)));
}
self.addEventListener("activate", (e) => e.waitUntil(tidy().then(() => self.clients.claim())));

async function receive(request) {
  const files = (await request.formData()).getAll("bills").filter((f) => f instanceof File && f.size);
  const inbox = await caches.open(INBOX);
  await Promise.all(files.map((f, i) => inbox.put(`${BASE}inbox/${Date.now()}-${i}`, new Response(f, { headers: { "content-type": f.type, "x-name": encodeURIComponent(f.name) } }))));
  return Response.redirect(`${BASE}add/?shared=1`, 303);
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (e.request.method === "POST" && url.pathname === `${BASE}share/`) return e.respondWith(receive(e.request));
  if (e.request.method !== "GET") return;
  if (url.pathname === `${BASE}version.json` || url.pathname.startsWith("/_vercel/")) return; // always asked fresh
  const engine = url.pathname.startsWith(`${BASE}vendor/`);
  const fixed = engine || url.pathname.startsWith(`${BASE}_next/static/`);
  const key = fixed ? e.request : url.origin + url.pathname; // one copy per page, whichever record it shows
  const cache = caches.open(engine ? ENGINE : CACHE);
  const saved = async () => {
    try {
      return (await (await cache).match(key)) ?? (engine ? undefined : await caches.match(key));
    } catch {
      return undefined; // the browser refuses storage: go on without it
    }
  };
  const fresh = async () => {
    const r = await fetch(e.request);
    if (r.ok && !r.redirected) {
      const copy = r.clone();
      e.waitUntil(cache.then((c) => c.put(key, copy)).catch(() => {})); // no space left: still works online
    }
    return r;
  };
  // Hashed build files and the reading engine never change: use the saved copy. Pages: newest first.
  e.respondWith(fixed ? saved().then((hit) => hit ?? fresh()) : fresh().catch(async () => (await saved()) ?? Response.error()));
});
