/*OFFLINE*/
/* ---------- phone app without internet: data file out, changes file in ---------- */
__CORE__
{
  const msg=t=>{$('#ofMsg').textContent=t||''};
  const readAll=async()=>{const o={};for(const c of SyncCore.COLS){const s=await db.collection(c).get();if(s.metadata.fromCache)throw new Error('البيانات لم تصل كاملة بعد. تأكد من الإنترنت وجرّب مرة ثانية');s.docs.forEach(d=>{o[c+'/'+d.id]=clean(d.data())})}return o};
  const imgBytes=async n=>{try{const r=await fetch('img/'+n+'.jpg');if(r.ok)return await r.blob()}catch(e){}
    const i=new Image();i.src='img/'+n+'.jpg';await i.decode();const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;c.getContext('2d').drawImage(i,0,0);return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('img')),'image/jpeg',.95))};
  $('#ofOut').onclick=async()=>{
    const b=$('#ofOut');if(!db){toast('قاعدة البيانات غير متاحة');return}b.disabled=true;msg('جاري تجهيز الملف…');
    try{
      const docs=await readAll();if(!docs['settings/main'])throw new Error('لم تصل الإعدادات');
      docs['settings/main']={...CO_DEF,...docs['settings/main']};
      const sync={};(await db.collection('sync').get()).docs.forEach(d=>{sync[d.id]=clean(d.data())});
      const img={};for(const n of ['fajr','fajr-head','logo','map-head','ministry'])img[n]=await SyncCore.b64(await imgBytes(n));
      const files={};let left=0,all=$('#ofAll').checked,seen=new Set();
      for(const p in docs)for(const f of docs[p].files||[]){if(!f||f.db||!f.id||seen.has(f.id))continue;seen.add(f.id);
        if(!all&&!/^image\//.test(f.type||'')){left++;continue}
        msg('جاري تجهيز المرفقات ('+seen.size+')…');
        try{const r=await fetch('/_blob/'+f.id);if(!r.ok)throw 0;files[f.id]={type:f.type||r.headers.get('content-type')||'',data:await SyncCore.b64(await r.blob())}}catch(e){left++}}
      const out=new Blob([JSON.stringify({app:'altamer-accounts',v:1,kind:'program',at:new Date().toISOString(),docs,sync,img,files})],{type:'text/plain'});
      const d=await claude.use('downloads');if(!d)throw new Error('التنزيل غير متاح هنا. افتح البرنامج من متصفح Chrome');
      await d.save({filename:'بيانات-التامر-للتطبيق-'+today()+'.txt',data:out});
      msg('تم تنزيل الملف. افتح التطبيق على الجوال، واضغط «المزامنة» ثم «إدخال ملف البيانات».'+(left?' ('+left+' مرفق ما دخل في الملف)':''));
    }catch(e){msg(e&&e.code==='declined'?'':'ما زبط: '+((e&&e.message)||e))}
    b.disabled=false};
  $('#ofIn').onclick=()=>$('#ofFile').click();
  $('#ofFile').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;if(!db){toast('قاعدة البيانات غير متاحة');return}
    try{
      msg('جاري قراءة الملف…');
      const f=SyncCore.parse(await file.text(),['changes']);if(!/^[\w-]{4,40}$/.test(f.device||''))throw new Error('الملف ناقص');
      const cur=await readAll(),sn=await db.doc('sync/'+f.device).get(),st=sn.exists?clean(sn.data()):{},ap=st.applied||{},fm=st.files||{};
      const paths=[...Object.keys(f.set),...f.del].filter(p=>ap[p]!==SyncCore.hash(f.set[p]));
      if(!paths.length){msg('كل التغييرات اللي في هذا الملف داخلة من قبل.');return}
      const was=SyncCore.agreed(f.before,f.hist,ap),part={set:{},before:{},del:[]};for(const p of paths){if(f.set[p]!==undefined)part.set[p]=f.set[p];else part.del.push(p);if(was[p]!==undefined)part.before[p]=was[p]}
      msg('');
      modal('إدخال تغييرات من التطبيق',`<p class="sub">من ملف ${esc(ets(f.at))}</p><ul class="list">${SyncCore.summary(part).map(x=>`<li>${esc(x)}</li>`).join('')||'<li>ملفات مرفقة</li>'}</ul>`,[{t:'إلغاء'},{t:'إدخال التغييرات',cls:'pri',fn:async()=>{
        try{
          for(const id in f.files||{})if(!fm[id]){msg('جاري رفع '+f.files[id].name+'…');fm[id]=await storeFile(new File([SyncCore.unb64(f.files[id].data,f.files[id].type)],f.files[id].name,{type:f.files[id].type}))}
          const fix=x=>{x=clean(x);if(Array.isArray(x.files))x.files=x.files.map(z=>z&&fm[z.id]?{...z,...fm[z.id]}:z);if(x.ad&&x.ad.photo&&fm[x.ad.photo])x.ad.photo=fm[x.ad.photo].id;return x};
          const pick=o=>Object.fromEntries(paths.filter(p=>o[p]!==undefined).map(p=>[p,o[p]])),mine={};
          for(const p in part.set)mine[p]=fix(part.set[p]);const bef={};for(const p in part.before)bef[p]=fix(part.before[p]);
          const m=SyncCore.mergeAll(bef,mine,pick(cur)),done={...ap};let n=0;
          /* partners first, so a move never waits for its partner */
          const rank=p=>p.startsWith('blobs/')?0:p.startsWith('partners/')?1:2;
          try{for(const p of [...paths].sort((a,b)=>rank(a)-rank(b))){const v=m.docs[p];
            if(v===undefined){if(cur[p]!==undefined)await db.doc(p).delete()}else if(!SyncCore.eq(v,cur[p]))await db.doc(p).set(v);
            done[p]=SyncCore.hash(f.set[p]);n++;msg('تم حفظ '+n+' من '+paths.length)}}
          finally{await db.doc('sync/'+f.device).set({applied:done,files:fm,at:new Date().toISOString()})}
          const C1=m.clashes.length;msg('دخلت التغييرات كلها ('+n+').'+(C1?' في '+C1+' سجل متعدل بالمكانين، واعتمدنا تعديل التطبيق.':'')+' نزّل ملف بيانات جديد للتطبيق حتى يصيروا متطابقين.');toast('تم إدخال التغييرات');
        }catch(x){msg('توقف الإدخال: '+((x&&(x.message||x.code))||x)+'. جرّب نفس الملف مرة ثانية، واللي دخل ما بيتكرر.')}}}]);
    }catch(x){msg('ما زبط: '+((x&&(x.message||x.code))||x))}};
}
/*/OFFLINE*/
