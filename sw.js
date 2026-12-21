// Funciona sem internet e abre na hora: o app sai do que está guardado no aparelho e
// a versão nova é baixada em segundo plano (vale a partir da próxima abertura).
// Imagens são guardadas na primeira vez que aparecem.
const VERSION = 'treino-v14';
const IMG = 'treino-img-v2';
const SHELL = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'js/app.js', 'js/catalog.js', 'js/logic.js', 'js/parse.js',
  'js/store.js', 'js/sync.js', 'icons/icon-180.png', 'icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== IMG).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Busca na rede com limite de tempo (sinal fraco na academia não pode travar nada).
function fetchWithTimeout(req, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  return fetch(req, { signal: ctl.signal }).finally(() => clearTimeout(t));
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // Apps Script vai direto para a rede
  if (url.pathname.includes('/img/ex/')) {
    e.respondWith(caches.open(IMG).then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) c.put(e.request, res.clone());
      return res;
    }));
    return;
  }
  // app: responde do cache na hora. Versão nova chega inteira, quando este arquivo muda (VERSION):
  // o navegador baixa o sw.js novo, que guarda todos os arquivos de uma vez (nunca mistura versões).
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetchWithTimeout(e.request, 8000);
      if (res.ok) c.put(e.request, res.clone());
      return res;
    } catch {
      return (e.request.mode === 'navigate' && (await c.match('index.html'))) || Response.error();
    }
  }));
});
