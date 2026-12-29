import test from 'node:test';
import assert from 'node:assert/strict';
import {bucket,queries} from '../standalone/storage.mjs';
import {run} from '../standalone/runtime.mjs';
const rows=new Map(),store=bucket(async(q,a)=>{
 if(q===queries.get)return rows.get(a[0])??null;
 if(q===queries.update){const [value,etag,k,old]=a;if(rows.get(k)?.etag!==old)return null;rows.set(k,{value,etag});return {etag};}
 const [k,value,etag]=a;if(q===queries.insert&&rows.has(k))return null;rows.set(k,{value,etag});return {etag};
});
const get=path=>run(new Request('http://127.0.0.1'+path),store),text=async path=>(await get(path)).text();
const pages=['/','/gruplar','/gruplar/yeni','/transferler','/arac','/ayarlar','/is-takibi','/bolge-girisi','/kontratlar','/belgeler','/grup-finans','/grup-excel','/grup-program-excel','/bolge-excel','/ekip','/islem-gecmisi','/kisisel','/operasyon-asistani','/geri-bildirim','/saha-gelen','/telefon-kurulum'];
test('1 Her ekran aynı menüyü ve aynı tasarım dosyasını kullanır',async()=>{
 for(const path of pages){const html=await text(path);assert.match(html,/assets\/unified\.css/,path);assert.match(html,/rota-shell-header/,path);}
});
test('2 Yazı tipi Rota içinden gelir; hiçbir ekran eski yazı tipini kullanmaz',async()=>{
 for(const name of ['figtree-latin','figtree-latin-ext']){const r=await get('/assets/'+name+'.woff2');assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'font/woff2');assert.equal(Buffer.from(await r.arrayBuffer()).subarray(0,4).toString(),'wOF2');}
 const css=await text('/assets/unified.css'),tokens=await text('/assets/tokens.css');
 assert.match(tokens,/--font:\s*"Figtree"/);assert.doesNotMatch(css+tokens,/fonts\.g(oogleapis|static)|\bInter\b/);
 for(const path of pages)assert.doesNotMatch(await text(path),/font[^;}{]*(Inter,|system-ui)/,path);
});
test('3 Ortak tasarım en son yüklenir ve iç içe kural bırakmaz',async()=>{
 const css=await text('/assets/unified.css');
 assert.ok(css.lastIndexOf('html.rota-unified:not(#_#_)')>css.lastIndexOf('.rota-storage-warning'));assert.doesNotMatch(css,/^\s*&/m);
 assert.match(css,/mask-image/);assert.match(css,/base-select/);
});
test('4 Ekran adı ilk çizimde bellidir, sayfa açılırken yerleşim değişmez',async()=>{
 for(const [path,name] of [['/','home'],['/arac','fleet'],['/transferler','transfers'],['/bolge-girisi','regions'],['/ayarlar','settings']])assert.match(await text(path),new RegExp('<main class="surface" data-rota-active="'+name+'">'),path);
});
