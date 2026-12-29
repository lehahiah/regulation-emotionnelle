'use strict';
const VERSION='5.0.1';
const CACHE='point-ancrage-v'+VERSION.replaceAll('.','-');
const ASSETS=['./index.html','./style.css','./app.js','./journal.js','./update.js',
  './manifest.webmanifest','./icon-192.png','./icon-512.png','./favicon.ico','./favicon-32.png','./apple-touch-icon.png']
  .map(asset=>/\.(css|js)$/.test(asset)?asset+'?v='+VERSION:asset);
const scoped=asset=>new URL(asset,self.registration.scope).href;
self.addEventListener('message',event=>{
  if(event.data?.type==='POINT_VERSION')event.ports[0]?.postMessage(VERSION);
});
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(ASSETS.map(asset=>new Request(scoped(asset),{cache:'reload'})));
  // Éviter de basculer si le serveur livre encore la page de la version précédente.
  const page=await cache.match(scoped('./index.html'));
  if(!(await page.text()).includes('src="update.js?v='+VERSION+'"'))throw Error('Version incomplète');
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>/^point-ancrage-v[0-9-]+$/.test(k)&&k!==CACHE).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,u=new URL(req.url);
  if(req.method!=='GET'||u.origin!==self.location.origin)return;
  const navigation=req.mode==='navigate'&&[scoped('./'),scoped('./index.html')].some(path=>new URL(path).pathname===u.pathname);
  if(!navigation&&!ASSETS.some(asset=>scoped(asset)===u.href))return;
  // Une navigation utilise les fichiers de la même version, y compris hors ligne.
  event.respondWith(caches.open(CACHE).then(async cache=>
    (await cache.match(navigation?scoped('./index.html'):req))||fetch(req)));
});
