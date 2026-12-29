import test from 'node:test';
import assert from 'node:assert/strict';
import {open,iso,today} from './yardim.mjs';
const hotel=(city,from,to,more={})=>({hotel:city+' Örnek Otel',city,checkIn:iso(from),checkOut:iso(to),...more});
test('harita: grup her gün doğru şehirde; çıkış günü yeni şehir, boş gece, son gün, bilinmeyen şehir',async()=>{
  const s=await open(),g=await s.add('bir','DEMO-A',{arrival:iso(-1),departure:iso(5)}),x=await s.add('bir','DEMO-X');
  await s.plan('bir',g.id,{hotels:[hotel('GÖREME ',-1,1),hotel('izmir',1,2),hotel('Van',0,5,{status:'İptal'}),hotel('Bodrum',3,5)]});
  await s.plan('bir',x.id,{hotels:[hotel('Paris',-1,4)]});
  const r=await s.json('bir','/api/map');assert.equal(r.status,200);assert.equal(r.days.length,14);assert.equal(r.days[1],today());
  const a=r.groups.find(q=>q.id===g.id),at=n=>{const w=a.where[n+1];return w&&[a.stops[w.stop].city,w.gap];};
  assert.deepEqual([-1,0,1,2,3,4,5,6].map(at),[['Kapadokya',false],['Kapadokya',false],['İzmir',false],['İzmir',true],['Bodrum',false],['Bodrum',false],['Bodrum',false],null]);
  const b=r.groups.find(q=>q.id===x.id);assert.equal(b.stops[0].city,null);assert.equal(b.stops[0].label,'Paris');
});
test('harita: ana grup iki kez sayılmaz, iptal ve arşiv görünmez, bilinmeyen yolcu sıfır değildir',async()=>{
  const s=await open(),main=await s.add('bir','DEMO-M',{isMain:true,guides:'Örnek Rehber'}),sub=await s.add('bir','DEMO-S',{parentId:main.id}),off=await s.add('bir','DEMO-I',{status:'Cancelled'});
  await s.plan('bir',main.id,{hotels:[hotel('Konya',-1,4)]});
  const {groups}=await s.json('bir','/api/map');assert.deepEqual(groups.map(g=>g.id),[sub.id]);assert.ok(off.id);
  assert.equal(groups[0].stops[0].city,'Konya');assert.equal(groups[0].guide,'Örnek Rehber');
  s.sqlite.exec("UPDATE rota_objects SET value=json_set(value,'$.groups[1].pax',NULL) WHERE k LIKE '%operations-v1.json'");
  assert.equal((await s.json('bir','/api/map')).groups[0].pax,null);
});
test('harita: eksikler Eksikler ekranıyla aynıdır; roller, hatalı tarih ve yazma kapalı',async()=>{
  const s=await open(['bir','iki'],{demo:true});await s.member('operator');await s.member('guide',[1]);
  const [map,check]=await Promise.all([s.json('operator','/api/map'),s.json('operator','/api/check?sure=14')]);
  for(const g of check.groups){const seen=map.groups.find(x=>x.id===g.id);if(seen&&g.items.every(i=>i.date<=map.days.at(-1)))assert.deepEqual(seen.missing,g.items.map(i=>i.text));}
  assert.ok(map.groups.some(g=>!g.missing.length)&&map.groups.some(g=>g.missing.length));assert.ok(map.groups.filter(g=>g.stops.length>2).length>=4);
  for(const path of ['/api/map','/harita'])assert.equal((await s.call('guide',path)).status,403);
  assert.equal((await s.call('bir','/api/map?gun=2026-02-31')).status,400);assert.equal((await s.call('bir','/api/map?sure=900')).status,400);
  assert.equal((await s.call('bir','/api/map','POST')).status,405);assert.match(await (await s.call('bir','/harita')).text(),/id="tourMap"/);
});
