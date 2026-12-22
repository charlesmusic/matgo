/* 맞고 오프라인 캐시: 항상 네트워크 먼저(새 버전 바로 반영), 끊겼을 때만 저장본 사용 */
const CACHE='matgo-v12';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  e.respondWith(fetch(r).then(res=>{
    if(res.ok){const c=res.clone();caches.open(CACHE).then(k=>k.put(r,c))}
    return res;
  }).catch(()=>caches.match(r,{ignoreSearch:true})));
});
