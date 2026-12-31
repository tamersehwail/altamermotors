/* Built by offline-src/build.mjs. Serves the whole app from the phone; never needs the network after install. */
const V='altamer-offline-c93aaedcf36e',FILES=["./","fonts/fonts.css","fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2","fonts/ibm-plex-sans-arabic-arabic-500-normal.woff2","fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2","fonts/ibm-plex-sans-arabic-arabic-700-normal.woff2","fonts/ibm-plex-sans-arabic-latin-400-normal.woff2","fonts/ibm-plex-sans-arabic-latin-500-normal.woff2","fonts/ibm-plex-sans-arabic-latin-600-normal.woff2","fonts/ibm-plex-sans-arabic-latin-700-normal.woff2","icon-192.png","icon-512.png","img/brand.jpg","lib/jspdf.umd.min.js","lib/xlsx.full.min.js","manifest.webmanifest","maskable-512.png","offline.js"],PRIV=/\/img\/(fajr|fajr-head|logo|map-head|ministry)\.jpg$/;
const openDb=()=>new Promise((ok,no)=>{const r=indexedDB.open('altamer-accounts',1);
  r.onupgradeneeded=()=>{for(const s of ['docs','base','blobs','img','meta'])r.result.createObjectStore(s)};
  r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result)};r.onerror=()=>no(r.error);r.onblocked=()=>no(new Error('blocked'))});

const idbGet=async(st,k)=>{const d=await openDb();try{return await new Promise((ok,no)=>{const r=d.transaction(st).objectStore(st).get(k);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}finally{d.close()}};
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('altamer-offline-')&&k!==V)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('message',e=>{if(e.data==='skip')self.skipWaiting()});
const local=async(st,k,req)=>{const b=await idbGet(st,k).catch(()=>null);if(!b)return new Response('',{status:404});
  const type=/^(image\/(?!svg)|video\/|audio\/|application\/pdf$)/.test(b.type)?b.type:'application/octet-stream',h={'content-type':type,'x-content-type-options':'nosniff','accept-ranges':'bytes'};
  const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range')||'');
  if(m&&(m[1]||m[2])){const n=b.size,s=m[1]?+m[1]:Math.max(0,n-m[2]),x=m[1]&&m[2]?Math.min(+m[2],n-1):n-1;if(s>=n||s>x)return new Response('',{status:416,headers:{'content-range':'bytes */'+n}});
    return new Response(b.slice(s,x+1),{status:206,headers:{...h,'content-range':`bytes ${s}-${x}/${n}`,'content-length':String(x-s+1)}})}
  return new Response(b,{headers:h})};
self.addEventListener('fetch',e=>{const u=new URL(e.request.url),sc=new URL(self.registration.scope);
  if(e.request.method!=='GET'||u.origin!==sc.origin||!u.pathname.startsWith(sc.pathname))return;
  const p=u.pathname.slice(sc.pathname.length);
  if(p.startsWith('_blob/')){e.respondWith(local('blobs',p.slice(6),e.request));return}
  if(PRIV.test(u.pathname)){e.respondWith(local('img',p.slice(4,-4),e.request));return}
  e.respondWith(caches.open(V).then(c=>c.match(e.request.mode==='navigate'?'./':e.request,{ignoreSearch:true})).then(r=>r||fetch(e.request)))});
