import { createHash } from 'node:crypto';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [{
    name: 'offline-game',
    apply: 'build',
    generateBundle(_output, bundle) {
      const files = ['./', './manifest.webmanifest', './realm.webp', './icon-192.png', './icon-512.png',
        ...Object.keys(bundle).map((file) => `./${file}`)];
      const version = createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 12);
      this.emitFile({
        type: 'asset', fileName: 'sw.js', source: `
const key = 'crown-and-shire-${version}';
const home = new URL('./', self.registration.scope).href;
// Files under assets/ carry a content hash in their names, so a copy cached by an earlier release is still exact:
// reuse it rather than download the whole game again. Everything else is fetched fresh.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(key).then((cache) => Promise.all(${JSON.stringify(files)}.map(async (file) => {
    const kept = file.startsWith('./assets/') && await caches.match(file, { ignoreVary: true });
    return kept ? cache.put(file, kept) : cache.add(file);
  }))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((name) => name.startsWith('crown-and-shire-') && name !== key)
    .map((name) => caches.delete(name)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(caches.open(key).then(async (cache) => {
    if (request.mode === 'navigate') {
      // Ask the server every time (no-cache revalidates rather than trusting the browser's copy), so a new
      // release shows on the next load; the cached page is only the offline fallback.
      try { return await fetch(request, { cache: 'no-cache' }); } catch { return await cache.match(home, { ignoreVary: true }) || Response.error(); }
    }
    return await cache.match(request, { ignoreVary: true }) || fetch(request);
  }));
});
`,
      });
    },
  }],
});
