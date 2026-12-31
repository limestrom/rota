import test from 'node:test';
import assert from 'node:assert/strict';
import {open,iso,origin,today} from './yardim.mjs';
import {site} from '../standalone/site.mjs';
import {mailer} from '../standalone/eposta.mjs';
const hotel={hotel:'Örnek Otel',city:'İstanbul',checkIn:iso(1),checkOut:iso(3),pax:20,rooms:{single:0,twin:4,double:6,triple:0,quadruple:0},board:'HB',status:'Taslak'};
const lunch={linkId:'m',date:iso(2),time:'13:00',type:'Restoran',meal:'Öğle yemeği',title:'Örnek Lokanta',location:'İstanbul',menu:'Balık',pax:20,note:'GIZLI'};
async function start(){
  const s=await open(['bir','iki']),g=await s.add('bir','DEMO-R');await s.plan('bir',g.id,{hotels:[hotel],days:[lunch]});
  const {revision}=await s.json('bir','/api/contracts');
  assert.equal((await s.call('bir','/api/contracts','POST',{revision,item:{kind:'hotel',name:'örnek otel',city:'İstanbul',roomType:'Std',currency:'EUR',doubleRate:777,email:'Oda@otel.example'}})).status,200);
  const rows=async()=>(await s.json('bir','/api/bookings')).groups.find(x=>x.id===g.id)?.rows||[],row=async kind=>(await rows()).find(r=>r.kind===kind);
  const act=async(kind,body,who='bir',more,options)=>{const r=await row(kind);const out=await s.call(who,'/api/bookings','POST',{groupId:g.id,key:r?.key||'x',rev:r?.rev||'',...body},more,options);return {status:out.status,...await out.json()};};
  const planHotel=async()=>(await s.json('bir','/api/groups')).groups.find(x=>x.id===g.id).operationalPlan.hotels[0];
  return {s,g,rows,row,act,planHotel};
}
const mail=(type='request',more={})=>({type,to:'oda@otel.example',subject:'Talep',text:'Merhaba',...more});
test('rezervasyon: plandan gelir, onay plana ve voucher’a işlenir, adres kontrattan bulunur',async()=>{
  const {s,g,row,act,planHotel}=await start(),h=await row('hotel');
  assert.equal(h.todo,'draft');assert.equal(h.address,'oda@otel.example');assert.equal(h.rooms,'4 TWN, 6 DBL');
  assert.equal((await act('hotel',{action:'save',state:'confirmed',ref:'K-1'})).status,200);
  assert.deepEqual([(await planHotel()).status,(await planHotel()).confirmation],['Onaylı','K-1']);assert.equal((await planHotel()).board,'HB');
  assert.equal((await act('restaurant',{action:'save',state:'confirmed',ref:'M-9'})).status,200);
  const {trip}=await s.json('bir','/api/documents?group='+g.id);assert.equal(trip.days.find(d=>d.type==='Restoran').ref,'M-9');assert.equal(trip.hotels[0].confirmation,'K-1');
  const log=(await s.json('bir','/api/edit-history')).rows;assert.ok(log.some(r=>r.area==='Rezervasyonlar'&&/Örnek Lokanta/.test(r.target)));
  // The group form can change a hotel's status too; the page follows the plan.
  await s.plan('bir',g.id,{hotels:[{...await planHotel(),status:'Onay bekliyor'}]});assert.equal((await row('hotel')).state,'asked');
});
test('rezervasyon: plan değişince onay geçersiz sayılır, çıkarılan kayıt iptal bildirilene kadar kalır',async()=>{
  const {s,g,row,act,planHotel}=await start();await act('restaurant',{action:'save',state:'confirmed',ref:'M-1'});
  await s.plan('bir',g.id,{days:[{...lunch,date:iso(3),pax:25}]});
  let r=await row('restaurant');assert.equal(r.todo,'changed');assert.deepEqual(r.changed,['date','pax']);assert.equal(r.ref,'M-1');
  await act('restaurant',{action:'save',state:'confirmed',ref:'M-1',note:'arandı'});assert.equal((await row('restaurant')).todo,'changed','not yazmak değişikliği gizlemez');
  assert.ok((await s.json('bir','/api/check?sure=7')).groups[0].items.some(i=>i.text==='Örnek Lokanta · değişti, işletmeye bildirilmedi'));
  await act('restaurant',{action:'save',state:'confirmed',ref:'M-1',accept:true});assert.equal((await row('restaurant')).todo,'');
  await s.plan('bir',g.id,{days:[]});r=await row('restaurant');assert.equal(r.todo,'gone');assert.equal(r.pax,25);
  assert.equal((await act('restaurant',{action:'save',state:'draft'})).status,400);
  assert.equal((await act('restaurant',{action:'save',state:'cancelled'})).status,200);assert.equal(await row('restaurant'),undefined);
  // A cancelled group: what was asked must be cancelled, the rest leaves the list.
  await act('hotel',{action:'save',state:'confirmed',ref:'K'});await s.edit('bir',g.id,{status:'Cancelled'});assert.deepEqual([(await row('hotel')).todo,(await planHotel()).status],['gone','Onaylı']);
});
test('rezervasyon: geciken yanıt ve eski ekran',async()=>{
  const {s,g,row,act}=await start(),old=await row('hotel');
  await act('hotel',{action:'save',state:'asked',deadline:iso(-1)+'T10:00'});assert.equal((await row('hotel')).todo,'late');
  assert.equal((await s.call('bir','/api/bookings','POST',{groupId:g.id,key:old.key,rev:old.rev,action:'save',state:'refused'})).status,409);
  assert.equal((await row('hotel')).state,'asked');
  for(const body of [{action:'save',state:'yok'},{action:'save',state:'asked',deadline:'yarın'},{action:'save',state:'asked',email:'adres'},{action:'sil'},{action:'sent',mail:mail('request',{subject:'a\nBcc: x@y.example'})},{action:'sent',mail:mail('request',{to:'a@b.example,c@d.example'})},{action:'sent',mail:mail('baska')}])assert.equal((await act('hotel',body)).status,400,JSON.stringify(body));
});
test('rezervasyon e-postası: bağlı adres yoksa gitmez, bağlıysa bir kez gider, hata durumu değiştirmez',async()=>{
  const {row,act}=await start(),sent=[],live={mail:async m=>{sent.push(m);}};
  assert.equal((await act('hotel',{action:'send',mail:mail()})).status,409);assert.equal((await row('hotel')).state,'draft');
  assert.equal((await act('hotel',{action:'send',mail:mail()},'bir',{},{mail:async()=>{throw Error('x');}})).status,502);assert.equal((await row('hotel')).state,'draft');
  const out=await act('hotel',{action:'send',mail:mail(),deadline:iso(1)+'T17:00'},'bir',{},live);assert.equal(out.status,200);assert.equal(out.mode,'live');
  assert.deepEqual(sent,[{to:'oda@otel.example',subject:'Talep',text:'Merhaba',name:'Acente bir',replyTo:'bir@ornek.test'}]);
  const r=await row('hotel');assert.equal(r.state,'asked');assert.equal(r.deadline,iso(1)+'T17:00');assert.deepEqual([r.mails.length,r.mails[0].how,r.mails[0].by],[1,'live','Yönetici bir']);
  assert.equal((await act('hotel',{action:'sent',mail:mail('reminder')})).status,200);assert.equal((await row('hotel')).mails[0].how,'own');
  assert.equal((await act('restaurant',{action:'sent',mail:mail('reminder')})).status,400,'istenmemiş rezervasyon hatırlatılmaz');
  assert.equal(mailer({}),null);assert.equal(mailer({EMAIL:{}}),null);let got;await mailer({EMAIL:{send:async m=>{got=m;}},ROTA_MAIL_FROM:'r@a.example'})(sent[0]);assert.deepEqual(got.from,{email:'r@a.example',name:'Acente bir'});
});
test('rezervasyon: demoda bağlı adres olsa bile gerçek e-posta gitmez',async()=>{
  const s=await open(['bir'],{demo:true});let sent=0;const {groups,mode}=await s.json('bir','/api/bookings'),options={mail:async()=>{sent++;}};
  assert.equal(mode,'demo');const all=groups.flatMap(g=>g.rows.map(r=>({g,r})));for(const todo of ['draft','asked','late','changed','gone','refused'])assert.ok(all.some(x=>x.r.todo===todo),todo);
  const {g,r}=all.find(x=>x.r.todo==='draft'&&x.r.kind==='restaurant'),out=await s.call('bir','/api/bookings','POST',{groupId:g.id,key:r.key,rev:r.rev,action:'send',mail:mail()},{},options);
  assert.equal(out.status,200);assert.equal((await out.json()).mode,'demo');assert.equal(sent,0);
  assert.ok(all.every(x=>!x.r.address||/\.example$/.test(x.r.address)));
});
test('rezervasyon: yetki, başka acente ve başka site',async()=>{
  const {s,g,row,act}=await start();await s.member('guide',[g.id]);await s.paper('guide@ornek.test',g.id);
  for(const path of ['/rezervasyonlar','/api/bookings'])assert.equal((await s.call('guide',path)).status,403);
  assert.equal((await act('hotel',{action:'save',state:'confirmed'},'guide')).status,403);assert.equal((await act('hotel',{action:'save',state:'confirmed'},'iki')).status,404);
  assert.equal((await act('hotel',{action:'save',state:'confirmed'},'bir',{Origin:'https://kotu.example'})).status,403);assert.equal((await s.call('bir','/api/bookings','DELETE')).status,405);
  assert.deepEqual((await s.json('iki','/api/bookings')).groups,[]);assert.equal((await row('hotel')).state,'draft');assert.match(await (await s.call('bir','/rezervasyonlar')).text(),/id="tiles"/);
  assert.ok(site&&origin&&today());
});
test('rehber sayfaları: yalnız kendi grubu, konfirme no görünür; fiyat, adres defteri ve iç not görünmez',async()=>{
  const {s,g,act}=await start();await s.add('bir','DEMO-X');await s.member('guide',[g.id]);
  await act('hotel',{action:'sent',mail:mail()});await act('hotel',{action:'save',state:'confirmed',ref:'K-7',note:'GIZLI pazarlık',email:'oda@otel.example'});
  await s.call('bir','/api/team','PUT',{action:'paper',email:'guide@ornek.test',groupId:g.id,text:'Not',released:true,program:false,revision:(await s.json('bir','/api/team')).revision});
  assert.equal((await s.json('guide','/api/guide')).groups[0].info,null,'program açılmadan ayrıntı gitmez');
  await s.paper('guide@ornek.test',g.id);const data=await s.json('guide','/api/guide'),{info}=data.groups[0];
  assert.deepEqual([info.hotels[0].ref,info.hotels[0].ready,info.meals[0].ready,info.meals[0].menu],['K-7',true,false,'Balık']);
  assert.doesNotMatch(JSON.stringify(data),/GIZLI|777|otel\.example|DEMO-X/);
  for(const path of ['/rehber','/rehber/gruplar','/rehber/satislar','/rehber/bildirimler']){const r=await s.call('guide',path);assert.equal(r.status,200,path);assert.match(await r.text(),/aria-current="page"/);assert.equal((await s.call('bir',path)).status,403,path);}
  assert.equal((await s.call('guide','/rehber/baska')).status,403);
});
test('rehber sayfaları: demodaki örnek satışlar ziyaretçinin rehberine görünür, gerçek acentede kimseye geçmez',async()=>{
  const {readFileSync}=await import('node:fs'),line=readFileSync(new URL('../worker/sales-api.js',import.meta.url),'utf8').match(/^const saleOwn=(.*);$/m)[1],own=(0,eval)(line);
  assert.ok(own({id:'demo-sale-1'},'rehber@demo-f78cc9ef.invalid'));assert.ok(own({id:'x',email:'a@b.example'},'a@b.example'));
  for(const [row,email] of [[{id:'demo-sale-1'},'a@b.example'],[{id:'x'},'rehber@demo-f78cc9ef.invalid'],[{id:'demo-sale-1',email:'a@b.example'},'rehber@demo-f78cc9ef.invalid'],[{id:'x',email:'a@b.example'},'c@d.example']])assert.equal(own(row,email),false);
});
