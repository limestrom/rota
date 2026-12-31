// Entry with personal accounts: sign-in screen, one separate store per agency, every edit logged with its author.
import {agencyBucket} from './storage.mjs';
import {run,secure} from './runtime.mjs';
import {limiter} from './auth.mjs';
import {cleanEmail} from './access.mjs';
import {describe,auditStatement,auditReader} from './audit.mjs';
import * as accounts from './accounts.mjs';
import {shareLinks,readShare} from './paylasim.mjs';
import {signInPage,invitePage,closedPage} from './giris.mjs';
const publicFiles=new Set(['/assets/tokens.css','/assets/figtree-latin.woff2','/assets/figtree-latin-ext.woff2','/assets/manzara.webp','/assets/manzara-aksam.webp','/assets/english.js']);
// same-origin, because no-referrer would blank the Origin of the sign-out form.
const headers={'Cache-Control':'no-store','Referrer-Policy':'same-origin'};
const json=(body,status=200,more={})=>secure(Response.json(body,{status,headers:{...headers,...more}}));
export const html=(body,status=200,more={})=>secure(new Response(body,{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8',...more}}));
export const problem=(error,status=400,more)=>json({error},status,more);
export const go=(to,more={})=>secure(new Response(null,{status:303,headers:{...headers,Location:to,...more}}));
// __Host- cookies need HTTPS; the local address uses a plain name.
const cookieName=url=>url.protocol==='https:'?'__Host-rota':'rota-yerel';
export const cookie=(url,value,age)=>({'Set-Cookie':cookieName(url)+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(url.protocol==='https:'?'; Secure':'')});
export const readCookie=(request,url)=>(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName(url)+'='))?.slice(cookieName(url).length+1)||'';
// Stops reading at the limit: these addresses are open to people who have not signed in.
export async function shortBody(request,limit){
  if(!request.body)return '';
  const reader=request.body.getReader(),decoder=new TextDecoder();let text='',size=0;
  for(;;){
    const {done,value}=await reader.read();
    if(done)return text+decoder.decode();
    size+=value.byteLength;
    if(size>limit){await reader.cancel().catch(()=>{});return null;}
    text+=decoder.decode(value,{stream:true});
  }
}
async function input(request){
  const text=await shortBody(request,4000);
  if(text===null)return null;
  try{const value=JSON.parse(text);return value&&typeof value==='object'&&!Array.isArray(value)?value:null;}catch{return null;}
}
function open(db,user,request,links=null,mail=null){
  const {agency}=user;
  const store=agencyBucket(db,{agency:agency.id,prefix:accounts.agencyPrefix(agency.id),actor:user},describe,auditStatement);
  return run(request,store,user,agency.owner,agency.demo?undefined:'1',{ROTA_ACCOUNTS:'1',ROTA_AGENCY_NAME:agency.name,ROTA_AUDIT:auditReader(db,agency.id),ROTA_PEOPLE:()=>accounts.officeNames(db,agency.id),...(links?{ROTA_SHARE:links}:{}),...(mail&&!agency.demo?{ROTA_MAIL:mail}:{})});
}
// Opened with the key of a customer link, without signing in. Every refusal looks the same.
async function programRequest(db,request,url,address){
  const refuse=()=>problem('Bu bağlantı kapalı veya süresi dolmuş.',404);
  if(request.method!=='POST')return problem('İşlem desteklenmiyor.',405);
  if(request.headers.get('Origin')!==url.origin)return problem('İstek doğrulanamadı.',403);
  // Only wrong keys are counted: a whole group may open the page from one hotel network.
  const limit=await limiter(db,'program:'+address,Date.now(),30);
  if(limit.blocked)return problem('Çok fazla deneme. Birkaç dakika sonra tekrar dene.',429,{'Retry-After':String(limit.retryAfter)});
  let token;try{token=JSON.parse(await shortBody(request,200)||'null')?.token;}catch{token='';}
  const share=await readShare(db,token);
  if(!share){await limit.fail();return refuse();}
  // The page reads the agency's store as its owner, but only the allowed part of the answer leaves here.
  const answer=await open(db,{email:share.agency.owner,name:share.agency.name,agency:share.agency},new Request(new URL('/api/share?grup='+share.group,url)));
  if(answer.status===404)return refuse();
  if(answer.status!==200)return problem('Program şu anda açılamıyor. Biraz sonra tekrar dene.',503);
  const {program}=await answer.json();
  return program?json({program},200,{'X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'}):refuse();
}
async function accountRequest(db,request,url,user,address){
  const path=url.pathname;
  if(request.method!=='POST')return problem('İşlem desteklenmiyor.',405);
  if(request.headers.get('Origin')!==url.origin)return problem('İstek doğrulanamadı.',403);
  if(path==='/hesap/cikis'){await accounts.closeSession(db,readCookie(request,url));return go('/giris',cookie(url,'',0));}
  const body=await input(request);
  if(!body)return problem('Geçersiz istek.');
  const signedIn=async email=>json({ok:true},200,cookie(url,await accounts.openSession(db,email),accounts.SESSION_DAYS*86400));
  // Wrong tries are limited per network address and, more loosely, per account.
  const limits=()=>Promise.all([limiter(db,address),limiter(db,'hesap:'+cleanEmail(body.email??user?.email),Date.now(),30)]);
  const tooMany=limit=>problem('Çok fazla hatalı deneme. Birkaç dakika sonra tekrar dene.',429,{'Retry-After':String(limit.retryAfter)});
  // Every try is counted first; only a correct password gives the count back.
  const guarded=async check=>{
    const checks=await limits(),counted=[];
    let full=checks.find(x=>x.blocked);
    for(const limit of full?[]:checks){counted.push(limit);if(!await limit.take()){full=limit;break;}}
    const found=full?null:await check();
    if(found||full)for(const limit of counted)if(limit!==full)await limit.giveBack();
    return {found,full};
  };
  if(path==='/hesap/giris'){
    const {found,full}=await guarded(()=>accounts.checkPassword(db,body.email,body.proof));
    if(full)return tooMany(full);
    return found?signedIn(found.email):problem('E-posta veya şifre hatalı.',401);
  }
  if(path==='/hesap/davet-bilgi'||path==='/hesap/davet-kabul'){
    const check=await limiter(db,address);if(check.blocked)return tooMany(check);
    if(path==='/hesap/davet-bilgi'){
      const invite=await accounts.readInvite(db,body.token);
      if(invite)return json({email:invite.email,agency:invite.agency,name:invite.name||''});
    }else{
      const email=await accounts.acceptInvite(db,body.token,body.name,body.proof);
      if(email)return signedIn(email);
    }
    await check.fail();return problem('Bu bağlantı geçersiz, süresi dolmuş veya kullanılmış. Yöneticinden yenisini iste.',404);
  }
  if(!user)return problem('Devam etmek için giriş yap.',401);
  if(path==='/hesap/sifre'){
    const {found,full}=await guarded(()=>accounts.checkPassword(db,user.email,body.current));
    if(full)return tooMany(full);
    if(!found)return problem('Şimdiki şifren hatalı.',401);
    return await accounts.changePassword(db,user,body.proof)?signedIn(user.email):problem('Yeni şifre kaydedilemedi.');
  }
  if(path==='/hesap/ad')return await accounts.changeName(db,user,body.name)?json({ok:true}):problem('Adını yaz.');
  if(path==='/hesap/oturumlari-kapat'){await accounts.closeAll(db,user.email);return json({ok:true},200,cookie(url,'',0));}
  // Everything below is for managers. The team list inside the agency's own store decides who is one.
  const team=await open(db,user,new Request(new URL('/api/team',url)));
  if(team.status!==200)return problem('Bu işlem yalnız yöneticilere açık.',403);
  const members=(await team.json()).members;
  if(path==='/hesap/liste'){const [people,invites]=await accounts.accountList(db,user.agency.id);return json({people,invites:invites.map(x=>x.email),owner:user.agency.owner});}
  const email=cleanEmail(body.email);
  if(path==='/hesap/davet'){
    if(!members.some(x=>x.email===email)&&email!==user.agency.owner)return problem('Önce bu kişiyi ekip listesine ekle.',404);
    if(email===user.agency.owner&&user.email!==email)return problem('Ana yöneticinin şifresini yalnız kendisi değiştirebilir.',403);
    const invite=await accounts.createInvite(db,user.agency.id,email,user);
    return invite?json({link:url.origin+'/davet#'+invite.token,reset:invite.reset,days:accounts.INVITE_DAYS}):problem('Bu e-posta için bağlantı oluşturulamadı. Adresi kontrol et veya başka bir adres kullan.',409);
  }
  if(path==='/hesap/kaldir'){
    if(!email||email===user.agency.owner||members.some(x=>x.email===email))return problem('Önce kişiyi ekip listesinden çıkar.',409);
    await accounts.removeAccount(db,user.agency.id,email,user);return json({ok:true});
  }
  return problem('Adres bulunamadı.',404);
}
// share:false closes the customer links; the public demo uses it.
export async function site(request,db,{address='yerel',share=true,mail=null}={}){
  try{
    const url=new URL(request.url),path=url.pathname;
    if(request.method==='GET'&&publicFiles.has(path))return run(request,{get:async()=>null,put:async()=>null});
    if(share&&path==='/program'&&request.method==='GET')return run(request,{get:async()=>null,put:async()=>null});
    if(share&&path==='/program/oku')return await programRequest(db,request,url,address);
    const user=await accounts.readSession(db,readCookie(request,url));
    if(path.startsWith('/hesap/'))return await accountRequest(db,request,url,user,address);
    if(path==='/davet'&&request.method==='GET')return html(invitePage);
    if(path==='/giris'&&request.method==='GET')return user?go('/'):html(signInPage);
    if(!user){
      if(path.startsWith('/api/'))return problem('Oturumun kapandı. Yeniden giriş yap.',401);
      return go('/giris'+(path==='/'||request.method!=='GET'?'':'?devam='+encodeURIComponent(path+url.search)));
    }
    const response=await open(db,user,request,share&&path==='/api/share'?shareLinks(db,user,url.origin):null,path==='/api/bookings'?mail:null);
    if(response.status===403&&request.method==='GET'&&!path.startsWith('/api/')&&(await open(db,user,new Request(new URL('/api/account',url)))).status===403)return html(closedPage,403);
    return response;
  }catch(error){console.error('Rota site unavailable',error?.name||'Error');return html('<!doctype html><html lang="tr"><meta charset="utf-8"><title>Rota</title><p>Rota şu anda açılamıyor. Birkaç dakika sonra tekrar dene.</p></html>',503);}
}
