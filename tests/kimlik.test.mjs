import assert from 'node:assert/strict';
import {bucket,queries} from '../standalone/storage.mjs';
import {run} from '../standalone/runtime.mjs';
import {readFileSync} from 'node:fs';
const rows=new Map();
const store=bucket(async(query,args)=>{
 if(query===queries.get)return rows.get(args[0])??null;
 if(query===queries.update){const [value,etag,k,old]=args;if(rows.get(k)?.etag!==old)return null;rows.set(k,{value,etag});return {etag};}
 const [k,value,etag]=args;if(query===queries.insert&&rows.has(k))return null;rows.set(k,{value,etag});return {etag};
});
const base='http://127.0.0.1';
const call=async(path,method='GET',body)=>{const r=await run(new Request(base+path,{method,headers:method==='GET'?{}:{Origin:base,'Content-Type':'application/json'},body:body&&JSON.stringify(body)}),store);return {status:r.status,body:await r.json()};};
const get=async path=>(await call(path)).body;
const ok=r=>assert.ok(r.status<300,JSON.stringify(r));
const orig=await get('/api/state');
const legacy=structuredClone(orig);delete legacy.nextGroupId;delete legacy.revision;
for(const group of legacy.groups)for(const f of group.operationalPlan?.flights||[])delete f.id;
legacy.regionEntries=[{groupId:70}];
rows.set('operations-v1.json',{value:JSON.stringify(legacy),etag:'legacy'});
rows.set('rota-team-v1.json',{value:JSON.stringify({members:[{email:'rehber@demo.invalid',role:'guide',groups:[6,80]}],papers:[],reports:[]}),etag:'team'});
const t=(await get('/api/transfers')).items.find(x=>x.groupId===1);
const orphan={...t,id:'flight-90-1',groupId:90,vehicle:'34 ESKI 1',status:'confirmed'};
rows.set('rota-transfers-v1.json',{value:JSON.stringify({items:[orphan],history:[{id:orphan.id,changes:[],at:'2026-12-29T00:00:00Z'}]}),etag:'old-transfer'});
// Reset the pre-read migration to simulate a store containing all legacy references at once.
rows.set('operations-v1.json',{value:JSON.stringify(legacy),etag:'legacy'});
let state=await get('/api/state');
assert.equal(state.nextGroupId,91);
assert.deepEqual(state.groups[0].operationalPlan.flights.map(f=>f.id),['1','2']);
assert.equal(JSON.parse(rows.get('operations-v1.json').value).nextGroupId,91);
const plan=structuredClone(state.groups[0].operationalPlan);
plan.flights.push({...plan.flights[0]});
assert.equal((await call('/api/groups/1/operations','PUT',{revision:state.revision,plan})).status,400);
delete plan.flights.at(-1).id;plan.flights.at(-1).flight='DE999';
const saved=await call('/api/groups/1/operations','PUT',{revision:state.revision,plan});ok(saved);
assert.match(saved.body.plan.flights.at(-1).id,/^[a-f0-9-]{36}$/);
assert.equal((await get('/api/transfers')).items.some(x=>x.id===orphan.id),false);
const ts=await get('/api/transfers');ts.items[0].vehicle='34 DEMO 02';ok(await call('/api/transfers','PUT',{revision:ts.revision,items:ts.items,reason:'deneme'}));
const persisted=JSON.parse(rows.get('rota-transfers-v1.json').value);
assert.deepEqual(persisted.items.find(x=>x.id===orphan.id),orphan);assert.equal(persisted.history[0].id,orphan.id);
state=await get('/api/state');const r=await call('/api/groups/bulk','POST',{revision:state.revision,action:'delete',ids:[6]});ok(r);
assert.deepEqual(JSON.parse(rows.get('rota-team-v1.json').value).members[0].groups,[80]);
state=await get('/api/state');state.groups.push({id:6,name:'YENI',arrival:'2027-03-01',departure:'2027-03-02',pax:10});
const created=await call('/api/state','PUT',state);ok(created);assert.equal(created.body.idMap[6],91);assert.equal((await get('/api/state')).nextGroupId,92);
const {revision}=await get('/api/groups');const imported=await call('/api/groups/import','POST',{revision,rows:[{name:'EXCEL',arrival:'2027-04-01',departure:'2027-04-02',pax:12}]});ok(imported);assert.equal(imported.body.groups[0].id,92);
assert.match(readFileSync(new URL('../worker/groups-operations.js',import.meta.url),'utf8'),/data-field="id"/);
console.log('Ek kontroller geçti: eski ID ve sayaç göçü, mükerrer ID reddi, yeni UUID, silinen transfer ve geçmişi, gerçek atama temizliği, /api/state, Excel, Sheets ve plan ekranı kimlik alanı.');

