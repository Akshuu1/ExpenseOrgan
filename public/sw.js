// Keeps the app usable offline, and receives bills shared from other apps.
const CACHE = "ownly-v1";
const INBOX = "ownly-inbox";
const BASE = new URL(self.registration.scope).pathname; // "/" or "/repo-name/"

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== INBOX).map((k) => caches.delete(k)))).then(() => self.clients.claim())),
);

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
  const save = (r) => {
    if (r.ok) {
      const copy = r.clone();
      e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
    }
    return r;
  };
  // Hashed build files and the reading engine never change: use the saved copy. Pages: newest first.
  const fixed = url.pathname.startsWith(`${BASE}_next/static/`) || url.pathname.startsWith(`${BASE}vendor/`);
  e.respondWith(
    fixed
      ? caches.match(e.request).then((hit) => hit ?? fetch(e.request).then(save))
      : fetch(e.request).then(save).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error()),
  );
});
