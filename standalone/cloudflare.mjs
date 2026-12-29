import {bucket} from './storage.mjs';
import {run,secure,demoOwner} from './runtime.mjs';
import {personalAccounts,signIn,limiter} from './auth.mjs';
const plain=(text,status,headers={})=>secure(new Response(text,{status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store',...headers}}));
const challenge=()=>plain('Rota demo · erişim gerekiyor.',401,{'WWW-Authenticate':'Basic realm="Rota Demo", charset="UTF-8"'});
export default {async fetch(request,env){
  if(!env.DB||typeof env.ROTA_DEMO_PASSWORD!=='string'||env.ROTA_DEMO_PASSWORD.length<24)
    return plain('Rota demo kurulumu henüz tamamlanmadı.',503);
  const header=request.headers.get('Authorization');
  if(!header)return challenge();
  let person;
  try{
    const limit=await limiter(env.DB,request.headers.get('CF-Connecting-IP')||'unknown');
    const tooMany=()=>plain('Çok fazla hatalı giriş denemesi. Birkaç dakika sonra tekrar dene.',429,{'Retry-After':String(limit.retryAfter)});
    if(limit.blocked)return tooMany();
    person=await signIn(header,env.ROTA_DEMO_PASSWORD,personalAccounts(env.ROTA_DEMO_USERS,demoOwner));
    if(!person){await limit.fail();return challenge();}
  }catch{return plain('Giriş şu anda doğrulanamıyor.',503);}
  return run(request,bucket((query,args)=>env.DB.prepare(query).bind(...args).first()),person.owner?null:person,demoOwner,env.ROTA_REQUIRE_DATA);
}};
