// Personal accounts: password check, sessions and single-use links. Only hashes of secrets are stored.
import {cleanEmail} from './access.mjs';
import {auditStatement} from './audit.mjs';
const encoder=new TextEncoder(),DAY=86400000;
export const SESSION_DAYS=30,INVITE_DAYS=7;
const hex=buffer=>Array.from(new Uint8Array(buffer),x=>x.toString(16).padStart(2,'0')).join('');
export const sha=async text=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(text)));
export const secret=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
export const userId=async email=>'u-'+(await sha(email)).slice(0,32);
const proofShape=/^[a-f0-9]{64}$/;
function same(a,b){let diff=a.length^b.length;for(let i=0;i<Math.min(a.length,b.length);i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
export const cleanName=value=>typeof value==='string'?value.replace(/[\u0000-\u001f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,120):'';
export const agencyPrefix=id=>id==='ana'?'':'acente/'+id+'/';

// The browser stretches the password (PBKDF2) and sends only the result; this side salts and hashes it again.
async function credential(proof){const salt=secret();return {salt,hash:await sha(salt+proof)};}
const person=async row=>({id:await userId(row.email),email:row.email,name:row.name,agency:{id:row.agency_id,name:row.agency_name,owner:row.owner_email,demo:!!row.demo}});
const userQuery='SELECT u.email,u.name,u.salt,u.key_hash,u.agency_id,a.name AS agency_name,a.owner_email,a.demo FROM rota_users u JOIN rota_agencies a ON a.id=u.agency_id WHERE u.email=?';

export async function checkPassword(db,email,proof){
  const address=cleanEmail(email),valid=typeof proof==='string'&&proofShape.test(proof);
  const row=address?await db.prepare(userQuery).bind(address).first():null;
  // Hash even for an unknown address, so the answer time does not reveal who has an account.
  const given=await sha((row?.salt||'0'.repeat(64))+(valid?proof:''));
  return row&&valid&&same(given,row.key_hash)?person(row):null;
}
export async function openSession(db,email,now=Date.now()){
  const token=secret();
  await db.batch([
    db.prepare('DELETE FROM rota_sessions WHERE expires_at<?').bind(now),
    db.prepare('INSERT INTO rota_sessions(token_hash,email,expires_at) VALUES(?,?,?)').bind(await sha(token),email,now+SESSION_DAYS*DAY)
  ]);
  return token;
}
export async function readSession(db,token,now=Date.now()){
  if(typeof token!=='string'||!proofShape.test(token))return null;
  const row=await db.prepare(userQuery.replace('WHERE u.email=?','JOIN rota_sessions s ON s.email=u.email WHERE s.token_hash=? AND s.expires_at>?')).bind(await sha(token),now).first();
  return row?person(row):null;
}
export const closeSession=async(db,token)=>{if(proofShape.test(token||''))await db.prepare('DELETE FROM rota_sessions WHERE token_hash=?').bind(await sha(token)).run();};
export const closeAll=(db,email)=>db.prepare('DELETE FROM rota_sessions WHERE email=?').bind(email).run();

// A new link replaces the person's earlier one. Returns null when the address belongs to another agency.
export async function createInvite(db,agency,email,actor,now=Date.now()){
  const address=cleanEmail(email);
  if(!address)return null;
  const known=await db.prepare('SELECT agency_id FROM rota_users WHERE email=?').bind(address).first();
  if(known&&known.agency_id!==agency)return null;
  const token=secret();
  await db.batch([
    db.prepare('DELETE FROM rota_invites WHERE agency_id=? AND email=?').bind(agency,address),
    db.prepare('INSERT INTO rota_invites(token_hash,agency_id,email,expires_at) VALUES(?,?,?,?)').bind(await sha(token),agency,address,now+INVITE_DAYS*DAY),
    auditStatement(db,agency,actor,[{area:'Hesaplar',target:address,action:known?'Şifre bağlantısı oluşturuldu':'Davet bağlantısı oluşturuldu',changes:[]}])
  ]);
  return {token,reset:!!known};
}
export async function readInvite(db,token,now=Date.now()){
  if(typeof token!=='string'||!proofShape.test(token))return null;
  return db.prepare('SELECT i.token_hash,i.email,i.agency_id,a.name AS agency,u.name AS name,u.agency_id AS current FROM rota_invites i JOIN rota_agencies a ON a.id=i.agency_id LEFT JOIN rota_users u ON u.email=i.email WHERE i.token_hash=? AND i.expires_at>?').bind(await sha(token),now).first();
}
export async function acceptInvite(db,token,name,proof){
  const invite=await readInvite(db,token),display=cleanName(name);
  if(!invite||!display||!proofShape.test(proof||'')||invite.current&&invite.current!==invite.agency_id)return null;
  const {salt,hash}=await credential(proof),now=new Date().toISOString();
  // The account is written only while the link still exists, so it cannot be used twice.
  const [saved]=await db.batch([
    db.prepare('INSERT INTO rota_users(email,agency_id,name,salt,key_hash,created_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM rota_invites WHERE token_hash=?) ON CONFLICT(email) DO UPDATE SET name=excluded.name,salt=excluded.salt,key_hash=excluded.key_hash WHERE rota_users.agency_id=excluded.agency_id RETURNING email').bind(invite.email,invite.agency_id,display,salt,hash,now,invite.token_hash),
    db.prepare('DELETE FROM rota_invites WHERE token_hash=?').bind(invite.token_hash),
    db.prepare('DELETE FROM rota_sessions WHERE email=?').bind(invite.email),
    auditStatement(db,invite.agency_id,{email:invite.email,name:display},[{area:'Hesaplar',target:display,action:invite.name?'Şifre yenilendi':'Hesap açıldı',changes:[]}])
  ]);
  return saved.results[0]?invite.email:null;
}
export async function changePassword(db,user,proof){
  if(!proofShape.test(proof||''))return false;
  const {salt,hash}=await credential(proof);
  await db.batch([
    db.prepare('UPDATE rota_users SET salt=?,key_hash=? WHERE email=?').bind(salt,hash,user.email),
    db.prepare('DELETE FROM rota_sessions WHERE email=?').bind(user.email),
    auditStatement(db,user.agency.id,user,[{area:'Hesaplar',target:user.name,action:'Şifre değiştirildi',changes:[]}])
  ]);
  return true;
}
export async function changeName(db,user,name){
  const display=cleanName(name);if(!display)return false;
  await db.batch([
    db.prepare('UPDATE rota_users SET name=? WHERE email=?').bind(display,user.email),
    auditStatement(db,user.agency.id,{...user,name:display},[{area:'Hesaplar',target:display,action:'Değiştirildi',changes:[{field:'Ad',from:user.name,to:display}]}])
  ]);
  return true;
}
export const accountList=async(db,agency)=>(await db.batch([
  db.prepare('SELECT email,name FROM rota_users WHERE agency_id=?').bind(agency),
  db.prepare('SELECT email,expires_at FROM rota_invites WHERE agency_id=? AND expires_at>?').bind(agency,Date.now())
])).map(r=>r.results);
// Removing a person also removes the account, so the address can later join another agency.
export const removeAccount=(db,agency,email,actor)=>db.batch([
  auditStatement(db,agency,actor,[{area:'Hesaplar',target:email,action:'Hesap kaldırıldı',changes:[]}]),
  db.prepare('DELETE FROM rota_sessions WHERE email IN (SELECT email FROM rota_users WHERE email=? AND agency_id=?)').bind(email,agency),
  db.prepare('DELETE FROM rota_invites WHERE email=? AND agency_id=?').bind(email,agency),
  db.prepare('DELETE FROM rota_users WHERE email=? AND agency_id=?').bind(email,agency)
]);

// Statements that open an agency, plus the owner's one-time link. An agency starts empty unless demo is set.
export async function agencySetup({id,name,owner,demo=false},now=Date.now()){
  const email=cleanEmail(owner),title=cleanName(name);
  if(!/^[a-z0-9-]{2,40}$/.test(id||'')||!email||!title)throw Error('Acente kodu, adı ve yönetici e-postası gerekli.');
  const token=secret(),at=new Date(now).toISOString(),prefix=agencyPrefix(id);
  const statements=[
    ['INSERT INTO rota_agencies(id,name,owner_email,demo,created_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING',[id,title,email,demo?1:0,at]],
    ['INSERT INTO rota_invites(token_hash,agency_id,email,expires_at) VALUES(?,?,?,?)',[await sha(token),id,email,now+INVITE_DAYS*DAY]]
  ];
  if(!demo){
    statements.push(['INSERT INTO rota_objects(k,value,etag) VALUES(?,?,?) ON CONFLICT(k) DO NOTHING',[prefix+'operations-v1.json','{"groups":[],"workItems":[],"nextGroupId":1}',crypto.randomUUID()]]);
    statements.push(['INSERT INTO rota_objects(k,value,etag) VALUES(?,?,?) ON CONFLICT(k) DO NOTHING',[prefix+'rota-catalog-v1.json','{"regions":[],"tours":[]}',crypto.randomUUID()]]);
  }
  return {statements,token};
}
// Name and address of everybody with an account in the agency; the caller decides whose name may be shown.
export const officeNames=async(db,agency)=>(await db.batch([db.prepare('SELECT email,name FROM rota_users WHERE agency_id=? ORDER BY name').bind(agency)]))[0].results;
