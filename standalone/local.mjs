import {createServer} from 'node:http';
import {mkdirSync,readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {pipeline} from 'node:stream/promises';
import {Readable} from 'node:stream';
import {bucket} from './storage.mjs';
import {run} from './runtime.mjs';
import {site} from './site.mjs';
import {demo} from './demo.mjs';
import {localDatabase} from './database.mjs';
const port=Number(process.env.PORT||4173);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Choose a valid PORT (1024–65535).');
// ROTA_DEMO=1 shows the public try-out screens and keeps their copies in a separate file.
const tryOut=process.env.ROTA_DEMO==='1';
const directory=new URL('../.rota-data/',import.meta.url);
mkdirSync(directory,{recursive:true,mode:0o700});
const db=new DatabaseSync(new URL(tryOut?'rota-demo.sqlite':'rota.sqlite',directory));
db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
for(const file of ['0002_hesaplar.sql','0003_paylasim.sql'])db.exec(readFileSync(new URL('../migrations/'+file,import.meta.url),'utf8'));
const accounts=process.env.ROTA_ACCOUNTS==='1',d1=localDatabase(db);
const store=bucket((query,args)=>db.prepare(query).get(...args));
const base='http://127.0.0.1:'+port;
createServer(async(req,res)=>{
  const reply=(status,body)=>{if(!res.headersSent)res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8'});res.end(body)};
  try{
    if(req.headers.host!=='127.0.0.1:'+port || (req.headers.origin&&req.headers.origin!==base)){reply(403,'Yalnızca yerel Rota erişimi.');return;}
    if(!req.url?.startsWith('/')||req.url.startsWith('//')){reply(400,'Geçersiz istek.');return;}
    const method=req.method||'GET';
    let body;
    if(!['GET','HEAD'].includes(method)){
      let length=0;const chunks=[];
      for await(const part of req){length+=part.length;if(length>6500000){reply(413,'Dosya çok büyük.');return;}chunks.push(part)}
      body=Buffer.concat(chunks);
    }
    const request=new Request(base+req.url,{method,headers:req.headers,...(body?{body}:{})});
    const result=tryOut?await demo(request,d1):accounts?await site(request,d1):await run(request,store);
    res.writeHead(result.status,Object.fromEntries(result.headers));
    if(!result.body||method==='HEAD')res.end();else await pipeline(Readable.fromWeb(result.body),res);
  }catch(err){console.error(err.message);if(!res.headersSent)reply(503,'Yerel Rota isteği tamamlanamadı.');else res.end();}
}).listen(port,'127.0.0.1',()=>console.log('Rota hazır: '+base));
