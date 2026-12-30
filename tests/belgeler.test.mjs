// Voucher, Guide File, avans formu, Word programı ve isim kopyalama.
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {open,iso} from './yardim.mjs';
const read=f=>readFileSync(new URL('../worker/'+f,import.meta.url),'utf8');
const m=new Function(read('docs-model.js')+read('transfer-workbook.js')+read('docs-files.js')+';return {docForm,dfText,dfServices,dfVoucher,dfGuideFile,dfAdvance,dfProgramme,dfNames,dfPasted,dfDocx,dfDocxBlob,dfGuides}')();
const trip={name:'G<1>',displayName:'Ege & Akdeniz',agency:'Müşteri',office:'Örnek Turizm',guide:'Ayşe, Can',arrival:'2027-03-01',departure:'2027-03-03',pax:20,actualPax:18,rooms:{double:10},
  hotels:[{hotel:'Otel A',city:'İzmir',checkIn:'2027-03-01',checkOut:'2027-03-03',confirmation:'K-9',status:'Onaylı',pax:20},{hotel:'İptal Otel',checkIn:'2027-03-01',checkOut:'2027-03-02',status:'İptal'}],
  flights:[{kind:'Geliş',date:'2027-03-01',flight:'TK1',time:'10:00',pnr:'GIZLIPNR',from:'IST',to:'ADB'}],
  days:[{date:'2027-03-02',type:'Restoran',meal:'Akşam yemeği',title:'Köfteci',note:'iç not'},{date:'2027-03-02',type:'Müze',title:'Efes',time:'09:00'},{date:'2027-03-02',type:'Mağaza',title:'Halıcı'},{date:'2027-03-09',type:'Tur',title:'Tarih dışı'}],
  optional:[],advances:[{person:'Ayşe',cents:50000,currency:'EUR',date:'2027-03-01',payment:'cash',note:''},{person:'Can',cents:9900,currency:'EUR'}],
  pays:[{kind:'restaurant',key:'köfteci|2027-03-02|akşam yemeği',name:'Köfteci',date:'2027-03-02',units:18,pay:'guide',cents:21600,currency:'EUR'},{kind:'hotel',key:'otel a|2027-03-01|',name:'Otel A',date:'2027-03-01',units:10,pay:'account'}]};
