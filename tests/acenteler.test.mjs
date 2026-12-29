// hesaplar, düzenleme kaydı ve acenteye özel listeler.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {localDatabase} from '../standalone/database.mjs';
import {agencySetup} from '../standalone/accounts.mjs';
import {site} from '../standalone/site.mjs';
const origin='https://rota.test',proof=n=>String(n).repeat(64).slice(0,64);
function open(){
  const db=new DatabaseSync(':memory:');
  for(const file of ['../standalone/schema.sql','../migrations/0002_hesaplar.sql'])db.exec(readFileSync(new URL(file,import.meta.url),'utf8'));
  return {db,d1:localDatabase(db)};
}
async function agency(ctx,id,name,owner,demo){
  const {statements,token}=await agencySetup({id,name,owner,demo});
  for(const [sql,args] of statements)ctx.db.prepare(sql).run(...args);
  return token;
}
const client=(ctx,address='1.1.1.1')=>{
  let cookie='';
  const call=async(path,{method='GET',body,headers={}}={})=>{
    const r=await site(new Request(origin+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(method==='GET'?{}:{Origin:origin,'Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}),ctx.d1,{address});
    const set=r.headers.get('set-cookie');if(set)cookie=set.split(';')[0];
    return r;
  };
  const json=async(path,options)=>{const r=await call(path,options);return {status:r.status,...await r.json()};};
  return {call,json,post:(path,body)=>json(path,{method:'POST',body}),put:(path,body)=>json(path,{method:'PUT',body}),get cookie(){return cookie;},set cookie(v){cookie=v;}};
};
async function owner(ctx,id='ana',demo=true,email='a@ornek.test',name='Ayşe Örnek'){
  const token=await agency(ctx,id,'Acente '+id,email,demo),c=client(ctx);
  assert.equal((await c.post('/hesap/davet-kabul',{token,name,proof:proof(1)})).status,200);
  return c;
}
async function member(ctx,boss,email,role,name){
  const team=await boss.json('/api/team');
  assert.equal((await boss.put('/api/team',{action:'member',email,role,groups:[],revision:team.revision})).status,200,'ekip ekleme');
  const {link}=await boss.post('/hesap/davet',{email}),c=client(ctx,'2.2.2.2');
  assert.equal((await c.post('/hesap/davet-kabul',{token:link.split('#')[1],name,proof:proof(2)})).status,200);
  return c;
}
const newGroup=name=>({name,agency:'Deneme',arrival:'2027-03-01',departure:'2027-03-05',pax:20,market:'Avrupa',country:'İspanya'});

test('1 Giriş yapmadan hiçbir kayıt görünmez; giriş ekranı ve yanlış şifre',async()=>{
  const ctx=open(),boss=await owner(ctx),guest=client(ctx);
  assert.equal((await guest.call('/api/groups')).status,401);
  const first=await guest.call('/gruplar');assert.equal(first.status,303);assert.match(first.headers.get('location'),/^\/giris\?devam=/);
  const page=await (await guest.call('/giris')).text();assert.match(page,/type="password"/);assert.doesNotMatch(page,/Ayşe/);
  assert.equal((await guest.post('/hesap/giris',{email:'a@ornek.test',proof:proof(9)})).status,401);
  const unknown=await guest.post('/hesap/giris',{email:'yok@ornek.test',proof:proof(9)});assert.equal(unknown.status,401);assert.match(unknown.error,/E-posta veya şifre/);
  assert.equal((await guest.post('/hesap/giris',{email:' A@Ornek.test ',proof:proof(1)})).status,200);
  assert.equal((await guest.call('/api/groups')).status,200);
  assert.match((await boss.call('/')).headers.get('set-cookie')||'yok',/yok/);
  const raw=await site(new Request(origin+'/hesap/giris',{method:'POST',headers:{Origin:origin},body:JSON.stringify({email:'a@ornek.test',proof:proof(1)})}),ctx.d1,{address:'9'});
  assert.match(raw.headers.get('set-cookie'),/^__Host-rota=.*HttpOnly; SameSite=Lax.*Secure/);
});
test('2 Başka siteden gelen istek ve çok fazla yanlış deneme durur',async()=>{
  const ctx=open();await owner(ctx);const c=client(ctx,'5.5.5.5');
  const foreign=await c.call('/hesap/giris',{method:'POST',body:{email:'a@ornek.test',proof:proof(1)},headers:{Origin:'https://baska.test'}});assert.equal(foreign.status,403);
  for(let i=0;i<10;i++)assert.equal((await c.post('/hesap/giris',{email:'a@ornek.test',proof:proof(8)})).status,401);
  assert.equal((await c.post('/hesap/giris',{email:'a@ornek.test',proof:proof(1)})).status,429);
});
test('3 Davet bağlantısı bir kez çalışır, veritabanında açık hâliyle durmaz',async()=>{
  const ctx=open(),token=await agency(ctx,'ana','Örnek','a@ornek.test',true),c=client(ctx);
  assert.equal((await c.post('/hesap/davet-bilgi',{token})).agency,'Örnek');
  assert.equal((await c.post('/hesap/davet-kabul',{token,name:'Ayşe',proof:proof(1)})).status,200);
  assert.equal((await client(ctx).post('/hesap/davet-kabul',{token,name:'Kötü',proof:proof(3)})).status,404);
  const all=['rota_invites','rota_users','rota_sessions'].map(t=>JSON.stringify(ctx.db.prepare('SELECT * FROM '+t).all())).join();
  for(const value of [token,proof(1),c.cookie.split('=')[1]])assert.ok(!all.includes(value));
});
test('4 Aynı acentede birden fazla kişi; yetkiler ve ekipten çıkarma',async()=>{
  const ctx=open(),boss=await owner(ctx),op=await member(ctx,boss,'b@ornek.test','operator','Burak Örnek');
  assert.equal((await op.json('/api/account')).displayName,'Burak Örnek');
  assert.equal((await op.post('/hesap/davet',{email:'c@ornek.test'})).status,403);
  assert.equal((await op.call('/ekip')).status,403);
  assert.equal((await boss.post('/hesap/davet',{email:'c@ornek.test'})).status,404);
  assert.equal((await boss.post('/hesap/kaldir',{email:'b@ornek.test'})).status,409);
  const second=await member(ctx,boss,'d@ornek.test','owner','Deniz Örnek');
  assert.equal((await second.call('/ekip')).status,200);
  assert.equal((await second.post('/hesap/davet',{email:'a@ornek.test'})).status,403);
  const team=await boss.json('/api/team');
  assert.equal((await boss.put('/api/team',{action:'remove',email:'b@ornek.test',revision:team.revision})).status,200);
  assert.equal((await op.call('/api/groups')).status,403,'ekipten çıkan hemen erişemez');
  assert.equal((await boss.post('/hesap/kaldir',{email:'b@ornek.test'})).status,200);
  assert.equal((await op.call('/api/groups')).status,401);
});
test('5 Her düzenleme kişi adı, eski ve yeni değerle kaydedilir',async()=>{
  const ctx=open(),boss=await owner(ctx,'ege',false),op=await member(ctx,boss,'b@ornek.test','operator','Burak Örnek');
  let list=await op.json('/api/groups');
  const made=await op.post('/api/groups',{revision:list.revision,group:newGroup('KAYIT-1')});assert.equal(made.status,201,JSON.stringify(made));
  list=await boss.json('/api/groups');const g=list.groups[0];
  const changed=await boss.put('/api/groups/'+g.id,{revision:list.revision,group:{...g,pax:25,paxBreakdown:undefined,responsible:'Ayşe'}});assert.equal(changed.status,200,JSON.stringify(changed));
  const log=await op.json('/api/edit-history');
  const [last,first]=log.rows.filter(r=>r.area==='Gruplar');
  assert.equal(last.name,'Ayşe Örnek');assert.equal(last.target,'KAYIT-1');assert.equal(last.action,'Değiştirildi');
  const pax=last.changes.find(c=>c.field==='PAX');assert.deepEqual([pax.from,pax.to],['20','25']);
  assert.equal(first.name,'Burak Örnek');assert.equal(first.action,'Eklendi');
  const rol=log.rows.find(r=>r.area==='Ekip').changes.find(c=>c.field==='Rol');assert.equal(rol.to,'Operasyon');
  list=await op.json('/api/groups');
  assert.equal((await op.put('/api/groups/'+g.id+'/preparation',{revision:list.revision,vehicle:'34 X 1',checks:[true,false,false,false]})).status,200);
  const tick=(await op.json('/api/edit-history')).rows[0].changes;assert.ok(tick.some(c=>/^Hazırlık · \D/.test(c.field)&&c.to==='Evet'),JSON.stringify(tick));assert.equal(tick.filter(c=>c.field.startsWith('Hazırlık')).length,1);
  const only=await op.json('/api/edit-history?kisi='+encodeURIComponent('b@ornek.test'));
  assert.ok(log.people.length>=2);assert.ok(only.status===200);
  assert.equal((await boss.call('/api/edit-history',{method:'PUT',body:{}})).status,405);
});
test('6 Kayıt yazılamazsa düzenleme de yazılmaz',async()=>{
  const ctx=open(),boss=await owner(ctx,'ege',false),list=await boss.json('/api/groups');
  ctx.db.exec("CREATE TRIGGER dur BEFORE INSERT ON rota_audit BEGIN SELECT RAISE(ABORT,'dur'); END");
  const r=await boss.post('/api/groups',{revision:list.revision,group:newGroup('OLMAZ')});assert.ok(r.status>=500,String(r.status));
  assert.equal((await boss.json('/api/groups')).groups.length,0);
  ctx.db.exec('DROP TRIGGER dur');
  const before=ctx.db.prepare('SELECT COUNT(*) AS n FROM rota_audit').get().n;
  assert.equal((await boss.post('/api/groups',{revision:'eski',group:newGroup('OLMAZ')})).status,409);
  assert.equal(ctx.db.prepare('SELECT COUNT(*) AS n FROM rota_audit').get().n,before);
});
test('7 Acenteler birbirinin kaydını, listesini ve geçmişini görmez',async()=>{
  const ctx=open(),a=await owner(ctx,'ana',true),b=await owner(ctx,'ege',false,'x@ege.test','Ece Ege');
  assert.ok((await a.json('/api/groups')).groups.length>0);assert.equal((await b.json('/api/groups')).groups.length,0);
  const cat=await b.json('/api/catalog');assert.deepEqual([cat.catalog.regions.length,cat.catalog.tours.length],[0,0]);
  cat.catalog.regions.push({id:'BOZCAADA',name:'Bozcaada',city:'Çanakkale'});
  assert.equal((await b.put('/api/catalog',{catalog:cat.catalog,revision:cat.revision})).status,200);
  const pages=await Promise.all(Array.from({length:12},(_,i)=>(i%2?a:b).call('/bolge-girisi').then(r=>r.text())));
  pages.forEach((page,i)=>assert.equal(page.includes('Bozcaada'),i%2===0));
  assert.ok(!(await a.json('/api/catalog')).catalog.regions.some(r=>r.id==='BOZCAADA'));
  assert.ok((await a.json('/api/edit-history')).rows.every(r=>r.email!=='x@ege.test'));
  const team=await a.json('/api/team');
  await a.put('/api/team',{action:'member',email:'x@ege.test',role:'operator',groups:[],revision:team.revision});
  assert.equal((await a.post('/hesap/davet',{email:'x@ege.test'})).status,409,'başka acentenin hesabı alınamaz');
});
test('8 Bölge ve tur eklenir, adı değişir, kapanır; eski kayıt bozulmaz',async()=>{
  const ctx=open(),boss=await owner(ctx,'ege',false);
  const save=async edit=>{const c=await boss.json('/api/catalog');edit(c.catalog);return boss.put('/api/catalog',{catalog:c.catalog,revision:c.revision});};
  assert.equal((await save(c=>{c.regions.push({id:'BOZCAADA',name:'Bozcaada',city:'Çanakkale'});c.tours.push({id:'bag-turu',name:'Bağ Turu',region:'BOZCAADA'});c.lists.dayTypes.push({id:'Atölye',name:'Atölye'});})).status,200);
  let list=await boss.json('/api/groups');const {group}=await boss.post('/api/groups',{revision:list.revision,group:newGroup('BAG-1')});
  const plan={hotels:[],flights:[],days:[{date:'2027-03-02',type:'Atölye',title:'Seramik'}],optionalTours:[{linkId:'t1',name:'bağ turu',date:'2027-03-02',price:40,currency:'EUR',purchasers:['A','B','C']}]};
  list=await boss.json('/api/groups');
  assert.equal((await boss.put('/api/groups/'+group.id+'/operations',{revision:list.revision,plan})).status,200);
  let rows=(await boss.json('/api/operations-calendar?type=turlar&month=2027-03')).records;
  assert.deepEqual([rows.length,rows[0][1],rows[0][2],rows[0][9].tour],[1,'BAG-1',3,'bag-turu']);
  list=await boss.json('/api/groups');
  const imported=await boss.post('/api/groups/regions',{revision:list.revision,action:'apply',mode:'add',rows:[{name:'BAG-1',date:'2027-03-02',region:'BOZCAADA',groupId:group.id,pax:20}]});
  assert.ok([200,503].includes(imported.status),JSON.stringify(imported));
  assert.equal((await save(c=>{c.tours[0].name='Bağ ve Şarap Turu';c.regions[0].off=true;})).status,200);
  rows=(await boss.json('/api/operations-calendar?type=turlar&month=2027-03')).records;assert.equal(rows.length,1,'eski adla girilen satış bağlı kalır');
  assert.match((await save(c=>{c.tours.pop();})).error,/silinmez/);
  assert.match((await save(c=>{c.lists.dayTypes.find(x=>x.id==='Restoran').off=true;})).error,/gerekli/);
  assert.match((await save(c=>{c.regions.push({id:'X',name:'<img>'});})).error,/kullanılamaz/);
  assert.match((await save(c=>{c.regions.push({id:"a');alert('1",name:'Deneme'});})).error,/kullanılamıyor/);
  const stale=await boss.put('/api/catalog',{catalog:(await boss.json('/api/catalog')).catalog,revision:'eski'});assert.equal(stale.status,409);
  const log=(await boss.json('/api/edit-history')).rows.filter(r=>r.area==='Listeler ve ayarlar');
  assert.ok(log.some(r=>r.target.includes('Bağ ve Şarap')&&r.changes.some(c=>c.from==='Bağ Turu')),JSON.stringify(log));
  assert.ok(!log.some(r=>r.action==='Sırası değişti'),'sıra değişmeden kayıt düşmez');
  assert.ok(log.length<=6,'başlangıç listeleri düzenleme gibi görünmez: '+log.length);
});
test('9 Listeleri yalnız yönetici değiştirir; rehbere acente listesi gönderilmez',async()=>{
  const ctx=open(),boss=await owner(ctx),op=await member(ctx,boss,'b@ornek.test','operator','Burak');
  const c=await op.json('/api/catalog');assert.equal(c.canEdit,false);
  assert.equal((await op.put('/api/catalog',{catalog:c.catalog,revision:c.revision})).status,403);
  c.catalog.lists.agencies.push({id:'Gizli Müşteri',name:'Gizli Müşteri'});
  assert.equal((await boss.put('/api/catalog',{catalog:c.catalog,revision:c.revision})).status,200);
  const guide=await member(ctx,boss,'r@ornek.test','guide','Rehber Örnek');
  const page=await (await guide.call('/rehber')).text();assert.ok(!page.includes('Gizli Müşteri'));
  assert.equal((await guide.call('/api/catalog')).status,403);assert.equal((await guide.call('/api/edit-history')).status,403);
});
test('10 Hiçbir liste kaydetmeden program eskisi gibi çalışır',async()=>{
  const ctx=open(),boss=await owner(ctx),month=new Date().toISOString().slice(0,7);
  const {catalog}=await boss.json('/api/catalog');
  assert.deepEqual(catalog.regions.map(r=>r.id),['SEHIR','BOGAZ','CAP','PAM','KUS','BUR']);assert.deepEqual(catalog.tours.map(t=>t.id),['balon','chios']);
  for(const type of ['bolge','balon','chios','turlar'])assert.equal((await boss.call('/api/operations-calendar?type='+type+'&month='+month)).status,200,type);
  assert.equal((await boss.call('/api/operations-calendar?type=yok&month='+month)).status,400);
  assert.match((await boss.call('/opsiyonel-turlar?tur=balon')).headers.get('location'),/tur=balon/);
});
test('11 Telefonda menü tek sıradır, açık ekran görünür yere kayar',()=>{
  const css=readFileSync(new URL('../worker/unified-ui.css',import.meta.url),'utf8'),js=readFileSync(new URL('../worker/unified-client.js',import.meta.url),'utf8');
  assert.match(css,/@media\(max-width:768px\)\{\n html\.rota-unified \.rota-shell-header \.nav-island\{display:flex;flex-wrap:nowrap/);assert.match(js,/showActive\(\)/);
});
