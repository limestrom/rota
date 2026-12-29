// Public try-out: separate copy per visitor, closed account actions, limits and daily removal.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {localDatabase} from '../standalone/database.mjs';
import {demo,cleaning,STARTS,MAX_BODY,MAX_COPY_SIZE} from '../standalone/demo.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8'),origin='http://127.0.0.1:4173';
function open(){
  const sqlite=new DatabaseSync(':memory:');
  for(const file of ['standalone/schema.sql','migrations/0002_hesaplar.sql'])sqlite.exec(read(file));
  const db=localDatabase(sqlite);
  const call=(cookie,path,{method='GET',body,headers={},address='1.1.1.1'}={})=>demo(new Request(origin+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(method==='GET'?{}:{Origin:origin,'Content-Type':'application/json'}),...headers},...(method==='GET'?{}:{body:typeof body==='string'?body:JSON.stringify(body??{})})}),db,{address});
  const enter=async(role,cookie='',options={})=>{const r=await call(cookie,'/demo/gir',{method:'POST',body:'rol='+role,...options});return {r,cookie:(r.headers.get('set-cookie')||'').split(';')[0]};};
  const count=(table,where='1')=>sqlite.prepare('SELECT COUNT(*) n FROM '+table+' WHERE '+where).get().n;
  return {sqlite,db,call,enter,count};
}
const account=async(call,cookie)=>(await call(cookie,'/api/account')).json();

test('demo: üç rol kayıt olmadan açılır, girişsiz veri verilmez',async()=>{
  const {call,enter}=open();
  assert.equal((await call('','/api/groups')).status,401);
  assert.equal((await call('','/')).headers.get('Location'),'/giris');
  assert.match(await (await call('','/giris')).text(),/Yönetici olarak gir[\s\S]*Gerçek kişi veya müşteri bilgisi girme/);
  for(const [role,name] of [['yonetici','owner'],['operasyon','operator'],['rehber','guide']]){
    const {r,cookie}=await enter(role);assert.equal(r.status,303);assert.equal((await account(call,cookie)).role,name);
  }
  const {cookie}=await enter('rehber'),mine=await (await call(cookie,'/api/guide')).json();
  assert.equal(mine.groups.length,3);assert.ok(mine.groups.every(g=>g.paper&&g.program));
});
test('demo: bir ziyaretçinin değişikliğini başkası görmez, rol değişince kopya aynı kalır',async()=>{
  const {call,enter,count}=open(),a=await enter('yonetici'),b=await enter('yonetici');
  const list=await (await call(a.cookie,'/api/groups')).json(),g=list.groups[0];
  assert.equal((await call(a.cookie,'/api/groups/'+g.id+'/preparation',{method:'PUT',body:{revision:list.revision,vehicle:'34 TEST 1',checks:[true,true,true,true]}})).status,200);
  assert.ok(!JSON.stringify(await (await call(b.cookie,'/api/groups')).json()).includes('34 TEST 1'));
  const other=await enter('operasyon',a.cookie);
  assert.ok(JSON.stringify(await (await call(other.cookie,'/api/groups')).json()).includes('34 TEST 1'));
  assert.equal((await call(a.cookie,'/api/groups')).status,401);assert.equal(count('rota_agencies'),2);
  assert.match(await (await call(other.cookie,'/')).text(),/Kurgusal veri · <a href="\/giris">Rol değiştir<\/a>/);
});
test('demo: şifre, davet ve hesap açma kapalı; başka siteden giriş başlatılamaz',async()=>{
  const {call,enter,count}=open(),{cookie}=await enter('yonetici');
  for(const path of ['giris','sifre','ad','davet','davet-bilgi','davet-kabul','kaldir','oturumlari-kapat'])
    assert.equal((await call(cookie,'/hesap/'+path,{method:'POST'})).status,403,path);
  assert.equal((await call(cookie,'/davet')).headers.get('Location'),'/giris');
  assert.equal((await call(cookie,'/hesap/liste',{method:'POST'})).status,200);
  assert.equal((await enter('yonetici','',{headers:{Origin:'https://kotu.example'}})).r.status,403);
  assert.equal((await enter('toString')).r.status,400);
  assert.equal((await call(cookie,'/hesap/cikis',{method:'POST'})).status,303);assert.equal((await call(cookie,'/api/groups')).status,401);
  assert.equal(count('rota_agencies'),1);assert.equal(count('rota_users'),3);
});
test('demo: deneme sayısı, kayıt boyu ve kopya boyu sınırlı',async()=>{
  const {call,enter,sqlite,count}=open(),{cookie}=await enter('yonetici');
  const tries=await Promise.all(Array.from({length:20},()=>enter('yonetici')));
  assert.ok(tries.some(x=>x.r.status===429));assert.equal(count('rota_agencies'),STARTS);
  assert.equal((await enter('yonetici','',{address:'2.2.2.2'})).r.status,303);
  assert.equal((await call(cookie,'/api/preferences',{method:'PUT',body:'"'+'a'.repeat(MAX_BODY)+'"'})).status,413);
  const {email}=await account(call,cookie);assert.ok(email.includes('demo-'));
  sqlite.prepare('INSERT INTO rota_objects VALUES(?,?,?)').run('acente/'+email.split('@')[1].split('.')[0]+'/dolu.json','a'.repeat(MAX_COPY_SIZE),'x');
  const full=await call(cookie,'/api/preferences',{method:'PUT',body:{}});assert.equal(full.status,413);assert.match((await full.json()).error,/doldu/);
});
test('demo: bir günü geçen ve fazla olan kopyalar bütün kayıtlarıyla silinir, başka acente silinmez',async()=>{
  const {call,enter,sqlite,db,count}=open(),old=await enter('yonetici');
  const list=await (await call(old.cookie,'/api/groups')).json();
  await call(old.cookie,'/api/groups/1/preparation',{method:'PUT',body:{revision:list.revision,vehicle:'34 ESKI 1',checks:[true,true,true,true]}});
  assert.ok(count('rota_audit')>0);
  sqlite.exec("UPDATE rota_agencies SET created_at='2020-01-01T00:00:00.000Z'");
  sqlite.exec("INSERT INTO rota_agencies VALUES('gercek','Gerçek','a@b.test',0,'2020-01-01');INSERT INTO rota_objects VALUES('acente/gercek/x.json','{}','e'),('operations-v1.json','{}','e')");
  const fresh=await enter('yonetici');
  assert.equal(count('rota_audit'),0);assert.equal(count('rota_users'),3);assert.equal(count('rota_sessions'),1);
  assert.equal((await call(old.cookie,'/api/groups')).status,401);assert.equal((await call(fresh.cookie,'/api/groups')).status,200);
  const last=await enter('yonetici');await db.batch(cleaning(db,1));
  assert.equal((await call(fresh.cookie,'/api/groups')).status,401);assert.equal((await call(last.cookie,'/api/groups')).status,200);
  assert.equal(count('rota_objects',"k IN ('acente/gercek/x.json','operations-v1.json')"),2);assert.equal(count('rota_agencies',"id='gercek'"),1);
});