const form=m.docForm({rooms:[{name:'Ana García'}]}),data={trip,form},text=x=>JSON.stringify(x);
test('voucher: hizmet başına bir sayfa, fiyatsız, gerçek kişi sayısı ve ödeme bilgisiyle',()=>{
  const list=m.dfServices(trip);assert.deepEqual(list.map(x=>x.name),['Otel A','Efes','Köfteci','Tarih dışı']);
  form.vouchers[list[2].key]={ref:'R-5',note:'Pencere kenarı'};
  const all=m.dfVoucher(data,'en'),one=text(m.dfVoucher(data,'en',list[2].key)),hotel=text(m.dfVoucher(data,'en',list[0].key));
  assert.equal(all.filter(b=>b[0]==='page').length,3);assert.match(one,/R-5/);assert.match(one,/Pencere/);assert.match(one,/Paid by the guide/);assert.match(one,/"Guests",18/);assert.match(hotel,/K-9/);assert.match(hotel,/account of the agency/);assert.doesNotMatch(text(all),/216|İptal Otel|Halıcı|iç not/);
});
test('Guide File bütün bilgileri taşır ama tutar yazmaz; misafir programı iç bilgileri yazmaz',()=>{
  const file=text(m.dfGuideFile(data,'tr')),guest=text(m.dfProgramme(data,'es'));
  for(const part of ['GIZLIPNR','Otel A','Köfteci','iç not','Ana García','Halıcı'])assert.ok(file.includes(part),part);assert.doesNotMatch(file,/216|500,00/);
  assert.match(guest,/Programa del viaje/);assert.match(guest,/Cena: Köfteci/);assert.match(guest,/Tarih dışı/);assert.doesNotMatch(guest,/GIZLIPNR|iç not|Halıcı|İptal Otel|216/);
});
test('avans formu yalnız seçilen rehberin avansını ve ödeyeceği hizmetleri gösterir',()=>{
  const a=text(m.dfAdvance(data,'tr','Ayşe'));assert.match(a,/500,00 EUR/);assert.match(a,/216,00 EUR/);assert.doesNotMatch(a,/99,00|Otel A/);assert.deepEqual(m.dfGuides(trip),['Ayşe','Can']);
});
test('bütün diller aynı başlıkları taşır',()=>{for(const l of ['es','tr'])assert.deepEqual(Object.keys(m.dfText[l]).sort(),Object.keys(m.dfText.en).sort());});
test('Word dosyası düzgün bir arşivdir, özel karakterler korunur',async()=>{
  for(const blocks of [m.dfProgramme(data,'en'),m.dfGuideFile(data,'es'),m.dfVoucher(data,'tr'),m.dfAdvance(data,'en','Can')]){
    const parts=Object.fromEntries(m.dfDocx(blocks,{title:'A & B',lang:'en'})),xml=parts['word/document.xml'];
    for(const part of Object.values(parts)){const stack=[];for(const [,end,name,self] of part.matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)){if(end)assert.equal(stack.pop(),name);else if(!self)stack.push(name);}assert.equal(stack.length,0);}
    assert.doesNotMatch(xml,/undefined|NaN|G<1>/);
  }
  const blob=m.dfDocxBlob(m.dfProgramme(data,'en'),{title:'x',lang:'en'});assert.match(blob.type,/wordprocessingml/);assert.equal(new TextDecoder().decode((await blob.arrayBuffer()).slice(0,2)),'PK');
});
test('isimler kopyalanır ve toplu eklenir',()=>{
  const rooms=[{name:' Ana  María García '},{name:'Cher'},{name:''}];
  assert.equal(m.dfNames(rooms,'columns'),'Ana María\tGarcía\nCher\t');assert.equal(m.dfNames(rooms,'full'),'Ana María García\nCher');assert.equal(m.dfNames(rooms,'surname'),'García, Ana María\nCher');
  assert.deepEqual(m.dfPasted('Ana\tGarcía\r\n\n Can  Ak '),['Ana García','Can Ak']);
});
test('sunucu: yalnız ofis görür, voucher bilgisi saklanır, rehberin ödemediği maliyet gönderilmez',async()=>{
  const s=await open(),g=await s.add('bir','G1'),url='/api/documents?group='+g.id;await s.member('guide',[g.id]);
  await s.plan('bir',g.id,{hotels:[{hotel:'Otel A',checkIn:iso(0),checkOut:iso(1)}],days:[{type:'Restoran',title:'Köfteci',date:iso(0),meal:'Öğle yemeği',note:''}]});
  const costs=await s.json('bir','/api/group-costs?group='+g.id);
  const line=(id,kind,item,price,more)=>({id,kind,item,price,currency:'EUR',basis:'once',...more});
  const put=await s.json('bir','/api/group-costs?group='+g.id,'PUT',{revision:costs.revision,lines:[line('1','other','Gizli gider',777.77,{payment:'account',sale:888.88}),line('2','parking','Otopark',55.5,{guidePays:true})]});assert.equal(put.status,200,JSON.stringify(put));
  const first=await s.json('bir',url);assert.deepEqual(first.trip.pays.map(p=>[p.name,p.pay,p.cents]),[['Gizli gider','account',undefined],['Otopark','guide',5550]]);assert.doesNotMatch(JSON.stringify(first),/777|888/);assert.deepEqual(first.form.rooms,[]);
  const key=m.dfServices(first.trip)[0].key,saved=await s.json('bir',url,'PUT',{revision:first.revision,form:{...first.form,vouchers:{[key]:{ref:'X1',note:''},bos:{ref:'',note:''}}}});
  assert.equal(saved.status,200);assert.ok(saved.trip);assert.deepEqual((await s.json('bir',url)).form.vouchers,{[key]:{ref:'X1',note:''}});
  assert.equal((await s.call('bir',url,'PUT',{revision:saved.revision,form:{...first.form,vouchers:{a:{ref:'x'.repeat(101)}}}})).status,400);
  assert.equal((await s.call('guide',url)).status,403);assert.equal((await s.call('guide','/belgeler')).status,403);
});
test('demoda örnek misafirler ve avans hazırdır',async()=>{
  const s=await open(['bir'],{demo:true}),d=await s.json('bir','/api/documents?group=7');assert.equal(d.form.rooms.length,d.trip.pax);assert.ok(d.trip.advances.length&&d.trip.pays.some(p=>p.pay==='guide'));assert.ok(m.docForm(d.form));
});
