// Prepares the SQL that opens an agency and the manager's one-time link. Sends nothing anywhere.
// node scripts/acente-ac.mjs <kod> "<Acente adı>" <yönetici e-postası> <site adresi> <çıktı klasörü> [--demo]
import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {agencySetup} from '../standalone/accounts.mjs';
const [id,name,owner,site,out,flag]=process.argv.slice(2);
if(!out){console.error('Kullanım: node scripts/acente-ac.mjs <kod> "<ad>" <e-posta> <site> <klasör> [--demo]');process.exit(1);}
const {statements,token}=await agencySetup({id,name,owner,demo:flag==='--demo'});
const literal=v=>typeof v==='number'?String(v):"'"+String(v).replaceAll("'","''")+"'";
const sql=statements.map(([query,values])=>{let i=0;return query.replace(/\?/g,()=>literal(values[i++]))+';';}).join('\n')+'\n';
mkdirSync(out,{recursive:true,mode:0o700});
writeFileSync(join(out,id+'.sql'),sql,{mode:0o600});
writeFileSync(join(out,id+'-baglanti.txt'),new URL('/davet',site)+'#'+token+'\n',{mode:0o600});
console.log('Hazır: '+id+'.sql ve '+id+'-baglanti.txt. Bağlantı 7 gün geçerli ve tek kullanımlık.');
