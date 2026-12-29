/* Najpierw sieć, a bez internetu ostatnia zapisana wersja. */
const CACHE='panel-v3',FILES=['./','css/style.css','icon.svg','manifest.webmanifest',...['common','hidpp','hyperx','keys','mouse','mice/core',...['steelseries','asus','roccat','razer','sinowealth','compx','corsair-hyperx','other'].map(f=>'mice/'+f),'mouse-generic','headset','app'].map(f=>'js/'+f+'.js')];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('panel-')&&n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();e.waitUntil(caches.open(CACHE).then(k=>k.put(e.request,c)))}return r}).catch(async()=>await caches.match(e.request)||Response.error()))});
