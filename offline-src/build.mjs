// node offline-src/build.mjs <accounts index.html> <img dir> <node_modules with jspdf@2.5.1, xlsx@0.18.5, @fontsource/ibm-plex-sans-arabic>
// Turns the live accounts page into the offline app in offline/. No accounts data, ID numbers or private letterheads go in.
import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import {fileURLToPath} from 'node:url';
const [page,imgs,nm]=process.argv.slice(2),src=path.dirname(fileURLToPath(import.meta.url)),out=path.join(src,'../offline'),rd=f=>fs.readFileSync(path.join(src,f),'utf8');
let h=fs.readFileSync(page,'utf8');
const sub=(a,b,n=1)=>{const c=typeof a==='string'?h.split(a).length-1:(h.match(a)||[]).length;if(c!==n)throw new Error('expected '+n+' got '+c+': '+a);h=typeof a==='string'?h.split(a).join(b):h.replace(a,()=>b)};
sub(/ *<!--OFFLINE-->[\s\S]*?<!--\/OFFLINE-->\n/g,'');sub(/\/\*OFFLINE\*\/[\s\S]*?\/\*\/OFFLINE\*\/\n/g,'');
sub(/<link rel="preconnect"[^>]*>\n/g,'',2);
sub(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/g,`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' data: blob:; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#0b0b0b">
<meta name="format-detection" content="telephone=no">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon-192.png">
<link rel="apple-touch-icon" href="icon-192.png">
<link rel="stylesheet" href="fonts/fonts.css">
<script src="offline.js"></script>`);
sub(/<meta name="claude:search"[^>]*>\n/g,'');
sub('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js','lib/jspdf.umd.min.js');
sub('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js','lib/xlsx.full.min.js');
h=h.replaceAll("'/_blob/'","'_blob/'").replaceAll('"/_blob/','"_blob/');if(/["'`(]\/_blob/.test(h))throw new Error('absolute _blob left');
sub(/const CO_DEF=\{[^\n]*\};/g,"const CO_DEF={coName:'',coLic:'',coAddr:'',coPhone:'',signName:'',signId:'',signAddr:'',signPhone:'',coClause:''};");
sub("fixed:[{name:'تامر',pct:50,partnerId:'p02'}]",'fixed:[]');
sub(/alt="مجمع[^"]*"/g,'alt=""');sub(/ \(مجمع[^)]*\)/g,'');
sub('الميكروفون المباشر بيشتغل في متصفح Chrome، مش داخل تطبيق Claude.','اضغط مكان الكتابة واستخدم الميكروفون الموجود على لوحة المفاتيح.');
sub(/<button type="button" class="btn sm" id="vCp">[\s\S]*?<\/small>/g,'<button type="button" id="vCp" hidden></button>');
sub(/const VURL='[^']*';/g,"const VURL='';");
sub('<summary>تثبيت الأيقونة على الجوال</summary>','<summary>شاشة البداية</summary>');
sub(/<ol style="padding-inline-start:1\.3em"><li>افتح هاي الشاشة[\s\S]*?<\/ol>/g,'');
sub("upstream_error:'صار خلل","upstream_error:!navigator.onLine?'الميكروفون المباشر بدو إنترنت. اضغط مكان الكتابة واستخدم ميكروفون لوحة المفاتيح.':'صار خلل");
for(const bad of [/https?:\/\/(?!www\.facebook\.com)[^\s"'<]+/,/\b\d{9}\b/,/\b05\d{8}\b/])if(bad.test(h))throw new Error('must not ship: '+h.match(bad)[0]);
fs.rmSync(out,{recursive:true,force:true});for(const d of ['lib','fonts','img'])fs.mkdirSync(path.join(out,d),{recursive:true});
const w=(f,c)=>fs.writeFileSync(path.join(out,f),c);
w('index.html',h);
w('offline.js',rd('shim.js').replace('__CORE__',()=>rd('core.js')).replace('__IDB__',()=>rd('idb.js')));
fs.copyFileSync(path.join(nm,'jspdf/dist/jspdf.umd.min.js'),path.join(out,'lib/jspdf.umd.min.js'));fs.copyFileSync(path.join(nm,'xlsx/dist/xlsx.full.min.js'),path.join(out,'lib/xlsx.full.min.js'));
fs.copyFileSync(path.join(imgs,'brand.jpg'),path.join(out,'img/brand.jpg'));
for(const i of ['icon-192.png','icon-512.png','maskable-512.png'])fs.copyFileSync(path.join(src,'../app',i),path.join(out,i));
let css='';for(const s of ['arabic','latin'])for(const k of [400,500,600,700]){const f=`ibm-plex-sans-arabic-${s}-${k}-normal.woff2`;fs.copyFileSync(path.join(nm,'@fontsource/ibm-plex-sans-arabic/files',f),path.join(out,'fonts',f));
  css+=`@font-face{font-family:"IBM Plex Sans Arabic";font-weight:${k};font-display:swap;src:url(${f}) format("woff2");unicode-range:${s==='arabic'?'U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC':'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-200B,U+200F,U+2012-206F,U+20AA,U+20AC,U+2122'}}\n`}
w('fonts/fonts.css',css);
w('manifest.webmanifest',JSON.stringify({id:'/altamermotors/offline/',name:'حسابات التامر بدون إنترنت',short_name:'التامر بدون نت',lang:'ar',dir:'rtl',start_url:'./',scope:'./',display:'standalone',background_color:'#0b0b0b',theme_color:'#0b0b0b',icons:[{src:'icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'},{src:'maskable-512.png',sizes:'512x512',type:'image/png',purpose:'maskable'}],shortcuts:[{name:'أوامر صوتية',url:'./#voice'},{name:'الشيكات',url:'./#cheques'}]},null,1));
const files=fs.readdirSync(out,{recursive:true}).filter(f=>fs.statSync(path.join(out,f)).isFile()).sort(),hs=createHash('sha256');files.forEach(f=>hs.update(f).update(fs.readFileSync(path.join(out,f))));hs.update(rd('sw.tpl.js'));
w('sw.js',rd('sw.tpl.js').replace('__VER__',hs.digest('hex').slice(0,12)).replace('__FILES__',()=>JSON.stringify(['./',...files.filter(f=>f!=='index.html')])).replace('__IDB__',()=>rd('idb.js')));
console.log('built',files.length+1,'files');
