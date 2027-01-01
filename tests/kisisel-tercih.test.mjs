import assert from 'node:assert/strict';
import test from 'node:test';
import {bucket,queries} from '../standalone/storage.mjs';
import {run} from '../standalone/runtime.mjs';
import {readFileSync} from 'node:fs';
test('kişisel gün/tercih birleştirme, çakışmada ortak kayıt yok, eksik base ve CAS yarışı',async()=>{
 const rows=new Map(),origin='http://127.0.0.1';let inject=false,raceKey='',casMisses=0;
 const store=bucket(async(query,args)=>{
  if(query===queries.get)return rows.get(args[0])??null;
  if(query===queries.update){const [value,etag,k,old]=args;
   if(inject&&k.includes('/today-v1.json')){inject=false;const previous=JSON.parse(rows.get(k).value);previous.days['2027-01-09']={note:'Yarışta gelen gün'};rows.set(k,{value:JSON.stringify(previous),etag:'race-2'});raceKey=k;casMisses++;return null;}
   if(rows.get(k)?.etag!==old)return null;rows.set(k,{value,etag});return {etag};
  }
  const [k,value,etag]=args;if(query===queries.insert&&rows.has(k))return null;
  if(k.includes('/today-v1.json'))assert.equal(query,queries.insert,'Kişisel yazma koşullu olmalı');
  rows.set(k,{value,etag});return {etag};
 });
 async function call(body){const r=await run(new Request(origin+'/api/state',{method:body?'PUT':'GET',headers:body?{Origin:origin,'Content-Type':'application/json'}:{},body:body&&JSON.stringify(body)}),store);return {status:r.status,body:await r.json()};}
 const read=async()=>(await call()).body;
 const draft=x=>({...structuredClone(x),base:structuredClone({groups:x.groups,workItems:x.workItems,days:x.days,preferences:x.preferences})});
 const first=await read(),a=draft(first),b=draft(first);
 a.days['2027-01-01']={note:'A'};a.preferences.sections.summary=false;
 b.days['2027-01-02']={note:'B'};b.preferences.sections.tasks=false;
 a.groups[0].notes='A notu';b.groups[1].notes='B notu';
 assert.equal((await call(a)).status,200);assert.equal((await call(b)).status,200);
 let now=await read();assert.deepEqual(Object.keys(now.days).sort(),['2027-01-01','2027-01-02']);assert.equal(now.preferences.sections.summary,false);assert.equal(now.preferences.sections.tasks,false);
 const c=draft(now),d=draft(now);
 c.days['2027-01-01']={note:'C'};d.days['2027-01-01']={note:'D'};d.groups[2].notes='Kaydedilmemeli';
 assert.equal((await call(c)).status,200);
 const sharedBefore=rows.get('operations-v1.json').etag;
 assert.equal((await call(d)).status,409);assert.equal(rows.get('operations-v1.json').etag,sharedBefore);
 const legacy=draft(now);delete legacy.base.days;delete legacy.base.preferences;legacy.days={};legacy.preferences={sections:{summary:true,tasks:true}};
 assert.equal((await call(legacy)).status,200);now=await read();assert.equal(now.days['2027-01-01'].note,'C');assert.equal(now.preferences.sections.summary,false);
 const race=draft(now);race.days['2027-01-08']={note:'Bizim gün'};inject=true;
 assert.equal((await call(race)).status,200);assert.equal(casMisses,1);assert.ok(raceKey);
 now=await read();assert.equal(now.days['2027-01-08'].note,'Bizim gün');assert.equal(now.days['2027-01-09'].note,'Yarışta gelen gün');
 // Different values of the same existing day conflict; identical values are idempotent.
 const e=draft(now),f=draft(now);delete e.days['2027-01-02'];f.days['2027-01-02']={note:'Gün güncellendi'};
 assert.equal((await call(e)).status,200);assert.equal((await call(f)).status,409);
});
test('ortak token dosyası ve 22 yerel görünümün kaynak bağlantısı',async()=>{
  const store=bucket(async()=>null),origin='http://127.0.0.1';
  const get=path=>run(new Request(origin+path),store);
  const response=await get('/assets/tokens.css');
  assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/text\/css/);
  const css=await response.text();assert.match(css,/--fs-xs: 12px/);assert.match(css,/\[data-theme="?dark"?\]/);
  const paths=['/','/gruplar','/gruplar/1','/bolge-girisi','/transferler','/arac','/ayarlar','/is-takibi','/kontratlar','/belgeler','/grup-finans','/grup-excel','/grup-program-excel','/bolge-excel','/ekip','/saha-gelen','/islem-gecmisi','/kisisel','/operasyon-asistani','/geri-bildirim','/operasyon','/gruplar/yeni'];
  for(const path of paths){const r=await get(path);assert.equal(r.status,200,path);assert.match(await r.text(),/href="\/assets\/tokens\.css\?v=[0-9a-f]{12}"/,path);}
  const html=readFileSync(new URL('../worker/groups.html',import.meta.url),'utf8');
  assert.match(html,/ge-review-choice/);assert.match(html,/btn primary/);assert.match(html,/Önceki işlem/);assert.doesNotMatch(html,/JSON\.stringify\(entry,null,2\)/);
  const work=readFileSync(new URL('../worker/work.html',import.meta.url),'utf8');assert.match(work,/:host\{display:block;color-scheme:inherit/);assert.doesNotMatch(work,/:host\{[^}]*--bg:/);
});
