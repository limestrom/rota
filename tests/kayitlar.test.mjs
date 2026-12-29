// Kayıt kuralları: her biri daha önce görülmüş bir hatayı gerçek API üzerinden tekrarlar.
import test from 'node:test';
import assert from 'node:assert/strict';
import {bucket,queries} from '../standalone/storage.mjs';
import {run} from '../standalone/runtime.mjs';
const base='http://127.0.0.1';
function site(){
  const rows=new Map();
  const store=bucket(async(query,args)=>{
    if(query===queries.get)return rows.get(args[0])??null;
    if(query===queries.update){const [value,etag,k,old]=args;if(rows.get(k)?.etag!==old)return null;rows.set(k,{value,etag});return {etag};}
    const [k,value,etag]=args;if(query===queries.insert&&rows.has(k))return null;rows.set(k,{value,etag});return {etag};
  });
  const call=async(path,method='GET',body,person=null)=>{
    const r=await run(new Request(base+path,{method,headers:method==='GET'?{}:{Origin:base,'Content-Type':'application/json'},body:body&&JSON.stringify(body)}),store,person);
    return {status:r.status,body:await r.json().catch(()=>null)};
  };
  const get=async(path,person)=>(await call(path,'GET',undefined,person)).body;
  const group=async id=>(await get('/api/groups')).groups.find(g=>g.id===id);
  return {rows,call,get,group,
    async state(change){const s=await get('/api/state');change(s);return call('/api/state','PUT',s);},
    async plan(id,change){const {revision}=await get('/api/groups'),p=structuredClone((await group(id)).operationalPlan);change(p);return call('/api/groups/'+id+'/operations','PUT',{revision,plan:p});},
    async edit(id,change){const {revision}=await get('/api/groups');return call('/api/groups/'+id,'PUT',{revision,group:{...await group(id),...change}});},
    async bulk(action,ids){const {revision}=await get('/api/groups');return call('/api/groups/bulk','POST',{revision,action,ids});},
    async transfer(id,change){const t=await get('/api/transfers');Object.assign(t.items.find(x=>x.id===id),change);return call('/api/transfers','PUT',{revision:t.revision,items:t.items,reason:'deneme'});}
  };
}
const ok=r=>assert.ok(r.status<300,'beklenmeyen yanıt '+r.status+' '+JSON.stringify(r.body?.error));

