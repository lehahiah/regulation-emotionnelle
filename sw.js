'use strict';
const CACHE='point-ancrage-v3-1';const ASSETS=['./','./index.html','./style.css','./app.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('point-ancrage-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const req=event.request;if(req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;const path=new URL(req.url).pathname;const known=ASSETS.some(asset=>new URL(asset,self.registration.scope).pathname===path);if(req.mode==='navigate'){event.respondWith(caches.match(new URL('./index.html',self.registration.scope).href).then(r=>r||fetch(req)));return}if(known)event.respondWith(caches.match(req).then(r=>r||fetch(req)))});
