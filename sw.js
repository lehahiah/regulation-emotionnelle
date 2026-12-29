'use strict';
const CACHE='point-ancrage-v5-0';
const ASSETS=['./','./index.html','./style.css?v=5.0','./app.js?v=5.0','./journal.js?v=5.0','./manifest.webmanifest','./icon-192.png','./icon-512.png','./favicon.ico','./favicon-32.png','./apple-touch-icon.png'];
const scoped=asset=>new URL(asset,self.registration.scope).href;
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(ASSETS.map(asset=>new Request(scoped(asset),{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith('point-ancrage-')&&k!==CACHE).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,u=new URL(req.url);
  if(req.method!=='GET'||u.origin!==self.location.origin)return;
  const navigation=req.mode==='navigate'&&[scoped('./'),scoped('./index.html')].some(path=>new URL(path).pathname===u.pathname);
  if(navigation){
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE);
      try{
        const response=await fetch(req,{cache:'no-cache'});
        if(!response.ok)throw new Error('navigation failed');
        return response;
      }catch{
        const cached=await cache.match(scoped('./index.html'));
        return cached||Response.error();
      }
    })());
    return;
  }
  if(ASSETS.some(asset=>scoped(asset)===u.href)){
    event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(req))||fetch(req)));
  }
});
