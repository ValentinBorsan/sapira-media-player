const cacheName = "sapira-player-shell-audio100rc3-radio-ui1-silence-rc4-hybrid21-motion11-motion12-reactive13-ps10-artwork-studio-20-artwork-layers-21-docs-edit-recovery-1-neon30-rocksync31-audiolab-pro-1-plugins-1";
const shell = [
  "./artwork-motion/personal-studio.js?v=f8487accd4ec",
  "./artwork-motion/personal-studio.css?v=c4aca7683f39",
  "./artwork-motion/reactive-art.js?v=787660960bc3",
  "./artwork-motion/rock-neon.webp",
  "./artwork-motion/funk-neon.webp",
  "./artwork-motion/dance-neon.webp", "./artwork-motion/glass-neon.webp",

  "./artwork-motion/genre-motion.css?v=70f344f19409",

  "./",
  "./player.css?v=audiolab-pro-1",
  "./radio-compact.css?v=1",
  "./plugins.css?v=plugins-1",
  "./local-editors.js?v=52ec1e1414",
  "./storage.js?v=b5535ac44a",
  "./media-details.js?v=d7c52f611c",
  "./photo.js?v=85dd260ac5",
  "./media-lists.js?v=394e4991a5",
  "./smart-queue.js?v=b37e97bd69",
  "./sapira-radio-engine.js?v=hybrid21",
  "./player.js?v=podcast-stage-1",
  "./pro-features.js?v=6541079a7c",
  "./fun-features.js?v=1212c139d7",
  "./studio-features.js?v=02e969c06a",
  "./desktop-ergonomics.js?v=63097f7918",
  "./artworks-motion.js?v=jamendo-motion-1",
  "./radio-hub.js?v=100rc1",
  "./radio-compact.js?v=1",
  "./jamendo.js?v=3e8584ec2088",
  "./backup.js?v=backup-ui-2",
  "./pdf-reader.js?v=14ee8d5b45",
  "./vendor/pdfjs-5.6.205/pdf.min.mjs",
  "./vendor/pdfjs-5.6.205/pdf.worker.min.mjs",
  "./library.js?v=docs-edit-recovery-1",
  "./audio-lab.js?v=audiolab-pro-1",
  "./cinema.js?v=f7cb76a5a5d5",
  "./cinema-plus.js?v=295355d2ed",
  "./podcast.js?v=podcast-stage-3",
  "./adaptive-interface.js?v=a82cc016ff",
  "./final-refinement.js?v=ffcd74dc2c",
  "./simple-player.js?v=plugins-1",
  "./plugins.js?v=plugins-1",
  "./manifest.webmanifest",
  "./sapira.svg",
  "./icon-192.png",
  "./icon-512.png"
].map((path) => new URL(path, self.location.href).href);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.addAll(shell.map(url => new Request(url, { cache: "no-store" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter(
              (name) =>
                name.startsWith("sapira-player-shell-") && name !== cacheName,
            )
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Accept activation messages from older clients during migration.
self.addEventListener("message", event => {
  if (event.data?.type === "SAPIRA_ACTIVATE") event.waitUntil(self.skipWaiting());
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  const scope = new URL(self.registration.scope);
  const navigation = event.request.mode === "navigate" && url.origin === scope.origin &&
    (url.pathname === scope.pathname || url.pathname === scope.pathname + "index.html");
  const pdfAssets=new URL('./vendor/pdfjs-5.6.205/',scope);
  if(url.origin===scope.origin && url.pathname.startsWith(pdfAssets.pathname) &&
      /^(?:cmaps|standard_fonts|wasm|iccs)\/[\w.-]+$/.test(url.pathname.slice(pdfAssets.pathname.length))){
    event.respondWith((async()=>{
      let cache;
      try {cache=await caches.open(cacheName);const hit=await cache.match(event.request);if(hit)return hit;} catch {}
      const response=await fetch(event.request);
      if(cache && response.ok){try{await cache.put(event.request,response.clone());}catch{}}
      return response;
    })());
    return;
  }
  if (!navigation && !shell.includes(url.href)) return;
  event.respondWith((async () => {
    const key = navigation ? new URL("./", self.registration.scope).href : event.request;
    // Revalidate scripts and styles; always request the document from the origin.
    let response;
    try {
      response = await fetch(event.request, {cache:navigation ? 'no-store' : 'no-cache'});
      if (response.status < 500) return response;
    } catch { /* Disconnected: use the last fully installed shell. */ }
    try {
      const cache = await caches.open(cacheName);
      const cached = await cache.match(key);
      if (cached) return cached;
    } catch { /* Storage can be disabled or evicted. */ }
    return response || Response.error();
  })());
});
