// Runs the staging build in the real Workers runtime with a local D1. Nothing is sent to Cloudflare.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('..',import.meta.url)),dir=mkdtempSync(join(tmpdir(),'rota-test-'));
const team='rota-test.cloudflareaccess.com',aud='a'.repeat(64),owner='sahip@demo.invalid.example';
const port=4391,base='http://127.0.0.1:'+port,config=join(root,'tests','.wrangler-test.json');
const env={...process.env,WRANGLER_SEND_METRICS:'false',CI:'1'};
const wrangler=(...args)=>execFileSync('npx',['--yes','wrangler@4.177.0',...args,'--config',config],{cwd:root,env,encoding:'utf8',stdio:['ignore','pipe','pipe']});
const algorithm={name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'};
const good=await crypto.subtle.generateKey(algorithm,true,['sign','verify']),evil=await crypto.subtle.generateKey(algorithm,true,['sign','verify']);
const b64=value=>Buffer.from(value).toString('base64url');
async function token(email,{claims={},key=good,header={}}={}){
  const now=Math.floor(Date.now()/1000);
  const text=b64(JSON.stringify({alg:'RS256',kid:'k1',...header}))+'.'+b64(JSON.stringify({iss:'https://'+team,aud:[aud],email,iat:now,exp:now+600,...claims}));
  return text+'.'+b64(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key.privateKey,new TextEncoder().encode(text))));
}
async function call(who,path,{method='GET',body,headers={},origin=base}={}){
  const jwt=who&&(who.includes('.')&&who.split('.').length===3&&!who.includes('@')?who:await token(who));
  return fetch(base+path,{method,redirect:'manual',headers:{...(jwt?{'Cf-Access-Jwt-Assertion':jwt}:{}),...(method!=='GET'?{Origin:origin,'Content-Type':'application/json'}:{}),...headers},body:body&&JSON.stringify(body)});
}
let server;
async function start(store){
  server=spawn('npx',['--yes','wrangler@4.177.0','dev','--local','--ip','127.0.0.1','--port',String(port),'--persist-to',store,'--config',config],{cwd:root,env,detached:true,stdio:['ignore','pipe','pipe']});
  let log='';server.stdout.on('data',d=>log+=d);server.stderr.on('data',d=>log+=d);
  for(let i=0;i<120;i++){try{await fetch(base+'/');return;}catch{await new Promise(r=>setTimeout(r,500));}}
  throw Error('wrangler dev did not start:\n'+log);
}
async function stop(){if(!server)return;const p=server;server=null;const done=new Promise(r=>p.once('exit',r));process.kill(-p.pid,'SIGTERM');await done;await new Promise(r=>setTimeout(r,500));}

const operator='operasyon@demo.example',guide='rehber@demo.example';
const storeA=join(dir,'a'),storeB=join(dir,'b');
test.before(async()=>{
  const jwk={...(await crypto.subtle.exportKey('jwk',good.publicKey)),kid:'k1'};
  writeFileSync(config,JSON.stringify({name:'rota-test',main:'staging-entry.mjs',compatibility_date:'2026-12-28',vars:{ACCESS_TEAM_DOMAIN:team,ACCESS_AUD:aud,ROTA_TEAM_OWNER_EMAIL:owner,TEST_KEYS:JSON.stringify([jwk])},d1_databases:[{binding:'DB',database_name:'rota-test',database_id:'00000000-0000-0000-0000-000000000001',migrations_dir:'../migrations'}]}));
  wrangler('d1','migrations','apply','DB','--local','--persist-to',storeA);
  await start(storeA);
});
test.after(async()=>{await stop();rmSync(dir,{recursive:true,force:true});rmSync(config,{force:true});});

test('giriş: imzasız, sahte, süresi geçmiş ve başka uygulamaya ait kimlik reddedilir',async()=>{
  assert.equal((await call('','/')).status,403);
  const past=Math.floor(Date.now()/1000)-3600;
  for(const bad of [
    await token(owner,{key:evil}),await token(owner,{claims:{exp:past}}),await token(owner,{claims:{aud:['b'.repeat(64)]}}),
    await token(owner,{claims:{iss:'https://baska.cloudflareaccess.com'}}),await token(owner,{header:{alg:'none'}}),await token(owner,{header:{kid:'k2'}}),
    await token(undefined)
  ])assert.equal((await call(bad,'/api/state')).status,403);
  assert.equal((await call('','/',{headers:{Authorization:'Basic '+btoa('demo:'+'x'.repeat(30))}})).status,403);
  const spoof={'x-rota-internal-user-id':'demo-owner','x-rota-internal-user-email':owner};
  assert.equal((await call('','/api/state',{headers:spoof})).status,403);
  assert.equal((await call('yabanci@demo.example','/api/state',{headers:spoof})).status,403);
});

