// Keeps the whole app on the laptop, so it opens without internet.
// scripts/build-service-worker.mjs fills in the two lists after each build.
const VERSION = '__VERSION__';
const FILES = __FILES__;
// The speech model is 40 MB, so it has its own store and survives app updates.
const MODEL = '__MODEL__';

const APP_STORE = `favor-app-${VERSION}`;
const MODEL_STORE = `favor-model-${MODEL}`;
const FULL_URLS = new Set([...FILES, MODEL].map((file) => new URL(file, location.href).href));

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const app = await caches.open(APP_STORE);
      await app.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })));
      const model = await caches.open(MODEL_STORE);
      if (!(await model.match(MODEL))) await model.add(MODEL);
      await takeOverIfFree();
    })(),
  );
});

// A new version must not change a running talk. It asks every window first, and
// windows that are free load again with the new version. Otherwise it waits, and
// the windows offer again when they are free.
let toReload = [];

async function takeOverIfFree() {
  if (!self.registration.active) return;
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if ((await Promise.all(windows.map(isFree))).includes(false)) return;
  toReload = windows.map(({ id }) => id);
  await self.skipWaiting();
}

function isFree(client) {
  if (new URL(client.url).searchParams.has('projector')) return false;
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }) => resolve(data);
    // Versions before this one do not answer.
    setTimeout(resolve, 2000, true);
    client.postMessage('may-update', [port2]);
  });
}

self.addEventListener('message', (event) => {
  if (event.data === 'update') event.waitUntil(takeOverIfFree());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith('favor-') && name !== APP_STORE && name !== MODEL_STORE) {
          await caches.delete(name);
        }
      }
      await self.clients.claim();
      for (const id of toReload) {
        const client = await self.clients.get(id);
        // Not awaited: the page can load only after this step is done.
        client?.navigate(client.url).catch(() => {});
      }
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  // The projector window has the same page with "?projector=..." after it.
  const isPage = request.mode === 'navigate' && request.url.startsWith(self.registration.scope);
  const url = isPage ? new URL('index.html', self.registration.scope).href : request.url;
  if (!FULL_URLS.has(url)) return;
  event.respondWith(caches.match(url).then((saved) => saved ?? fetch(request)));
});
