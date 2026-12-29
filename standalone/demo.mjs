// Public try-out entry. No sign-up: every visitor gets a separate copy with invented records, removed after a day.
import {secure} from './runtime.mjs';
import {limiter} from './auth.mjs';
import {agencyPrefix,openSession,closeSession,readSession,secret} from './accounts.mjs';
import {site,html,problem,go,cookie,readCookie,shortBody} from './site.mjs';
import {demoPage} from './giris.mjs';
export const COPY_HOURS=24,MAX_COPIES=250,MAX_BODY=300000,MAX_COPY_SIZE=1200000,STARTS=10;
export const roles={yonetici:'Trial Manager',operasyon:'Trial Operations',rehber:'Trial Guide'};
const address=(id,role)=>role+'@'+id+'.invalid';
// Fixed length, so a copy's records can be found from the start of their key.
const newId=()=>'demo-'+secret().slice(0,8);

// Statements that remove copies older than a day, and the oldest ones when more than `keep` are open.
export function cleaning(db,keep=MAX_COPIES,now=Date.now()){
  const old="(SELECT id FROM rota_agencies WHERE demo=1 AND id LIKE 'demo-________' AND (created_at<? OR id NOT IN (SELECT id FROM rota_agencies WHERE demo=1 AND id LIKE 'demo-________' ORDER BY created_at DESC LIMIT ?)))";
  const args=[new Date(now-COPY_HOURS*3600000).toISOString(),keep];
  return [
    'DELETE FROM rota_sessions WHERE email IN (SELECT email FROM rota_users WHERE agency_id IN '+old+')',
    'DELETE FROM rota_invites WHERE agency_id IN '+old,
    'DELETE FROM rota_users WHERE agency_id IN '+old,
    'DELETE FROM rota_audit WHERE agency_id IN '+old,
    "DELETE FROM rota_objects WHERE k>='acente/demo-' AND k<'acente/demo.' AND substr(k,8,13) IN "+old,
    'DELETE FROM rota_agencies WHERE id IN '+old
  ].map(query=>db.prepare(query).bind(...args));
}
async function newCopy(db,now=Date.now()){
  const id=newId(),at=new Date(now).toISOString(),guide=address(id,'rehber');
  const team={
    members:[{email:address(id,'operasyon'),role:'operator',groups:[]},{email:guide,role:'guide',groups:[1,7,9]}],
    papers:[1,7,9].map(groupId=>({groupId,email:guide,text:groupId===7?'Sample note: remind the group of the meeting time one day before.':'',released:true,program:true,updatedAt:at})),
    reports:[]
  };
  await db.batch([
    ...cleaning(db,MAX_COPIES-1,now),
    db.prepare('INSERT INTO rota_agencies(id,name,owner_email,demo,created_at) VALUES(?,?,?,1,?)').bind(id,'Sample Travel',address(id,'yonetici'),at),
    // Random values in place of a password: these accounts open only from the demo screen.
    ...Object.entries(roles).map(([role,name])=>db.prepare('INSERT INTO rota_users(email,agency_id,name,salt,key_hash,created_at) VALUES(?,?,?,?,?,?)').bind(address(id,role),id,name,secret(),secret(),at)),
    db.prepare('INSERT INTO rota_objects(k,value,etag) VALUES(?,?,?)').bind(agencyPrefix(id)+'rota-team-v1.json',JSON.stringify(team),crypto.randomUUID())
  ]);
  return id;
}
async function enter(request,db,url,user,network){
  if(request.headers.get('Origin')!==url.origin)return problem('İstek doğrulanamadı.',403);
  const role=new URLSearchParams(await shortBody(request,200)||'').get('rol');
  if(!Object.hasOwn(roles,role))return problem('Geçersiz istek.');
  let id=user?.agency.id;
  if(!id){
    const limit=await limiter(db,'demo:'+network,Date.now(),STARTS);
    if(limit.blocked||!await limit.take())return html(demoPage('Kısa sürede çok fazla deneme açıldı. Birkaç dakika sonra tekrar dene.'),429,{'Retry-After':String(limit.retryAfter)});
    id=await newCopy(db);
  }
  await closeSession(db,readCookie(request,url));
  return go(role==='rehber'?'/rehber':'/',cookie(url,await openSession(db,address(id,role)),COPY_HOURS*3600));
}
async function copySize(db,id){
  const prefix=agencyPrefix(id);
  const row=await db.prepare('SELECT (SELECT COALESCE(SUM(LENGTH(value)),0) FROM rota_objects WHERE k>=? AND k<?)+(SELECT COALESCE(SUM(LENGTH(changes)+200),0) FROM rota_audit WHERE agency_id=?) AS size').bind(prefix,prefix.slice(0,-1)+'0',id).first();
  return Number(row.size);
}
export async function demo(request,db,{address:network='yerel'}={}){
  try{
    const url=new URL(request.url),path=url.pathname,read=request.method==='GET'||request.method==='HEAD';
    if(path==='/demo/gir'&&!read)return await enter(request,db,url,await readSession(db,readCookie(request,url)),network);
    if(path==='/giris'&&read)return html(demoPage());
    if(path==='/davet'||path==='/demo/gir')return go('/giris');
    // Passwords, invitations and names stay closed; signing out and the account list work.
    if(path.startsWith('/hesap/')&&!['/hesap/cikis','/hesap/liste'].includes(path))return problem('Bu işlem demoda kapalı.',403);
    if(!read&&path.startsWith('/api/')){
      const user=await readSession(db,readCookie(request,url));
      if(user){
        const body=await shortBody(request,MAX_BODY);
        if(body===null)return problem('Bu kayıt demo için çok büyük.',413);
        if(await copySize(db,user.agency.id)>MAX_COPY_SIZE)return problem('Bu deneme kopyası doldu. Çıkış yapıp yeni bir deneme başlat.',413);
        const headers=new Headers(request.headers);headers.delete('content-length');
        request=new Request(url,{method:request.method,headers,...(body?{body}:{})});
      }
    }
    const response=await site(request,db,{address:network,share:false});
    if(!(response.headers.get('Content-Type')||'').startsWith('text/html'))return response;
    const text=(await response.text()).replace('DEMO · Kurgusal veri</aside>','DEMO · Kurgusal veri · <a href="/giris">Rol değiştir</a></aside>');
    return secure(new Response(text,response));
  }catch(error){console.error('Rota demo unavailable',error?.name||'Error');return problem('Rota demo şu anda açılamıyor. Birkaç dakika sonra tekrar dene.',503);}
}
