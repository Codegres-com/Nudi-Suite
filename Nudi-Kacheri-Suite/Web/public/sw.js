/**
 * Offline use. Files of the site are kept in the browser once they were used, and all of them
 * when the page asks for it ("download"). The build fills in VERSION from the files' contents;
 * a new version takes over once every tab of the old one is closed, so the two never mix.
 */
const VERSION = "__VERSION__";
const CACHE = `nudi-${VERSION}`;
const READY = "/offline-ready";

async function store(cache, path) {
  if (await cache.match(path)) return;
  const response = await fetch(path, { cache: "no-cache" });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  // Hosts may redirect /x/index.html to /x/; browsers refuse a redirected answer for a page, so keep a plain copy
  await cache.put(path, response.redirected ? new Response(response.body, { headers: response.headers }) : response);
}

/** Fetches every file of the site, a few at a time; continues where an earlier try stopped. */
async function download(report = () => {}) {
  const cache = await caches.open(CACHE);
  const { files, bytes } = await (await fetch("/offline.json", { cache: "no-cache" })).json();
  const queue = [...files];
  let done = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let file; (file = queue.shift()); ) {
      await store(cache, file.path);
      done += file.bytes;
      report(done / bytes);
    }
  }));
  await cache.put(READY, new Response("yes"));
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    // Someone who prepared an earlier version for offline use keeps that with this one
    if (await caches.match(READY)) await download();
    else await store(await caches.open(CACHE), "/");
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith("nudi-") && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  const [port] = event.ports;
  if (event.data !== "download" || !port) return;
  event.waitUntil(download((part) => port.postMessage({ part }))
    .then(() => port.postMessage({ ready: true }), (error) => port.postMessage({ error: String(error) })));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  // Queries only carry settings (?draft=, the editor's options): the file is the same
  const path = request.mode === "navigate" && url.pathname === "/index.html" ? "/" : decodeURI(url.pathname);
  if (["/sw.js", "/offline.json", READY].includes(path)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const kept = await cache.match(path);
    if (kept) return kept;
    const response = await fetch(request);
    if (response.status === 200 && response.type === "basic") event.waitUntil(cache.put(path, response.clone()));
    return response;
  })());
});
