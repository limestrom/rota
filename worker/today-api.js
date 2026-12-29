const TODAY_KEY='rota-today-v1.json',TODAY_LIMIT=6000,TODAY_KEEP=60;
// A task is known by what it is, not by its place in the list: a changed plan never moves a tick to another task.
function todayId(text){
  let a=0xdeadbeef,b=0x41c6ce57;
  for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677);}
  a=Math.imul(a^a>>>16,2246822507)^Math.imul(b^b>>>13,3266489909);b=Math.imul(b^b>>>16,2246822507)^Math.imul(a^a>>>13,3266489909);
  return (b>>>0).toString(16).padStart(8,'0')+(a>>>0).toString(16).padStart(8,'0');
}
function todayTasks(groupId,rows){
  const seen=new Map();
  return rows.map(row=>{const base=JSON.stringify([groupId,row.date,row.time,row.title]),n=seen.get(base)||0;seen.set(base,n+1);return {id:todayId(base+n),...row};});
}
async function todayRead(env){
  const file=await env.BUCKET.get(TODAY_KEY),state=file?JSON.parse(await file.text()):{marks:[]};
  if(!Array.isArray(state.marks))throw Error('Invalid day store');
  return {state,revision:file?.etag||''};
}
async function todayMark(env,identity,groups,data){
  const group=groups.find(g=>g.id===data.groupId),task=group?.program?.find(t=>t.id===data.taskId);
  if(!group)return teamReply({error:'Bu grup atanmadı veya artık erişilebilir değil.'},404);
  if(!task||typeof data.done!=='boolean')return teamReply({error:'Bu iş programda yok. Sayfayı yenile.'},404);
  if(!task.date||task.date>checkNow().slice(0,10))return teamReply({error:'Yalnız günü gelmiş işler işaretlenebilir.'},400);
  // Ticks of different tasks do not clash, so a changed store is read again instead of being refused.
  for(let attempt=0;attempt<5;attempt++){
    const {state,revision}=await todayRead(env),old=state.marks.find(m=>m.id===task.id);
    if(!!old===data.done)return teamReply({doneAt:old?.at||''});
    const at=new Date().toISOString(),limit=new Date(Date.now()-TODAY_KEEP*864e5).toISOString(),marks=state.marks.filter(m=>m.id!==task.id&&m.at>=limit);
    if(data.done)marks.push({id:task.id,groupId:group.id,groupName:group.name,title:[task.time,task.title].filter(Boolean).join(' ').slice(0,200),email:identity.email,at});
    if(marks.length>TODAY_LIMIT)return teamReply({error:'İşaret sınırına ulaşıldı.'},413);
    if(await env.BUCKET.put(TODAY_KEY,JSON.stringify({marks}),{onlyIf:revision?{etagMatches:revision}:{etagDoesNotMatch:'*'}}))return teamReply({doneAt:data.done?at:''});
  }
  return teamReply({error:'Kayıt değişti. Yeniden dene.'},409);
}
// The last finished task of each group, for the map.
function todayLast(marks){
  const last=new Map();
  for(const m of [...marks].sort((a,b)=>a.at.localeCompare(b.at)))last.set(Number(m.groupId),m.title+' · '+new Date(m.at).toLocaleString('sv-SE',{timeZone:'Europe/Istanbul'}).replace(/^\d+-(\d+)-(\d+) (\d+:\d+).*$/,'$2.$1 $3'));
  return last;
}
