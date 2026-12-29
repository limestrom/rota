// silineni geri alma, Eksikler ekranı ve rehbere program gösterme.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {localDatabase} from '../standalone/database.mjs';
import {agencySetup} from '../standalone/accounts.mjs';
import {site} from '../standalone/site.mjs';
const origin='https://rota.test',proof=n=>String(n).repeat(64).slice(0,64);
const iso=n=>new Date(Date.parse(new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Istanbul'})+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
function open(){
  const db=new DatabaseSync(':memory:');
  for(const file of ['../standalone/schema.sql','../migrations/0002_hesaplar.sql'])db.exec(readFileSync(new URL(file,import.meta.url),'utf8'));
  return {db,d1:localDatabase(db)};
}
const client=(ctx,address='1.1.1.1')=>{
  let cookie='';
  const call=async(path,{method='GET',body,headers={}}={})=>{
    const r=await site(new Request(origin+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(method==='GET'?{}:{Origin:origin,'Content-Type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}),ctx.d1,{address});
    const set=r.headers.get('set-cookie');if(set)cookie=set.split(';')[0];return r;
  };
  const json=async(path,options)=>{const r=await call(path,options);return {status:r.status,...await r.json()};};
  return {call,json,post:(path,body)=>json(path,{method:'POST',body}),put:(path,body)=>json(path,{method:'PUT',body})};
};
async function owner(ctx,id='ana',email='a@ornek.test'){
  const {statements,token}=await agencySetup({id,name:'Acente '+id,owner:email,demo:false});
  for(const [sql,args] of statements)ctx.db.prepare(sql).run(...args);
  // A new real agency starts with an empty shared record.
  const c=client(ctx);assert.equal((await c.post('/hesap/davet-kabul',{token,name:'Ayşe',proof:proof(1)})).status,200);return c;
}
async function member(ctx,boss,email,role,groups=[]){
  const {revision}=await boss.json('/api/team');
  assert.equal((await boss.put('/api/team',{action:'member',email,role,groups,revision})).status,200);
  const {link}=await boss.post('/hesap/davet',{email}),c=client(ctx,'2.2.2.2');
  assert.equal((await c.post('/hesap/davet-kabul',{token:link.split('#')[1],name:email,proof:proof(2)})).status,200);return c;
}
async function add(c,name,extra={}){
  const {revision}=await c.json('/api/groups'),r=await c.post('/api/groups',{revision,group:{name,agency:'Deneme',arrival:iso(1),departure:iso(4),pax:20,...extra}});
  assert.equal(r.status,201,JSON.stringify(r));return r.group;
}
const names=async c=>(await c.json('/api/groups')).groups.map(g=>g.name).sort();
const del=async(c,ids)=>c.post('/api/groups/bulk',{action:'delete',ids,revision:(await c.json('/api/groups')).revision});
async function plan(c,g,value){
  const {groups}=await c.json('/api/groups'),old=groups.find(x=>x.id===g.id).operationalPlan||{},base={hotels:[],flights:[],days:[],optionalTours:[],...old};
  const r=await c.put('/api/groups/'+g.id+'/operations',{base,plan:{...base,...value}});assert.equal(r.status,200,JSON.stringify(r));return r.plan;
}

test('1 Silinen grup aynı numara, plan ve rehberle geri gelir; işlem kaydına yazılır',async()=>{
  const ctx=open(),boss=await owner(ctx),g=await add(boss,'DEMO-A');
  await plan(boss,g,{days:[{linkId:'x1',date:iso(2),title:'Şehir turu'}]});
  const guide=await member(ctx,boss,'r@ornek.test','guide',[g.id]);
  assert.equal((await del(boss,[g.id])).status,200);assert.ok(!(await names(boss)).includes('DEMO-A'));
  assert.equal((await guide.json('/api/guide')).groups.length,0);
  const bin=await boss.json('/api/groups/trash');assert.deepEqual(bin.items.map(x=>[x.id,x.name,x.deletedBy]),[[g.id,'DEMO-A','Ayşe']]);
  assert.equal((await boss.post('/api/groups/trash',{action:'restore',id:g.id})).status,200);
  const back=(await boss.json('/api/groups')).groups.find(x=>x.id===g.id);
  assert.equal(back.operationalPlan.days[0].title,'Şehir turu');assert.equal((await guide.json('/api/guide')).groups[0].id,g.id);
  assert.equal((await boss.json('/api/groups/trash')).items.length,0);
  assert.equal((await boss.post('/api/groups/trash',{action:'restore',id:g.id})).status,404,'iki kez geri alınmaz');
  const log=(await boss.json('/api/edit-history')).rows.filter(r=>r.target==='DEMO-A').map(r=>r.action);
  assert.equal(log[0],'Geri alındı');assert.ok(log.includes('Silindi'));
});
test('2 Ana grup alt gruplarıyla geri gelir; alt grup tek başına gelmez; aynı kod uyarılır',async()=>{
  const ctx=open(),boss=await owner(ctx),main=await add(boss,'DEMO-M',{isMain:true}),sub=await add(boss,'DEMO-S',{parentId:main.id});
  assert.equal((await del(boss,[main.id])).affected,2);
  assert.equal((await boss.post('/api/groups/trash',{action:'restore',id:sub.id})).status,409);
  const other=await add(boss,'DEMO-S');
  const clash=await boss.post('/api/groups/trash',{action:'restore',id:main.id});assert.equal(clash.status,409);assert.match(clash.error,/DEMO-S/);
  await del(boss,[other.id]);
  assert.equal((await boss.post('/api/groups/trash',{action:'restore',id:main.id})).affected,2);
  assert.deepEqual((await names(boss)).filter(n=>/DEMO-[MS]/.test(n)),['DEMO-M','DEMO-S']);
  assert.notEqual(other.id,sub.id);
});
test('3 Silinenleri yalnız yönetici görür; acenteler ayrıdır; kalıcı silme ve süre sonu',async()=>{
  const ctx=open(),boss=await owner(ctx),b=await owner(ctx,'ikinci','b@ornek.test'),op=await member(ctx,boss,'o@ornek.test','operator'),g=await add(boss,'DEMO-K'),h=await add(boss,'DEMO-L');
  await del(boss,[g.id]);await del(boss,[h.id]);
  assert.equal((await op.json('/api/groups/trash')).status,403);assert.equal((await op.post('/api/groups/trash',{action:'restore',id:g.id})).status,403);
  assert.equal((await b.json('/api/groups/trash')).items.length,0);assert.equal((await b.post('/api/groups/trash',{action:'restore',id:g.id})).status,404);
  assert.equal((await boss.call('/api/groups/trash',{method:'POST',body:{action:'purge',id:g.id},headers:{Origin:'https://baska.test'}})).status,403);
  assert.equal((await boss.post('/api/groups/trash',{action:'purge',id:g.id})).status,200);
  assert.deepEqual((await boss.json('/api/groups/trash')).items.map(x=>x.name),['DEMO-L']);
  assert.equal((await boss.json('/api/edit-history')).rows[0].action,'Kalıcı silindi');
  assert.doesNotMatch(await (await boss.call('/api/state')).text(),/DEMO-L/,'silinen kayıt başka yere sızmaz');
  const row=ctx.db.prepare("SELECT k,value FROM rota_objects WHERE k LIKE '%rota-trash-v1.json'").get();
  ctx.db.prepare('UPDATE rota_objects SET value=? WHERE k=?').run(row.value.replace(/"deletedAt":"[^"]+"/g,'"deletedAt":"2026-01-01T00:00:00.000Z"'),row.k);
  assert.equal((await boss.json('/api/groups/trash')).items.length,0);
});
test('4 Eksikler ekranı gerçek eksikleri bulur, tamamlanınca susar',async()=>{
  const ctx=open(),boss=await owner(ctx),g=await add(boss,'DEMO-E'),far=await add(boss,'DEMO-UZAK',{arrival:iso(20),departure:iso(22)});
  await add(boss,'DEMO-IPTAL',{status:'Cancelled'});
  const get=async(days=7)=>{const r=await boss.json('/api/check?sure='+days);assert.equal(r.status,200,JSON.stringify(r));return r;};
  const of=(r,name)=>(r.groups.find(x=>x.name===name)?.items||[]).map(i=>i.kind+': '+i.text);
  let r=await get();assert.deepEqual(r.failed,[]);
  assert.ok(of(r,'DEMO-E').includes('guide: Rehber atanmamış')&&of(r,'DEMO-E').includes('vehicle: Araç atanmamış')&&of(r,'DEMO-E').includes('hotel: Otel girilmemiş'));
  assert.ok(!r.groups.some(x=>['DEMO-UZAK','DEMO-IPTAL'].includes(x.name)));assert.ok((await get(30)).groups.some(x=>x.id===far.id));
  assert.ok(r.groups.find(x=>x.id===g.id).items.every(i=>i.urgent));
  await plan(boss,g,{hotels:[{hotel:'Örnek Otel',city:'İzmir',checkIn:iso(1),checkOut:iso(3),status:'Onay bekliyor'}],flights:[{kind:'Geliş',date:iso(1),time:'10:00',flight:'XX100',from:'Lizbon',to:'İzmir'}]});
  r=await get();const now=of(r,'DEMO-E');
  assert.ok(now.some(t=>t.startsWith('hotel: 1 gece için otel yok')),now.join('|'));assert.ok(now.includes('hotel: Örnek Otel onay bekliyor'));
  assert.ok(now.some(t=>/^transfer: Karşılama 10:45 · XX100: Araç/.test(t)),now.join('|'));
  await plan(boss,g,{hotels:[{hotel:'Örnek Otel',checkIn:iso(1),checkOut:iso(4),status:'Onaylı'}],flights:[]});
  let cur=(await boss.json('/api/groups')).groups.find(x=>x.id===g.id);const revision=async()=>(await boss.json('/api/groups')).revision;
  assert.equal((await boss.put('/api/groups/'+g.id,{revision:await revision(),group:{...cur,guides:'Örnek Rehber'}})).status,200);
  assert.equal((await boss.put('/api/groups/'+g.id+'/preparation',{revision:await revision(),vehicle:'ÖRNEK 1',checks:Array(4).fill(true)})).status,200);
  r=await get();assert.deepEqual(of(r,'DEMO-E'),[]);assert.equal(r.clear,1);
  assert.equal((await boss.json('/api/check?gun=2026-02-31')).status,400);assert.equal((await boss.json('/api/check?sure=9999')).status,400);
  assert.equal((await boss.put('/api/check',{})).status,405);
  assert.match(await (await boss.call('/eksikler')).text(),/<h1[^>]*>Eksikler<\/h1>/);
});
test('5 Alt grup, ana gruptaki rehber ve otelle tamam sayılır',async()=>{
  const ctx=open(),boss=await owner(ctx),main=await add(boss,'DEMO-M',{isMain:true,guides:'Örnek Rehber'}),sub=await add(boss,'DEMO-S',{parentId:main.id});
  await plan(boss,main,{hotels:[{hotel:'Örnek Otel',checkIn:iso(1),checkOut:iso(4)}]});
  const kinds=(await boss.json('/api/check')).groups.find(x=>x.id===sub.id).items.map(i=>i.kind);
  assert.ok(!kinds.includes('guide')&&!kinds.includes('hotel')&&kinds.includes('vehicle'),kinds.join());
});
test('6 Rehber programı yalnız açılınca, yalnız kendi grubu için, fiyat ve not olmadan görür',async()=>{
  const ctx=open(),boss=await owner(ctx),g=await add(boss,'DEMO-R'),other=await add(boss,'DEMO-X');
  const secret='GIZLI';
  for(const row of [g,other])await plan(boss,row,{hotels:[{hotel:'Örnek Otel '+row.name,city:'İzmir',supplier:secret,confirmation:secret,note:secret,checkIn:iso(1),checkOut:iso(4)}],
    flights:[{kind:'Geliş',date:iso(1),time:'10:00',flight:'XX100',from:'Lizbon',to:'İzmir',note:secret}],days:[{linkId:'d1',date:iso(2),time:'09:00',title:'Efes',note:secret}],
    optionalTours:[{linkId:'t1',name:'Tekne',date:iso(3),price:777,currency:'EUR',note:secret,purchasers:[secret,'Kişi 2']}]});
  const guide=await member(ctx,boss,'r@ornek.test','guide',[g.id]);
  const paper=async extra=>boss.put('/api/team',{action:'paper',email:'r@ornek.test',groupId:g.id,text:'',released:true,program:true,revision:(await boss.json('/api/team')).revision,...extra});
  assert.equal((await guide.json('/api/guide')).groups[0].program,null,'açılmadan görünmez');
  assert.equal((await paper({released:false})).status,200);assert.equal((await guide.json('/api/guide')).groups[0].program,null);
  assert.equal((await paper({program:false})).status,400);assert.equal((await paper({})).status,200);
  const seen=await guide.json('/api/guide'),text=JSON.stringify(seen),titles=seen.groups[0].program.map(r=>r.title);
  assert.equal(seen.groups.length,1);assert.ok(['Geliş uçuşu XX100','Otele giriş: Örnek Otel DEMO-R','Efes','Opsiyonel tur: Tekne','Transfer: Lizbon → İzmir'].every(t=>titles.includes(t)),titles.join('|'));
  assert.doesNotMatch(text,/GIZLI|777|DEMO-X/);assert.match(text,/2 kişi/);
  assert.deepEqual(seen.groups[0].program.map(r=>r.date),seen.groups[0].program.map(r=>r.date).sort());
  for(const path of ['/api/check','/api/groups/trash','/eksikler'])assert.equal((await guide.call(path)).status,403,path);
});
