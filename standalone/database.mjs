// Gives the local SQLite file the small part of the Cloudflare D1 interface that Rota uses.
export function localDatabase(db){
  const statement=(query,args=[])=>({
    bind:(...values)=>statement(query,values),
    first:async()=>db.prepare(query).get(...args)??null,
    run:async()=>{db.prepare(query).run(...args);},
    execute:()=>/^\s*SELECT|RETURNING/i.test(query)?{results:db.prepare(query).all(...args)}:(db.prepare(query).run(...args),{results:[]})
  });
  return {
    prepare:query=>statement(query),
    async batch(list){
      db.exec('BEGIN IMMEDIATE');
      try{const out=list.map(x=>x.execute());db.exec('COMMIT');return out;}catch(error){db.exec('ROLLBACK');throw error;}
    }
  };
}
