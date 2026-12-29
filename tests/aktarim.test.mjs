import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {runInNewContext} from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {bucket,queries} from '../standalone/storage.mjs';
import {run,own,demoOwner} from '../standalone/runtime.mjs';
import app from '../dist/server/index.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),origin='http://127.0.0.1';
function site(real=false){
 const rows=new Map(),store=bucket(async(q,a)=>{
  if(q===queries.get)return rows.get(a[0])??null;
  if(q===queries.update){const [value,etag,k,old]=a;if(rows.get(k)?.etag!==old)return null;rows.set(k,{value,etag});return {etag};}
  const [k,value,etag]=a;if(q===queries.insert&&rows.has(k))return null;rows.set(k,{value,etag});return {etag};
 });
 const call=async(path,method='GET',body,person=null)=>{
  const req=new Request(origin+path,{method,headers:method==='GET'?{}:{Origin:origin,'Content-Type':'application/json'},body:body&&JSON.stringify(body)});
  const res=real?await app.fetch(own(req,person),{BUCKET:store,ROTA_TEAM_OWNER_EMAIL:demoOwner,ROTA_REQUIRE_DATA:'1'}):await run(req,store,person);
  return {status:res.status,headers:res.headers,body:await res.json().catch(()=>null)};
 };
 const ok=r=>{assert.equal(r.status,200,JSON.stringify(r.body?.error));return r.body;};
 const get=async(path,person)=>ok(await call(path,'GET',undefined,person));
 const put=(k,v)=>rows.set(k,{value:JSON.stringify(v),etag:crypto.randomUUID()});
 const stored=k=>JSON.parse(rows.get(k).value);
 return {rows,call,ok,get,put,stored};
}
async function change(s,section,modify,decision='update'){
 const list=await s.get('/api/groups'),g=list.groups[0],plan=structuredClone(g.operationalPlan),body={revision:list.revision,linkReview:true};
 if(section==='operations'){modify(plan);body.plan=plan;}else{body.group={...g};modify(body.group);}
 const path='/api/groups/'+g.id+(section==='operations'?'/operations':'');
 const preview=await s.call(path,'PUT',body);assert.equal(preview.status,422);assert.ok(preview.body.linkChanges.length);
 const res=s.ok(await s.call(path,'PUT',{...body,linkDecision:decision,linkChanges:preview.body.linkChanges}));
 return {g,preview:preview.body,res};
}
test('1 Otel değişikliği, elle girilmiş farklı adres, iki karar ve ana ekran',async()=>{
 for(const decision of ['update','keep']){
  const s=site(),list=await s.get('/api/groups'),g=list.groups[0],p=structuredClone(g.operationalPlan);
  p.flights[1].from='Elle yazılmış adres';s.ok(await s.call('/api/groups/1/operations','PUT',{revision:list.revision,plan:p}));
  const {preview,res}=await change(s,'operations',x=>x.hotels[0].hotel='Yeni otel',decision);
  assert.equal(preview.linkChanges.length,1);assert.equal(preview.linkChanges[0].field,'to');
  assert.equal(res.plan.flights[0].to,decision==='update'?'Yeni otel':g.operationalPlan.hotels[0].hotel);
  assert.equal(res.plan.flights[1].from,'Elle yazılmış adres');
  const transfers=await s.get('/api/transfers');assert.equal(transfers.items.find(t=>t.groupId===1&&t.kind==='arrival').to,res.plan.flights[0].to);
 }
 const s=site(),state=await s.get('/api/state'),g=state.groups[0];state.base={groups:structuredClone(state.groups)};g.route=undefined;
 g.operationalPlan.hotels[0].hotel='Ana ekran oteli';state.linkReview=true;
 const r=await s.call('/api/state','PUT',state);assert.equal(r.status,422);assert.equal(r.body.linkChanges.length,2);
 s.ok(await s.call('/api/state','PUT',{...state,linkDecision:'update',linkChanges:r.body.linkChanges}));
 assert.equal((await s.get('/api/groups')).groups[0].operationalPlan.flights[0].to,'Ana ekran oteli');
});
test('2 Rehber değişimi: greeter onaylı, contact aynen kalır',async()=>{
 const s=site(),t=await s.get('/api/transfers'),item=t.items.find(x=>x.groupId===1);
 item.contact='Elle karşılayan';s.ok(await s.call('/api/transfers','PUT',{revision:t.revision,items:t.items,reason:'Deneme'}));
 const {res,preview}=await change(s,'group',g=>{g.guides='Yeni rehber';g.guide='Yeni rehber';});
 assert.equal(preview.linkChanges.length,2);assert.ok(preview.linkChanges.every(c=>c.field==='greeter'));
 assert.equal(res.group.operationalPlan.flights[0].greeter,'Yeni rehber');
 const saved=(await s.get('/api/transfers')).items.find(x=>x.id===item.id);assert.equal(saved.contact,'Elle karşılayan');assert.equal(saved.greeter,'Yeni rehber');
});
test('3 Uçuş PAX önceliği, grup toplamı yalnız görünümde',async()=>{
 const s=site(),list=await s.get('/api/groups'),g=list.groups[0],p=structuredClone(g.operationalPlan);p.flights[0].pax=0;p.flights[1].pax=7;
 s.ok(await s.call('/api/groups/1/operations','PUT',{revision:list.revision,plan:p}));
 let t=await s.get('/api/transfers'),a=t.items.find(x=>x.groupId===1&&x.kind==='arrival'),d=t.items.find(x=>x.groupId===1&&x.kind==='departure');
 assert.equal(a.displayPax,g.pax);assert.equal(a.paxSource,'group');assert.equal(a.pax,null);assert.equal(d.displayPax,7);assert.equal(d.paxSource,'flight');
 s.ok(await s.call('/api/transfers','PUT',{revision:t.revision,items:t.items,reason:'Deneme'}));
 assert.equal(s.stored('rota-transfers-v1.json').items.find(x=>x.id===a.id).pax,null);assert.equal((await s.get('/api/groups')).groups[0].operationalPlan.flights[0].pax,0);
 assert.match(read('worker/transfer-ui.js'),/grup toplamı/);
});
test('4 İngilizce çıktı, kullanıcı metni değişmeden, group total',()=>{
 const source=read('worker/groups-operations.js'),fragment=source.slice(source.indexOf('const printType='),source.indexOf('const geMoney='));
 const out={innerHTML:''},plan={hotels:[{hotel:'Türkçe Otel Adı',checkIn:'2027-01-01',checkOut:'2027-01-02'}],flights:[{kind:'Geliş',date:'2027-01-01',flight:'DM1',from:'IST',to:'Türkçe Otel Adı',pax:0},{kind:'İç hat',date:'2027-01-02',flight:'DM2',pax:3}],days:[{type:'Müze',date:'2027-01-01',title:'Özel metin'}],optionalTours:[]};
 runInNewContext(fragment+'\nprintTourProgram()',{
  editing:{name:'TEST',arrival:'2027-01-01',departure:'2027-01-02'},$:id=>id==='groupForm'?{elements:{}}:out,collectOperationalPlan:()=>plan,syncOptionalSections:()=>{},totalOf:()=>20,counts:()=>({}),paxKeys:[],dateText:x=>x||'—',esc:x=>String(x??''),hotelNights:()=>1,window:{print(){}}
 });
 assert.match(out.innerHTML,/Arrival/);assert.match(out.innerHTML,/Domestic/);assert.match(out.innerHTML,/Museum/);assert.match(out.innerHTML,/Hotel check-in/);assert.match(out.innerHTML,/20 \(group total\)/);assert.match(out.innerHTML,/Türkçe Otel Adı|Özel metin/);assert.doesNotMatch(out.innerHTML,/Otel check-in|Geliş ·|İç hat ·/);
 assert.match(read('worker/groups.html'),/id="printProgramDoc" lang="en"/);
});
test('5 Gerekçe işareti ve Türkçe doğrulama',()=>{
 assert.match(read('worker/ui.html'),/transferReasonRequired/);assert.match(read('worker/transfer-ui.js'),/f.reason.required[\s\S]*setCustomValidity/);
 const src=read('worker/unified-client.js'),code=src.slice(src.indexOf('function rotaTurkishValidation'),src.indexOf('rotaTurkishValidation(document)'));
 const listeners={},root={addEventListener:(kind,fn)=>listeners[kind]=fn},input={validity:{valueMissing:true},dataset:{},setCustomValidity(msg){this.message=msg;}};
 runInNewContext(code+'\nrotaTurkishValidation(root)',{root});listeners.invalid({target:input});assert.equal(input.message,'Bu alanı doldurun.');listeners.input({target:input});assert.equal(input.message,'');
});
test('6 Geniş ekran arama alanı en az 300 px',()=>{
 assert.match(read('worker/groups-workspace.css'),/@media\(min-width:1024px\).*gw-search-tools input\{width:340px;min-width:300px/);
 assert.match(read('worker/groups-workspace-list.html'),/Kod, grup, acente veya rehber ara/);
});
test('7 Tarih aralığı dışı satırlar sayılır, elle tarih ve kaynak kararı satırları kaydırmaz',async()=>{
 const src=read('worker/groups-operations.js'),fn=runInNewContext(src.slice(0,src.indexOf('const planFields')>0?src.indexOf('const planFields'):src.indexOf('const planSections')>0?src.indexOf('const planSections'):src.indexOf('\nconst '))+'\nplanDateWarnings');
 const s=site(),list=await s.get('/api/groups'),g=list.groups[0],old=structuredClone(g.operationalPlan);
 const result=s.ok(await s.call('/api/groups/1','PUT',{revision:list.revision,group:{...g,arrival:'2027-11-01',departure:'2027-11-02'}}));
 assert.deepEqual(result.group.operationalPlan,old);assert.equal(fn(result.group).length,2);
 const state=await s.get('/api/state');const raw=state.groups[0];raw.sheetDateReview={name:raw.name,start:'2027-12-01',end:'2027-12-02'};s.put('operations-v1.json',state);
 const revision=(await s.get('/api/groups')).revision,res=s.ok(await s.call('/api/groups/1/review','POST',{kind:'sheetDateReview',revision,decision:'date-changed'}));
 assert.deepEqual(res.group.operationalPlan,old);assert.equal(fn(res.group).length,2);
 const corrected=structuredClone(res.group);corrected.operationalPlan.hotels.forEach(h=>{h.checkIn=corrected.arrival;h.checkOut=corrected.departure;});corrected.operationalPlan.flights.forEach(f=>f.date=corrected.arrival);
 assert.equal(fn(corrected).length,0);
 assert.match(fn({...corrected,operationalPlan:{...corrected.operationalPlan,days:[{date:'2027-01-01',title:'Test'}]}})[0],/Günlük program \(1\)/);
});
test('8 Gerçek modda eksik ortak depo 503, yazma yok ve diğer depolarda örnek yok',async()=>{
 const s=site(true);
 for(const path of ['/api/groups','/api/state','/api/projects','/api/fleet','/api/contracts','/api/monthly-program'])assert.equal((await s.call(path)).status,503,path);
 assert.equal(s.rows.size,0);s.put('operations-v1.json',{groups:[],nextGroupId:1,workItems:[]});
 assert.deepEqual((await s.get('/api/groups')).groups,[]);
 assert.deepEqual((await s.get('/api/projects')).state.projects,[]);
 assert.deepEqual((await s.get('/api/fleet')).vehicles,[]);
 assert.deepEqual((await s.get('/api/contracts')).items,[]);
 assert.deepEqual((await s.get('/api/monthly-program')).groups,[]);
 assert.equal(s.rows.size,1);assert.ok((await site().get('/api/groups')).groups.length>0);
});
test('9 UTF-8 1,5 MB uyarı ve 1,9 MB reddi, ortak ve başka depo eski kayıt korunur',async()=>{
 const s=site(),first=await s.get('/api/state');first.groups[0].notes='Başlangıç';s.ok(await s.call('/api/state','PUT',first));
 const stored=s.stored('operations-v1.json');stored.groups[0].extra='ş'.repeat(760000);s.put('operations-v1.json',stored);
 assert.equal((await s.call('/api/groups')).headers.get('X-Rota-Storage-Warning'),'1');
 stored.groups[0].extra='ş'.repeat(960000);s.put('operations-v1.json',stored);
 const list=await s.get('/api/groups'),old=s.rows.get('operations-v1.json');
 const {extra,...editable}=list.groups[0];const r=await s.call('/api/groups/1','PUT',{revision:list.revision,group:{...editable,notes:'Değişiklik'}});
 assert.equal(r.status,413);assert.match(r.body.error,/1,9 MB/);assert.deepEqual(s.rows.get('operations-v1.json'),old);
 s.put('rota-fleet-v1.json',{vehicles:[],jobs:[],extra:'ş'.repeat(960000)});const fleet=s.rows.get('rota-fleet-v1.json');
 assert.equal((await s.call('/api/fleet','POST',{revision:fleet.etag,action:'vehicle',plate:'34 TEST',driver:'Test',type:'Otobüs',cap:20,status:'Aktif'})).status,413);
 assert.deepEqual(s.rows.get('rota-fleet-v1.json'),fleet);
});
test('10 Çevrimdışı eşleme: kuru çalışma, SQLite, çakışma/eşleşmeyen, gizli rapor',()=>{
 const dir=mkdtempSync(join(tmpdir(),'rota-p6-'));try{
  const input=join(dir,'in.sqlite'),mapping=join(dir,'map.json'),output=join(dir,'out.sqlite');
  const db=new DatabaseSync(input);db.exec('CREATE TABLE rota_objects(k TEXT PRIMARY KEY,value TEXT,etag TEXT)');db.prepare('INSERT INTO rota_objects VALUES(?,?,?)').run('rota-users/old/today-v1.json','Özel içerik','tag');db.close();
  const bytes=readFileSync(input);writeFileSync(mapping,JSON.stringify({old:'Example@demo.invalid'}));
  const cmd=(...args)=>spawnSync(process.execPath,[fileURLToPath(new URL('../scripts/migrate-personal-keys.mjs',import.meta.url)),input,mapping,...args],{encoding:'utf8'});
  let r=cmd();assert.equal(r.status,0,r.stdout);assert.equal(existsSync(output),false);assert.doesNotMatch(r.stdout,/Example|demo.invalid|Özel içerik/);
  r=cmd('--apply',output);assert.equal(r.status,0,r.stdout);const out=new DatabaseSync(output,{readOnly:true}),row=out.prepare('SELECT * FROM rota_objects').get();out.close();
  assert.equal(row.k,'rota-users/u-'+createHash('sha256').update('example@demo.invalid').digest('hex').slice(0,32)+'/today-v1.json');assert.equal(row.value,'Özel içerik');assert.deepEqual(readFileSync(input),bytes);
  writeFileSync(mapping,'{}');r=cmd();assert.equal(r.status,2);assert.match(r.stdout,/unmatchedRows/);
  const d=new DatabaseSync(input);d.prepare('INSERT INTO rota_objects VALUES(?,?,?)').run('rota-users/other/today-v1.json','other','tag2');d.close();
  writeFileSync(mapping,JSON.stringify({old:'same@demo.invalid',other:'same@demo.invalid'}));r=cmd();assert.equal(r.status,2);assert.match(r.stdout,/collisionRows/);assert.doesNotMatch(r.stdout,/same@/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