// Independent audit fixes, 29 Dec 2026.
const fixture=JSON.parse(rows.get('operations-v1.json').value);
const flagged=fixture.groups.find(g=>g.id===1),numeric=fixture.groups.find(g=>g.id===2),invalid=fixture.groups.find(g=>g.id===3);
numeric.operationalPlan.flights[0].id=2;delete numeric.operationalPlan.flights[1].id;
flagged.operationalPlan.flights[1].id=flagged.operationalPlan.flights[0].id;
invalid.operationalPlan.flights[0].id='bozuk kimlik!';
const duplicateIds=flagged.operationalPlan.flights.map(f=>f.id),badId=invalid.operationalPlan.flights[0].id;
rows.set('operations-v1.json',{value:JSON.stringify(fixture),etag:'bad-identity-fixture'});
let reviewed=await call('/api/groups');ok(reviewed);
const one=reviewed.body.groups.find(g=>g.id===1),two=reviewed.body.groups.find(g=>g.id===2),three=reviewed.body.groups.find(g=>g.id===3);
assert.ok(one.flightIdentityReview?.issues.length);assert.deepEqual(one.operationalPlan.flights.map(f=>f.id),duplicateIds);
assert.equal(two.operationalPlan.flights[0].id,'2');assert.match(two.operationalPlan.flights[1].id,/^[a-f0-9-]{36}$/);assert.equal(two.flightIdentityReview,undefined);
assert.ok(three.flightIdentityReview);assert.equal(three.operationalPlan.flights[0].id,badId);
assert.equal((await get('/api/groups')).groups.find(g=>g.id===2).operationalPlan.flights[1].id,two.operationalPlan.flights[1].id);
let visible=await get('/api/transfers');
assert.ok(visible.items.some(t=>t.groupId===2));
assert.ok(!visible.items.some(t=>t.linkedFlight&&[1,3].includes(t.groupId)));
const booked=JSON.parse(rows.get('rota-transfers-v1.json').value),ambiguous=booked.items.find(t=>t.groupId===1&&t.id.startsWith('flight-'));
assert.ok(ambiguous);
visible.items.find(t=>t.groupId===2).driver='Örnek sürücü';
ok(await call('/api/transfers','PUT',{revision:visible.revision,items:visible.items,reason:'kontrol'}));
assert.deepEqual(JSON.parse(rows.get('rota-transfers-v1.json').value).items.find(t=>t.id===ambiguous.id),ambiguous);
console.log('Ek düzeltme 1 geçti: geçerli sayısal ve eksik kimlik, tekrarlı/bozuk kimlik yalıtımı, transfer kayıtlarının korunması.');

// Run the actual dashboard function in isolation using real API responses.
const {runInNewContext}=await import('node:vm');
const dashboard=readFileSync(new URL('../worker/ui.html',import.meta.url),'utf8');
const fn=dashboard.match(/async function putDashboardState\(snapshot\)\{[\s\S]*?\n    \}(?=\n    function save\()/)?.[0];
assert.ok(fn);
const snapshot=await get('/api/state');
const ctx={data:{revision:snapshot.revision},stateSaveBlocked:false,staleStateMessage:'eski sekme',console,
  fetch:async(path,opts)=>{const result=await call(path,opts.method,JSON.parse(opts.body));return Response.json(result.body,{status:result.status});}};
runInNewContext(fn,ctx);
const duplicate=structuredClone(snapshot);duplicate.groups.push({...duplicate.groups[0],id:snapshot.nextGroupId});
await assert.rejects(ctx.putDashboardState(duplicate),/Bu grup kodu aynı tarihlerde zaten kayıtlı/);
assert.equal(ctx.stateSaveBlocked,false);
const next=structuredClone(snapshot);next.groups.find(g=>g.id===2).notes='Sonraki kayıt başarılı';
const result=await ctx.putDashboardState(next);assert.ok(result.ok);
await assert.rejects(ctx.putDashboardState(snapshot),/başka bir sekmede/i);
assert.equal(ctx.stateSaveBlocked,true);
console.log('Ek düzeltme 2 geçti: gerçek mükerrer kod 409 mesajı sonraki kaydı engellemez; gerçek revizyon çakışması engeller.');
