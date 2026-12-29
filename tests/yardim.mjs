// Shared start of the newer tests: a database in memory, agencies, people and signed requests.
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {localDatabase} from '../standalone/database.mjs';
import {site} from '../standalone/site.mjs';
import {agencySetup,acceptInvite,openSession,createInvite} from '../standalone/accounts.mjs';
export const origin='http://127.0.0.1:4173',proof=n=>String(n).repeat(64);
export const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Istanbul'});
export const iso=(n,from=today())=>new Date(Date.parse(from)+n*864e5).toISOString().slice(0,10);
export async function open(ids=['bir'],{demo=false}={}){
  const sqlite=new DatabaseSync(':memory:');
  for(const file of ['standalone/schema.sql','migrations/0002_hesaplar.sql','migrations/0003_paylasim.sql'])sqlite.exec(readFileSync(new URL('../'+file,import.meta.url),'utf8'));
  const db=localDatabase(sqlite),people={};
  const call=(who,path,method='GET',body,more={},options)=>site(new Request(origin+path,{method,headers:{...(who?{Cookie:'rota-yerel='+people[who]}:{}),...(method==='GET'?{}:{Origin:origin,'Content-Type':'application/json'}),...more},...(method==='GET'?{}:{body:typeof body==='string'?body:JSON.stringify(body??{})})}),db,options);
  const json=async(...args)=>{const r=await call(...args);return {status:r.status,...await r.json()};};
  for(const id of ids){
    const {statements,token}=await agencySetup({id,name:'Acente '+id,owner:id+'@ornek.test',demo});
    for(const [query,args] of statements)await db.prepare(query).bind(...args).run();
    await acceptInvite(db,token,'Yönetici '+id,proof(1));people[id]=await openSession(db,id+'@ornek.test');
  }
  const member=async(role,groups=[],name=role)=>{
    const email=name+'@ornek.test',{revision}=await json('bir','/api/team');
    if((await call('bir','/api/team','PUT',{revision,action:'member',email,role,groups})).status!==200)throw Error('member');
    const {token}=await createInvite(db,'bir',email,{email:'bir@ornek.test',name:'Yönetici'});await acceptInvite(db,token,name,proof(2));people[name]=await openSession(db,email);
  };
  const add=async(who,name,extra={})=>{const {revision}=await json(who,'/api/groups'),r=await json(who,'/api/groups','POST',{revision,group:{name,agency:'Örnek',arrival:iso(-1),departure:iso(4),pax:20,...extra}});if(r.status!==201)throw Error(JSON.stringify(r));return r.group;};
  const edit=async(who,id,change)=>{const {revision,groups}=await json(who,'/api/groups'),g=groups.find(x=>x.id===id),r=await json(who,'/api/groups/'+id,'PUT',{revision,group:{...g,...change}});if(r.status!==200)throw Error(JSON.stringify(r));return r;};
  const plan=async(who,id,value)=>{const old=(await json(who,'/api/groups')).groups.find(x=>x.id===id).operationalPlan||{},base={hotels:[],flights:[],days:[],optionalTours:[],...old},r=await json(who,'/api/groups/'+id+'/operations','PUT',{base,plan:{...base,...value}});if(r.status!==200)throw Error(JSON.stringify(r));return r.plan;};
  const paper=async(email,groupId,extra={})=>call('bir','/api/team','PUT',{action:'paper',email,groupId,text:'',released:true,program:true,revision:(await json('bir','/api/team')).revision,...extra});
  return {sqlite,db,call,json,member,add,edit,plan,paper};
}
