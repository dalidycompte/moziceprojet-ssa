/* Mozice — Service worker PWA (installation sur l'écran d'accueil).
 *
 * Stratégie volontairement prudente pour ne jamais casser le site en ligne :
 * - Les navigations (pages) sont toujours essayées sur le réseau d'abord ;
 *   la page d'accueil mise en cache n'est servie qu'hors ligne.
 * - Les assets statiques déjà servis (JS/CSS/images du même origine) sont
 *   mis en cache au passage et resservis hors ligne.
 * - Aucune requête vers Supabase / API externes, aucun POST n'est intercepté.
 * - Les anciennes versions de cache sont supprimées à l'activation.
 */
const CACHE_NAME = 'mozice-pwa-v1';
const OFFLINE_URL = './';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.add(OFFLINE_URL))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Navigations : réseau d'abord, repli sur la page en cache hors ligne.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(OFFLINE_URL, copy));
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const cached = await cache.match(OFFLINE_URL, { ignoreSearch: true });
          if (cached) return cached;
          throw new Error('Hors ligne et aucune page en cache');
        }),
    );
    return;
  }

  // Assets statiques du même origine uniquement (jamais Supabase ni le Worker média).
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/rest/') || url.pathname.includes('/auth/')) return;

  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
