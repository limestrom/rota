import test from 'node:test';
import assert from 'node:assert/strict';
import {open} from './yardim.mjs';
const range='/api/reports?donem=aralik&bas=2026-12-01&son=2027-02-28';
async function start(){
  const s=await open(['bir','iki']),h=(city,checkIn,checkOut,more={})=>({hotel:city+' Otel',city,checkIn,checkOut,...more});
  const a=await s.add('bir','DEMO-A',{agency:'Bir Tur',arrival:'2026-12-30',departure:'2027-01-03',pax:10,guides:'Ayşe, Mehmet'});
  const b=await s.add('bir','DEMO-B',{agency:'Bir Tur',arrival:'2027-01-02',departure:'2027-01-05',pax:20,guides:'Ayşe'});
  const c=await s.add('bir','=1+1;"x"',{agency:'İki Tur',arrival:'2027-01-31',departure:'2027-02-01',pax:5});
  const before=await s.add('bir','DEMO-ONCE',{arrival:'2026-11-28',departure:'2026-12-02',pax:7,guides:'Ali'});
  const off=await s.add('bir','DEMO-IPTAL',{arrival:'2027-01-10',departure:'2027-01-12',pax:90,status:'Cancelled'});
  const main=await s.add('bir','DEMO-ANA',{agency:'Üç Tur',arrival:'2027-02-10',departure:'2027-02-12',pax:30,isMain:true}),sub=await s.add('bir','DEMO-ALT',{agency:'Üç Tur',arrival:'2027-02-10',departure:'2027-02-12',pax:12,parentId:main.id});
  await s.plan('bir',a.id,{hotels:[h('İstanbul','2026-12-30','2027-01-01'),h('istanbul','2026-12-31','2027-01-01'),h('Konya','2027-01-01','2027-01-03'),h('Van','2026-12-30','2027-01-03',{status:'İptal'})]});
  await s.plan('bir',b.id,{hotels:[h('Paris','2027-01-02','2027-01-04')]});
  return {s,a,b,c,before,off,main,sub};
}
const pick=(rows,...keys)=>rows.map(r=>keys.map(k=>k==='ids'?r.ids.length:r[k]));
test('raporlar: elle hesaplanmış toplamlar, ay ve yıl değişimi, ana grup, iptal',async()=>{
  const {s,off}=await start(),r=await s.json('bir',range);assert.equal(r.status,200);
  assert.deepEqual(pick(r.months,'month','pax','ids'),[['2026-12',10,1],['2027-01',25,2],['2027-02',12,1]]);
  assert.deepEqual(pick(r.agencies,'name','value'),[['Bir Tur',30],['Üç Tur',12],['İki Tur',5]]);
  assert.deepEqual(r.total,{pax:47,groups:4,average:12,nights:80,busy:{day:'2027-01-02',groups:2,pax:30}});
  assert.deepEqual(pick(r.cities,'name','value'),[['Paris',40],['İstanbul',20],['Konya',20]]);
  assert.deepEqual(pick(r.guides,'name','ids','days'),[['Ayşe',2,7],['Mehmet',1,5],['Atanmamış',2,5]]);
  assert.deepEqual(r.days.slice(0,3),[['2026-12-01',1,7],['2026-12-02',1,7],['2026-12-03',0,0]],'önceden gelen grup yalnız takvimde');
  const sum=rows=>rows.reduce((n,x)=>n+(x.pax??x.value),0);assert.equal(sum(r.months),r.total.pax);assert.equal(sum(r.agencies),r.total.pax);assert.equal(r.days.length,90);
  const all=await s.json('bir',range+'&hepsi=1');assert.ok(all.groups.some(g=>g.id===off.id));assert.equal(all.total.pax,137);
});
test('raporlar: girilmemiş yolcu sıfır sayılmaz, eksik tarih bildirilir',async()=>{
  const {s,a,b}=await start(),index=id=>JSON.parse(s.sqlite.prepare("SELECT value FROM rota_objects WHERE k='acente/bir/operations-v1.json'").get().value).groups.findIndex(g=>g.id===id);
  s.sqlite.exec(`UPDATE rota_objects SET value=json_set(value,'$.groups[${index(a.id)}].pax',NULL,'$.groups[${index(b.id)}].departure','') WHERE k='acente/bir/operations-v1.json'`);
  const r=await s.json('bir',range);assert.deepEqual(r.unknown,[a.id]);assert.deepEqual(r.undated.map(g=>g.id),[b.id]);assert.equal(r.months[0].unknown,1);assert.equal(r.total.pax,17);assert.equal(r.total.average,9);
});
test('raporlar: CSV Türkçe Excel ile uyumlu ve formül çalıştırmaz',async()=>{
  const {s}=await start(),r=await s.call('bir',range+'&bicim=csv'),bytes=new Uint8Array(await r.arrayBuffer()),text=new TextDecoder().decode(bytes);
  assert.deepEqual([...bytes.slice(0,3)],[0xef,0xbb,0xbf]);assert.match(r.headers.get('Content-Disposition'),/attachment/);
  const lines=text.trim().split('\r\n');assert.equal(lines.length,5);assert.equal(lines[1],'DEMO-A;;Bir Tur;30.12.2026;03.01.2027;10;Ayşe, Mehmet;İstanbul, Konya;40');assert.ok(text.includes(`"'=1+1;""x"""`),text);
});
test('raporlar: rol, acente ayrılığı, tarih sınırı ve yazma',async()=>{
  const {s,a}=await start();await s.member('guide',[a.id]);await s.member('operator');
  for(const path of [range,'/raporlar'])assert.equal((await s.call('guide',path)).status,403);
  assert.equal((await s.call('operator',range)).status,200);assert.equal((await s.json('iki',range)).total.groups,0);
  for(const bad of ['donem=aralik','donem=aralik&bas=2026-02-31&son=2026-03-01','donem=aralik&bas=2026-03-02&son=2026-03-01','donem=aralik&bas=2025-01-01&son=2027-01-01','donem=x'])assert.equal((await s.call('bir','/api/reports?'+bad)).status,400,bad);
  assert.equal((await s.call('bir','/api/reports?donem=aralik&bas=2025-01-01&son=2026-12-31')).status,200);assert.equal((await s.call('bir',range,'POST')).status,405);
  for(const kind of ['yil','12ay','ay'])assert.equal((await s.call('bir','/api/reports?donem='+kind)).status,200);
});
