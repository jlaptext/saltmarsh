// Service worker: offline-capable app shell (stale-while-revalidate). API traffic is never cached.
const VERSION = 'saltmarsh-v1.3.0-saltmarsh-book';
const SHELL = ['./', 'index.html', 'config.js', 'css/app.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/main.js', 'js/app.js', 'js/net.js', 'js/ui/dom.js', 'js/ui/art.js', 'js/ui/audio.js', 'js/ui/dice.js', 'js/ui/wizard.js', 'js/ui/adventure.js', 'js/ui/sheet.js', 'js/ui/inventory.js', 'js/ui/spells.js', 'js/ui/map.js', 'js/ui/journal.js', 'js/ui/party.js', 'js/ui/settings.js',
  'js/rules/data.js', 'js/rules/items.js', 'js/rules/spells.js', 'js/rules/monsters.js', 'js/rules/engine.js', 'js/rules/combat.js', 'js/rules/glossary.js', 'js/rules/sources.js', 'js/rules/expansions.js', 'js/rules/saltmarsh.js', 'js/rules/ships.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.includes('/api/')) return;
  const sameOrigin = url.origin === location.origin; const font = /fonts\.(googleapis|gstatic)\.com/.test(url.host);
  if (!sameOrigin && !font) return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const cached = await cache.match(e.request);
    const net = fetch(e.request).then(r => { if (r.ok && (sameOrigin || font)) cache.put(e.request, r.clone()); return r; }).catch(() => cached);
    return url.pathname.endsWith('config.js') ? (net || cached) : (cached || net);
  }));
});
