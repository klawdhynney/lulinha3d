const CACHE_VERSION = 'pedrinho3d-my3w0wqg';
const PRECACHE_URLS = [
  "./",
  "./assets/babylon-CEqYx7Uz.js",
  "./assets/index-CMA38sa6.css",
  "./assets/index-D8hIFH-i.js",
  "./favicon.png",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512-maskable.png",
  "./icons/icon-512.png",
  "./icons/pedrinho-badge.png",
  "./images/splash-sertao.webp",
  "./index.html",
  "./manifest.webmanifest",
  "./meshopt_decoder.js",
  "./models/asa_branca.glb",
  "./models/boca_preta.glb",
  "./models/bode.glb",
  "./models/burro.glb",
  "./models/carcara.glb",
  "./models/carroca_lendaria.glb",
  "./models/cascavel.glb",
  "./models/cavalo_branco.glb",
  "./models/env_barrel_jar.glb",
  "./models/env_coroa.glb",
  "./models/env_house.glb",
  "./models/env_ipe.glb",
  "./models/env_juazeiro.glb",
  "./models/env_mandacaru.glb",
  "./models/env_palma.glb",
  "./models/env_xiquexique.glb",
  "./models/escorpiao.glb",
  "./models/jararaca.glb",
  "./models/jararaca_enrolada.glb",
  "./models/jumento_branco.glb",
  "./models/lulinha.glb",
  "./models/lulinha_v2.glb",
  "./models/mochila_nordeste.glb",
  "./models/obs_branch.glb",
  "./models/obs_cactus_low.glb",
  "./models/obs_hole.glb",
  "./models/obs_mandacaru.glb",
  "./models/obs_porteira.glb",
  "./models/obs_rock.glb",
  "./models/pu_acaraje.glb",
  "./models/pu_dende.glb",
  "./models/pu_dog.glb",
  "./models/pu_doubleJump.glb",
  "./models/pu_fruit.glb",
  "./models/pu_magnet.glb",
  "./models/pu_milk.glb",
  "./models/pu_mount.glb",
  "./models/pu_shield.glb",
  "./models/pu_turbo.glb",
  "./models/pu_water.glb",
  "./models/tatu.glb",
  "./models/vaca.glb"
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => Promise.all(
        PRECACHE_URLS.map((url) => cache.add(url).catch(() => null))
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (
    url.pathname.includes('/@') ||
    url.pathname.includes('/node_modules/') ||
    url.pathname.includes('/src/') ||
    url.searchParams.has('t') ||
    url.searchParams.has('v')
  ) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html').then((res) => res || caches.match('./')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
