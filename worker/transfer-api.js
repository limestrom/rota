function transferVisibleItems(shared,previous){
      const activeIds=new Set((shared.groups||[]).filter(groupIsActive).map(g=>Number(g.id)));
      const stored=new Map(previous.items.map(item=>[item.id,item])),linked=[];
      const manualKeys=new Set(previous.items.filter(item=>!item.id.startsWith('flight-')).map(transferIdentity).filter(Boolean));
      for(const group of (shared.groups||[]).filter(groupIsActive))for(const flight of group.flightIdentityReview?[]:group.operationalPlan?.flights||[]){
        if(!['Geliş','Dönüş'].includes(flight.kind)||!flight.date||!flight.time||!flight.flight||!flight.from||!flight.to)continue;
        const id='flight-'+group.id+'-'+flight.id,old=stored.get(id)||group.flightTransferRemaps?.[flight.id],kind=flight.kind==='Geliş'?'arrival':'departure';
        const item={id,groupId:Number(group.id),kind,date:flight.date,flightTime:flight.time,flight:flight.flight,from:flight.from,to:flight.to,
          offset:old?.offset??(kind==='arrival'?45:180),duration:old?.duration??60,status:old?.status||'planned',groupName:group.name,
          vehicle:old?.vehicle||'',driver:old?.driver||'',greeter:flight.greeter||'',contact:old?.contact||'',company:old?.company||'',note:old?.note||'',pax:old?.pax??null,displayPax:flight.pax>0?flight.pax:group.pax,paxSource:flight.pax>0?'flight':'group',linkedFlight:true};
        if(transferWindow(item)&&(old||!manualKeys.has(transferIdentity(item))))linked.push(item);
      }
      const currentIds=new Set(linked.map(item=>item.id)),manual=previous.items.filter(item=>activeIds.has(Number(item.groupId))&&(!item.id.startsWith('flight-')||currentIds.has(item.id)));
      const combined=[...manual.filter(item=>!currentIds.has(item.id)),...linked];
      return combined;
}
async function readTransferBook(env){
  const object=await env.BUCKET.get('rota-transfers-v1.json'),value=object?JSON.parse(await object.text()):[];
  const book=Array.isArray(value)?{items:value,history:[]}:value;
  if(!Array.isArray(book?.items)||!Array.isArray(book?.history))throw Error('Invalid transfer store');
  return {book,revision:object?.etag||''};
}
async function transferState(request,env,url){
  const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
  if(!request.headers.get('x-rota-internal-user-id'))return reply({error:'Transferlere erişmek için oturum aç.'},401);
  if(!['GET','PUT','POST'].includes(request.method))return reply({error:'İşlem desteklenmiyor.'},405);
  if(request.method!=='GET'&&request.headers.get('Origin')!==url.origin)return reply({error:'İstek doğrulanamadı.'},403);
  try{
    const key='rota-transfers-v1.json';
    const {book:previous,revision}=await readTransferBook(env);
    const shared=await loadSharedState(env);
    const visible=transferVisibleItems(shared,previous);
    const visibleIds=new Set(visible.map(row=>row.id));
    const hidden=previous.items.filter(row=>!visibleIds.has(row.id));
    const hiddenIds=new Set(hidden.map(row=>row.id));
    if(request.method==='GET')return reply({...previous,items:visible,revision});
    const raw=await request.text();
    if(raw.length>800000)return reply({error:'Transfer listesi çok büyük.'},413);
    let input;
    try{input=JSON.parse(raw);}catch{return reply({error:'Geçersiz transfer verisi.'},400);}
    if(request.method==='POST'){
      if(typeof input?.revision!=='string'||input.revision!==revision)return reply({error:'Transfer listesi değişti. Önizlemeyi yenile.'},409);
      if(!Array.isArray(input.items)||!input.items.length||input.items.length>500||visible.length+input.items.length>1500)return reply({error:'İçe aktarılacak geçerli satır sayısını kontrol et.'},400);
      const groups=new Map(shared.groups.filter(groupIsActive).map(g=>[g.id,g]));
      const seen=new Set(previous.items.filter(row=>!hiddenIds.has(row.id)).map(tiDuplicate)),ids=new Set(previous.items.map(x=>x.id)),add=[];
      for(const row of input.items){
        const group=groups.get(row?.groupId),item=group&&normalizeTransfer({...row,groupName:group.name});
        if(!item)return reply({error:'Grup veya transfer bilgisi değişti. Önizlemeyi yenile.'},400);
        const key=tiDuplicate(item);
        if(item.id.startsWith('flight-')||seen.has(key)||ids.has(item.id))return reply({error:'Mükerrer transfer bulundu. Önizlemeyi yenile.'},422);
        seen.add(key);ids.add(item.id);add.push(item);
      }
      const items=[...previous.items,...add], confirmed=[...visible,...add].filter(x=>x.status==='confirmed');
      if(add.some(x=>x.status==='confirmed'&&transferConflicts(x,confirmed).length))return reply({error:'Teyitli araç veya şoför atamaları çakışıyor.'},422);
      const history=previous.history;
      const object=await env.BUCKET.put(key,JSON.stringify({items,history}),{onlyIf:revision?{etagMatches:revision}:{etagDoesNotMatch:'*'}});
      if(!object)return reply({error:'Transfer listesi değişti. Önizlemeyi yenile.'},409);
      return reply({items:transferVisibleItems(shared,{items,history}),history,revision:object.etag,added:add.length});
    }
    if(typeof input?.revision!=='string'||input.revision.length>128||!Array.isArray(input.items)||input.items.length>1500)return reply({error:'Geçersiz transfer listesi.'},400);
    const items=input.items.map(normalizeTransfer);
    if(items.some(item=>!item)||new Set(items.map(item=>item.id)).size!==items.length)return reply({error:'Transfer bilgileri eksik veya geçersiz.'},400);
    if(items.some(item=>!shared.groups.some(g=>Number(g.id)===Number(item.groupId)&&groupIsActive(g))||hiddenIds.has(item.id)||item.id.startsWith('flight-')&&!visibleIds.has(item.id)))return reply({error:'Uçuş planı değişti. Transfer listesini yenile.'},409);
    const clashes=transferConflictIndex(items),confirmedIds=new Set(items.filter(item=>item.status==='confirmed').map(item=>item.id));
    if(items.some(item=>item.status==='confirmed'&&clashes(item).some(conflict=>confirmedIds.has(conflict.id))))return reply({error:'Teyitli araç veya şoför atamaları çakışıyor.'},422);
    if(input.revision!==revision)return reply({error:'Liste başka bir sekmede değişti. Güncel listeyi yükleyip tekrar kaydet.'},409);
    const existing=new Map(visible.map(row=>[row.id,row]));
    if(previous.items.some(row=>!hiddenIds.has(row.id)&&!items.some(item=>item.id===row.id)))return reply({error:'Mevcut transfer kaldırılamaz; iptal durumunu kaydet.'},422);
    const updates=items.map(item=>({id:item.id,changes:transferChanges(existing.get(item.id),item)})).filter(r=>r.changes.length);
    const reason=typeof input.reason==='string'?input.reason.trim():'';
    if(updates.length&&(!reason||reason.length>300))return reply({error:'Mevcut transferi değiştirmek için gerekçe yaz.'},422);
    const user=requestUser(request),now=new Date().toISOString();
    const allHistory=[...previous.history,...updates.map(r=>({...r,at:now,actor:user.displayName,reason}))];
    const activeHistory=new Set(allHistory.filter(r=>!String(r.id||'').startsWith('flight-')||visibleIds.has(r.id)).slice(-2000));
    const history=allHistory.filter(r=>hiddenIds.has(r.id)||String(r.id||'').startsWith('flight-')&&!visibleIds.has(r.id)||activeHistory.has(r));
    const object=await env.BUCKET.put(key,JSON.stringify({items:[...items,...hidden],history}),{onlyIf:input.revision?{etagMatches:input.revision}:{etagDoesNotMatch:'*'}});
    if(!object)return reply({error:'Liste başka bir sekmede değişti. Güncel listeyi yükleyip tekrar kaydet.'},409);
    return reply({items:transferVisibleItems(shared,{items:[...items,...hidden],history}),history,revision:object.etag});
  }catch(error){console.error('Transfer records unavailable',error?.name||'Error');return reply({error:'Transfer kayıtlarına şu anda erişilemiyor.'},503);}
}
