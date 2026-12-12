// Siempre lo último de internet; la copia guardada solo sirve sin conexión
const CACHE = 'lf-1';
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const clave = url.origin + url.pathname;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(clave, copia))); }
    return r;
  }).catch(async () => (await caches.match(clave)) || Response.error()));
});
