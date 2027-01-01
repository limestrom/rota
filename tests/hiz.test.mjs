// Speed and protection of every request: files kept by the browser, one read per record, body limit, same-site writes.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {open,origin} from './yardim.mjs';
import {run} from '../standalone/runtime.mjs';
import {bucket,queries} from '../standalone/storage.mjs';
import {site} from '../standalone/site.mjs';
import app from '../dist/server/index.js';

const KEPT='private, max-age=31536000, immutable';
const broken={prepare(){throw Error('database used');},batch(){throw Error('database used');}};
const addresses=text=>[...new Set([...text.matchAll(/\/assets\/[a-z-]+\.(?:css|js|webp|woff2)(?:\?v=[0-9a-f]+)?/g)].map(m=>m[0]))];

test('Sayfalardaki her dosya adresi içerik anahtarı taşır, tarayıcıda kalır ve veritabanı istemez',async()=>{
  const s=await open(),seen=new Set();
  for(const path of ['/','/gruplar','/kontratlar','/raporlar','/hesabim'])for(const a of addresses(await (await s.call('bir',path)).text()))seen.add(a);
  for(const a of addresses(await (await s.call(null,'/giris')).text()))seen.add(a);
  for(const a of [...seen].filter(x=>x.includes('tokens.css')))for(const b of addresses(await (await site(new Request(origin+a),broken)).text()))seen.add(b);
  for(const name of ['tokens.css','unified.css','unified.js','english.js','manzara.webp','figtree-latin.woff2'])assert.ok([...seen].some(a=>a.includes(name)),name);
  for(const a of seen){
    const r=await site(new Request(origin+a),broken);
    assert.equal(r.status,200,a);assert.equal(r.headers.get('Cache-Control'),KEPT,a);assert.equal(r.headers.get('X-Content-Type-Options'),'nosniff');
    if(!a.includes('woff2'))assert.match(a,/\?v=[0-9a-f]{12}$/);
  }
});
test('Eski veya anahtarsız adres kalıcı saklanmaz; kayıt taşıyan yanıtlar hiç saklanmaz',async()=>{
  const s=await open();
  for(const a of ['/assets/unified.js','/assets/unified.js?v=000000000000'])assert.match((await s.call('bir',a)).headers.get('Cache-Control'),/no-store/);
  for(const a of ['/','/gruplar','/api/state','/api/groups','/api/account'])assert.match((await s.call('bir',a)).headers.get('Cache-Control'),/no-store/,a);
  assert.equal((await s.call(null,'/assets/olmayan.js')).status,303);
});
test('Bir istekte her kayıt bir kez okunur; sayfa açmak grup kaydını hiç indirmez',async()=>{
  const s=await open();await s.add('bir','OKU-1');
  const asked=[],db={...s.db,prepare:query=>({bind:(...args)=>{asked.push([query,args[0]]);return s.db.prepare(query).bind(...args);}})};
  const ask=async path=>{asked.length=0;const r=await site(new Request(origin+path,{headers:{Cookie:(await cookie())}}),db);assert.equal(r.status,200,path);return asked.filter(([q])=>q===queries.get).map(([,key])=>key);};
  let saved;const cookie=async()=>saved||=(await import('../standalone/accounts.mjs')).openSession(s.db,'bir@ornek.test').then(t=>'rota-yerel='+t);
  for(const path of ['/api/state','/api/groups','/api/transfers','/api/check','/api/map','/api/bookings']){
    const keys=await ask(path);assert.ok(keys.some(k=>k.endsWith('operations-v1.json')),path);assert.equal(new Set(keys).size,keys.length,path+' '+keys);
  }
  for(const path of ['/','/gruplar','/raporlar'])assert.ok(!(await ask(path)).some(k=>k.endsWith('operations-v1.json')),path);
});
test('Grup kaydı yoksa sayfa da veri adresi de kapalı kalır',async()=>{
  const s=await open();s.sqlite.exec("DELETE FROM rota_objects WHERE k LIKE '%operations-v1.json'");
  for(const path of ['/','/gruplar','/api/groups'])assert.equal((await s.call('bir',path)).status,503,path);
});
test('Araya giren kayıttan sonra yeniden deneme güncel kaydı görür',async()=>{
  const rows=new Map([['operations-v1.json',{value:JSON.stringify({groups:[],workItems:[],nextGroupId:1}),etag:'a'}]]);let raced=false;
  const store={async get(k){const r=rows.get(k);return r?{etag:r.etag,text:async()=>r.value}:null;},async put(k,value,{onlyIf}={}){
    if(k.startsWith('rota-users/')&&!raced){raced=true;rows.set(k,{value:JSON.stringify({days:{'2027-01-01':{note:'başka sekme'}},preferences:null}),etag:'x'});return null;}
    if(onlyIf?.etagMatches&&rows.get(k)?.etag!==onlyIf.etagMatches)return null;
    const etag=crypto.randomUUID();rows.set(k,{value,etag});return {etag};
  }};
  const r=await run(new Request(origin+'/api/preferences',{method:'PUT',headers:{Origin:origin},body:JSON.stringify({sections:{mail:false}})}),store);
  assert.equal(r.status,200);assert.equal((await r.json()).sections.mail,false);assert.ok(raced);
  const own=JSON.parse([...rows].find(([k])=>k.startsWith('rota-users/'))[1].value);assert.equal(own.days['2027-01-01'].note,'başka sekme');
});
test('Uzunluğu bildirilmeyen büyük gövde okunurken kesilir',async()=>{
  let sent=0;const body=new ReadableStream({pull(c){sent+=1e6;if(sent>5e7)c.close();else c.enqueue(new Uint8Array(1e6));}});
  const r=await run(new Request(origin+'/api/state',{method:'PUT',headers:{Origin:origin},body,duplex:'half'}),bucket(async()=>null));
  assert.equal(r.status,413);assert.ok(sent<1e7,String(sent));
});
test('Başka siteden gelen yazma isteği programa ulaşmaz; yanıt koruma başlıklarını taşır',async()=>{
  const original=app.fetch;let reached=0;app.fetch=async(...a)=>{reached++;return original(...a);};
  try{
    for(const headers of [{},{Origin:'https://baska.test'},{Origin:'null'}])for(const method of ['POST','PUT','DELETE','PATCH'])
      assert.equal((await run(new Request(origin+'/api/state',{method,headers,body:'{}'}),bucket(async()=>null))).status,403);
    assert.equal(reached,0);
  }finally{app.fetch=original;}
  const r=await run(new Request(origin+'/'),bucket(async()=>null));
  assert.equal(r.headers.get('Cross-Origin-Opener-Policy'),'same-origin');assert.equal(r.headers.get('Cross-Origin-Resource-Policy'),'same-origin');assert.match(r.headers.get('Permissions-Policy'),/camera=\(\)/);
});
test('Çakışma dizini satır satır aramayla aynı sonucu verir',()=>{
  const code=readFileSync(new URL('../worker/transfer-model.js',import.meta.url),'utf8');
  const {index,span}=runInNewContext(code+';({index:transferConflictIndex,span:transferWindow})');
  const plate=v=>v.trim().toLocaleUpperCase('tr-TR').replace(/[\s.-]+/g,''),name=v=>v.trim().toLocaleUpperCase('tr-TR').replace(/\s+/g,' ');
  const slow=(e,all)=>{const now=span(e);if(e.status==='cancelled'||!now)return [];return all.filter(o=>{if(o.id===e.id||o.status==='cancelled')return false;const s=span(o);return s&&s.start<now.end&&now.start<s.end;})
    .map(o=>({id:o.id,groupName:o.groupName,vehicle:!!plate(e.vehicle)&&plate(e.vehicle)===plate(o.vehicle),driver:!!name(e.driver)&&name(e.driver)===name(o.driver)})).filter(o=>o.vehicle||o.driver);};
  let seed=7;const pick=list=>list[(seed=seed*48271%2147483647)%list.length];
  const rows=Array.from({length:400},(_,i)=>({id:'t'+i%390,groupName:'G'+i,kind:pick(['arrival','departure']),date:pick(['2027-01-01','2027-01-02','2027-02-30']),flightTime:pick(['00:20','09:10','09:40','23:50','xx']),offset:pick([0,45,180]),duration:pick([30,60,240]),status:pick(['planned','confirmed','cancelled']),vehicle:pick(['',' ','34 ABC 1','34abc1','34-İx 2','34 ix 2']),driver:pick(['','Ali  Işık','ali ışık','Veli'])}));
  const ask=index(rows);let hits=0;
  for(const row of rows){const expected=slow(row,rows);hits+=expected.length;assert.equal(JSON.stringify(ask(row)),JSON.stringify(expected));}
  assert.ok(hits>100);
});
