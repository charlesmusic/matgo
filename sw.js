/* 맞고 오프라인 캐시: 항상 네트워크 먼저(no-cache: 브라우저가 붙들고 있는 옛 파일 대신 새 버전 확인), 끊겼을 때만 저장본 사용 */
const CACHE='matgo-v28';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.url.includes('version.js?t='))return;   // 새 버전 확인은 저장하지 않고 서버에 바로 묻는다
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  e.respondWith(fetch(r,{cache:'no-cache'}).then(res=>{
    if(res.ok){const c=res.clone();caches.open(CACHE).then(k=>k.put(r,c))}
    return res;
  }).catch(()=>caches.match(r,{ignoreSearch:true})));
});
