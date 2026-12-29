async function mapRequest(request,env,url){
  if(request.method!=='GET')return groupReply({error:'Bu ekran salt okunur.'},405);
  const now=checkNow(),today=now.slice(0,10),start=url.searchParams.has('gun')?rotaDate(url.searchParams.get('gun')):checkAdd(today,-1),length=Number(url.searchParams.get('sure')||14);
  if(!start||![7,14].includes(length))return groupReply({error:'Gün veya süre geçersiz.'},400);
  try{
    const shared=await loadSharedState(env),days=Array.from({length},(_,i)=>checkAdd(start,i)),until=days.at(-1)>today?days.at(-1):today,{failed,...sources}=await checkSources(env,shared);
    const check=checkList({groups:shared.groups,...sources,catalog:env.catalog,day:start>today?start:today,until,now});
    const last=await todayRead(env).then(x=>todayLast(x.state.marks),()=>new Map());
    return groupReply({today,days,failed,groups:mapView({groups:shared.groups,days,missing:new Map(check.groups.map(g=>[g.id,g.items.map(i=>i.text)])),last})});
  }catch(error){console.error('Map unavailable',error?.name||'Error');return groupReply({error:'Harita şu anda okunamıyor.'},503);}
}
