// Sign-in for the online (Cloudflare) build: the shared owner password plus optional per-person accounts.
const encoder=new TextEncoder();
const WINDOW=10*60*1000, LIMIT=10, PREFIX='rota-auth-fail/';
const emailShape=/^[a-z0-9.!#$%&'*+/=?^_{}|~-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
const sha=async text=>new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(text)));
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
function same(a,b){let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;}

// ROTA_DEMO_USERS: [{"email":"…","name":"…","password":"…"}]. A bad entry is skipped; the owner still signs in.
export function personalAccounts(raw,reserved){
  if(!raw)return [];
  let list;
  try{list=JSON.parse(raw);}catch{console.warn('ROTA_DEMO_USERS geçerli JSON değil; kişisel hesaplar kapalı.');return [];}
  if(!Array.isArray(list)){console.warn('ROTA_DEMO_USERS bir liste olmalı; kişisel hesaplar kapalı.');return [];}
  const seen=new Set(),accounts=[];
  list.slice(0,100).forEach((entry,index)=>{
    const email=typeof entry?.email==='string'?entry.email.trim().toLowerCase():'';
    const password=entry?.password;
    if(email.length>254||!emailShape.test(email)||email===reserved||seen.has(email)||typeof password!=='string'||password.length<24||password.length>100){
      console.warn('ROTA_DEMO_USERS: '+(index+1)+'. kayıt atlandı (e-posta geçersiz/tekrar ya da şifre 24–100 karakter değil).');return;
    }
    seen.add(email);
    const name=typeof entry.name==='string'&&entry.name.trim()?entry.name.trim().slice(0,120):email;
    accounts.push({email,name,password});
  });
  return accounts;
}

// Returns {owner:true}, a personal account, or null.
export async function signIn(header,ownerSecret,accounts){
  if(!header||header.length>512||!header.startsWith('Basic '))return null;
  let text;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(header.slice(6)),c=>c.charCodeAt(0)))}catch{return null;}
  const colon=text.indexOf(':');
  if(colon<1)return null;
  const user=text.slice(0,colon),password=text.slice(colon+1);
  let found=same(await sha(text),await sha('demo:'+ownerSecret))?{owner:true}:null;
  const given=await sha(user.trim().toLowerCase()+':'+password);
  for(const account of accounts){
    if(same(given,await sha(account.email+':'+account.password)))found={id:'u-'+hex(await sha(account.email)).slice(0,32),email:account.email,name:account.name};
  }
  return found;
}

const COUNT="INSERT INTO rota_objects(k,value,etag) VALUES(?,'1',?) ON CONFLICT(k) DO UPDATE SET value=CASE WHEN etag=excluded.etag THEN CAST(CAST(value AS INTEGER)+1 AS TEXT) ELSE '1' END, etag=excluded.etag RETURNING value";
// Failed sign-ins per network address, counted in the same D1 table (no new migration).
export async function limiter(db,address,now=Date.now(),limit=LIMIT){
  const key=PREFIX+hex(await sha(address)),window=String(Math.floor(now/WINDOW));
  const row=await db.prepare('SELECT value, etag FROM rota_objects WHERE k = ?').bind(key).first();
  return {
    blocked:row?.etag===window&&Number(row.value)>=limit,
    retryAfter:Math.ceil((WINDOW-now%WINDOW)/1000),
    // Counts the try before the password is checked, so tries sent at the same moment cannot all slip through.
    async take(){
      await db.prepare('DELETE FROM rota_objects WHERE k >= ? AND k < ? AND etag <> ? RETURNING k').bind(PREFIX,PREFIX+'~',window).first();
      const count=await db.prepare(COUNT).bind(key,window).first();
      return Number(count.value)<=limit;
    },
    giveBack:()=>db.prepare('UPDATE rota_objects SET value=CAST(MAX(CAST(value AS INTEGER)-1,0) AS TEXT) WHERE k=? AND etag=?').bind(key,window).run(),
    async fail(){
      await db.prepare('DELETE FROM rota_objects WHERE k >= ? AND k < ? AND etag <> ? RETURNING k').bind(PREFIX,PREFIX+'~',window).first();
      await db.prepare(COUNT).bind(key,window).first();
    }
  };
}
