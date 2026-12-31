// Private staging entry: per-person Cloudflare Access sign-in, D1 storage, fictional data only.
import {bucket} from './storage.mjs';
import {run,secure} from './runtime.mjs';
import {mailer} from './eposta.mjs';
import {site} from './site.mjs';
import {accessSettings,accessVerifier} from './access.mjs';
const plain=(text,status)=>secure(new Response(text,{status,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}}));
export function staging(verify=accessVerifier()){
  return {async fetch(request,env){
    const settings=accessSettings(env);
    if(!env.DB||!settings)return plain('Rota hazırlık ortamının kurulumu tamamlanmadı.',503);
    let person;
    try{person=await verify(request.headers.get('Cf-Access-Jwt-Assertion'),settings);}
    catch{return plain('Giriş şu anda doğrulanamıyor.',503);}
    if(!person)return plain('Bu adres yalnızca yetkili kişilere açık.',403);
    // Rota's own sign-in runs behind the Access check when it is switched on.
    if(env.ROTA_ACCOUNTS==='1')return site(request,env.DB,{address:request.headers.get('CF-Connecting-IP')||'bilinmiyor',mail:mailer(env)});
    return run(request,bucket((query,args)=>env.DB.prepare(query).bind(...args).first()),person,settings.owner);
  }};
}
export default staging();
