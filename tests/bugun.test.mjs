import test from 'node:test';
import assert from 'node:assert/strict';
import {open,iso,origin} from './yardim.mjs';
async function start(){
  const s=await open(),g=await s.add('bir','DEMO-A'),other=await s.add('bir','DEMO-B');
  for(const x of [g,other])await s.plan('bir',x.id,{days:[{linkId:'a',date:iso(0),time:'09:00',title:'Kale',note:'GIZLI'},{linkId:'b',date:iso(0),time:'14:00',title:'Müze'},{linkId:'c',date:iso(1),time:'10:00',title:'Yarınki iş'}]});
  await s.member('guide',[g.id]);assert.equal((await s.paper('guide@ornek.test',g.id)).status,200);
  const program=async()=>(await s.json('guide','/api/guide')).groups[0].program,mark=(taskId,done=true,more={})=>s.json('guide','/api/guide','PUT',{groupId:g.id,taskId,done,...more});
  return {s,g,other,program,mark};
}
test('rehber: iş işaretlenir, geri alınır, çift basma tek kayıttır, harita son işi gösterir',async()=>{
  const {s,g,program,mark}=await start(),[kale,muze]=await program();
  assert.equal(kale.doneAt,'');const [a,b]=await Promise.all([mark(kale.id),mark(kale.id)]);assert.equal(a.status,200);assert.equal(b.status,200);assert.equal(a.doneAt,b.doneAt);
  assert.equal((await mark(muze.id)).status,200);
  assert.match((await s.json('bir','/api/map')).groups.find(x=>x.id===g.id).last,/^14:00 Müze · \d\d\.\d\d \d\d:\d\d$/);
  const stored=JSON.parse(s.sqlite.prepare("SELECT value FROM rota_objects WHERE k LIKE '%rota-today-v1.json'").get().value);assert.equal(stored.marks.length,2);
  assert.equal((await mark(muze.id,false)).doneAt,'');assert.deepEqual((await program()).map(t=>!!t.doneAt),[true,false,false]);
  assert.ok((await s.json('bir','/api/edit-history')).rows.some(r=>r.area==='Tamamlanan işler'&&/Kale/.test(r.target)));
});
test('rehber: program değişince işaret başka işe geçmez',async()=>{
  const {s,g,program,mark}=await start(),[kale]=await program();await mark(kale.id);
  const days=(await s.json('bir','/api/groups')).groups.find(x=>x.id===g.id).operationalPlan.days;
  await s.plan('bir',g.id,{days:[{linkId:'yeni',date:iso(0),time:'08:00',title:'Yeni iş'},...days]});
  assert.deepEqual((await program()).filter(t=>t.doneAt).map(t=>t.title),['Kale']);
  const now=(await s.json('bir','/api/groups')).groups.find(x=>x.id===g.id).operationalPlan.days.map(d=>d.title==='Kale'?{...d,title:'Başka yer'}:d);
  await s.plan('bir',g.id,{days:now});assert.equal((await program()).filter(t=>t.doneAt).length,0);
});
test('rehber: başka grup, yarınki iş, olmayan iş, başka site ve hatalı girdi hiçbir şey yazmaz',async()=>{
  const {s,g,other,program,mark}=await start(),list=await program();
  assert.equal((await mark(list[2].id)).status,400);assert.equal((await mark('yok')).status,404);assert.equal((await mark(list[0].id,'evet')).status,404);
  assert.equal((await s.call('guide','/api/guide','PUT',{groupId:other.id,taskId:list[0].id,done:true})).status,404);
  assert.equal((await s.call('guide','/api/guide','PUT',{groupId:g.id,taskId:list[0].id,done:true},{Origin:'https://kotu.example'})).status,403);
  assert.equal((await s.call('bir','/api/guide','PUT',{groupId:g.id,taskId:list[0].id,done:true})).status,403);
  assert.equal(s.sqlite.prepare("SELECT COUNT(*) n FROM rota_objects WHERE k LIKE '%rota-today-v1.json'").get().n,0);
  assert.doesNotMatch(JSON.stringify(await s.json('guide','/api/guide')),/GIZLI|DEMO-B/);
  await s.paper('guide@ornek.test',g.id,{released:false,text:'x'});assert.equal((await mark(list[0].id)).status,404,'program kapanınca işaret de kapanır');
});
test('rehber: sorun bildirimi işe bağlanır, eski işaretler temizlenir',async()=>{
  const {s,g,program,mark}=await start(),[kale,muze]=await program();
  const send=body=>s.json('guide','/api/guide','POST',{groupId:g.id,kind:'delay',message:'Kale: gecikme',...body});
  assert.equal((await send({taskId:'yok'})).status,404);assert.equal((await send({taskId:kale.id})).status,201);assert.equal((await s.json('guide','/api/guide')).reports[0].taskId,kale.id);
  await mark(kale.id);const old=new Date(Date.now()-61*864e5).toISOString();
  s.sqlite.prepare("UPDATE rota_objects SET value=json_set(value,'$.marks[0].at',?) WHERE k LIKE '%rota-today-v1.json'").run(old);
  await mark(muze.id);const {marks}=JSON.parse(s.sqlite.prepare("SELECT value FROM rota_objects WHERE k LIKE '%rota-today-v1.json'").get().value);assert.deepEqual(marks.map(m=>m.id),[muze.id]);
  for(const n of ['manzara','manzara-aksam'])assert.equal((await s.call('guide','/assets/'+n+'.webp')).status,200);assert.match(await (await s.call('guide','/rehber')).text(),/id="flow"/);assert.ok(origin);
});
