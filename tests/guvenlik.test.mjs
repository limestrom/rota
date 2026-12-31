// Findings of the v1 security review: each one stays closed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {runInNewContext} from 'node:vm';
import {localDatabase} from '../standalone/database.mjs';
import {site} from '../standalone/site.mjs';
import {backScript,signInPage} from '../standalone/giris.mjs';
import {agencySetup,acceptInvite,openSession,createInvite} from '../standalone/accounts.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8'),origin='http://127.0.0.1:4173',proof=n=>String(n).repeat(64);
async function open(){
  const sqlite=new DatabaseSync(':memory:');
  for(const file of ['standalone/schema.sql','migrations/0002_hesaplar.sql','migrations/0003_paylasim.sql'])sqlite.exec(read(file));
  const db=localDatabase(sqlite),people={};
  const call=(who,path,method='GET',body,more={})=>site(new Request(origin+path,{method,headers:{...(who?{Cookie:'rota-yerel='+people[who]}:{}),...(method==='GET'?{}:{Origin:origin,'Content-Type':'application/json'}),...more},...(method==='GET'?{}:{body:typeof body==='string'?body:JSON.stringify(body??{})})}),db);
  for(const id of ['bir','iki']){
    const {statements,token}=await agencySetup({id,name:'Acente '+id,owner:id+'@ornek.test',demo:id==='bir'});
    for(const [query,args] of statements)await db.prepare(query).bind(...args).run();
    await acceptInvite(db,token,'Yönetici '+id,proof(1));people[id]=await openSession(db,id+'@ornek.test');
  }
  for(const role of ['operator','guide']){
    const email=role+'@ornek.test',{revision}=await (await call('bir','/api/team')).json();
    assert.equal((await call('bir','/api/team','PUT',{revision,action:'member',email,role,groups:role==='guide'?[1]:[]})).status,200);
    const {token}=await createInvite(db,'bir',email,{email:'bir@ornek.test',name:'Yönetici'});
    await acceptInvite(db,token,role,proof(2));people[role]=await openSession(db,email);
  }
  return {db,call};
}
const {call}=await open();
// Every address the server knows, read from its own router, so a new one is covered without a change here.
const router=read('worker/server-tail.js'),paths=[...new Set([...router.matchAll(/'(\/(?:api\/)?[a-z][a-z\d/-]*)'/g)].map(m=>m[1]))].filter(path=>!path.startsWith('/assets')&&path!=='/api/');

