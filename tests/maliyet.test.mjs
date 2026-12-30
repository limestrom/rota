// Grup maliyetleri: hesap, kontrat fiyatı, plandaki değişiklikler, yetki ve gizlilik.
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {open,iso} from './yardim.mjs';
const model=new Function(readFileSync(new URL('../worker/costs-model.js',import.meta.url),'utf8')+';return {costLine,costLines,costRows,costAmount,costTotals,costContracts,costFromContract}')();
const plan=()=>({hotels:[{hotel:'Örnek Otel',checkIn:'2027-03-01',checkOut:'2027-03-04',rooms:{single:1,double:9},status:'Onaylı'}],
  flights:[{id:'1',kind:'Geliş',flight:'TK1',date:'2027-03-01',pax:0}],
  days:[{type:'Restoran',title:'Köfteci',date:'2027-03-02',meal:'Öğle yemeği',menu:'Köfte',pax:20},{type:'Müze',title:'Efes',date:'2027-03-02'},{type:'Tur',title:'Yürüyüş',date:'2027-03-02'}],optionalTours:[]});
const group={arrival:'2027-03-01',departure:'2027-03-06',pax:20,actualPax:null};
const hotel={id:'h',kind:'hotel',ref:{name:'Örnek Otel',date:'2027-03-01'},currency:'EUR',rates:{single:50,double:70.5},saleRates:{single:60,double:80},free:1,freeRoom:'double',penalty:25};
const meal={id:'m',kind:'restaurant',ref:{name:'Köfteci',date:'2027-03-02',meal:'Öğle yemeği'},currency:'EUR',price:12.35,sale:15,free:1,guidePays:true};
const of=(p,lines,kind,g=group)=>{const row=costRow(p,lines,kind);return model.costAmount(row,g);},costRow=(p,lines,kind)=>model.costRows(p,lines).find(r=>r.kind===kind);
test('tutarlar plandaki oda, gece ve kişiyle çarpılır',()=>{
  const h=of(plan(),[hotel],'hotel');assert.equal(h.cost,3*(5000+9*7050-7050)+2500);assert.equal(h.sale,3*(6000+9*8000));assert.equal(h.missing,false);
  const m=of(plan(),[meal],'restaurant');assert.equal(m.cost,19*1235);assert.equal(m.sale,20*1500);
  assert.equal(of(plan(),[meal],'restaurant',{...group,actualPax:18}).cost,17*1235,'gerçek pax planlanan kişinin yerine geçer');
  const own=(basis,more)=>of(plan(),[{id:'x',kind:'other',item:'x',currency:'EUR',price:2,basis,...more}],'other').cost;
  assert.deepEqual(['person','personNight','personDay','night','day','once'].map(b=>own(b)),[4000,20000,24000,1000,1200,200]);
  assert.equal(own('personNight',{count:3,times:2}),1200);
  const {totals,missing}=model.costTotals(model.costRows(plan(),[hotel,meal,{id:'u',kind:'other',item:'x',currency:'USD',price:5,basis:'once'}]),group);
  assert.deepEqual(totals.map(t=>[t.currency,t.cost,t.guide,t.penalty]),[['EUR',h.cost+m.cost,m.cost,2500],['USD',500,0,0]]);assert.equal(missing,2,'müze ve uçuşun fiyatı yok');
});
test('gün değişirse fiyat kalır; ad değişirse başkasına geçmez; iptalde yalnız ceza sayılır',()=>{
  const p=plan();p.hotels[0].checkIn='2027-03-02';assert.equal(costRow(p,[hotel],'hotel').line,hotel);
  p.hotels[0].hotel='Başka Otel';const rows=model.costRows(p,[hotel]);assert.equal(rows.find(r=>r.source?.name==='Başka Otel').line,null);assert.ok(rows.some(r=>r.lost&&r.line===hotel));
  assert.equal(model.costTotals(rows,group).totals.length,0);assert.equal(model.costTotals(rows,group).lost,1);
  const c=plan();c.hotels[0].status='İptal';assert.equal(of(c,[hotel],'hotel').cost,2500);assert.equal(of(c,[hotel],'hotel').missing,false);
  const two=plan();two.hotels.push({...two.hotels[0],checkIn:'2027-03-05',checkOut:'2027-03-06'});const later={...hotel,id:'h2',ref:{name:'Örnek Otel',date:'2027-03-05'}};
  assert.deepEqual(model.costRows(two,[later,hotel]).filter(r=>r.kind==='hotel').map(r=>r.line.id),['h','h2']);
});
test('kontrat yalnız aynı ad, menü, öğün ve geçerli tarihte bulunur',()=>{
  const c={id:'k',kind:'restaurant',name:'köfteci',menuName:'Köfte',meal:'Öğle',price:11,currency:'USD',validFrom:'2027-01-01',validTo:'2027-03-02',status:'Aktif'},source=costRow(plan(),[],'restaurant').source;
  assert.equal(model.costContracts([c],source).length,1);
  for(const bad of [{validTo:'2027-03-01'},{archived:true},{status:'Pasif'},{meal:'Akşam'},{menuName:'Balık'},{name:'Kebapçı'}])assert.equal(model.costContracts([{...c,...bad}],source).length,0,JSON.stringify(bad));
  const line=model.costFromContract({id:'m',kind:'restaurant'},c);assert.deepEqual([line.price,line.currency,line.contractId],[11,'USD','k']);
  const h=model.costFromContract({id:'h',kind:'hotel',rates:{quadruple:90}},{id:'o',kind:'hotel',currency:'EUR',singleRate:40,doubleRate:60,tripleRate:null});assert.deepEqual(h.rates,{quadruple:90,single:40,twin:60,double:60});
});
test('geçersiz satır reddedilir',()=>{
  for(const bad of [{price:-1},{price:'abc'},{currency:'euro'},{count:1.5},{payment:'altın'},{basis:'saat'},{kind:'x'},{ref:{}},{id:''},{date:'dün'},{rates:{single:-2}}])assert.equal(model.costLine({...meal,...bad}),null,JSON.stringify(bad));
  assert.equal(model.costLine({id:'a',kind:'other',currency:'EUR',price:1}),null,'açıklama gerekli');assert.equal(model.costLines([meal,meal]),null);
});
test('ofis kaydeder, eski ekran üstüne yazamaz, işlem geçmişinde grup adıyla görünür',async()=>{
  const s=await open(),g=await s.add('bir','G1');await s.plan('bir',g.id,{hotels:plan().hotels,days:plan().days});await s.member('operator',[],'ofis');
  const path='/api/group-costs?group='+g.id,first=await s.json('ofis',path);assert.deepEqual([first.lines,first.revision],[[],'']);
  const saved=await s.json('ofis',path,'PUT',{revision:'',lines:[hotel,meal]});assert.equal(saved.status,200,JSON.stringify(saved));assert.equal(saved.totals.length,1);
  assert.equal((await s.call('bir',path,'PUT',{revision:'',lines:[]})).status,409);assert.equal((await s.call('bir',path,'PUT',{revision:saved.revision,lines:[{...meal,price:-1}]})).status,400);
  assert.equal((await s.call('bir',path,'PUT',{revision:saved.revision,lines:[]},{Origin:'https://baska.test'})).status,403);
  await s.json('bir',path,'PUT',{revision:saved.revision,lines:[{...hotel,penalty:40},meal]});assert.equal((await s.json('bir',path)).lines.length,2);
  const log=JSON.stringify(await s.json('bir','/api/edit-history'));assert.match(log,/Maliyetler/);assert.match(log,/"G1 · Örnek Otel"/);assert.match(log,/Ceza/);
  assert.equal((await s.call('bir','/api/group-costs?group=999')).status,404);
});
test('rehber ve müşteri fiyatları hiçbir yerden göremez',async()=>{
  const s=await open(),g=await s.add('bir','G1');await s.plan('bir',g.id,{hotels:plan().hotels,days:plan().days});
  const path='/api/group-costs?group='+g.id;await s.json('bir',path,'PUT',{revision:'',lines:[{...hotel,rates:{single:7391,double:7391},note:'GIZLINOT'},{...meal,price:7391}]});
  await s.member('guide',[g.id],'rehber');await s.paper('rehber@ornek.test',g.id);
  assert.equal((await s.call('rehber',path)).status,403);assert.equal((await s.call('rehber',path,'PUT',{revision:'',lines:[]})).status,403);assert.equal((await s.call(null,path)).status,401);
  for(const [who,p] of [['rehber','/api/guide'],['rehber','/rehber'],['bir','/api/groups'],['bir','/api/share?group='+g.id]]){const text=await (await s.call(who,p)).text();assert.doesNotMatch(text,/7391|GIZLINOT/,p);}
});
test('örnek gruplarda hazır maliyet var, gerçek acentede yok',async()=>{
  const s=await open(['bir'],{demo:true}),r=await s.json('bir','/api/group-costs?group=7');assert.ok(r.lines.length>15&&r.totals[0].cost>0&&r.totals[0].guide>0);assert.equal(r.missing,0);
  assert.equal((await s.json('bir','/api/group-costs?group=8')).lines.length,0);
});
