/* Offline cache: app files load instantly and work without signal.
   Network-first for pages and scripts (so updates arrive), cache as fallback.
   Server calls (Supabase) are never cached. */
const VERSION='202612302145';
const CACHE='hearthside-'+VERSION;
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['./','./index.html','./hub.css','./hub.js','./room.js','./party.js','./decor.js','./posters.js','./extras.js','./daily.js','./api.js','./sb.js','./games.js','./config.js','./icons/icon-192.png','./icons/icon-512.png']).catch(()=>{})))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.hostname.endsWith('supabase.co')||u.hostname.endsWith('supabase.in'))return;
  /* games shipped before we kept our own copy still ask another site for the sign-in library: hand them ours */
  if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('/@supabase/supabase-js@2/'))return e.respondWith(caches.match('./sb.js',{ignoreSearch:true}).then(m=>m||fetch('./sb.js')).then(m=>m.ok?m:fetch(r)).catch(()=>fetch(r)));
  /* GitHub lets phones reuse a page for 10 minutes; always ask whether there's a newer one */
  e.respondWith((r.mode==='navigate'?fetch(r,{cache:'no-cache'}):fetch(r)).then(res=>{if(res&&res.ok&&(u.origin===location.origin||/jsdelivr|googleapis|gstatic/.test(u.hostname))){const cp=res.clone();caches.open(CACHE).then(c=>c.put(r,cp))}return res})
    .catch(()=>caches.match(r,{ignoreSearch:u.origin===location.origin}).then(m=>m||(r.mode==='navigate'?caches.match('./index.html'):undefined))))});
