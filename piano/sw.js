/* 찰스 피아노 오프라인 저장: 네트워크 먼저, 끊겼을 때만 저장본 */
const CACHE='charles-piano-1',FILES=['./','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)))});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  e.respondWith(fetch(r,{cache:'no-cache'}).then(res=>{
    if(res.ok){const c=res.clone();e.waitUntil(caches.open(CACHE).then(k=>k.put(r,c)))}
    return res;
  }).catch(()=>caches.open(CACHE).then(k=>k.match(r,{ignoreSearch:true})).then(m=>m||Response.error())));
});
