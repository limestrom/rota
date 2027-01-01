// Minimal object-store compatibility with revisions; backups are native SQLite.
export const queries={
  get:'SELECT value, etag FROM rota_objects WHERE k = ?',
  has:'SELECT 1 AS found FROM rota_objects WHERE k = ?',
  upsert:'INSERT INTO rota_objects(k,value,etag) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET value=excluded.value,etag=excluded.etag RETURNING etag',
  insert:'INSERT INTO rota_objects(k,value,etag) VALUES(?,?,?) ON CONFLICT(k) DO NOTHING RETURNING etag',
  update:'UPDATE rota_objects SET value = ?, etag = ? WHERE k = ? AND etag = ? RETURNING etag'
};
export function bucket(run){
  return {
    async get(key){
      const record=await run(queries.get,[key]);
      return record?{etag:record.etag,text:async()=>record.value}:null;
    },
    has:async key=>!!await run(queries.has,[key]),
    async put(key,value,options={}){
      if(typeof value!=='string')throw new TypeError('Expected JSON text');
      const tag=crypto.randomUUID(), c=options.onlyIf;
      if(c?.etagMatches)return (await run(queries.update,[value,tag,key,c.etagMatches]))??null;
      if(c?.etagDoesNotMatch==='*')return (await run(queries.insert,[key,value,tag]))??null;
      return (await run(queries.upsert,[key,value,tag]))??null;
    }
  };
}
const privateKey=key=>key.startsWith('rota-users/')||key.startsWith('rota-auth-fail/');
// One agency's store. The edit and its log entry are one transaction: neither is saved without the other.
export function agencyBucket(db,{agency,prefix,actor},describe,statement){
  const simple=bucket((query,args)=>db.prepare(query).bind(...args).first());
  return {
    get:key=>simple.get(prefix+key),
    has:key=>simple.has(prefix+key),
    async put(name,value,options={}){
      const key=prefix+name;
      if(privateKey(name))return simple.put(key,value,options);
      if(typeof value!=='string')throw new TypeError('Expected JSON text');
      const old=await db.prepare(queries.get).bind(key).first(),c=options.onlyIf,tag=crypto.randomUUID();
      // `start` is what the screen showed before the first save, such as the demo's example records.
      const rows=describe(name,old?.value??options.start,value);
      // Per-group files carry only the group number; the log should show its name.
      const group=rows.length&&name.match(/\/(\d+)\.json$/);
      if(group){
        const found=await db.prepare("SELECT json_extract(j.value,'$.name') AS name FROM rota_objects o, json_each(o.value,'$.groups') j WHERE o.k=? AND json_extract(j.value,'$.id')=? LIMIT 1").bind(prefix+'operations-v1.json',Number(group[1])).first();
        for(const row of rows)row.target=[found?.name||'Grup #'+group[1],row.target].join(' · ').slice(0,160);
      }
      const write=c?.etagMatches?db.prepare(queries.update).bind(value,tag,key,c.etagMatches)
        :c?.etagDoesNotMatch==='*'?db.prepare(queries.insert).bind(key,value,tag)
        :db.prepare(queries.upsert).bind(key,value,tag);
      const [saved]=await db.batch(rows.length?[write,statement(db,agency,actor,rows,{key,tag})]:[write]);
      return saved.results[0]??null;
    }
  };
}
