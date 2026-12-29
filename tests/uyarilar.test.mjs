import assert from 'node:assert/strict';
import test from 'node:test';
import {bucket,queries} from '../standalone/storage.mjs';
import {run} from '../standalone/runtime.mjs';
import {readFileSync} from 'node:fs';
const origin='http://127.0.0.1';
function site(){
  const rows=new Map();
  let count=0,archives=0,max=0;
  const store=bucket(async(query,args)=>{
    if(++count>1000)throw Error('D1 query limit');
    max=Math.max(max,count);
    if(query===queries.get){if(args[0].startsWith('rota-group-import-v1/'))archives++;return rows.get(args[0])??null;}
    if(query===queries.update){const [value,etag,k,old]=args;if(rows.get(k)?.etag!==old)return null;rows.set(k,{value,etag});return {etag};}
    const [k,value,etag]=args;if(query===queries.insert&&rows.has(k))return null;rows.set(k,{value,etag});return {etag};
  });
  async function call(path,method='GET',body,person=null){
    count=archives=0;
    const r=await run(new Request(origin+path,{method,headers:method==='GET'?{}:{Origin:origin,'Content-Type':'application/json'},body:body&&JSON.stringify(body)}),store,person);
    return {status:r.status,body:await r.json(),queries:count,archives};
  }
  const put=(key,value)=>rows.set(key,{value:JSON.stringify(value),etag:crypto.randomUUID()});
  const stored=key=>JSON.parse(rows.get(key).value);
  const ok=r=>{assert.equal(r.status,200,JSON.stringify(r.body).slice(0,500));return r.body;};
  const get=async(path,person)=>ok(await call(path,'GET',undefined,person));
  return {rows,call,put,stored,get,ok,peak:()=>max};
}
test('uyarılar revizyon ve rol korumalı çözülür; eski plan ve atamalar geçmişte kalır',async()=>{
  const s=site(),state=await s.get('/api/state'),g=state.groups[0],id=g.id;
  const transfers=await s.get('/api/transfers'),mine=transfers.items.filter(r=>r.groupId===id);
  assert.equal(mine.length,2);
  mine[0].driver='Örnek sürücü A';mine[0].vehicle='34 DEMO A';
  mine[1].driver='Örnek sürücü B';mine[1].vehicle='34 DEMO B';
  const history=[{id:mine[0].id,at:'2026-12-29T00:00:00Z',actor:'Örnek',reason:'Örnek geçmiş',changes:[['driver','','Örnek sürücü A']]}];
  s.put('rota-transfers-v1.json',{items:mine,history});
  g.operationalPlan.flights[0].id=g.operationalPlan.flights[1].id;
  g.hotelConflict={route:[{hotel:'Eski otel'}],hotels:[{hotel:'Önceki plan'}]};
  g.hotelImportConflicts=[{hotel:'Eski Excel oteli'}];
  const active=structuredClone(g.operationalPlan.hotels);
  s.put('operations-v1.json',state);
  let list=await s.get('/api/groups'),preview=await s.get('/api/groups/'+id+'/review');
  assert.equal(preview.hidden.length,2);assert.equal(preview.targets.length,2);
  assert.equal((await s.get('/api/transfers')).items.filter(t=>t.groupId===id).length,0);
  const team=await s.get('/api/team'),guide={id:'guide-1',email:'guide@example.invalid',name:'Örnek rehber'};
  s.ok(await s.call('/api/team','PUT',{revision:team.revision,action:'member',email:guide.email,role:'guide',groups:[id]}));
  const path='/api/groups/'+id+'/review';
  assert.equal((await s.call(path,'POST',{kind:'hotelConflict',revision:list.revision},guide)).status,403);
  assert.equal((await s.call(path,'POST',{kind:'hotelConflict',revision:'eski'})).status,409);
  const one=s.ok(await s.call(path,'POST',{kind:'hotelConflict',revision:list.revision}));
  assert.deepEqual(one.group.operationalPlan.hotels,active);
  assert.equal(one.group.reviewHistory[0].previous.route[0].hotel,'Eski otel');
  assert.ok(one.group.reviewHistory[0].actor&&one.group.reviewHistory[0].at);
  const two=s.ok(await s.call(path,'POST',{kind:'hotelImportConflicts',revision:one.revision}));
  assert.equal(two.group.reviewHistory[1].previous[0].hotel,'Eski Excel oteli');
  preview=await s.get(path);
  const operator={id:'op-1',email:'op@example.invalid',name:'Örnek operatör'};
  const currentTeam=await s.get('/api/team');
  s.ok(await s.call('/api/team','PUT',{revision:currentTeam.revision,action:'member',email:operator.email,role:'operator',groups:[]}));
  const body={kind:'flightIdentityReview',revision:preview.revision,transferRevision:preview.transferRevision,choices:{[mine[0].id]:1,[mine[1].id]:null}};
  assert.equal((await s.call(path,'POST',{...body,choices:{[mine[0].id]:1}},operator)).status,422);
  assert.equal((await s.call(path,'POST',{...body,choices:{[mine[0].id]:1,[mine[1].id]:1}},operator)).status,422);
  assert.equal((await s.call(path,'POST',{...body,transferRevision:'eski'},operator)).status,409);
  const done=s.ok(await s.call(path,'POST',body,operator)),resolved=done.group;
  assert.ok(!resolved.flightIdentityReview&&!resolved.hotelConflict&&!resolved.hotelImportConflicts);
  assert.equal(new Set(resolved.operationalPlan.flights.map(f=>f.id)).size,2);
  assert.ok(resolved.operationalPlan.flights.every(f=>/^[a-f0-9-]{36}$/.test(f.id)));
  const record=resolved.reviewHistory.at(-1);
  assert.equal(record.actor,'Örnek operatör');assert.equal(record.actorId,operator.id);
  assert.deepEqual(record.assignments[0].history,history);assert.equal(record.assignments[1].flightId,null);
  const screen=await s.get('/api/transfers'),newRows=screen.items.filter(r=>r.groupId===id);
  assert.equal(newRows.find(r=>r.id==='flight-'+id+'-'+resolved.operationalPlan.flights[1].id).driver,'Örnek sürücü A');
  assert.ok(!newRows.some(r=>r.driver==='Örnek sürücü B'));
  s.ok(await s.call('/api/transfers','PUT',{revision:screen.revision,items:screen.items,reason:'Kontrol'}));
  assert.ok(s.stored('rota-transfers-v1.json').items.some(r=>r.id===mine[1].id));
  assert.ok(s.stored('rota-transfers-v1.json').history.some(r=>r.id===mine[0].id));
  list=await s.get('/api/groups');
  const fresh=list.groups.find(x=>x.id===id);
  assert.equal(fresh.reviewHistory.length,3);assert.ok(!fresh.flightIdentityReview&&!fresh.hotelConflict&&!fresh.hotelImportConflicts);
  const html=readFileSync(new URL('../worker/groups.html',import.meta.url),'utf8');
  assert.match(html,/Kontrol ettim/);assert.match(html,/Bağlama/);assert.match(html,/Kontrol geçmişi/);
});
test('1.100 grup, azami 200 arşiv/istek ve 1.000 D1 sorgu sınırı',async()=>{
  const s=site(),groups=Array.from({length:1100},(_,i)=>({id:i+1,name:'DEMO-'+(i+1),arrival:'2027-01-10',departure:'2027-01-12',pax:10,guides:'',manual:true,operationalPlan:{hotels:[],flights:[],days:[],optionalTours:[]}}));
  const archive={hotel:'Eski arşiv oteli',city:'Bursa',from:'2027-01-10',to:'2027-01-12'};
  s.put('operations-v1.json',{groups,nextGroupId:1101,workItems:[]});
  s.put('rota-group-import-v1/1100.json',{hotels:[archive],amounts:[]});
  let r=await s.call('/api/groups');assert.equal(r.status,200);assert.equal(r.archives,200);
  assert.equal(r.body.groups.filter(g=>g.hotelImportsMigrated).length,200);
  const pending=r.body.groups.at(-1);assert.notEqual(pending.hotelImportsMigrated,true);
  const plan=structuredClone(pending.operationalPlan);plan.hotels.push({hotel:'Yeni otel',city:'Bursa',checkIn:'2027-01-10',checkOut:'2027-01-12'});
  assert.equal((await s.call('/api/groups/1100/operations','PUT',{revision:r.body.revision,plan})).status,422);
  assert.equal(s.stored('rota-group-import-v1/1100.json').hotels[0].hotel,archive.hotel);
  const dashboard={groups:structuredClone(r.body.groups),base:{groups:r.body.groups},days:{},revision:r.body.revision};
  dashboard.groups.at(-1).route=[{hotel:'Eski arşiv silinmemeli',city:'Bursa',from:'2027-01-10',to:'2027-01-12'}];
  assert.equal((await s.call('/api/state','PUT',dashboard)).status,422);
  // Progress persists between requests; no previous archive is read again.
  for(let i=2;i<=6;i++){
    r=await s.call('/api/groups');assert.equal(r.status,200);
    assert.equal(r.archives,i===6?100:200);
    assert.ok(r.queries<1000);
    assert.equal(r.body.groups.filter(g=>g.hotelImportsMigrated).length,Math.min(i*200,1100));
  }
  assert.equal(r.body.groups.at(-1).operationalPlan.hotels[0].hotel,archive.hotel);
  assert.equal((await s.call('/api/groups')).archives,0);
  assert.ok(s.peak()<1000);
  const final=r.body.groups.at(-1),updated=structuredClone(final.operationalPlan);
  updated.hotels[0].hotel='Kullanıcının yeni oteli';
  s.ok(await s.call('/api/groups/1100/operations','PUT',{revision:r.body.revision,plan:updated}));
  assert.equal(s.stored('rota-group-import-v1/1100.json').hotels[0].hotel,archive.hotel);
  assert.equal((await s.get('/api/groups')).groups.at(-1).operationalPlan.hotels[0].hotel,'Kullanıcının yeni oteli');
});
test('aynı grubun farklı alanları, gerçek paralel CAS ve kayıt saati',async()=>{
  const s=site(),base=await s.get('/api/state');assert.equal(base.lastSavedAt,null);
  const a=structuredClone(base),b=structuredClone(base);
  a.base={groups:base.groups,workItems:base.workItems};b.base=structuredClone(a.base);
  a.groups[0].notes='A not';b.groups[0].vehicle='34 DEMO 01';
  const [one,two]=await Promise.all([s.call('/api/state','PUT',a),s.call('/api/state','PUT',b)]);
  assert.equal(one.status,200);assert.equal(two.status,200);
  const latest=await s.get('/api/state');assert.equal(latest.groups[0].notes,'A not');assert.equal(latest.groups[0].vehicle,'34 DEMO 01');
  assert.ok(latest.lastSavedAt);assert.equal((await s.get('/api/state')).lastSavedAt,latest.lastSavedAt);
  const c=structuredClone(latest),d=structuredClone(latest);c.base={groups:latest.groups};d.base=structuredClone(c.base);
  c.groups[0].notes='C not';d.groups[0].notes='D not';
  s.ok(await s.call('/api/state','PUT',c));const conflict=await s.call('/api/state','PUT',d);assert.equal(conflict.status,409);assert.equal(conflict.body.conflict,true);
  const t=await s.get('/api/transfers'),row=t.items.find(x=>x.groupId===1);
  row.driver='Örnek şoför';s.ok(await s.call('/api/transfers','PUT',{revision:t.revision,items:t.items,reason:'Deneme'}));
  let list=await s.get('/api/groups');
  s.ok(await s.call('/api/groups/bulk','POST',{revision:list.revision,action:'archive',ids:[1]}));
  assert.ok(!(await s.get('/api/transfers')).items.some(t=>t.groupId===1));
  list=await s.get('/api/groups');s.ok(await s.call('/api/groups/bulk','POST',{revision:list.revision,action:'unarchive',ids:[1]}));
  assert.equal((await s.get('/api/transfers')).items.find(t=>t.id===row.id).driver,'Örnek şoför');
  const state=s.stored('operations-v1.json');state.groups[0].sheetInactive=true;s.put('operations-v1.json',state);
  const inactive=await s.get('/api/transfers');assert.ok(!inactive.items.some(t=>t.groupId===1));
  s.ok(await s.call('/api/transfers','PUT',{revision:inactive.revision,items:inactive.items,reason:'Diğer gruplar'}));
  state.groups[0].sheetInactive=false;s.put('operations-v1.json',state);
  assert.equal((await s.get('/api/transfers')).items.find(t=>t.id===row.id).driver,'Örnek şoför');
});
