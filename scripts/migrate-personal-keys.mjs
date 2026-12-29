// Offline: node scripts/migrate-personal-keys.mjs backup.sqlite mapping.json [--apply output.sqlite]
// JSON rows [{k,value,etag}] or {rows:[...]} also supported. Dry run is the default.
import {readFileSync,writeFileSync,existsSync,linkSync,chmodSync,mkdtempSync,rmSync} from 'node:fs';
import {dirname,resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync,backup} from 'node:sqlite';

const report=(value,code=0)=>{console.log(JSON.stringify(value));process.exitCode=code;};
async function main(){
 const [input,mapping,flag,output,...rest]=process.argv.slice(2);
 if(!input||!mapping||rest.length||flag&&flag!=='--apply'||flag&&!output||output&&resolve(output)===resolve(input)||output&&existsSync(output))return report({error:'Geçerli girdi, eşleme ve yeni çıktı yolu gerekli.'},1);
 let map;try{map=JSON.parse(readFileSync(mapping,'utf8'));}catch{return report({error:'Eşleme dosyası okunamadı.'},1);}
 if(!map||typeof map!=='object'||Array.isArray(map)||Object.values(map).some(v=>typeof v!=='string'||v.trim().length>254||! /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(v.trim())))return report({error:'Eşleme biçimi geçersiz.'},1);
 const ids=new Map(Object.entries(map).map(([key,email])=>[key,'u-'+createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0,32)]));
 let db,rows,doc,format;
 try{
  const head=readFileSync(input).subarray(0,16).toString();
  if(head==='SQLite format 3\0'){format='sqlite';db=new DatabaseSync(input,{readOnly:true});rows=db.prepare('SELECT k FROM rota_objects ORDER BY k').all();}
  else{format='json';doc=JSON.parse(readFileSync(input,'utf8'));rows=Array.isArray(doc)?doc:doc.rows;if(!Array.isArray(rows)||rows.some(r=>!r||typeof r.k!=='string'||!Object.hasOwn(r,'value')||typeof r.etag!=='string'))throw Error();}
  const keys=new Set(),targets=new Set(),changes=[],unmatched=[],collisions=[];
  for(const [index,row] of rows.entries()){
   if(typeof row.k!=='string'||keys.has(row.k)){collisions.push(index+1);continue;}keys.add(row.k);
   const match=row.k.match(/^rota-users\/([^/]+)\/(.+)$/);
   let target=row.k;
   if(row.k.startsWith('rota-users/')){
    let id;try{id=match&&decodeURIComponent(match[1]);}catch{}
    const next=id&&ids.get(id);
    if(!next){unmatched.push(index+1);continue;}
    target='rota-users/'+next+'/'+match[2];changes.push({index,key:row.k,target});
   }
   if(targets.has(target))collisions.push(index+1);targets.add(target);
  }
  const summary={mode:flag?'apply':'dry-run',records:rows.length,personal:changes.length,unmatchedRows:unmatched,collisionRows:collisions};
  if(unmatched.length||collisions.length)return report(summary,2);
  if(!flag)return report(summary);
  const dir=mkdtempSync(join(dirname(resolve(output)),'.rota-key-migration-'));const temp=join(dir,'output');
  try{
   if(format==='sqlite'){
    await backup(db,temp);const dest=new DatabaseSync(temp);
    try{dest.exec('BEGIN IMMEDIATE');const copied=dest.prepare('SELECT k FROM rota_objects ORDER BY k').all();if(JSON.stringify(copied.map(r=>r.k))!==JSON.stringify(rows.map(r=>r.k)))throw Error('Backup changed');const update=dest.prepare('UPDATE rota_objects SET k=? WHERE k=?');
     // Two phases also handle a target which is currently another source key.
     const prefix='migration-temp-'+crypto.randomUUID()+'/';
     for(const c of changes)if(update.run(prefix+c.index,c.key).changes!==1)throw Error('Missing source');
     for(const c of changes)if(update.run(c.target,prefix+c.index).changes!==1)throw Error('Missing target');
     dest.exec('COMMIT');
    }finally{dest.close();}
   }else{
    const result=rows.map(r=>({...r}));for(const c of changes)result[c.index].k=c.target;
    writeFileSync(temp,JSON.stringify(Array.isArray(doc)?result:{...doc,rows:result},null,2),{mode:0o600,flag:'wx'});
   }
   chmodSync(temp,0o600);linkSync(temp,resolve(output));report(summary);
  }finally{rmSync(dir,{recursive:true,force:true});}
 }catch{return report({error:'Yedek okunamadı veya çıktı güvenli biçimde oluşturulamadı.'},1);}
 finally{db?.close();}
}
await main();