test('V1 rehber tek yerde: ana ekrandaki değişiklik Gruplar ekranında da görünür',async()=>{
  const s=site();ok(await s.edit(1,{guides:'Birinci Rehber'}));ok(await s.state(x=>{x.groups[0].guide='İkinci Rehber';}));
  assert.equal((await s.group(1)).guides,'İkinci Rehber');
});
test('V2 uçuş silinince araç ve sürücü başka uçuşa kaymaz',async()=>{
  const s=site(),items=(await s.get('/api/transfers')).items.filter(x=>x.groupId===1),first=items[0],second=items[1];
  ok(await s.transfer(first.id,{vehicle:'34 GELIS 01',driver:'Geliş Sürücüsü'}));ok(await s.transfer(second.id,{vehicle:'34 DONUS 02',driver:'Dönüş Sürücüsü'}));
  ok(await s.plan(1,p=>p.flights.shift()));
  const left=(await s.get('/api/transfers')).items.find(x=>x.groupId===1&&x.flight===second.flight);
  assert.equal(left.vehicle,'34 DONUS 02');
});
test('V3 planı silinen uçuştan sonra transferler kaydedilebilir',async()=>{
  const s=site(),items=(await s.get('/api/transfers')).items,mine=items.filter(x=>x.groupId===1).at(-1),other=items.find(x=>x.groupId===2);
  ok(await s.transfer(mine.id,{vehicle:'34 DEMO 01'}));ok(await s.plan(1,p=>p.flights.pop()));
  ok(await s.transfer(other.id,{vehicle:'34 DEMO 02'}));
});
test('V4 silinen grubun finansı yeni gruba geçmez',async()=>{
  const s=site(),last=6;
  const f=await s.get('/api/group-finance?group='+last);
  ok(await s.call('/api/group-finance?group='+last,'POST',{revision:f.revision,action:'entry',row:{kind:'expense',category:'general',stage:'actual',item:'Gizli gider',date:'2026-12-29',currency:'EUR',minor:10000,source:'Deneme'}}));
  ok(await s.bulk('delete',[last]));
  const {revision}=await s.get('/api/groups');
  const made=await s.call('/api/groups','POST',{revision,group:{name:'YENI1',agency:'Örnek',arrival:'2027-03-01',departure:'2027-03-05',pax:10}});ok(made);
  assert.equal((await s.get('/api/group-finance?group='+made.body.group.id)).state.entries.length,0);
});
test('V5 silinen grubun rehber ataması yeni gruba geçmez',async()=>{
  const s=site(),person={id:'u-1',email:'rehber@demo.example',name:'Rehber'};
  const team=await s.get('/api/team');ok(await s.call('/api/team','PUT',{revision:team.revision,action:'member',email:person.email,role:'guide',groups:[6]}));
  ok(await s.bulk('delete',[6]));
  const {revision}=await s.get('/api/groups');ok(await s.call('/api/groups','POST',{revision,group:{name:'YENI2',agency:'Örnek',arrival:'2027-03-01',departure:'2027-03-05',pax:10}}));
  assert.deepEqual((await s.get('/api/guide',person)).groups,[]);
});
test('V6 arşivlenen grubun transferi günlük listede kalmaz',async()=>{
  const s=site();ok(await s.bulk('archive',[1]));
  assert.equal((await s.get('/api/transfers')).items.filter(x=>x.groupId===1).length,0);
});
test('V7 otel planı tek yerde: düzenlenen otel belgelere yansır',async()=>{
  const s=site();ok(await s.plan(1,p=>{p.hotels[0].hotel='Yeni Otel';}));
  assert.ok(JSON.stringify((await s.get('/api/documents?group=1')).group.route).includes('Yeni Otel'));
});
test('V8 grup kodu değişince elle girilen bölge kaydı yeni kodla görünür',async()=>{
  const s=site(),g=await s.group(1),{revision}=await s.get('/api/groups');
  ok(await s.call('/api/groups/regions','POST',{revision,action:'apply',mode:'add',rows:[{groupId:1,name:g.name,date:g.arrival,region:'PAM',restaurant:'Deneme',pax:5,total:5,status:''}]}));
  ok(await s.edit(1,{name:'KOD-YENI'}));
  assert.deepEqual((await s.get('/api/groups/regions')).entries.map(x=>x.name),['KOD-YENI']);
});
test('V9 iki kişi farklı grupları aynı anda düzenleyebilir',async()=>{
  const s=site(),first=await s.get('/api/state'),a={...structuredClone(first),base:{groups:first.groups}},b=structuredClone(a);
  a.groups[0].notes='A notu';b.groups[1].notes='B notu';
  ok(await s.call('/api/state','PUT',a));ok(await s.call('/api/state','PUT',b));
  const now=await s.get('/api/state');assert.deepEqual([now.groups[0].notes,now.groups[1].notes],['A notu','B notu']);
});
test('V10 asistan, Transferler ekranındaki kayıtlarla aynı yanıtı verir',async()=>{
  const s=site(),screen=(await s.get('/api/transfers')).items.filter(x=>x.groupId===1).length;
  const answer=(await s.call('/api/rota-assistant','POST',{group:1,question:'transfer'})).body.records.find(x=>x.kind==='transfer');
  assert.equal(answer.lines.length,screen);
});
test('V11 bozuk grup deposunda bölge takvimi eksik listeyi doğruymuş gibi vermez',async()=>{
  const s=site();ok(await s.state(x=>{x.groups[0].notes='x';}));s.rows.set('operations-v1.json',{value:'{bozuk',etag:'e'});
  const r=await s.call('/api/operations-calendar?type=bolge&month='+new Date().toISOString().slice(0,7));
  assert.ok(r.status>=500||r.body.partial===true||r.body.warning);
});
test('V12 arşivlenen grup rehberin listesinden çıkar',async()=>{
  const s=site(),person={id:'u-1',email:'rehber@demo.example',name:'Rehber'},team=await s.get('/api/team');
  ok(await s.call('/api/team','PUT',{revision:team.revision,action:'member',email:person.email,role:'guide',groups:[1]}));ok(await s.bulk('archive',[1]));
  assert.deepEqual((await s.get('/api/guide',person)).groups,[]);
});
test('V13 bilinmeyen adres 404 döner; API adresi HTML vermez',async()=>{
  for(const path of ['/api/yok-boyle','/olmayan-sayfa']){
    const r=await run(new Request(base+path),bucket(async()=>null));
    assert.equal(r.status,404,path);
    if(path.startsWith('/api/'))assert.match(r.headers.get('content-type')||'',/json/);
  }
});
test('V14 aynı alanı iki kişi değiştirirse ikincisi 409 alır (bugün de geçer, bozulmamalı)',async()=>{
  const s=site(),first=await s.get('/api/state'),a={...structuredClone(first),base:{groups:first.groups}},b=structuredClone(a);
  a.groups[0].notes='A notu';b.groups[0].notes='B notu';
  ok(await s.call('/api/state','PUT',a));assert.equal((await s.call('/api/state','PUT',b)).status,409);
  assert.equal((await s.get('/api/state')).groups[0].notes,'A notu');
});
