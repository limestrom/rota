import app from '../dist/server/index.js';
const prefixes=['x-rota-internal-user-id','x-rota-internal-user-email','x-rota-internal-user-full-name','x-rota-internal-user-full-name-encoding'];
export const demoOwner='owner@demo.invalid';
// Inline scripts and handlers are part of the current UI, so script-src needs 'unsafe-inline'.
const securityHeaders={
  'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
  // The settings screen opens its own tools in a same-origin frame, so this is SAMEORIGIN, not DENY.
  'X-Frame-Options':'SAMEORIGIN',
  'X-Content-Type-Options':'nosniff',
  'Strict-Transport-Security':'max-age=31536000'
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
export const run=async(request,store,person=null,owner=demoOwner,requireData=typeof process!=='undefined'?process.env?.ROTA_REQUIRE_DATA:undefined,extra={})=>secure(Number(request.headers.get('Content-Length'))>7000000?tooLarge():await app.fetch(own(request,person),{BUCKET:store,ROTA_TEAM_OWNER_EMAIL:owner,ROTA_REQUIRE_DATA:requireData,...extra}));