test('tüm ekranlar sahip hesabıyla açılır',async()=>{
  assert.equal((await (await call(owner,'/api/account')).json()).role,'owner');
  for(const path of ['/','/gruplar','/grup-finans','/kontratlar','/belgeler','/bolge-excel','/grup-excel','/grup-program-excel','/ekip','/islem-gecmisi','/kisisel','/operasyon-asistani','/geri-bildirim','/saha-gelen','/api/monthly-program','/api/transfers','/api/fleet'])
    assert.equal((await call(owner,path)).status,200,path);
});

async function member(action){
  const {revision}=await (await call(owner,'/api/team')).json();
  return call(owner,'/api/team',{method:'PUT',body:{revision,...action}});
}
test('roller: rehber yalnız kendi grubunu görür, operasyon ekip yönetemez, silinen erişim kapanır',async()=>{
  assert.equal((await member({action:'member',email:guide,role:'guide',groups:[1]})).status,200);
  assert.equal((await member({action:'member',email:operator,role:'operator',groups:[]})).status,200);
  const pocket=await (await call(guide,'/api/guide')).json();
  assert.deepEqual(pocket.groups.map(g=>g.id),[1]);
  for(const path of ['/api/state','/api/groups','/api/group-finance?group=1','/api/team','/api/contracts','/','/gruplar'])
    assert.notEqual((await call(guide,path)).status,200,path);
  assert.equal((await call(guide,'/api/guide',{method:'POST',body:{groupId:2,kind:'delay',message:'deneme'}})).status,404);
  assert.equal((await call(operator,'/api/state')).status,200);
  assert.equal((await call(operator,'/api/team')).status,403);
  const kept=await token(guide);
  assert.equal((await member({action:'remove',email:guide})).status,200);
  assert.equal((await call(kept,'/api/guide')).status,403);
});

const read=async()=>(await call(owner,'/api/state')).json();
test('elle değişiklik kaydolur; eski sekme ve yabancı kaynak üzerine yazamaz',async()=>{
  const state=await read(),stale=structuredClone(state);
  Object.assign(state.groups[0],{guide:'Elle Rehber',vehicle:'34 DEMO 01',notes:'Elle not'});
  assert.equal((await call(operator,'/api/state',{method:'PUT',body:state,origin:'https://kotu.example'})).status,403);
  assert.equal((await call(operator,'/api/state',{method:'PUT',body:state})).status,200);
  stale.groups[0].guide='Eski sekme';
  assert.equal((await call(owner,'/api/state',{method:'PUT',body:stale})).status,409);
  assert.equal((await read()).groups[0].guide,'Elle Rehber');
});

test('aynı tutar dosyasını yeniden almak kayıt çoğaltmaz',async()=>{
  const path='/api/group-import?group=2',row={sourceGroup:'DEMO-102',value:{item:'Örnek müze',ref:'R1',date:'',currency:'EUR',minor:12500}};
  const send=async()=>{const {revision,routeTag}=await (await call(owner,path)).json();return call(owner,path,{method:'POST',body:{revision,routeTag,type:'amounts',rows:[row]}});};
  assert.equal((await send()).status,200);assert.equal((await send()).status,422);
  assert.equal((await (await call(owner,path)).json()).records.amounts.length,1);
});

const check=async()=>{
  const group=(await read()).groups[0];
  assert.deepEqual([group.guide,group.vehicle,group.notes],['Elle Rehber','34 DEMO 01','Elle not']);
  assert.equal((await (await call(owner,'/api/group-import?group=2')).json()).records.amounts.length,1);
  assert.equal((await call(guide,'/api/guide')).status,403);
  assert.equal((await call(operator,'/api/state')).status,200);
};
test('kayıtlar yeniden başlatmada kalır',async()=>{await stop();await start(storeA);await check();});
test('yedek ayrı ve boş veritabanına geri yüklenir',async()=>{
  await stop();
  const file=join(dir,'yedek.sql');
  const source=wrangler('d1','execute','DB','--local','--persist-to',storeA,'--json','--command','SELECT k,value,etag FROM rota_objects ORDER BY k');
  const rows=JSON.parse(source)[0].results,q=v=>"'"+v.replaceAll("'","''")+"'";
  assert.ok(rows.length>=3);
  // D1 refuses a statement over 100 KB, so a long record is restored in pieces.
  const pieces=v=>v.match(/[\s\S]{1,20000}/gu);
  writeFileSync(file,rows.map(r=>{const [first,...rest]=pieces(r.value);return [`INSERT INTO rota_objects(k,value,etag) VALUES(${q(r.k)},${q(first)},${q(r.etag)});`,...rest.map(p=>`UPDATE rota_objects SET value=value||${q(p)} WHERE k=${q(r.k)};`)].join('\n');}).join('\n'));
  wrangler('d1','migrations','apply','DB','--local','--persist-to',storeB);
  wrangler('d1','execute','DB','--local','--persist-to',storeB,'--yes','--file',file);
  await start(storeB);await check();
});
