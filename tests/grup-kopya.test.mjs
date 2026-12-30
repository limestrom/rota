// Grup sayfası: gerçek PAX, otel odaları, uçuş ayrıntıları, restoranlar ve grubu çoğaltma.
import test from 'node:test';import assert from 'node:assert/strict';import {open,iso} from './yardim.mjs';
const rooms={single:2,twin:0,double:9,triple:0,quadruple:0};
const full=()=>({hotels:[{hotel:'Örnek Otel',city:'Bursa',checkIn:iso(-1),checkOut:iso(2),pax:20,rooms,status:'Onaylı',confirmation:'ONAY-9'}],
  flights:[{kind:'Geliş',date:iso(-1),time:'10:20',otherTime:'08:55',pnr:'ABC123',flight:'TK1',from:'IST',to:'Bursa',greeter:'Rehber A',pax:20}],
  days:[{linkId:'tur-1',date:iso(0),type:'Opsiyonel tur',title:'Tekne'},{date:iso(1),type:'Restoran',meal:'Öğle yemeği',title:'Köfteci',menu:'Köfte',pax:18},{date:iso(1),type:'Tur',title:'Kale'}],
  optionalTours:[{linkId:'tur-1',name:'Tekne',date:iso(0),price:40,currency:'EUR',purchasers:['Ayşe Örnek']}]});
test('oda, PNR, iki uçuş saati, menü ve kişi sayısı kaydedilir; boş alan eski kayda eklenmez',async()=>{
  const s=await open(),g=await s.add('bir','G1');
  const plan=await s.plan('bir',g.id,full());
  assert.deepEqual(plan.hotels[0].rooms,rooms);assert.equal(plan.flights[0].pnr,'ABC123');assert.equal(plan.flights[0].otherTime,'08:55');assert.equal(plan.days[1].menu,'Köfte');assert.equal(plan.days[1].pax,18);
  assert.ok(!('menu' in plan.days[0])&&!('pax' in plan.days[0]));
  const bare=await s.plan('bir',g.id,{hotels:[{hotel:'A',checkIn:'',checkOut:'',rooms:{single:0}}],flights:[{kind:'Dönüş',flight:'TK2',pnr:''}]});
  assert.ok(!('rooms' in bare.hotels[0])&&!('pnr' in bare.flights[0]));
  const {revision}=await s.json('bir','/api/groups');
  for(const bad of [{flights:[{otherTime:'25:00'}]},{hotels:[{hotel:'A',rooms:{single:-1}}]},{days:[{type:'Restoran',pax:1.5}]}])assert.equal((await s.call('bir','/api/groups/'+g.id+'/operations','PUT',{revision,plan:bad})).status,400);
});
test('gerçek PAX ayrı durur, boşaltılabilir, eski ekran göndermezse silinmez',async()=>{
  const s=await open(),g=await s.add('bir','G1');assert.equal(g.actualPax,null);
  assert.equal((await s.edit('bir',g.id,{actualPax:'18'})).group.actualPax,18);
  const kept=(await s.edit('bir',g.id,{actualPax:undefined,agency:'Yeni'})).group;assert.equal(kept.actualPax,18);assert.equal(kept.pax,20);
  assert.equal((await s.edit('bir',g.id,{actualPax:''})).group.actualPax,null);
  await assert.rejects(s.edit('bir',g.id,{actualPax:-1}));
});
test('grup çoğaltılınca tarihler kayar, rezervasyon ve kişi bilgisi geçmez, asıl grup değişmez',async()=>{
  const s=await open(),g=await s.add('bir','G1',{guides:'Rehber A',notes:'özel not',actualPax:19,quoteRef:'REF1',rooms});await s.plan('bir',g.id,full());
  const before=(await s.json('bir','/api/groups')),old=before.groups.find(x=>x.id===g.id);
  const r=await s.json('bir','/api/groups','POST',{revision:before.revision,copyFrom:g.id,group:{name:'G2',arrival:iso(29)}});
  assert.equal(r.status,201,JSON.stringify(r));const n=r.group,p=n.operationalPlan;
  assert.deepEqual([n.arrival,n.departure,n.agency,n.pax,n.actualPax,n.guides,n.notes,n.quoteRef,n.status],[iso(29),iso(34),'Örnek',20,null,'','','','Waiting']);assert.deepEqual(n.rooms,rooms);
  assert.deepEqual([p.hotels[0].checkIn,p.hotels[0].status,p.hotels[0].confirmation],[iso(29),'Taslak','']);assert.deepEqual(p.hotels[0].rooms,rooms);
  assert.equal(p.flights[0].date,iso(29));assert.notEqual(p.flights[0].id,old.operationalPlan.flights[0].id);assert.ok(!p.flights[0].pnr&&!p.flights[0].greeter);
  assert.deepEqual(p.optionalTours[0].purchasers,[]);assert.notEqual(p.optionalTours[0].linkId,'tur-1');assert.equal(p.days.find(x=>x.type==='Opsiyonel tur').linkId,p.optionalTours[0].linkId);
  const after=await s.json('bir','/api/groups');assert.deepEqual(after.groups.find(x=>x.id===g.id),old);
  const empty=await s.json('bir','/api/groups','POST',{revision:after.revision,copyFrom:g.id,copyPlan:false,group:{name:'G3',arrival:iso(60)}});assert.equal(empty.group.operationalPlan.hotels.length,0);
  const post=async(group,copyFrom=g.id)=>(await s.call('bir','/api/groups','POST',{revision:empty.revision,copyFrom,group})).status;
  assert.equal(await post({name:'G2',arrival:iso(30)}),409);assert.equal(await post({name:'G4',arrival:'bozuk'}),400);assert.equal(await post({name:'G4',arrival:iso(3)},999),404);
});
test('rehber grup çoğaltamaz ve PNR görmez',async()=>{
  const s=await open(),g=await s.add('bir','G1');await s.plan('bir',g.id,full());await s.member('guide',[g.id],'rehber');await s.paper('rehber@ornek.test',g.id);
  assert.equal((await s.call('rehber','/api/groups','POST',{copyFrom:g.id,group:{name:'X',arrival:iso(9)}})).status,403);
  for(const path of ['/api/guide','/api/groups','/api/state','/api/today'])assert.ok(!(await (await s.call('rehber',path)).text()).includes('ABC123'),path);
});
