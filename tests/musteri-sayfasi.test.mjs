// The customer page is the only place that shows records without signing in.
import test from 'node:test';
import assert from 'node:assert/strict';
import {open,iso,origin} from './yardim.mjs';
import {demo} from '../standalone/demo.mjs';
const SECRET=['Z-YOLCU','Z-REHBER','Z-SOFOR','Z-ARAC','Z-KARSILAYAN','Z-TELEFON','Z-NOT','Z-TEDARIK','Z-TEYIT','Z-OPSIYON','Z-FIYAT','Z-SORUMLU','Z-REFERANS','Z-KOD','Z-PROGRAMNOTU'];
async function start(){
  const s=await open(['bir','iki']),g=await s.add('bir','Z-KOD',{displayName:'Klasik Anadolu',guides:'Z-REHBER',responsible:'Z-SORUMLU',quoteRef:'Z-REFERANS',notes:'Z-NOT',vehicle:'Z-ARAC'});
  await s.plan('bir',g.id,{hotels:[{hotel:'Örnek Palas',city:'göreme',checkIn:iso(-1),checkOut:iso(2),supplier:'Z-TEDARIK',confirmation:'Z-TEYIT',note:'Z-NOT'},{hotel:'Kıyı Otel',city:'İzmir',checkIn:iso(2),checkOut:iso(4)}],
    flights:[{kind:'Geliş',date:iso(-1),time:'08:20',flight:'DM100',from:'Lizbon',to:'Örnek Palas',greeter:'Z-KARSILAYAN',note:'Z-NOT'}],
    days:[{linkId:'a',date:iso(0),time:'09:00',title:'<img src=x onerror=alert(1)>',location:'Örnek Palas',note:'Z-NOT'},{linkId:'b',date:iso(1),type:'Opsiyonel tur',title:'Z-OPSIYON'}],
    optionalTours:[{linkId:'t',name:'Z-OPSIYON',date:iso(1),price:7771,currency:'EUR',note:'Z-FIYAT',purchasers:['Z-YOLCU']}]});
  const create=async()=>{const r=await s.json('bir','/api/share','POST',{groupId:g.id,action:'create'});assert.equal(r.status,201,JSON.stringify(r));return r.address.split('#')[1];};
  const read=(token,more)=>s.call('','/program/oku','POST',{token},more),settings=async change=>{const now=await s.json('bir','/api/share?grup='+g.id);return s.json('bir','/api/share','PUT',{groupId:g.id,revision:now.revision,...now.settings,...change});};
  return {s,g,create,read,settings};
}
test('müşteri sayfası yalnız izinli alanları gösterir',async()=>{
  const {g,create,read,settings,s}=await start(),token=await create();assert.match(token,/^[a-f0-9]{64}$/);
  const r=await read(token),text=await r.text(),{program}=JSON.parse(text);assert.equal(r.status,200);
  for(const word of SECRET)assert.ok(!text.includes(word),word);assert.doesNotMatch(text,/7771|@ornek/);assert.ok(!Object.hasOwn(program,'id'));
  assert.deepEqual(Object.keys(JSON.parse(text)),['program']);assert.deepEqual(Object.keys(program).sort(),['agency','arrival','cities','days','departure','map','title','until','welcome']);
  assert.equal(program.title,'Klasik Anadolu');assert.deepEqual(program.cities,['Kapadokya','İzmir']);assert.deepEqual(program.days[0].stay,{hotel:'Örnek Palas',nights:3});
  assert.match(r.headers.get('Cache-Control'),/no-store/);assert.match(r.headers.get('X-Robots-Tag'),/noindex/);assert.equal(r.headers.get('Referrer-Policy'),'no-referrer');
  assert.equal((await settings({hotels:false,flights:false,welcome:'Merhaba'})).status,200);
  const less=await (await read(token)).text();assert.doesNotMatch(less,/Örnek Palas|Kıyı Otel|DM100/);assert.match(less,/Merhaba/);
  await s.edit('bir',g.id,{displayName:''});assert.equal(JSON.parse(await (await read(token)).text()).program.title,'','iç kod görünen ad yerine geçmez');
});
test('kapalı, süresi dolmuş, eski, yanlış ve iptal bağlantı aynı yanıtı verir',async()=>{
  const {s,g,create,read}=await start(),first=await create(),second=await create();
  const wrong=await read('a'.repeat(64)),same=wrong.status+await wrong.text(),is=async token=>{const r=await read(token);assert.equal(r.status+await r.text(),same);};
  assert.match(same,/^404/);await is(first);assert.equal((await read(second)).status,200);
  for(const bad of ['',null,'x',second.toUpperCase(),{a:1}])await is(bad);
  await s.edit('bir',g.id,{status:'Cancelled'});await is(second);await s.edit('bir',g.id,{status:'In Progress'});assert.equal((await read(second)).status,200);
  s.sqlite.exec('UPDATE rota_shares SET expires_at=1');await is(second);
  const third=await create();assert.equal((await s.json('bir','/api/share','POST',{groupId:g.id,action:'close'})).status,200);await is(third);
  const {revision}=await s.json('bir','/api/groups'),fourth=await create();assert.equal((await s.call('bir','/api/groups/bulk','POST',{action:'delete',ids:[g.id],revision})).status,200);await is(fourth);
});
test('anahtar saklanmaz ve kayda yazılmaz; işlemler kayda geçer',async()=>{
  const {s,create}=await start(),token=await create();
  for(const {name} of s.sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table'").all())assert.ok(!JSON.stringify(s.sqlite.prepare('SELECT * FROM '+name).all()).includes(token),name);
  assert.ok((await s.json('bir','/api/edit-history')).rows.some(r=>r.area==='Müşteri sayfası'&&r.action==='Bağlantı açıldı'));
  assert.ok(!JSON.stringify(await s.json('bir','/api/share?grup=1')).includes(token));
});
test('roller, acente ayrılığı, başka site, eski sürüm ve hatalı girdi',async()=>{
  const {s,g,create,read,settings}=await start();await s.member('guide',[g.id]);await s.member('operator');
  for(const [path,method] of [['/api/share?grup='+g.id,'GET'],['/api/share','POST'],['/musteri-sayfasi','GET']])assert.equal((await s.call('guide',path,method,{groupId:g.id,action:'create'})).status,403);
  assert.equal((await s.call('operator','/api/share?grup='+g.id)).status,200);assert.equal((await s.call('iki','/api/share?grup='+g.id)).status,404);
  assert.equal((await s.call('iki','/api/share','POST',{groupId:g.id,action:'create'})).status,404);
  const token=await create();
  for(const method of ['PUT','POST'])assert.equal((await s.call('bir','/api/share',method,{groupId:g.id,action:'close'},{Origin:'https://kotu.example'})).status,403);
  assert.equal((await read(token,{Origin:'https://kotu.example'})).status,403);assert.equal((await s.call('','/program/oku')).status,405);
  assert.equal((await settings({welcome:'x'.repeat(601)})).status,400);assert.equal((await settings({map:'evet'})).status,400);assert.equal((await settings({revision:'eski'})).status,409);
  assert.equal((await s.call('bir','/api/share','PUT','{bozuk')).status,400);assert.equal((await read(token)).status,200);
  // Same group number in another agency: the link shows only its own agency's group.
  const twin=await s.add('iki','DEMO-IKI',{displayName:'Öbür acente'});assert.equal(twin.id,g.id);assert.doesNotMatch(await (await read(token)).text(),/Öbür/);
});
test('girişsiz sayfa kayıt taşımaz; yanlış anahtar denemesi sınırlanır; büyük gövde okunmaz',async()=>{
  const {s,create,read}=await start(),token=await create(),page=await s.call('','/program'),html=await page.text();
  assert.equal(page.status,200);assert.match(page.headers.get('X-Robots-Tag'),/noindex/);assert.doesNotMatch(html,/Klasik Anadolu|innerHTML=p|acente bir/i);
  assert.equal((await read('b'.repeat(500))).status,404);
  let last;for(let i=0;i<40;i++)last=await read('c'.repeat(64));assert.equal(last.status,429);assert.equal((await read(token)).status,429);
});
test('demoda ve kişi hesapları kapalıyken bağlantı kapalı, önizleme açık',async()=>{
  const {s,g}=await start(),off={share:false};
  assert.equal((await s.call('bir','/api/share','POST',{groupId:g.id,action:'create'},{},off)).status,403);
  const seen=await (await s.call('bir','/api/share?grup='+g.id,'GET',undefined,{},off)).json();assert.equal(seen.links,false);assert.equal(seen.program.title,'Klasik Anadolu');
  assert.notEqual((await s.call('','/program/oku','POST',{token:'a'.repeat(64)},{},off)).status,200);
  for(const path of ['/program','/program/oku'])assert.notEqual((await demo(new Request(origin+path,{method:path==='/program'?'GET':'POST',headers:{Origin:origin},...(path==='/program'?{}:{body:'{}'})}),s.db)).status,200,path);
});
