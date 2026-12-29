// Runs personal accounts behind the Access check in the real Workers runtime with a local D1. Nothing is sent to Cloudflare.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('..',import.meta.url)),dir=mkdtempSync(join(tmpdir(),'rota-hesap-'));
const team='rota-test.cloudflareaccess.com',aud='a'.repeat(64),owner='sahip@demo.invalid.example';
const port=4392,base='http://127.0.0.1:'+port,config=join(root,'tests','.wrangler-hesap.json');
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

const store=join(dir,'a'),proof=n=>String(n).repeat(64);
let token0;
test.before(async()=>{
  const jwk={...(await crypto.subtle.exportKey('jwk',good.publicKey)),kid:'k1'};
  writeFileSync(config,JSON.stringify({name:'rota-hesap',main:'staging-entry.mjs',compatibility_date:'2026-12-28',vars:{ACCESS_TEAM_DOMAIN:team,ACCESS_AUD:aud,ROTA_TEAM_OWNER_EMAIL:owner,ROTA_ACCOUNTS:'1',TEST_KEYS:JSON.stringify([jwk])},d1_databases:[{binding:'DB',database_name:'rota-hesap',database_id:'00000000-0000-0000-0000-000000000002',migrations_dir:'../migrations'}]}));
  wrangler('d1','migrations','apply','DB','--local','--persist-to',store);
  execFileSync(process.execPath,['scripts/acente-ac.mjs','ana','Örnek Turizm',owner,base,dir,'--demo'],{cwd:root});
  wrangler('d1','execute','DB','--local','--persist-to',store,'--file',join(dir,'ana.sql'),'--yes');
  token0=readFileSync(join(dir,'ana-baglanti.txt'),'utf8').trim().split('#')[1];
  await start(store);
});
test.after(async()=>{await stop();rmSync(dir,{recursive:true,force:true});rmSync(config,{force:true});});
let cookie='';
const go=async(path,options={})=>{const r=await call(owner,path,{...options,headers:cookie?{Cookie:cookie}:{}});const set=r.headers.get('set-cookie');if(set)cookie=set.split(';')[0];return r;};
test('hesap: dış kapı yerinde kalır, Rota ayrıca kendi girişini ister',async()=>{
  assert.equal((await call('','/giris')).status,403);
  assert.equal((await go('/api/groups')).status,401);
  assert.equal((await go('/giris')).status,200);
  assert.equal((await go('/hesap/davet-kabul',{method:'POST',body:{token:token0,name:'Sahip Örnek',proof:proof(1)}})).status,200);
  assert.equal((await (await go('/api/account')).json()).displayName,'Sahip Örnek');
});
test('hesap: düzenleme, liste ve kayıt gerçek D1 ile çalışır',async()=>{
  const list=await (await go('/api/groups')).json(),g=list.groups[0];
  assert.equal((await go('/api/groups/'+g.id+'/preparation',{method:'PUT',body:{revision:list.revision,vehicle:'34 TEST 1',checks:[true,true,true,true]}})).status,200);
  const cat=await (await go('/api/catalog')).json();cat.catalog.tours.push({id:'ada-turu',name:'Ada Turu',region:''});
  assert.equal((await go('/api/catalog',{method:'PUT',body:{revision:cat.revision,catalog:cat.catalog}})).status,200);
  const log=await (await go('/api/edit-history')).json();
  assert.ok(log.rows.some(r=>r.name==='Sahip Örnek'&&r.changes.some(c=>c.to==='34 TEST 1')));
  assert.ok(log.rows.some(r=>r.target==='Opsiyonel turlar · Ada Turu'&&r.action==='Eklendi'));
  assert.equal((await go('/hesap/giris',{method:'POST',body:{email:owner,proof:proof(5)}})).status,401);
  assert.equal((await go('/hesap/giris',{method:'POST',body:{email:owner,proof:proof(1)}})).status,200);
});
