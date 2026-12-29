import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import {bucket,queries} from '../standalone/storage.mjs';
import {run} from '../standalone/runtime.mjs';
import postcss from 'postcss';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const code=read('dist/server/index.js');
const tokens=postcss.parse(read('worker/tokens.css'));
const themes=[':root','[data-theme="dark"]'].map(selector=>{
 const map={};tokens.walkRules(selector,r=>{if(r.parent.type==='root')r.walkDecls(d=>map[d.prop]=d.value);});return map;
});
const rgb=s=>s.startsWith('#')?s.slice(1).match(/../g).map(x=>parseInt(x,16)):s.match(/[\d.]+/g).map(Number);
const lum=xs=>xs.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);
const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const composite=(a,b)=>a.length===4?a.slice(0,3).map((x,i)=>x*a[3]+b[i]*(1-a[3])):a;
const ruleProps=(css,selector)=>{const props={};css.walkRules(r=>{if(r.selectors.includes(selector))r.walkDecls(d=>props[d.prop]=d.value);});return props;};
const contrast=(p,fg,bg,base='--bg-card')=>{const b=composite(rgb(p[bg]),rgb(p[base]));assert.ok(ratio(rgb(p[fg]),b)>=4.5,fg+' / '+bg+' '+ratio(rgb(p[fg]),b));};
test('1 + Yeni iş düğmesi normal ve hover iki temada okunur',()=>{
 const root=postcss.parse(read('worker/fleet-design.css'));
 for(const sel of ['#fleet.fleet-live .btn-mini.primary','#fleet.fleet-live .btn-mini.primary:hover']){
  const p=ruleProps(root,sel);assert.equal(p.color,'var(--pill-active-text)');assert.equal(p.background,'var(--pill-active-bg)');
  for(const theme of themes)contrast(theme,'--pill-active-text','--pill-active-bg');
 }
});
test('2 Grup durum noktası için daha belirgin kural, important yok',()=>{
 const html=read('worker/groups.html');
 assert.match(html,/#formPage \.group-editor \.field \.status-control select\{padding-left:31px\}/);
 assert.match(html,/<label class="field status-field[^"]*">[^<]+<div class="status-control">/);
 assert.doesNotMatch(html,/\.status-control select\{[^}]*!important/);
});
test('3 Ortak palet, işletme tonları ve raporlanan kontrastlar',()=>{
 const entries=[
 ['region-design.css','#rgView',['.page-meta','.entry-sub'],['.r-pill.active','.tour-badge','.mobile-cal-trigger']],
 ['transfer-design.css','#operationsDesk.td-live',['.page-meta','.empty-row'],['.btn-mini.accent','.r-pill.active','.tour-badge']],
 ['fleet-design.css','#fleet.fleet-live',['.subtle'],['.btn-mini.accent','.r-pill.active','.chip.copper']]
 ];
 for(const [file,prefix,muted,accent] of entries){
  const root=postcss.parse(read('worker/'+file));
  root.walkDecls(/^--(?:bg-|text-|border|copper|ok-|warn-|err-|blue-|svc-|miss-|missing-)/,d=>assert.fail(file+' local '+d.prop));
  for(const s of muted)assert.equal(ruleProps(root,prefix+' '+s).color,'var(--text-3)',s);
  for(const s of accent){const p=ruleProps(root,prefix+' '+s);assert.equal(p.color,'var(--accent)',s);assert.equal(p.background,'var(--accent-soft)',s);}
 }
 for(const theme of themes){
  for(const bg of ['--bg-page','--bg-card','--bg-card-soft','--bg-hover']){
   contrast(theme,'--text-3',bg);contrast(theme,'--accent','--accent-soft',bg);
  }
  for(const name of ['forest','rose','ocean','amber','violet','teal','clay','olive','plum','slate']){
   contrast(theme,'--biz-'+name+'-fg','--biz-'+name+'-bg');
  }
 }
});
const origin='http://127.0.0.1';
// A record written by an earlier version, waiting for a decision about its dates.
const waiting={"groups":[{"id":1,"hotelImportsMigrated":true,"sheetCancelled":false,"owner":"","programBundle":"","sheetNotes":"","name":"KOD1","agency":"Örnek","arrival":"2027-01-05","departure":"2027-01-09","sourceN":"3","pax":28,"guides":"Elle Rehber","guide":"Elle Rehber","vehicle":"","checks":[false,false,false,false],"route":[],"itinerary":"","notes":"Elle girildi","regionInfo":null,"operationalPlan":{"hotels":[{"hotel":"El oteli","city":"Bursa","checkIn":"2027-01-05","checkOut":"2027-01-09","nights":4}],"flights":[],"days":[],"optionalTours":[]},"sheetBase":{"guide":"Kaynak rehber","notes":""},"sheetOverrides":{"guide":{"basis":"Kaynak rehber"},"notes":{"basis":""}},"sheetDateReview":{"name":"KOD1","start":"2027-04-10","end":"2027-04-14","source":{"name":"KOD1","start":"2027-04-10","end":"2027-04-14","agency":"Örnek","pax":20,"guide":"Kaynak rehber","vehicle":"","notes":"","owner":"","bundle":"","sourceN":"3"}}}],"workItems":[],"nextGroupId":2};
function site(){
 const rows=new Map();
 const store=bucket(async(q,args)=>{
  if(q===queries.get)return rows.get(args[0])??null;
  if(q===queries.update){const [value,etag,key,old]=args;if(rows.get(key)?.etag!==old)return null;rows.set(key,{value,etag});return {etag};}
  const [key,value,etag]=args;if(q===queries.insert&&rows.has(key))return null;rows.set(key,{value,etag});return {etag};
 });
 const put=(key,val)=>rows.set(key,{value:JSON.stringify(val),etag:crypto.randomUUID()});
 const getStored=()=>JSON.parse(rows.get('operations-v1.json').value);
 const call=async(path,method='GET',body,person,requestOrigin=origin)=>{
  const r=await run(new Request(origin+path,{method,headers:method==='GET'?{}:{Origin:requestOrigin,'Content-Type':'application/json'},body:body&&JSON.stringify(body)}),store,person);
  return {status:r.status,body:await r.json()};
 };
 const ok=r=>{assert.equal(r.status,200,JSON.stringify(r.body).slice(0,500));return r.body;};
 return {call,put,getStored,ok};
}
for(const decision of ['date-changed','separate-group'])test('4 Kaynak tarihi '+decision+' - rol, Origin, revizyon, geçmiş ve tekrar okuma',async()=>{
 const s=site(),state=structuredClone(waiting),old={...state.groups[0]},future={start:'2027-04-10',end:'2027-04-14'};
 assert.ok(state.groups[0].sheetDateReview);s.put('operations-v1.json',state);
 const list=s.ok(await s.call('/api/groups')),id=old.id,path='/api/groups/'+id+'/review',body={kind:'sheetDateReview',revision:list.revision,decision};
 const guide={id:'g-1',email:'guide@example.invalid',name:'Örnek rehber'},operator={id:'o-1',email:'op@example.invalid',name:'Örnek operatör'};
 let team=s.ok(await s.call('/api/team'));s.ok(await s.call('/api/team','PUT',{revision:team.revision,action:'member',email:guide.email,role:'guide',groups:[id]}));
 team=s.ok(await s.call('/api/team'));s.ok(await s.call('/api/team','PUT',{revision:team.revision,action:'member',email:operator.email,role:'operator',groups:[]}));
 assert.equal((await s.call(path,'POST',body,guide)).status,403);
 assert.equal((await s.call(path,'POST',body,operator,'https://example.invalid')).status,403);
 assert.equal((await s.call(path,'POST',{...body,revision:'old'},operator)).status,409);
 assert.equal((await s.call(path,'POST',{...body,decision:'guess'},operator)).status,422);
 const result=s.ok(await s.call(path,'POST',body,operator));
 assert.equal(result.group.id,id);assert.equal(result.group.notes,'Elle girildi');assert.equal(result.group.guides,'Elle Rehber');assert.equal(result.group.pax,28);assert.ok(result.group.operationalPlan.hotels.some(h=>h.hotel==='El oteli'));
 assert.ok(!result.group.sheetDateReview);const h=result.group.reviewHistory.at(-1);assert.equal(h.decision,decision);assert.equal(h.actorId,operator.id);assert.ok(h.at);assert.equal(h.previous.start,future.start);
 assert.equal(result.group.arrival,decision==='date-changed'?future.start:old.arrival);
 if(decision==='separate-group'){assert.notEqual(result.newGroup.id,id);assert.equal(result.newGroup.arrival,future.start);assert.equal(result.newGroup.notes,'');}
 assert.match(read('worker/groups.html'),/Bu grubun tarihi değişti/);assert.match(read('worker/groups.html'),/Bu ayrı bir grup/);
 assert.match(read('worker/groups-workspace.js'),/reviewGroups/);
});
test('5 Bütün CSS ve HTML kaynaklarında var() sözdizimi ve tanım denetimi',()=>{
 const walk=dir=>readdirSync(new URL('../'+dir+'/',import.meta.url),{withFileTypes:true}).flatMap(e=>e.isDirectory()&&!['node_modules','dist','.git'].includes(e.name)?walk(dir+'/'+e.name):e.isFile()?[dir+'/'+e.name]:[]);
 const paths=[...walk('worker'),...walk('standalone'),...walk('scripts')].filter(p=>/\.(css|html|js|mjs|ts|tsx)$/.test(p));
 const defs=new Set(paths.flatMap(p=>[...read(p).matchAll(/(--[\w-]+)\s*:|setProperty\(['"](--[\w-]+)['"]/g)].map(m=>m[1]||m[2])));
 const issues=[];
 for(const p of paths.filter(p=>/\.(css|html)$/.test(p))){
  const s=read(p);
  for(const m of s.matchAll(/\bvar\(\s*/g)){
   const next=s.slice(m.index+m[0].length),name=next.match(/^(--[\w-]+)\s*(?=[,)])/);
   if(!name||!defs.has(name[1]))issues.push(p+': '+next.slice(0,60));
  }
 }
 assert.deepEqual(issues,[]);
});
test('Ortak parçalar, 12px altı dinamik yazılar ve derlenmiş istemci sözdizimi',async()=>{
 const {Script}=await import('node:vm');
 const store=bucket(async()=>null);
 const css=read('worker/components.css');
 assert.match(css,/min-height:40px/);assert.match(css,/:focus-visible/);assert.match(css,/\.rota-demo-badge\{display:block/);
 assert.doesNotMatch(read('worker/fleet-views.js'),/font-size:\s*(?:[0-9]|1[01])(?:\.\d+)?px/);
 assert.match(read('worker/work.html'),/small\{font-size:var\(--fs-xs\)\}/);
 for(const svg of read('worker/preferences-settings.js').matchAll(/<svg\b[^>]*>[\s\S]*?<\/svg>/g))if(/<text\b/.test(svg[0]))assert.match(svg[0],/<svg\b[^>]*aria-hidden="true"/);
 for(const path of ['/','/gruplar','/gruplar/1','/gruplar/yeni','/bolge-girisi','/transferler','/arac','/ayarlar','/is-takibi','/kontratlar','/belgeler','/grup-finans','/grup-excel','/grup-program-excel','/bolge-excel','/ekip','/saha-gelen','/islem-gecmisi','/kisisel','/operasyon-asistani','/geri-bildirim','/operasyon']){
  const response=await run(new Request(origin+path),store);assert.equal(response.status,200,path);
  const html=await response.text();assert.match(html,/rota-demo-badge/,path);
  for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)){
   if(/\bsrc=|type="module"|type="application\/json"/.test(m[1]))continue;
   assert.doesNotThrow(()=>new Script(m[2],{filename:path}),path);
  }
 }
});
