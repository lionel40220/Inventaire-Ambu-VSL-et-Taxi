const CACHE='inventaire-ambulance-v12-classement';
const FILES=['./','./index.html','./style.css','./app.js','./manifest.webmanifest'];
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(FILES);await self.skipWaiting();})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys()){if(key.startsWith('inventaire-ambulance-')&&key!==CACHE)await caches.delete(key);}await self.clients.claim();})()));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  const isAppFile=url.pathname.endsWith('/index.html')||url.pathname.endsWith('/app.js')||url.pathname.endsWith('/');
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if(isAppFile){
      try{const response=await fetch(event.request,{cache:'no-store'});if(response.ok)cache.put(event.request,response.clone());return response;}
      catch(error){return (await cache.match(event.request))||Response.error();}
    }
    const hit=await cache.match(event.request);if(hit)return hit;
    try{const response=await fetch(event.request);if(response.ok)cache.put(event.request,response.clone());return response;}
    catch(error){return (await cache.match('./index.html'))||Response.error();}
  })());
});
