const CACHE_VERSION = 'run3d-mxgmdtb6';
const PRECACHE_URLS = [
  "./",
  "./assets/abstractAudioBus-DhoSm3IM.js",
  "./assets/basisTextureLoader-B4beYfWd.js",
  "./assets/dds.pure-pjhDpdr8.js",
  "./assets/ddsTextureLoader-CLidObwo.js",
  "./assets/envTextureLoader-C9TJKInj.js",
  "./assets/flowGraphCodeExecutionBlock-Cmf5ioPD.js",
  "./assets/flowGraphDebugBlock.pure-DTGiXpwj.js",
  "./assets/flowGraphDelayReferenceBlock-CE-lcuV0.js",
  "./assets/flowGraphEventReferenceBlock-DK7byZg7.js",
  "./assets/flowGraphGLTFDataProvider-Dv-ojT4M.js",
  "./assets/flowGraphObjectReferenceBlock-CpYO4lkV.js",
  "./assets/flowGraphPointerDownEventBlock.pure-SMuWZX7t.js",
  "./assets/flowGraphPointerMoveEventBlock.pure-CsE-QDuJ.js",
  "./assets/flowGraphPointerUpEventBlock.pure-DSAg_hJp.js",
  "./assets/flowGraphUnsupportedInteractivityBlock-B8o62bwh.js",
  "./assets/gaussianSplatting.fragment-BfaAveTl.js",
  "./assets/gaussianSplatting.fragment-D8RSV7BF.js",
  "./assets/gaussianSplatting.vertex-COukh5-f.js",
  "./assets/gaussianSplatting.vertex-Cs1C77-Y.js",
  "./assets/gaussianSplattingVoxel.fragment-CJgj89-V.js",
  "./assets/gaussianSplattingVoxel.fragment-D-0Yw8K2.js",
  "./assets/gaussianSplattingVoxel.vertex-Cd4LAxfa.js",
  "./assets/gaussianSplattingVoxel.vertex-CY7uY1M6.js",
  "./assets/gpuRenderParticles.fragment-CZ6TKIV1.js",
  "./assets/gpuRenderParticles.vertex-nlNzn0pR.js",
  "./assets/gsSortCount.compute-DQfcurR5.js",
  "./assets/gsSortKeys.compute-Dv4dKkf4.js",
  "./assets/gsSortOutput.compute-BQFPaEJv.js",
  "./assets/gsSortScanLocal.compute-CXU-tQuw.js",
  "./assets/gsSortScanSums.compute-EgNNtUXG.js",
  "./assets/gsSortScatter.compute-0hINf8vv.js",
  "./assets/hdrTextureLoader-DTHurygM.js",
  "./assets/iblCopyVoxelBufferToGrid.compute-rWH1S9rg.js",
  "./assets/index-CJtr-FX9.css",
  "./assets/index-CznvU6w9.js",
  "./assets/ktxTextureLoader-BSOqTpaa.js",
  "./assets/lod3D.fragment-CQFZRjQ3.js",
  "./assets/lod3D.fragment-DHakvtnj.js",
  "./assets/mesh.vertexData.functions-CD4JOR2q.js",
  "./assets/meshBlending.fragment-D9f15Qpw.js",
  "./assets/meshBlending.fragment-DvlkjR30.js",
  "./assets/noise.fragment-BeBZDJRC.js",
  "./assets/noise.fragment-Blx-qjHQ.js",
  "./assets/oitFinalSimpleBlend.fragment-DWfzsArt.js",
  "./assets/oitFinalSimpleBlend.fragment-X2b_dPPs.js",
  "./assets/openpbrMaterialLoadingAdapter-Cgik1hhu.js",
  "./assets/pbrMaterialLoadingAdapter-DoNVNdGP.js",
  "./assets/rolldown-runtime-P3Pd_6ND.js",
  "./assets/screenSpaceCurvature.fragment-Cy8r54XC.js",
  "./assets/selection.fragment-CiKCjPNH.js",
  "./assets/selection.fragment-eQ1SbFiP.js",
  "./assets/selection.vertex-CtRUufo4.js",
  "./assets/selection.vertex-DkjcJnm8.js",
  "./assets/selectionOutline.fragment-CB1b_Hz0.js",
  "./assets/selectionOutline.fragment-eO3D5vIN.js",
  "./assets/subSurfaceScattering.fragment-CCFh4qaL.js",
  "./assets/subSurfaceScattering.fragment-DmqUqH37.js",
  "./assets/textureProcessor-DBcuIuTC.js",
  "./assets/textureProcessor.fragment-B8fKDJj9.js",
  "./assets/textureProcessor.fragment-BYe0QjeJ.js",
  "./assets/tgaTextureLoader-CekQG6WB.js",
  "./assets/volumetricLightingBlendVolume.fragment-DQotp49I.js",
  "./assets/volumetricLightingBlendVolume.fragment-DxE6YyY4.js",
  "./assets/volumetricLightingRenderVolume.fragment-B4P3CleH.js",
  "./assets/volumetricLightingRenderVolume.fragment-Dw4i1iyc.js",
  "./assets/volumetricLightingRenderVolume.vertex-BWzQOGCc.js",
  "./assets/volumetricLightingRenderVolume.vertex-KyiQXVB8.js",
  "./assets/webAudioBus-CMYPCtr6.js",
  "./assets/webAudioMainBus-BvlBM79K.js",
  "./favicon.png",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/lulinha-badge.png",
  "./images/splash-sertao.jpg",
  "./index.html",
  "./manifest.webmanifest",
  "./models/lulinha.glb"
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
