import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {bucket,queries} from '../standalone/storage.mjs';
import {run} from '../standalone/runtime.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),origin='http://127.0.0.1';
function site(flag){
 const rows=new Map(),store=bucket(async(q,a)=>{
  if(q===queries.get)return rows.get(a[0])??null;
  if(q===queries.update){const [value,etag,k,old]=a;if(rows.get(k)?.etag!==old)return null;rows.set(k,{value,etag});return {etag};}
  const [k,value,etag]=a;if(q===queries.insert&&rows.has(k))return null;rows.set(k,{value,etag});return {etag};
 });
 const call=async(path,method='GET',body)=>{
  const res=await run(new Request(origin+path,{method,headers:method==='GET'?{}:{Origin:origin,'Content-Type':'application/json'},body:body&&JSON.stringify(body)}),store,null,undefined,flag);
  const text=await res.text();let json;try{json=JSON.parse(text);}catch{}
  return {status:res.status,text,body:json};
 };
 return {rows,call};
}
const group=async s=>{const list=(await s.call('/api/groups')).body;return {revision:list.revision,g:list.groups[0]};};
async function save(s,modify,extra={}){
 const {revision,g}=await group(s),plan=structuredClone(g.operationalPlan);modify(plan);
 return s.call('/api/groups/'+g.id+'/operations','PUT',{linkReview:true,revision,plan,...extra});
}
test('1a Otel adı, tarihi ve şehri birlikte değişince soru çıkar ve onay uygulanır',async()=>{
 for(const modify of [h=>{h.hotel='Yeni Otel';h.checkOut='2027-12-30';},h=>{h.hotel='Yeni Otel';h.city='Bodrum';}]){
  const s=site(),edit=p=>modify(p.hotels[0]);
  const ask=await save(s,edit);assert.equal(ask.status,422);assert.equal(ask.body.linkChanges.length,2);assert.ok(ask.body.linkChanges.every(c=>c.value==='Yeni Otel'&&!c.manual));
  assert.equal((await save(s,edit,{linkDecision:'update',linkChanges:ask.body.linkChanges})).status,200);
  const flights=(await group(s)).g.operationalPlan.flights;assert.equal(flights[0].to,'Yeni Otel');assert.equal(flights[1].from,'Yeni Otel');
 }
});
test('1b İki otelden biri adı ve tarihiyle değişince doğru otel eşleşir',async()=>{
 const s=site(),old=(await group(s)).g.operationalPlan.hotels[0].hotel;
 assert.equal((await save(s,p=>p.hotels.push({...p.hotels[0],id:undefined,hotel:'İkinci Otel',city:'Bursa'}))).status,200);
 const ask=await save(s,p=>{p.hotels[0].hotel='Yeni Otel';p.hotels[0].checkOut='2027-12-30';});
 assert.equal(ask.status,422);assert.ok(ask.body.linkChanges.every(c=>c.old===old&&c.value==='Yeni Otel'));
});
test('1c Belirsiz veya silinen otel: tahmin yok, elle kontrol uyarısı, onayla uçuş değişmeden kaydolur',async()=>{
 for(const modify of [p=>{p.hotels=[{...p.hotels[0],hotel:'Yeni A',checkOut:'2027-12-29'},{...p.hotels[0],hotel:'Yeni B',checkOut:'2027-12-30'}];},p=>{p.hotels=[];}]){
  const s=site(),before=(await group(s)).g.operationalPlan.flights;
  const ask=await save(s,modify);assert.equal(ask.status,422);assert.ok(ask.body.linkChanges.length&&ask.body.linkChanges.every(c=>c.manual&&c.value===undefined));
  for(const linkDecision of ['keep','update']){
   const fresh=site();assert.equal((await save(fresh,modify,{linkDecision,linkChanges:(await save(fresh,modify)).body.linkChanges})).status,200);
   assert.deepEqual((await group(fresh)).g.operationalPlan.flights.map(f=>[f.from,f.to]),before.map(f=>[f.from,f.to]));
  }
 }
});
test('1d Yalnız tarih değişince soru çıkmaz',async()=>{
 assert.equal((await save(site(),p=>{p.hotels[0].checkOut='2027-12-30';})).status,200);
});
const pages=['/','/gruplar','/gruplar/yeni','/transferler','/arac','/ayarlar','/is-takibi','/bolge-girisi','/kontratlar','/belgeler','/grup-finans','/grup-excel','/grup-program-excel','/bolge-excel','/ekip','/islem-gecmisi','/kisisel','/operasyon-asistani','/geri-bildirim','/saha-gelen','/telefon-kurulum'];
const visible=html=>html.replace(/<script\b[\s\S]*?<\/script>/gi,'').replace(/<style\b[\s\S]*?<\/style>/gi,'');
test('2a Gerçek modda ekranlarda demo yazısı yok, demo modunda etiket duruyor',async()=>{
 const real=site('1');real.rows.set('operations-v1.json',{value:JSON.stringify({groups:[],nextGroupId:1,workItems:[]}),etag:'x'});const demo=site();
 for(const path of pages){
  const a=await real.call(path),b=await demo.call(path);assert.equal(a.status,200,path);
  assert.doesNotMatch(visible(a.text),/demo|kurgusal|deneme ortamı/i,path);if(path==='/telefon-kurulum')continue;assert.match(a.text,/window\.rotaRealData=true/,path);
  assert.match(b.text,/rota-demo-badge/,path);assert.doesNotMatch(b.text,/window\.rotaRealData=true/,path);
 }
});
test('2b Yazdırma başlığı ve yeni grup varsayılanı moda göre',()=>{
 const source=read('worker/groups-operations.js'),fragment=source.slice(source.indexOf('const printType='),source.indexOf('const geMoney='));
 const print=real=>{const out={innerHTML:''};runInNewContext(fragment+'\nprintTourProgram()',{rotaRealData:real,editing:{name:'T',arrival:'2027-01-01',departure:'2027-01-02'},$:id=>id==='groupForm'?{elements:{}}:out,collectOperationalPlan:()=>({hotels:[],flights:[],days:[]}),syncOptionalSections:()=>{},totalOf:()=>2,counts:()=>({}),paxKeys:[],dateText:x=>x||'—',esc:x=>String(x??''),hotelNights:()=>1,window:{print(){}}});return out.innerHTML;};
 assert.doesNotMatch(print(true),/demo/i);assert.match(print(true),/<strong>ROTA<\/strong>.*Tour program/);
 assert.match(print(undefined),/ROTA DEMO/);assert.match(print(undefined),/Rota Demo/);
 assert.match(read('worker/group-form-ui.js'),/branch:globalThis\.rotaRealData\?'':'Rota Demo'/);
});
test('3 Tarihler GG.AA.YYYY',()=>{
 const src=read('worker/groups-operations.js'),warn=runInNewContext(src.slice(0,src.indexOf('\nconst '))+'\nplanDateWarnings');
 const lines=[...warn({arrival:'2027-01-02',departure:'2027-01-06',operationalPlan:{hotels:[{hotel:'Otel',checkIn:'2026-12-31',checkOut:'2027-01-04'}],flights:[{flight:'DM1',date:'2026-12-31'}],days:[]}})];
 assert.equal(lines[0],'Tarih aralığı dışında Otel (1): Otel · 31.12.2026 – 04.01.2027');assert.match(lines[1],/DM1 · 31\.12\.2026/);
 const client=read('worker/unified-client.js'),text=runInNewContext(client.slice(0,client.indexOf('function askLinkedFlightChanges'))+'\nlinkReviewText');
 assert.equal(text([{group:'G',flight:'DM1',date:'2026-12-31',field:'to',old:'A',value:'B'}]),'G · DM1 · 31.12.2026 · Nereye · A → B');
 assert.match(text([{group:'G',flight:'DM1',date:'2026-12-31',field:'to',old:'A',manual:true}]),/elle kontrol edin:\nG · DM1 · 31\.12\.2026 · Nereye · A$/);
});
