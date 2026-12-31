const openDb=()=>new Promise((ok,no)=>{const r=indexedDB.open('altamer-accounts',1);
  r.onupgradeneeded=()=>{for(const s of ['docs','base','blobs','img','meta'])r.result.createObjectStore(s)};
  r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();ok(r.result)};r.onerror=()=>no(r.error);r.onblocked=()=>no(new Error('blocked'))});
