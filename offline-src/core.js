/* Sync core, shared by the online program and the offline app. Pure functions, no I/O.
   Documents are keyed by path ("cars/abc"). A merge is three-way: base = last common state. */
const SyncCore=(()=>{
  const COLS=['partners','moves','cars','cheques','extras','carfiles','settings','blobs'];
  const canon=v=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v===undefined?null:v);
  const eq=(a,b)=>a===b||(a!==undefined&&b!==undefined&&canon(a)===canon(b));
  const hash=v=>{if(v===undefined)return 'del';const s=canon(v);let a=0xdeadbeef,b=0x41c6ce57;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}
    a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);return (b>>>0).toString(36)+(a>>>0).toString(36)+s.length.toString(36)};
  const isObj=v=>v&&typeof v==='object'&&!Array.isArray(v);
  const idList=v=>Array.isArray(v)&&v.every(x=>isObj(x)&&x.id)&&new Set(v.map(x=>x.id)).size===v.length;
  /* l = this side's edit, wins when both sides changed the very same field; onClash is told */
  function merge(b,l,r,onClash){
    if(eq(l,r))return l;
    if(eq(l,b))return r;
    if(eq(r,b))return l;
    if(isObj(l)&&isObj(r)){const o={},B=isObj(b)?b:{};for(const k of new Set([...Object.keys(r),...Object.keys(l)])){const v=merge(B[k],l[k],r[k],onClash);if(v!==undefined)o[k]=v}return o}
    if((b===undefined||idList(b))&&idList(l)&&idList(r)){
      const m=a=>new Map((a||[]).map(x=>[x.id,x])),B=m(b),L=m(l),R=m(r),out=[];
      for(const id of [...R.keys(),...[...L.keys()].filter(i=>!R.has(i))]){const v=mergeDoc(B.get(id),L.get(id),R.get(id),onClash);if(v!==undefined)out.push(v)}
      return out}
    onClash();return l}
  /* whole documents: an edit on one side beats a deletion on the other */
  function mergeDoc(b,l,r,onClash){
    if(b!==undefined&&(l===undefined)!==(r===undefined)){const kept=l===undefined?r:l;if(eq(kept,b))return undefined;onClash();return kept}
    return merge(b,l,r,onClash)}
  /* What each side last agreed on. hist[path][hash] = versions this phone already sent; applied[path] = the one the program took in */
  function agreed(base,hist,applied){const o={...base};for(const p in hist||{}){const h=(applied||{})[p];if(h&&Object.hasOwn(hist[p],h)){if(hist[p][h]===null)delete o[p];else o[p]=hist[p][h]}}return o}
  /* base/mine/theirs: {path:doc} */
  function mergeAll(base,mine,theirs){
    const out={},clashes=[];
    for(const p of new Set([...Object.keys(base),...Object.keys(mine),...Object.keys(theirs)])){
      const v=mergeDoc(base[p],mine[p],theirs[p],()=>{if(!clashes.includes(p))clashes.push(p)});
      if(v!==undefined)out[p]=v}
    return {docs:out,clashes}}
  function diff(base,mine){const set={},before={},del=[];
    for(const p in mine)if(!eq(base[p],mine[p])){set[p]=mine[p];if(base[p]!==undefined)before[p]=base[p]}
    for(const p in base)if(mine[p]===undefined){del.push(p);before[p]=base[p]}
    return {set,before,del,n:Object.keys(set).length+del.length}}
  const NM={partners:'شركاء',moves:'إيداع وسحب',cars:'سيارات',cheques:'شيكات',extras:'توزيعات',carfiles:'ملفات سيارات',settings:'إعدادات'};
  function summary(d){const o={};for(const p of [...Object.keys(d.set),...d.del]){const n=NM[p.split('/')[0]];if(!n)continue;const x=o[n]=o[n]||[0,0,0];d.del.includes(p)?x[2]++:d.before[p]!==undefined?x[1]++:x[0]++}
    return Object.entries(o).map(([n,[a,e,x]])=>n+': '+[a&&a+' جديد',e&&e+' تعديل',x&&x+' حذف'].filter(Boolean).join('، '))}
  const goodPath=p=>/^(partners|moves|cars|cheques|extras|carfiles|settings|blobs)\/[\w.~:@+-]{1,200}$/.test(p)&&!/\/(\.{1,2}|__proto__)$/.test(p);
  function parse(text,kinds){let f;try{f=JSON.parse(String(text).replace(/^\uFEFF/,''))}catch(e){throw new Error('الملف مش ملف بيانات للبرنامج، أو ما اكتمل تنزيله')}
    if(!f||f.app!=='altamer-accounts')throw new Error('هذا مش ملف مزامنة من برنامج التامر');
    if(f.v!==1)throw new Error('الملف من إصدار أحدث. حدّث البرنامج أولاً');
    if(!kinds.includes(f.kind))throw new Error(f.kind==='changes'?'هذا ملف تغييرات من التطبيق، بيدخل في البرنامج الأصلي من الإعدادات':'هذا ملف بيانات للتطبيق، مش ملف تغييرات');
    for(const k of ['docs','base','set','before'])if(f[k]!==undefined)for(const p in f[k])if(!goodPath(p)||!isObj(f[k][p]))throw new Error('الملف فيه بيانات غير صالحة');
    for(const p in f.hist||{})if(!goodPath(p)||!isObj(f.hist[p]))throw new Error('الملف فيه بيانات غير صالحة');
    if(f.del&&!f.del.every(goodPath))throw new Error('الملف فيه بيانات غير صالحة');
    return f}
  const b64=b=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]||'');r.onerror=()=>no(r.error);r.readAsDataURL(b)});
  const unb64=(s,type)=>{const x=atob(s),a=new Uint8Array(x.length);for(let i=0;i<x.length;i++)a[i]=x.charCodeAt(i);return new Blob([a],{type})};
  const fileIds=doc=>(doc&&Array.isArray(doc.files)?doc.files:[]).filter(f=>f&&f.id&&!f.db).map(f=>f.id);
  return {COLS,eq,hash,goodPath,agreed,mergeAll,diff,summary,parse,b64,unb64,fileIds}})();
