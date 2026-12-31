/* Offline app: gives the accounts page the same storage calls it uses online, kept in this phone's IndexedDB. */
__CORE__
__IDB__
(()=>{
const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
const rid=()=>Date.now().toString(36)+[...crypto.getRandomValues(new Uint8Array(6))].map(x=>(x%36).toString(36)).join('');
let D=null,M={},B={},meta={};const subs=new Set();
const bc=('BroadcastChannel' in window)?new BroadcastChannel('altamer-accounts'):null;
const tx=(stores,fn)=>new Promise((ok,no)=>{const t=D.transaction(stores,'readwrite',{durability:'strict'});let out;t.oncomplete=()=>ok(out);t.onerror=t.onabort=()=>no(t.error||new Error('storage'));try{out=fn(t)}catch(e){t.abort();no(e)}});
const all=st=>new Promise((ok,no)=>{const s=D.transaction(st).objectStore(st),o={};const c=s.openCursor();c.onsuccess=()=>{const x=c.result;if(!x)return ok(o);o[x.key]=x.value;x.continue()};c.onerror=()=>no(c.error)});
const load=async()=>{M=await all('docs');B=await all('base');meta=await all('meta')};
const ready=(async()=>{D=await openDb();await load();if(!meta.device){meta.device='d-'+rid();await tx(['meta'],t=>t.objectStore('meta').put(meta.device,'device'))}})();
ready.catch(()=>{});
const fire=p=>{subs.forEach(f=>f(p));badge()};
const changed=p=>{fire(p);if(bc)bc.postMessage(1)};
if(bc)bc.onmessage=async()=>{await ready;await load();fire()};

/* ---------- db ---------- */
const MD={fromCache:false,hasPendingWrites:false};
const snap=p=>{const v=clone(M[p]);return {id:p.split('/').pop(),exists:v!==undefined,data:()=>v,metadata:MD}};
const fail=e=>{throw {code:e&&e.name==='QuotaExceededError'?'quota_exceeded':'unavailable',message:e&&e.name==='QuotaExceededError'?'ذاكرة الجوال ممتلئة':'تعذر الحفظ على الجوال'}};
const write=async(p,v)=>{try{await tx(['docs'],t=>{const s=t.objectStore('docs');v===undefined?s.delete(p):s.put(v,p)})}catch(e){fail(e)}if(v===undefined)delete M[p];else M[p]=v;changed(p)};
const deep=(a,b)=>{const o={...a};for(const k in b)o[k]=b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])&&o[k]&&typeof o[k]==='object'&&!Array.isArray(o[k])?deep(o[k],b[k]):b[k];return o};
const listen=(match,get,next)=>{let on=true;const f=p=>{if(!p||match(p))queueMicrotask(()=>{if(on)next(get())})};subs.add(f);f();return()=>{on=false;subs.delete(f)}};
const doc=p=>{if(!SyncCore.goodPath(p))throw new TypeError('path '+p);return {id:p.split('/').pop(),path:p,get:async()=>snap(p),set:async v=>write(p,clone(v)),delete:async()=>write(p,undefined),
  update:async v=>{if(M[p]===undefined)throw {code:'invalid_argument',message:'missing'};return write(p,deep(M[p],clone(v)))},onSnapshot:n=>listen(x=>x===p,()=>snap(p),n)}};
const collection=c=>{const get=()=>{const docs=Object.keys(M).filter(p=>p.startsWith(c+'/')).sort().map(snap);return {docs,size:docs.length,empty:!docs.length,metadata:MD}};
  return {path:c,doc:id=>doc(c+'/'+(id||rid())),get:async()=>get(),onSnapshot:n=>listen(p=>p.startsWith(c+'/'),get,n)}};

/* ---------- files ---------- */
const assets={upload:async(f,o)=>{const type=(o&&o.type)||f.type;if(!/^(image\/(?!svg)|video\/|application\/pdf$|text\/)/.test(type))throw {code:'unsupported_type'};
    const id='o'+rid();try{await tx(['blobs'],t=>t.objectStore('blobs').put(new Blob([f],{type}),id))}catch(e){fail(e)}return {id,contentType:type,url:'_blob/'+id}},
  delete:async id=>{/* kept until the next data file: the same file may still be waiting to be sent */}};
const IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const MT={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',csv:'text/csv',txt:'text/plain',json:'application/json',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
const asFile=(name,data)=>new File([data],name,{type:MT[(name.split('.').pop()||'').toLowerCase()]||'application/octet-stream'});
const toDisk=f=>{const a=document.createElement('a'),u=URL.createObjectURL(f);a.href=u;a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)};
const canShare=f=>{try{return !!(navigator.canShare&&navigator.canShare({files:[f]}))}catch(e){return false}};
const share=async f=>{try{await navigator.share({files:[f]});return true}catch(e){if(e&&e.name==='AbortError')return false;toDisk(f);return true}};
const downloads={save:async({filename,data})=>{const f=asFile(filename.replace(/[\\/:*?"<>|]+/g,'-'),data);
  if(IOS&&canShare(f)){await new Promise((ok,no)=>box('الملف جاهز',`<p class="sub"></p>`,[{t:'حفظ أو مشاركة',cls:'pri',fn:async()=>{await share(f)?ok():no({code:'declined'})}},{t:'إلغاء',fn:()=>no({code:'declined'})}],b=>b.querySelector('p').textContent=f.name))}else toDisk(f);return {status:'saved'}}};
window.claude={use:async n=>{if(n==='db'){try{await ready;return {doc,collection}}catch(e){return null}}if(n==='assets'){try{await ready;return assets}catch(e){return null}}return n==='downloads'?downloads:null}};

/* ---------- sync ---------- */
const val=v=>v===undefined?null:v;
const pending=()=>{const d=SyncCore.diff(B,M),h=meta.hist||{};
  for(const p in h){if(d.set[p]!==undefined||d.del.includes(p))continue;const last=(meta.sent||{})[p];if(last===SyncCore.hash(M[p]))continue; // went back to an older value after sending
    if(M[p]!==undefined)d.set[p]=M[p];else d.del.push(p);if(B[p]!==undefined)d.before[p]=B[p]}
  return d};
const unsent=()=>{const d=pending(),s=meta.sent||{};return [...Object.keys(d.set),...d.del].filter(p=>s[p]!==SyncCore.hash(M[p])).length};
const refs=o=>{const s=new Set();for(const p in o)SyncCore.fileIds(o[p]).forEach(i=>s.add(i));return s};
const getBlob=id=>new Promise((ok,no)=>{const r=D.transaction('blobs').objectStore('blobs').get(id);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const names=o=>{const m={};for(const p in o)for(const f of o[p].files||[])if(f&&f.id)m[f.id]=f.name||'';return m};
const day=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate())+'-'+z(d.getHours())+z(d.getMinutes())};
const pack=async ids=>{const o={};for(const [id,name] of ids){const b=await getBlob(id);if(b)o[id]={name:name||id,type:b.type,data:await SyncCore.b64(b)}}return o};
const replace=async(docs,base,m,blobs,img)=>{
  const keep=new Set([...refs(docs),...refs(base)]);
  await tx(['docs','base','meta','blobs','img'],t=>{
    for(const [n,o] of [['docs',docs],['base',base],['meta',m]]){const s=t.objectStore(n);s.clear();for(const k in o)s.put(o[k],k)}
    const b=t.objectStore('blobs');for(const id in blobs)b.put(blobs[id],id);
    const c=b.openKeyCursor();c.onsuccess=()=>{const x=c.result;if(!x)return;if(!keep.has(x.key))b.delete(x.key);x.continue()};
    const i=t.objectStore('img');for(const n in img||{})i.put(img[n],n)});
  M=docs;B=base;meta=m;if(bc)bc.postMessage(1)};
const unpack=f=>{const blobs={},img={};for(const id in f.files||{})if(/^[\w-]{1,80}$/.test(id))blobs[id]=SyncCore.unb64(f.files[id].data,f.files[id].type);for(const n in f.img||{})img[n]=SyncCore.unb64(f.img[n],'image/jpeg');return [blobs,img]};
async function importFile(file){
  const f=SyncCore.parse(await file.text(),['program','backup']);if(!f.docs||!f.docs['settings/main'])throw new Error('الملف ناقص');
  const [blobs,img]=unpack(f);if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
  if(f.kind==='backup'){
    const go=async()=>{const m={device:f.device===meta.device?f.device:meta.device,baseAt:f.baseAt||'',at:new Date().toISOString(),hist:f.hist||{},sent:f.sent||{}};await replace(f.docs,f.base||{},m,blobs,img);return 'رجعت النسخة الاحتياطية كاملة.'};
    if(!Object.keys(M).length)return go();
    return new Promise((ok,no)=>box('استرجاع نسخة احتياطية','<p>كل البيانات الموجودة على هذا الجوال رح تنمسح ويحل محلها محتوى النسخة. متأكد؟</p>',[{t:'إلغاء',fn:()=>ok('')},{t:'استبدال البيانات',cls:'pri',fn:()=>go().then(ok,no)}]))}
  if(meta.baseAt&&f.at<meta.baseAt)throw new Error('هذا الملف أقدم من البيانات الموجودة على الجوال. نزّل ملف جديد من البرنامج');
  const st=(f.sync||{})[meta.device]||{},ap=st.applied||{},hist=clone(meta.hist||{}),sent={...(meta.sent||{})};
  for(const old in st.files||{}){const nw=st.files[old].id;if(!nw||blobs[nw])continue;const b=await getBlob(old);if(b)blobs[nw]=b}
  const left0=unsent(),m=SyncCore.mergeAll(SyncCore.agreed(B,hist,ap),M,f.docs);
  for(const p in hist)if(ap[p]&&ap[p]===sent[p]){delete hist[p];delete sent[p]}
  await replace(m.docs,f.docs,{device:meta.device,baseAt:f.at,at:new Date().toISOString(),hist,sent},blobs,img);
  const n=k=>Object.keys(M).filter(p=>p.startsWith(k+'/')).length;
  return `البيانات جاهزة: ${n('partners')} شريك، ${n('cars')} سيارة، ${n('moves')} حركة، ${n('cheques')} شيك.`+(left0?' وتعديلاتك اللي على الجوال بقيت مثل ما هي.':'')+(m.clashes.length?` في ${m.clashes.length} سجل متعدل بالمكانين، واعتمدنا تعديل الجوال.`:'')}
async function changesFile(){
  const d=pending();if(!d.n&&!Object.keys(d.set).length&&!d.del.length)return null;
  const hist=clone(meta.hist||{}),sent={...(meta.sent||{})},known=refs(B),nm=names(d.set),paths=[...Object.keys(d.set),...d.del],sendHist={};
  for(const p of paths)if(hist[p])sendHist[p]=clone(hist[p]);
  const files=await pack([...refs(d.set)].filter(i=>!known.has(i)).map(i=>[i,nm[i]]));
  const out=JSON.stringify({app:'altamer-accounts',v:1,kind:'changes',at:new Date().toISOString(),device:meta.device,set:d.set,before:d.before,del:d.del,hist:sendHist,files});
  for(const p of paths){const h=SyncCore.hash(M[p]);(hist[p]=hist[p]||{})[h]=val(M[p]);sent[p]=h}
  return {file:asFile('تغييرات-التامر-'+day()+'.txt',out),d,done:async()=>{await tx(['meta'],t=>{t.objectStore('meta').put(hist,'hist');t.objectStore('meta').put(sent,'sent')});meta.hist=hist;meta.sent=sent;badge()}}}
async function backupFile(){const nm=names(M),img={};const im=await all('img');for(const n in im)img[n]=await SyncCore.b64(im[n]);
  return asFile('نسخة-احتياطية-التطبيق-'+day()+'.txt',JSON.stringify({app:'altamer-accounts',v:1,kind:'backup',at:new Date().toISOString(),device:meta.device,baseAt:meta.baseAt||'',docs:M,base:B,hist:meta.hist||{},sent:meta.sent||{},img,files:await pack([...refs(M)].map(i=>[i,nm[i]]))}))}

/* ---------- screens ---------- */
let bx=null;
function box(title,html,btns,init){if(bx)bx.remove();const o=bx=document.createElement('div');o.className='ov';o.id='ofOv';o.style.zIndex=60;
  o.innerHTML='<div class="box" role="dialog" aria-modal="true"><h3></h3><div class="ob"></div><div class="ft"></div></div>';o.querySelector('h3').textContent=title;const b=o.querySelector('.ob');b.innerHTML=html;
  for(const x of btns){const e=document.createElement('button');e.className='btn '+(x.cls||'');e.textContent=x.t;e.onclick=async()=>{e.disabled=true;let r;try{r=x.fn&&await x.fn()}finally{e.disabled=false}if(r!==false&&bx===o){o.remove();bx=null}};o.querySelector('.ft').appendChild(e)}
  document.body.appendChild(o);if(init)init(b);return b}
const picker=document.createElement('input');picker.type='file';picker.hidden=true;
const fmtAt=s=>{const d=new Date(s);return isNaN(d)?'':d.toLocaleString('ar-u-nu-latn',{dateStyle:'medium',timeStyle:'short'})};
const pick=()=>{picker.value='';picker.click();return false};
picker.onchange=async()=>{const f=picker.files[0];if(!f)return;box('إدخال ملف البيانات','<p>جاري إدخال البيانات…</p>',[]);
  try{const t=await importFile(f);if(!t){syncScreen();return}box('تم','<p></p>',[{t:'فتح البرنامج',cls:'pri',fn:()=>location.reload()}],b=>b.querySelector('p').textContent=t)}
  catch(e){box('ما زبط','<p></p>',[{t:'اختيار ملف ثاني',cls:'pri',fn:pick},{t:'رجوع',fn:()=>{setTimeout(syncScreen)}}],b=>b.querySelector('p').textContent=e&&e.name==='QuotaExceededError'?'ذاكرة الجوال ما بتكفي. نزّل ملف البيانات بدون ملفات PDF والفيديو.':(e&&e.message)||'تعذر قراءة الملف')}};
const HOW='<ol style="padding-inline-start:1.3em;margin:8px 0"><li>وإنت موصول بالنت، افتح <a href="https://claude.ai/artifact/W9ANgDy4vSVPvsuRGNR5N6#settings" target="_blank" rel="noopener">البرنامج الأصلي على الإعدادات</a>.</li><li>اضغط «تنزيل ملف البيانات للتطبيق».</li><li>ارجع لهون واضغط «إدخال ملف البيانات» واختار الملف من التنزيلات.</li></ol>';
function syncScreen(){
  const empty=!Object.keys(M).length;
  if(empty){box('أول مرة: جيب بياناتك','<p>التطبيق فاضي هلأ. بتنقل بياناتك مرة وحدة، وبعدها بيشتغل بدون إنترنت.</p>'+HOW,[{t:'إدخال ملف البيانات',cls:'pri',fn:pick},{t:'بعدين'}]);return}
  const n=unsent(),d=pending(),sum=SyncCore.summary(d);
  box('المزامنة',`<p class="sub" id="ofS"></p><h3>إرسال تغييراتك للبرنامج الأصلي</h3><ul class="list" id="ofL"></ul><p class="sub">بيطلع ملف تغييرات. افتح البرنامج الأصلي، ومن الإعدادات اضغط «إدخال تغييرات من التطبيق».</p><div class="acts" id="ofA"></div>
    <h3 style="margin-top:20px">جلب آخر البيانات من البرنامج الأصلي</h3>${HOW}<div class="acts" id="ofB"></div>
    <h3 style="margin-top:20px">نسخة احتياطية</h3><p class="sub">فيها كل شي على هذا الجوال. احتفظ فيها برا الجوال، أو أدخلها في التطبيق على جوال ثاني.</p><div class="acts" id="ofC"></div>`,[{t:'إغلاق'}],b=>{
    b.querySelector('#ofS').textContent=(meta.baseAt?'آخر بيانات من البرنامج الأصلي: '+fmtAt(meta.baseAt)+'. ':'')+(n?n+' تغيير على هذا الجوال ما انبعت.':'ما في تغييرات جديدة للإرسال.');
    const ul=b.querySelector('#ofL');sum.forEach(t=>{const l=document.createElement('li');l.textContent=t;ul.appendChild(l)});
    const add=(id,t,cls,fn)=>{const e=document.createElement('button');e.className='btn '+cls;e.textContent=t;e.onclick=async()=>{e.disabled=true;try{await fn()}catch(x){alertBox(x)}e.disabled=false};b.querySelector(id).appendChild(e)};
    const send=how=>async()=>{const c=await changesFile();if(!c)return;if(how==='share'){if(await share(c.file)){await c.done();syncScreen()}}else{toDisk(c.file);await c.done();syncScreen()}};
    if(sum.length||n){add('#ofA','تنزيل ملف التغييرات','pri',send('disk'));if(canShare(asFile('a.txt','a')))add('#ofA','مشاركة (واتس أو إيميل)','',send('share'))}
    add('#ofB','إدخال ملف البيانات',sum.length?'':'pri',async()=>pick());
    add('#ofC','تنزيل نسخة احتياطية','',async()=>toDisk(await backupFile()));add('#ofC','استرجاع نسخة','',async()=>pick())})}
const alertBox=e=>box('ما زبط','<p></p>',[{t:'إغلاق',cls:'pri'}],b=>b.querySelector('p').textContent=(e&&e.message)||'صار خطأ');
let sb=null;function badge(){if(!sb)return;const n=Object.keys(M).length?unsent():0;sb.textContent=n?'المزامنة ('+n+')':'المزامنة'}

document.addEventListener('DOMContentLoaded',()=>{
  document.body.appendChild(picker);
  const ib=document.getElementById('instBtn');
  sb=ib.cloneNode();sb.id='ofBtn';sb.hidden=false;ib.before(sb);sb.onclick=syncScreen;badge();
  ready.then(()=>{badge();if(!Object.keys(M).length)syncScreen()}).catch(()=>{});
  /* install */
  const inst=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;let ask=null;ib.textContent='تثبيت التطبيق';
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;ib.hidden=false});addEventListener('appinstalled',()=>{ib.hidden=true});
  if(IOS&&!inst)ib.hidden=false;
  ib.onclick=async()=>{if(ask){ask.prompt();await ask.userChoice;ask=null;ib.hidden=true}else box('التثبيت على آيفون','<p>من متصفح Safari اضغط زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية». ثبّته أولاً، وبعدها افتحه من الأيقونة وأدخل ملف البيانات.</p>',[{t:'تمام',cls:'pri'}])};
  /* attached files open from the phone: pictures here, the rest through the phone's own viewer */
  document.addEventListener('click',async e=>{const a=e.target.closest&&e.target.closest('a[href*="_blob/"]');if(!a)return;e.preventDefault();
    const b=await getBlob(a.getAttribute('href').split('_blob/')[1]).catch(()=>null),name=a.textContent.replace('فتح الملف','').trim()||'ملف';
    if(!b){box('الملف مش على الجوال','<p>هذا المرفق ما دخل في ملف البيانات. نزّل ملف بيانات جديد من البرنامج الأصلي مع تعليم «مع ملفات PDF والفيديو».</p>',[{t:'إغلاق',cls:'pri'}]);return}
    if(/^image\//.test(b.type)){const u=URL.createObjectURL(b);box(name,'<img alt="" style="width:100%;height:auto;display:block">',[{t:'تنزيل',cls:'pri',fn:()=>{toDisk(asFile(name,b));return false}},{t:'إغلاق'}],x=>x.querySelector('img').src=u);return}
    downloads.save({filename:/\.\w{2,4}$/.test(name)?name:name+(b.type==='application/pdf'?'.pdf':''),data:b}).catch(()=>{})});
  /* offline copy of the program and its updates */
  if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(r=>{
    const offer=w=>{if(!navigator.serviceWorker.controller||document.getElementById('ofUp'))return;const u=sb.cloneNode();u.id='ofUp';u.textContent='تحديث جاهز: اضغط هون';u.onclick=()=>{navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload());w.postMessage('skip')};sb.before(u)};
    if(r.waiting)offer(r.waiting);
    r.addEventListener('updatefound',()=>{const w=r.installing;w.addEventListener('statechange',()=>{if(w.state==='installed')offer(w)})})}).catch(()=>{});
});
})();
