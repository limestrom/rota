const catalogKey='rota-catalog-v1.json';
async function catalogRead(env){
  const object=await env.BUCKET.get(catalogKey);
  return {stored:object?JSON.parse(await object.text()):null,revision:object?.etag||''};
}
async function catalogRequest(request,env,url,identity){
  if(request.method==='GET'){const {stored,revision}=await catalogRead(env);return groupReply({catalog:rotaCatalogFull(stored),revision,canEdit:identity.role==='owner',agencyShown:identity.agencyName||''});}
  if(request.method!=='PUT')return groupReply({error:'İşlem desteklenmiyor.'},405);
  if(!groupOrigin(request,url))return groupReply({error:'İstek doğrulanamadı.'},403);
  if(identity.role!=='owner')return groupReply({error:'Listeleri yalnız yöneticiler değiştirebilir.'},403);
  try{
    const raw=await request.text();if(raw.length>400000)return groupReply({error:'Listeler çok büyük.'},413);
    let input;try{input=JSON.parse(raw);}catch{return groupReply({error:'Geçersiz kayıt.'},400);}
    const {stored,revision}=await catalogRead(env);
    if(input?.revision!==revision)return groupReply({error:'Listeler başka bir kişi tarafından değiştirildi. Sayfayı yenileyip yeniden dene.',conflict:true},409);
    const {catalog,error}=rotaCatalogCheck(input.catalog,stored);
    if(error)return groupReply({error},422);
    let current=revision;
    if(!stored?.lists){
      // Keep the starting lists first, so the edit log shows only what this person really changed.
      const first=await env.BUCKET.put(catalogKey,JSON.stringify(rotaCatalogFull(stored)),{onlyIf:revision?{etagMatches:revision}:{etagDoesNotMatch:'*'}});
      if(!first)return groupReply({error:'Listeler başka bir kişi tarafından değiştirildi. Sayfayı yenileyip yeniden dene.',conflict:true},409);
      current=first.etag;
    }
    const saved=await env.BUCKET.put(catalogKey,JSON.stringify(catalog),{onlyIf:{etagMatches:current}});
    return saved?groupReply({catalog:rotaCatalogFull(catalog),revision:saved.etag,canEdit:true}):groupReply({error:'Listeler başka bir kişi tarafından değiştirildi. Sayfayı yenileyip yeniden dene.',conflict:true},409);
  }catch{return groupReply({error:'Listeler kaydedilemedi. Yazdıkların ekranda duruyor.'},503);}
}
// Sales entered in the group plans, as calendar rows of one tour.
function catalogTourSales(state,catalog,tourId){
  const rows=[];
  for(const group of state.groups){
    if(!groupIsActive(group)||group.status==='Cancelled'||group.sheetCancelled)continue;
    for(const sale of group.operationalPlan?.optionalTours||[]){
      if(!sale?.date||rotaSaleTour(catalog,sale.name)?.id!==tourId)continue;
      rows.push([sale.date,group.name,sale.purchasers?.length??null,group.pax??null,'','',tourId,'',groupGuideValue(group),{tour:tourId,id:Number(group.id),displayName:group.displayName||''}]);
    }
  }
  return rows;
}
