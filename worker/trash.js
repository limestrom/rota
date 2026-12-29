// Deleted groups stay here so the owner can bring them back. The group id never changes,
// so transfers, finance and documents connect again by themselves after a restore.
const trashKey='rota-trash-v1.json',trashDays=30;
async function trashRead(env){
  const object=await env.BUCKET.get(trashKey),book=object?JSON.parse(await object.text()):{items:[]};
  if(!Array.isArray(book.items))throw Error('Invalid trash store');
  return {object,items:book.items};
}
const trashFresh=(items,now=Date.now())=>items.filter(row=>now-Date.parse(row.deletedAt)<trashDays*864e5);
function trashWrite(env,object,items,purged=[]){
  return env.BUCKET.put(trashKey,JSON.stringify({items,purged}),{onlyIf:object?{etagMatches:object.etag}:{etagDoesNotMatch:'*'}});
}
// Runs before the groups leave the shared record. Rows whose group is still live are ignored everywhere,
// so a delete that fails after this step leaves nothing to clean.
async function trashKeep(env,groups,live,actor,now){
  const {state:team}=await readTeam(env),ids=new Set(groups.map(g=>Number(g.id)));
  for(let attempt=0;attempt<3;attempt++){
    const {object,items}=await trashRead(env);
    const kept=trashFresh(items).filter(row=>!ids.has(Number(row.group.id))&&!live.has(Number(row.group.id)));
    const added=groups.map(g=>({group:groupStoredSources(g),guides:team.members.filter(m=>m.groups.includes(Number(g.id))).map(m=>m.email),deletedAt:now,deletedBy:actor}));
    const next=[...kept,...added];
    if(storeBytes(JSON.stringify(next))>STORE_WARN)return 'full';
    if(await trashWrite(env,object,next))return 'ok';
  }
  return 'busy';
}
async function trashGiveBack(env,rows){
  for(let attempt=0;attempt<5;attempt++){
    const {state,revision}=await readTeam(env);
    const members=state.members.map(m=>m.role==='guide'?{...m,groups:[...new Set([...m.groups,...rows.filter(r=>r.guides?.includes(m.email)).map(r=>Number(r.group.id))])]}:m);
    if(JSON.stringify(members)===JSON.stringify(state.members))return true;
    if(await writeTeam(env,{...state,members},revision))return true;
  }
  return false;
}
async function trashRequest(request,env,url,user,identity){
  if(identity.role!=='owner')return groupReply({error:'Silinen grupları yalnız yönetici görebilir.'},403);
  if(!['GET','POST'].includes(request.method))return groupReply({error:'Bu işlem desteklenmiyor.'},405);
  if(request.method==='GET'){
    const [{items},{state}]=[await trashRead(env),await groupReadObject(env)],live=new Set(state.groups.map(g=>Number(g.id)));
    return groupReply({days:trashDays,items:trashFresh(items).filter(row=>!live.has(Number(row.group.id))).reverse().map(({group:g,deletedAt,deletedBy})=>({
      id:Number(g.id),name:g.name,displayName:g.displayName||'',arrival:g.arrival,departure:g.departure,parentId:g.parentId??null,deletedAt,deletedBy,until:new Date(Date.parse(deletedAt)+trashDays*864e5).toISOString()}))});
  }
  if(!groupOrigin(request,url))return groupReply({error:'Güvenlik doğrulaması başarısız.'},403);
  const text=await request.text();
  if(!groupBodySize(text,2000))return groupReply({error:'İstek çok büyük.'},413);
  let input;try{input=JSON.parse(text);}catch{return groupReply({error:'Geçersiz istek.'},400);}
  if(!['restore','purge'].includes(input?.action)||!Number.isSafeInteger(input.id))return groupReply({error:'Geçerli grup ve işlem seç.'},400);
  for(let attempt=0;attempt<3;attempt++){
    const {object:bin,items}=await trashRead(env),{object,state}=await groupReadObject(env);
    const live=new Set(state.groups.map(g=>Number(g.id))),waiting=trashFresh(items).filter(row=>!live.has(Number(row.group.id)));
    const wanted=waiting.find(row=>Number(row.group.id)===input.id);
    if(!wanted)return groupReply({error:'Bu grup silinenler listesinde yok; geri alınmış olabilir.'},404);
    // Groups removed together with their main group come back, or go, together with it.
    const rows=[wanted,...waiting.filter(row=>Number(row.group.parentId)===input.id&&row.deletedAt===wanted.deletedAt)];
    if(input.action==='purge'){
      const gone=new Set(rows.map(row=>Number(row.group.id)));
      if(await trashWrite(env,bin,waiting.filter(row=>!gone.has(Number(row.group.id))),[...gone]))return groupReply({ok:true,affected:rows.length});
      continue;
    }
    const parent=wanted.group.parentId;
    if(parent!=null&&!live.has(Number(parent)))return groupReply({error:'Bu bir alt grup. Önce ana grubunu geri al.'},409);
    const clash=rows.find(row=>groupCodeClash(row.group,state.groups));
    if(clash)return groupReply({error:clash.group.name+' kodu aynı tarihlerde başka bir grupta kullanılıyor. Önce o grubun kodunu değiştir.'},409);
    const now=new Date().toISOString(),actor=groupActor(user);
    state.groups.push(...rows.map(row=>({...row.group,restoredAt:now,updatedAt:now,updatedBy:actor})));
    const revision=await groupWriteObject(env,object,state);
    if(!revision)continue;
    let back=false;
    try{back=await trashGiveBack(env,rows);}catch(error){console.error('Group restore: guide assignment failed',error?.name||'Error');}
    return groupReply({ok:true,revision,affected:rows.length,...(back?{}:{warning:'Grup geri alındı ancak rehber ataması yapılamadı. Ekip ekranından yeniden ata.'})});
  }
  return groupReply({error:'Kayıt aynı anda değişti. Yeniden dene.',conflict:true},409);
}
