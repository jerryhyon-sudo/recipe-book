/* 인터넷이 되면 새 내용을, 안 되면 저장해 둔 내용을 보여 준다 */
const V='rb-0aa8409cfc',CORE=["./", "manifest.webmanifest", "icon-180.png", "icon-192.png", "GowunBatang-Latin.woff2", "GowunBatang-Regular.woff2", "Pretendard-ExtraBold.woff2", "Pretendard-Regular.woff2", "Pretendard-SemiBold.woff2", "details.json", "pending.json", "photos.json", "recipes.json", "ref.json"];
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('rb-')&&x!=V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!='GET'||u.origin!=location.origin)return;
  const hold=/\.(woff2|jpg|png)$/.test(u.pathname);
  const net=()=>fetch(e.request).then(r=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(V).then(c=>c.put(e.request,k)))}return r});
  e.respondWith(hold?caches.match(e.request).then(r=>r||net()):net().catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode=='navigate'?caches.match('./'):Response.error()))));
});
