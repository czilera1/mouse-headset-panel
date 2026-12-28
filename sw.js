/* Najpierw sieć, a bez internetu ostatnia zapisana wersja. */
const CACHE='panel-v1',FILES=['./','css/style.css','icon.svg','manifest.webmanifest',...['common','hidpp','hyperx','mouse','headset','app'].map(f=>'js/'+f+'.js')];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();e.waitUntil(caches.open(CACHE).then(k=>k.put(e.request,c)))}return r}).catch(async()=>await caches.match(e.request)||Response.error()))});
