// Example records of the demo: enough to fill every screen, valid for the real rules, never shown to a real agency.
import test from 'node:test';
import assert from 'node:assert/strict';
import {open} from './yardim.mjs';

test('örnek veri: ekranlar dolu, kayıtlar programın kendi kurallarından geçer',async()=>{
  const s=await open(['bir'],{demo:true}),{groups}=await s.json('bir','/api/groups');
  assert.ok(groups.length>45);assert.equal(new Set(groups.map(g=>g.id)).size,groups.length);
  const now=new Date().toISOString().slice(0,10);
  assert.ok(groups.some(g=>g.departure<now)&&groups.some(g=>g.arrival>now));
  // The added tours never share a vehicle or a guide on the same day.
  const live=groups.filter(g=>g.status!=='Cancelled');
  for(const g of live.filter(g=>g.id>10))for(const o of live)if(o.id!==g.id&&o.arrival<=g.departure&&g.arrival<=o.departure){
    assert.ok(!g.vehicle||g.vehicle!==o.vehicle,g.name+' '+o.name);assert.ok(!g.guide||g.guide!==o.guide,g.name+' '+o.name);
  }
  const report=await s.json('bir','/api/reports?donem=12ay');assert.ok(report.months.filter(m=>m.pax).length>=11);
  const confirm=await s.json('bir','/api/confirmations');assert.ok(confirm.records.length>5);
  assert.equal((await s.json('bir','/api/confirmations','PUT',{revision:'',records:confirm.records,delivery:confirm.delivery})).status,200);
  assert.equal((await s.json('bir','/api/handover')).records.length,6);assert.equal((await s.json('bir','/api/field')).records.length,7);
  assert.ok((await s.json('bir','/api/contracts')).items.every(c=>c.id&&c.name));assert.equal((await s.json('bir','/api/fleet')).vehicles.length,12);
  const money=await s.json('bir','/api/group-finance?group=20');assert.ok(money.totals[0].net>0&&money.totals[0].receivable===0);
  assert.ok((await s.json('bir','/api/group-feedback?group=20')).rows.length>3);
});
test('örnek veri: ilk kayıtta geçmişe yalnız yapılan değişiklik yazılır',async()=>{
  const s=await open(['bir'],{demo:true}),{revision,groups}=await s.json('bir','/api/groups');
  assert.equal((await s.json('bir','/api/groups/1/preparation','PUT',{revision,vehicle:'34 TEST 1',checks:groups[0].checks})).status,200);
  const rows=s.sqlite.prepare("SELECT target,changes FROM rota_audit WHERE area='Gruplar'").all();
  assert.equal(rows.length,1);assert.match(rows[0].target,/DEMO-101/);assert.match(rows[0].changes,/34 TEST 1/);
  const note=await s.json('bir','/api/rota-notices','POST',{revision:'',action:'publish',title:'Yeni',text:'Deneme'});assert.equal(note.rows.length,4);
  assert.equal(s.sqlite.prepare("SELECT COUNT(*) n FROM rota_audit WHERE area='Duyurular'").get().n,1);
});
test('örnek veri: gerçek acente boş başlar',async()=>{
  const s=await open(['bir']);
  assert.equal((await s.json('bir','/api/groups')).groups.length,0);assert.equal((await s.json('bir','/api/confirmations')).records.length,0);
  for(const path of ['handover','field'])assert.equal((await s.json('bir','/api/'+path)).records.length,0);
  assert.equal((await s.json('bir','/api/contracts')).items.length,0);assert.equal((await s.json('bir','/api/fleet')).vehicles.length,0);assert.equal((await s.json('bir','/api/rota-notices')).rows.length,0);
});
