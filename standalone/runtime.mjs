import app,{rotaAsset} from '../dist/server/index.js';
const prefixes=['x-rota-internal-user-id','x-rota-internal-user-email','x-rota-internal-user-full-name','x-rota-internal-user-full-name-encoding'];
export const demoOwner='owner@demo.invalid';
// Inline scripts and handlers are part of the current UI, so script-src needs 'unsafe-inline'.
const securityHeaders={
  'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
  // The settings screen opens its own tools in a same-origin frame, so this is SAMEORIGIN, not DENY.
  'X-Frame-Options':'SAMEORIGIN',
  'X-Content-Type-Options':'nosniff',
  'Strict-Transport-Security':'max-age=31536000',
  // No other site may keep a handle on Rota's window or load its files, and the program uses no device sensor or payment feature.
  'Cross-Origin-Opener-Policy':'same-origin',
  'Cross-Origin-Resource-Policy':'same-origin',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()'
};
export function secure(response){
  const next=new Response(response.body,response);
  for(const [key,value] of Object.entries(securityHeaders))next.headers.set(key,value);
  if(!next.headers.has('Referrer-Policy'))next.headers.set('Referrer-Policy','same-origin');
  return next;
}
// person=null is the owner (local use, or the shared demo password).
export function own(request,person=null){
  const headers=new Headers(request.headers);
  for(const key of prefixes)headers.delete(key);
  headers.delete('authorization');
  headers.delete('cf-access-jwt-assertion');
  headers.delete('cookie');
  headers.set(prefixes[0],person?.id||'demo-owner');
  headers.set(prefixes[1],person?.email||demoOwner);
  headers.set(prefixes[2],encodeURIComponent(person?.name||'Demo Operations'));
  headers.set(prefixes[3],'percent-encoded-utf-8');
  return new Request(request,{headers});
}
const tooLarge=()=>Response.json({error:'Gönderilen kayıt çok büyük.'},{status:413,headers:{'Cache-Control':'no-store'}});
const MAX_BODY=7000000;
// Counts the bytes that really arrive: a request sent in parts carries no Content-Length. Returns null above the limit.
async function wholeBody(request,limit=MAX_BODY){
  const reader=request.body.getReader(),parts=[];let size=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>limit){await reader.cancel().catch(()=>{});return null;}
    parts.push(value);
  }
  const body=new Uint8Array(size);let at=0;
  for(const part of parts){body.set(part,at);at+=part.byteLength;}
  return body;
}
// The program's own files, answered before any sign-in or database work. Null for every other address.
export const asset=request=>{const file=rotaAsset(request);return file&&secure(file);};
export async function run(request,store,person=null,owner=demoOwner,requireData=typeof process!=='undefined'?process.env?.ROTA_REQUIRE_DATA:undefined,extra={}){
  // Every address also checks this itself; here it covers one that forgets to.
  if(!['GET','HEAD','OPTIONS'].includes(request.method)&&request.headers.get('Origin')!==new URL(request.url).origin)
    return secure(Response.json({error:'İstek doğrulanamadı.'},{status:403,headers:{'Cache-Control':'no-store'}}));
  if(Number(request.headers.get('Content-Length'))>MAX_BODY)return secure(tooLarge());
  if(request.body&&!request.headers.has('Content-Length')){
    const body=await wholeBody(request);
    if(!body)return secure(tooLarge());
    request=new Request(request.url,{method:request.method,headers:request.headers,body});
  }
  return secure(await app.fetch(own(request,person),{BUCKET:store,ROTA_TEAM_OWNER_EMAIL:owner,ROTA_REQUIRE_DATA:requireData,...extra}));
}
