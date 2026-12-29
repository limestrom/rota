const SHARE_KEY='rota-share-v1.json';
async function shareRequest(request,env,url,identity){
  if(!['owner','operator'].includes(identity.role))return groupReply({error:teamNoAccess},403);
  if(!['GET','PUT','POST'].includes(request.method))return groupReply({error:'İşlem desteklenmiyor.'},405);
  if(request.method!=='GET'&&!groupOrigin(request,url))return groupReply({error:'İstek doğrulanamadı.'},403);
  try{
    let data={groupId:Number(url.searchParams.get('grup'))};
    if(request.method!=='GET'){
      const raw=await request.text();if(raw.length>6000)return groupReply({error:'Kayıt çok uzun.'},413);
      try{data=JSON.parse(raw);}catch{data=null;}
    }
    if(!data||!Number.isSafeInteger(data.groupId)||data.groupId<1)return groupReply({error:'Grup seç.'},400);
    const {groups}=await loadSharedState(env),group=groups.find(g=>Number(g.id)===data.groupId);
    if(!group)return groupReply({error:'Grup bulunamadı.'},404);
    const file=await env.BUCKET.get(SHARE_KEY),store=file?JSON.parse(await file.text()):{pages:[]},revision=file?.etag||'';
    if(!Array.isArray(store.pages))throw Error('Invalid share store');
    const id=data.groupId,links=env.ROTA_SHARE,ready=shareOpen(group),name=String(group.name||'Grup').slice(0,140);
    if(request.method==='PUT'){
      if(typeof data.welcome!=='string'||data.welcome.length>600||['hotels','flights','map'].some(k=>typeof data[k]!=='boolean'))return groupReply({error:'Karşılama yazısı en çok 600 karakter olabilir.'},400);
      if(data.revision!==revision)return groupReply({error:'Ayarlar başka bir sekmede değişti. Sayfayı yenile.',conflict:true},409);
      const known=new Set(groups.map(g=>Number(g.id))),pages=store.pages.filter(p=>p.id!==id&&known.has(p.id));
      pages.push({id,groupName:name,welcome:data.welcome.trim(),hotels:data.hotels,flights:data.flights,map:data.map});
      const saved=await env.BUCKET.put(SHARE_KEY,JSON.stringify({pages}),{onlyIf:revision?{etagMatches:revision}:{etagDoesNotMatch:'*'}});
      return saved?groupReply({revision:saved.etag}):groupReply({error:'Ayarlar başka bir sekmede değişti. Sayfayı yenile.',conflict:true},409);
    }
    if(request.method==='POST'){
      if(!links)return groupReply({error:'Bu işlem burada kapalı; önizlemeyi kullanabilirsin.'},403);
      if(data.action==='close'){await links.close(id,name);return groupReply({link:null});}
      if(data.action!=='create')return groupReply({error:'Geçersiz işlem.'},400);
      const until=ready&&Date.parse(shareUntil(group)+'T23:59:59+03:00');
      if(!until||until<Date.now())return groupReply({error:'İptal edilmiş, arşivlenmiş, tarihi eksik veya biteli 7 günü geçmiş tur paylaşılamaz.'},422);
      const address=await links.create(id,name,until);return groupReply({address,link:await links.info(id)},201);
    }
    const {id:_id,groupName:_name,...own}=store.pages.find(p=>p.id===id)||{},settings={...shareDefaults,...own};
    return groupReply({group:{id,name,displayName:String(group.displayName||'')},settings,revision,links:!!links,link:links?await links.info(id):null,
      program:ready?shareProgram(group,groups.find(g=>Number(g.id)===Number(group.parentId)),settings,env.catalog.agencyName||identity.agencyName||'Rota'):null});
  }catch(error){console.error('Share unavailable',error?.name||'Error');return groupReply({error:'Müşteri sayfası şu anda açılamıyor.'},503);}
}
// The page itself carries no record; it asks for them with the key after the # sign.
function sharePage(){
  const page=teamHTML(PROGRAM_HTML);page.headers.set('X-Robots-Tag','noindex, nofollow');page.headers.set('Cache-Control','no-store');return page;
}