test('girişten sonraki adres yalnız bu sitede kalır',()=>{
  const back=runInNewContext(backScript+';rotaBack',{URL});
  for(const bad of ['/\t/kotu.example','/\n/kotu.example','//kotu.example','/\\kotu.example','https://kotu.example','javascript:alert(1)',' //kotu.example'])
    assert.equal(new URL(back(bad,origin),origin).origin,origin,JSON.stringify(bad));
  assert.equal(back('/gruplar?ay=2027-01#a',origin),'/gruplar?ay=2027-01#a');assert.equal(back(null,origin),'/');
  assert.match(signInPage,/location\.replace\(rotaBack\(/);
});
test('aynı anda gönderilen hatalı denemeler sınırı aşamaz',async()=>{
  const {call}=await open(),tries=await Promise.all(Array.from({length:40},()=>call('','/hesap/giris','POST',{email:'bir@ornek.test',proof:proof(9)})));
  assert.ok(tries.filter(r=>r.status===401).length<=10);assert.ok(tries.every(r=>[401,429].includes(r.status)));
  assert.equal((await call('','/hesap/giris','POST',{email:'bir@ornek.test',proof:proof(1)})).status,429);
});
test('doğru şifre deneme hakkı harcamaz',async()=>{
  const {call}=await open();
  for(let i=0;i<14;i++)assert.equal((await call('','/hesap/giris','POST',{email:'bir@ornek.test',proof:proof(1)})).status,200);
});
test('girişsiz adresler büyük gövdeyi okumadan keser',async()=>{
  let sent=0;const body=new ReadableStream({pull(c){sent++;c.enqueue(new Uint8Array(1000));if(sent>5000)c.close();}});
  const {db}=await open();
  const r=await site(new Request(origin+'/hesap/giris',{method:'POST',duplex:'half',headers:{Origin:origin},body}),db);
  assert.equal(r.status,400);assert.ok(sent<20,'okunan parça '+sent);
  assert.equal((await call('bir','/api/state','PUT','{}',{'Content-Length':'9000000'})).status,413);
});
test('girişsiz kimse hiçbir adresten veri alamaz',async()=>{
  assert.ok(paths.length>45,'adres '+paths.length);
  // /program is the customer page: it opens without records, and its data needs a link key (musteri-sayfasi.test.mjs).
  for(const path of paths.filter(p=>p!=='/program')){const r=await call('',path);assert.ok(r.status===401||r.status===303&&r.headers.get('Location').startsWith('/giris'),path+' '+r.status);}
});
test('rehber yalnız kendi ekranını açar; başka her adres kapalı',async()=>{
  const allowed=new Set(['/','/rehber','/rehber/gruplar','/rehber/satislar','/rehber/bildirimler','/hesabim','/api/guide','/api/guide-sales','/api/account','/program']);
  for(const path of paths)for(const method of ['GET','POST','PUT','DELETE']){
    if(allowed.has(path))continue;
    const r=await call('guide',path,method);assert.equal(r.status,403,method+' '+path);
  }
  const own=JSON.stringify(await (await call('guide','/api/guide')).json());
  assert.match(own,/DEMO-101/);assert.doesNotMatch(own,/DEMO-102/);
  for(const path of ['/hesap/liste','/hesap/davet','/hesap/kaldir'])assert.equal((await call('guide',path,'POST',{email:'x@ornek.test'})).status,403);
});
test('operasyon, yöneticiye ait işleri yapamaz',async()=>{
  for(const [path,method] of [['/ekip','GET'],['/api/team','GET'],['/api/team','PUT'],['/api/groups/trash','GET'],['/api/groups/trash','POST'],['/api/catalog','PUT'],['/hesap/liste','POST'],['/hesap/davet','POST'],['/hesap/kaldir','POST']])
    assert.equal((await call('operator',path,method,{email:'bir@ornek.test'})).status,403,method+' '+path);
  const {revision}=await (await call('operator','/api/groups')).json();
  assert.equal((await call('operator','/api/groups/bulk','POST',{revision,action:'delete',ids:[1]})).status,403);
});
test('başka siteden gelen hiçbir yazma isteği kabul edilmez',async()=>{
  for(const path of [...paths.filter(p=>p.startsWith('/api/')),'/api/groups/1','/api/groups/1/operations','/hesap/cikis','/hesap/sifre','/hesap/davet'])for(const method of ['POST','PUT','DELETE'])for(const from of ['https://kotu.example','null']){
    const r=await call('bir',path,method,{},{Origin:from});assert.ok([403,404,405].includes(r.status),method+' '+path+' '+r.status);
  }
});
test('bir acente öbürünün kaydını hiçbir adresten göremez',async()=>{
  for(const path of paths.filter(p=>p.startsWith('/api/')))for(const tail of ['','?group=1','?type=bolge&month='+new Date().toISOString().slice(0,7)]){
    const text=await (await call('iki',path+tail)).text();assert.doesNotMatch(text,/DEMO-10|bir@ornek|Acente bir/,path+tail);
  }
});
test('kimlik başlığı dışarıdan verilemez ve güvenlik başlıkları her yanıtta var',async()=>{
  const r=await call('guide','/api/team','GET',undefined,{'x-rota-internal-user-email':'bir@ornek.test','x-rota-internal-user-id':'demo-owner'});assert.equal(r.status,403);
  for(const path of ['/giris','/','/api/account']){
    const h=(await call('bir',path)).headers;
    assert.match(h.get('Content-Security-Policy'),/default-src 'self'.*object-src 'none'/);assert.doesNotMatch(h.get('Content-Security-Policy'),/https?:/);
    assert.equal(h.get('X-Content-Type-Options'),'nosniff');assert.equal(h.get('X-Frame-Options'),'SAMEORIGIN');
  }
});
