// Rehber ve satışlar: hesap, rehberin kendi kayıtları, gizlilik, eş zamanlı yazma.
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {open,iso} from './yardim.mjs';
const read=f=>readFileSync(new URL('../worker/'+f,import.meta.url),'utf8');
const model=new Function(read('costs-model.js')+read('sales-model.js')+';return {saleClean,saleRows,saleAmount,saleTotals,saleFee}')();
const group={arrival:'2027-03-01',departure:'2027-03-06',pax:20,operationalPlan:{optionalTours:[{linkId:'t1',name:'Tekne',date:'2027-03-02',price:40,currency:'EUR',purchasers:['A','B','C']}]}};
test('tur kârı, banka kesintisi, mağaza komisyonu ve rehber hesabı',()=>{
  const sales=[{id:'1',type:'tour',link:'t1',currency:'EUR',cost:25,fixedCost:10},{id:'2',type:'tour',name:'Balon',currency:'EUR',people:2,price:150,cost:100,cut:3,held:true},{id:'3',type:'shop',name:'Halı',currency:'USD',amount:4200.5,rate:30},{id:'4',type:'shop',name:'Deri',currency:'USD',amount:100}].map(x=>model.saleClean('sales',x));
  const rows=model.saleRows(group.operationalPlan,sales),of=id=>model.saleAmount(rows.find(r=>r.record?.id===id));
  assert.deepEqual([of('1').sale,of('1').cost,of('1').profit],[12000,8500,3500]);assert.deepEqual([of('2').sale,of('2').cut,of('2').net,of('2').profit],[30000,900,29100,9100]);assert.equal(of('3').profit,126015);assert.equal(of('4').missing,true);
  const fees=[model.saleClean('fees',{id:'f',person:'Ayşe',rate:100,currency:'EUR'})],advances=[model.saleClean('advances',{id:'a',person:'Ayşe',amount:500,currency:'EUR'})];
  assert.equal(model.saleFee(fees[0],group),60000,'gün boşsa grubun gün sayısı');
  const {totals,missing}=model.saleTotals({sales,fees,advances},group,[{currency:'EUR',guide:7000}]),eur=totals[0];
  assert.deepEqual([eur.tourSale,eur.tourProfit,eur.fees,eur.expenses,eur.advances,eur.held,eur.balance],[42000,12600,60000,7000,50000,30000,-13000]);assert.deepEqual([totals[1].shopSale,totals[1].commission],[430050,126015]);assert.equal(missing,1);
  const gone=model.saleTotals({sales:[sales[0]],fees:[],advances:[]},{...group,operationalPlan:{}});assert.equal(gone.totals.length,0,'planda silinen tur toplama girmez');
  for(const bad of [{id:'x',type:'tour',name:'a',currency:'EUR',price:-1},{id:'x',type:'baska',name:'a',currency:'EUR'},{id:'x',type:'shop',currency:'EUR'},{id:'x',type:'shop',name:'a',currency:'EUR',rate:101},{type:'shop',name:'a',currency:'EUR'},{id:'x',type:'tour',name:'a',currency:'EUR',buyers:[1]}])assert.equal(model.saleClean('sales',bad),null);
});
async function start(){
  const s=await open(),g=await s.add('bir','DEMO-A'),other=await s.add('bir','DEMO-B');await s.member('guide',[g.id]);await s.member('operator',[],'ofis');
  const send=(sale,who='guide',groupId=g.id)=>s.json(who,'/api/guide-sales','POST',{groupId,sale:{id:'s1',type:'tour',name:'Balon',date:iso(0),currency:'EUR',payment:'cash',people:4,price:150,...sale}});
  const url='/api/group-sales?group='+g.id,office=(body,who='bir')=>s.json(who,url,'PUT',body),book=(who='bir')=>s.json(who,url);
  return {s,g,other,send,office,book,url};
}
test('rehberin satışı ofise düşer; ikinci deneme kaydı çoğaltmaz',async()=>{
  const {s,g,send,book}=await start();
  assert.equal((await send({buyers:['Ann','Bob']})).status,201);assert.equal((await send({people:5})).status,200);
  const b=await book('ofis');assert.equal(b.sales.length,1);assert.equal(b.sales[0].people,5);assert.equal(b.sales[0].held,true);assert.equal(b.open,1);
  const {waiting}=await s.json('ofis','/api/group-sales');assert.deepEqual(waiting.map(x=>[x.groupId,x.name,x.amount,x.by]),[[g.id,'Balon',75000,'guide']]);
  assert.ok((await s.json('bir','/api/edit-history')).rows.some(r=>r.area==='Satışlar'&&/Balon/.test(r.target)));
  assert.equal((await s.call('guide','/api/guide-sales','DELETE',{groupId:g.id,id:'s1'})).status,200);assert.equal((await book()).sales.length,0);assert.equal((await s.json('bir','/api/group-sales')).waiting.length,0);
});
test('rehber maliyet, kâr, ücret, avans ve başkasının satışını göremez, yazamaz',async()=>{
  const {s,g,other,send,office,url}=await start();await send({cost:1,commission:9,cut:50,checked:true,source:'office',link:'x'});
  const row=(await s.json('bir',url)).sales[0];for(const key of ['cost','commission','cut','checked','link'])assert.equal(row[key],undefined,key);assert.equal(row.source,'guide');
  await office({set:{sales:[{...row,cost:77.77,note:'n'},{id:'o1',type:'shop',name:'GIZLIMAGAZA',currency:'USD',amount:10,rate:33}],fees:[{id:'f',person:'guide',rate:88.88,currency:'EUR'}],advances:[{id:'a',person:'guide',amount:99.99,currency:'EUR'}]}});
  const text=await (await s.call('guide','/api/guide-sales')).text()+await (await s.call('guide','/api/guide')).text();assert.doesNotMatch(text,/77\.77|88\.88|99\.99|GIZLIMAGAZA|DEMO-B|"cost"|"rate"|"held"|"rev"|"email"/);
  assert.equal((await s.call('guide',url)).status,403);assert.equal((await s.call('guide','/api/group-sales')).status,403);assert.equal((await s.call('guide',url,'PUT',{})).status,403);assert.equal((await s.call('bir','/api/guide-sales')).status,403);
  assert.equal((await send({},'guide',other.id)).status,404);assert.equal((await send({id:'o1'})).status,403);assert.equal((await s.call('guide','/api/guide-sales','DELETE',{groupId:g.id,id:'o1'})).status,403);
  assert.equal((await s.call('guide','/api/guide-sales','POST',{groupId:g.id,sale:{}},{Origin:'https://kotu.example'})).status,403);
  assert.equal((await send({people:6})).status,200);assert.equal((await s.json('bir',url)).sales.find(x=>x.id==='s1').cost,77.77,'rehberin düzeltmesi ofisin maliyetini silmez');
  for(const bad of [{date:iso(30)},{price:0},{people:0},{payment:''},{name:''},{type:'shop'}])assert.equal((await send({id:'z',...bad})).status,400,JSON.stringify(bad));
});
test('rehber ve ofis aynı anda yazınca kayıt kaybolmaz; kontrol edilen satış kilitlenir',async()=>{
  const {send,office,book}=await start(),fee={id:'f',person:'guide',rate:90,currency:'EUR'};
  const results=await Promise.all([send({id:'p1'}),send({id:'p2',type:'shop',amount:300}),office({set:{fees:[fee]}})]);assert.ok(results.every(r=>r.status<300),JSON.stringify(results));
  let b=await book();assert.deepEqual(b.sales.map(x=>x.id).sort(),['p1','p2']);assert.equal(b.fees.length,1);
  const old=b.sales.find(x=>x.id==='p1');await send({id:'p1',people:9});assert.equal((await office({set:{sales:[{...old,cost:5}]}})).status,409,'eski satırın üstüne yazılmaz');
  b=await book();assert.equal((await office({set:{sales:b.sales.map(x=>({...x,checked:true}))}},'ofis')).open,0);
  assert.equal((await send({id:'p1',people:1})).status,409);assert.equal((await office({set:{fees:[{...fee,rate:-1}]}})).status,400);
  b=await book();assert.equal((await office({remove:{sales:b.sales.map(({id,rev})=>({id,rev}))}})).sales.length,0);
});
test('gerçek acentede örnek satış yoktur; demo örnekleri ilk kayıtta korunur',async()=>{
  const real=await start();assert.equal((await real.book()).sales.length,0);
  const s=await open(['bir'],{demo:true}),b=await s.json('bir','/api/group-sales?group=7');assert.equal(b.sales.length,3);assert.equal(b.open,1);assert.equal(b.missing,1);
  const {waiting}=await s.json('bir','/api/group-sales');assert.equal(waiting.length,1);
  const r=await s.json('bir','/api/group-sales?group=7','PUT',{set:{advances:[{id:'n',person:'X',amount:5,currency:'EUR'}]}});assert.equal(r.status,200);assert.equal(r.sales.length,3);assert.equal(r.advances.length,2);
});
