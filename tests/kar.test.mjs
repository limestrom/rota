// Kâr ve zarar: kotasyon, plan-gerçek farkı, kur, Excel, yetki ve gizlilik.
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {open} from './yardim.mjs';
const read=f=>readFileSync(new URL('../worker/'+f,import.meta.url),'utf8');
const model=new Function(read('costs-model.js')+read('sales-model.js')+read('profit-model.js')+';return {costLine,saleClean,profitQuote,profitView,profitFreeze,profitSheets}')();
const group={name:'DEMO-A',arrival:'2027-03-01',departure:'2027-03-06',pax:20,actualPax:18,rooms:{single:2,double:8},operationalPlan:{}};
const lines=[{id:'1',kind:'museum',item:'Efes',currency:'EUR',price:10,basis:'person'},{id:'2',kind:'other',item:'Otobüs',currency:'USD',price:1000,basis:'once'}].map(model.costLine);
const book={sales:[{id:'s',type:'tour',name:'Balon',currency:'EUR',people:4,price:150,cost:100},{id:'t',type:'shop',name:'Halı',currency:'USD',amount:1000,rate:30}].map(x=>model.saleClean('sales',x)),fees:[model.saleClean('fees',{id:'f',person:'A',rate:100,currency:'EUR'})],advances:[model.saleClean('advances',{id:'a',person:'A',amount:500,currency:'EUR'})]};
const quote=model.profitQuote({currency:'EUR',price:200,pax:20,free:1,single:50,singles:3,shop:100,rates:{USD:.9},costs:{museum:250,other:800,guide:600}});
test('plan kotasyondan, gerçek maliyet ve satışlardan gelir; kur çevrilir, avans gider sayılmaz',()=>{
  const v=model.profitView({group,lines,book,quote}),of=key=>v.rows.find(r=>r.key===key);
  assert.deepEqual([of('tour').plan,of('tour').actual],[380000,340000]);assert.deepEqual([of('single').plan,of('single').actual],[15000,10000]);
  assert.deepEqual([of('optional').plan,of('optional').actual],[null,20000]);assert.equal(of('shop').actual,27000);assert.deepEqual([of('museum').actual,of('other').actual,of('guide').actual],[18000,90000,60000]);
  assert.deepEqual(v.actual,{income:397000,expense:168000,profit:229000,margin:229000/397000*100,perGuest:12722,pax:18});assert.deepEqual([v.plan.income,v.plan.expense,v.plan.profit],[405000,165000,240000]);assert.deepEqual([v.missing,v.unrated],[0,[]]);
});
test('kur yoksa tahmin edilmez; kotasyon yoksa maliyetteki satış fiyatı kullanılır',()=>{
  const bare=model.profitView({group,lines,book,quote:{...quote,rates:undefined}});assert.deepEqual(bare.unrated,['USD']);assert.equal(bare.rows.find(r=>r.key==='other').actual,0);assert.equal(model.profitFreeze({group,lines,book,quote:{currency:'EUR'}}),null);
  const none=model.profitView({group,lines:[{...lines[0],sale:15}],book:{sales:[],fees:[],advances:[]},quote:null});assert.equal(none.fromQuote,false);assert.equal(none.plan,null);assert.deepEqual([none.actual.income,none.actual.expense],[27000,18000]);
  assert.deepEqual(model.profitFreeze({group,lines,book,quote}),{museum:200,other:900,guide:600},'plan, gerçek değil planlanan PAX ile alınır');
  const loss=model.profitView({group,lines,book:{sales:[],fees:[],advances:[]},quote:{currency:'EUR',price:1,rates:{USD:.9}}});assert.ok(loss.actual.profit<0);
});
test('hatalı kotasyon reddedilir',()=>{
  for(const bad of [null,[],{},{currency:'eur'},{currency:'EUR',price:-1},{currency:'EUR',pax:1.5},{currency:'EUR',costs:{baska:1}},{currency:'EUR',costs:{hotel:'x'}},{currency:'EUR',rates:{EUR:1}},{currency:'EUR',rates:{USD:-1}},{currency:'EUR',date:'2027-13-01'},{currency:'EUR',ref:'x'.repeat(101)}])assert.equal(model.profitQuote(bad),null,JSON.stringify(bad));
  assert.deepEqual(model.profitQuote({currency:'EUR',price:'',ref:' Q1 ',costs:{hotel:null},gizli:1}),{currency:'EUR',ref:'Q1'});
});
test('Excel sayfaları ekrandaki sonuçla aynıdır ve sayılar sayı olarak yazılır',()=>{
  const sheets=model.profitSheets({group,lines,book,quote,finance:[{currency:'EUR',digits:2,income:1000,out:400}]}),[main,,costs,sales,guide,finance]=sheets.map(s=>s[1]);
  assert.deepEqual(sheets.map(s=>s[0]),['Kâr ve zarar','Grup','Maliyetler','Satışlar','Rehber','Finans kayıtları']);assert.deepEqual(main.find(r=>r[1]==='Kâr'),['Toplam','Kâr',2400,2290,-110,'EUR']);
  assert.equal(costs.length,3);assert.deepEqual(costs[2].slice(5,7),[1000,'USD']);assert.equal(sales[1][7],200);assert.equal(guide.length,3);assert.deepEqual(finance[1],['EUR',10,4,6]);
  for(const [,rows] of sheets)for(const row of rows)for(const cell of row)assert.ok(typeof cell==='string'||Number.isFinite(cell),JSON.stringify(row));
});
test('kaydetme, çakışma, geçmiş, yetki ve gizlilik',async()=>{
  const s=await open(),g=await s.add('bir','DEMO-A'),url='/api/group-profit?group='+g.id;await s.member('guide',[g.id]);await s.member('operator',[],'ofis');await s.paper('guide@ornek.test',g.id);
  const first=await s.json('bir',url);assert.equal(first.quote,null);assert.equal(first.revision,'');
  const put=(who,revision,q)=>s.json(who,url,'PUT',{revision,quote:q}),saved=await put('ofis','',{currency:'EUR',price:777.77,costs:{hotel:333.33}});assert.equal(saved.status,200);assert.equal(saved.result.actual.income,20*77777);
  assert.equal((await put('bir','',{currency:'EUR'})).status,409);assert.equal((await put('bir',saved.revision,{currency:'EUR',price:-1})).status,400);assert.equal((await put('bir',saved.revision,{currency:'EUR',projectId:'yok'})).status,400);
  const log=(await s.json('bir','/api/edit-history')).rows;assert.ok(log.some(r=>r.area==='Kâr ve zarar'&&r.target==='DEMO-A · Kotasyon'&&r.changes.some(c=>/hotel|Otel/.test(c.field))),JSON.stringify(log.slice(0,3)));
  for(const method of ['GET','PUT'])assert.equal((await s.call('guide',url,method,{})).status,403);
  for(const [who,path] of [['guide','/api/guide'],['guide','/api/guide-sales'],['bir','/api/groups']])assert.doesNotMatch(await (await s.call(who,path)).text(),/777\.77|333\.33/,path);
  assert.equal((await s.call('bir',url,'PUT',{revision:saved.revision,quote:{currency:'EUR'}},{Origin:'https://kotu.example'})).status,403);assert.equal((await s.call('bir','/api/group-profit?group=999')).status,404);
});
test('demoda örnek kotasyon kârlıdır; gerçek acentede yoktur',async()=>{
  const s=await open(['bir'],{demo:true});for(const id of [7,9,10]){const {quote,result}=await s.json('bir','/api/group-profit?group='+id);assert.ok(quote.price>0,String(id));assert.ok(result.actual.profit>0&&result.plan.profit>0,id+' '+JSON.stringify(result.actual));assert.deepEqual(result.unrated,[]);}
});
