// Invented rows for the demo; an agency with real data starts empty.
const calendarSamples=(env,type)=>env.ROTA_REQUIRE_DATA==='1'?[]:demoCalendarRows(type);
function calendarRestaurantKey(date,region,code){return JSON.stringify([date,region,groupCodeKey(code)])}
function calendarGroupRestaurantKey(date,region,id){return JSON.stringify([date,region,'groupId',Number(id)])}
function calendarOverrideKeys(row){
  const tag=row[9]||{},legacy=calendarRestaurantKey(row[0],row[6],tag.storedName||row[1]);
  return {primary:tag.id?calendarGroupRestaurantKey(row[0],row[6],tag.id):legacy,legacy};
}
async function calendarRestaurantRequest(request,env,url,user,identity){
  if(request.method!=='PUT'||!groupOrigin(request,url)||!['owner','operator'].includes(identity.role))return groupReply({error:'Bu işlem için yetki veya istek doğrulanamadı.'},403);
  try{
    const raw=await request.text();if(raw.length>8000)return groupReply({error:'Restoran bilgisi çok uzun.'},413);
    const input=JSON.parse(raw),date=groupDate(input.date),region=input.region,name=groupPlanText(input.name,165),version=input.version;
    if(!date||!name||!rotaHas(env.catalog,'regions',region)||typeof version!=='string'||version.length>100||!(input.restaurants===null||Array.isArray(input.restaurants)&&input.restaurants.length<=12))return groupReply({error:'Geçerli bir bölge kaydı ve en fazla 12 restoran gir.'},422);
    const names=input.restaurants===null?null:input.restaurants.map(value=>groupPlanText(value,100));
    if(names?.some(n=>!n))return groupReply({error:'Restoran adı en fazla 100 karakter olabilir.'},422);
    const entryKey=calendarRestaurantKey(date,region,name);
    const sourceUrl=new URL('/api/operations-calendar?type=bolge&month='+date.slice(0,7)+'&details=1',url.origin);
    const lookup=await calendarRequest(new Request(sourceUrl,{headers:request.headers}),env,sourceUrl);
    if(!lookup.ok)return groupReply({error:'Bölge kaydı doğrulanamadı. Taslağı kapatmadan tekrar dene.'},503);
    const {records}=await lookup.json();
    const matches=records.filter(row=>calendarRestaurantKey(row[0],row[6],row[1])===entryKey);
    if(matches.length!==1)return groupReply({error:'Bu bölge kaydı artık listede yok. Taslağın korunuyor.'},409);
    const keys=calendarOverrideKeys(matches[0]);
    for(let attempt=0;attempt<3;attempt++){
      const {object,state}=await groupReadObject(env);
      const overrides=state.regionRestaurantOverrides||{};
      if(((overrides[keys.primary]||overrides[keys.legacy])?.version||'')!==version)return groupReply({error:'Restoran kaydı başka bir sekmede değişti. Yenileyip yeniden dene.'},409);
      const unique=names===null?null:[...new Map(names.map(n=>[groupCodeKey(n),n])).values()];
      const next={restaurants:unique,version:crypto.randomUUID(),updatedAt:new Date().toISOString(),updatedBy:groupActor(user)};
      state.regionRestaurantOverrides={...overrides,[keys.primary]:next};
      const saved=await groupWriteObject(env,object,state);
      if(saved)return groupReply({ok:true,restaurants:unique,version:next.version});
    }
    return groupReply({error:'Kayıt şu anda değişiyor. Taslağın korunuyor; tekrar dene.'},409);
  }catch{return groupReply({error:'Restoran kaydedilemedi. Girdiğin bilgiler ekranda duruyor.'},503)}
}
// Only the redesigned view opts in; legacy consumers keep the nine-column record.
function calendarRegionDetails(records,groups,manual,overrides){
  const index=new Map(),groupsById=new Map();
  const key=value=>calendarText(value).toLocaleUpperCase('tr');
  for(const group of groups){
    if(!group.id||group.archived)continue;
    groupsById.set(Number(group.id),group);
    const code=key(group.name);
    for(const alias of new Set([code,...code.split(/[|/]+/).map(x=>x.trim()).filter(Boolean)])){
      if(!index.has(alias))index.set(alias,new Set());
      index.get(alias).add(group);
    }
  }
  const matched=records.map(row=>{
    if(row[9]?.manual)return groupsById.get(Number(row[9].id))||null;
    const hits=index.get(key(row[1]));
    if(!hits?.size)return null;
    // A code can repeat on other dates: match only the one group whose stay covers this day.
    const covering=[...hits].filter(group=>(!group.arrival||row[0]>=group.arrival)&&(!group.departure||row[0]<=group.departure));
    return covering.length===1?covering[0]:null;
  });
  const regionsByDay=new Map();
  records.forEach((row,i)=>{const group=matched[i];if(!group)return;const k=group.id+'|'+row[0];if(!regionsByDay.has(k))regionsByDay.set(k,new Set());regionsByDay.get(k).add(row[6])});
  return records.map((row,i)=>{
    const group=matched[i],restaurants=[row[4]].filter(Boolean),shops=[];
    // Daily services carry no separate region ID. Never guess which visit gets them on a mixed-region day.
    if(group&&regionsByDay.get(group.id+'|'+row[0])?.size===1&&Array.isArray(group.operationalPlan?.days)){
      for(const event of group.operationalPlan.days){
        if(event.date!==row[0]||!['Restoran','Mağaza'].includes(event.type))continue;
        const name=calendarText(event.title,100);if(!name||name===event.meal)continue;
        const list=event.type==='Restoran'?restaurants:shops;
        if(!list.some(x=>key(x)===key(name)))list.push(name);
      }
    }
    const meta={id:group?.id||row[9]?.id||null,storedName:row[9]?.storedName||row[1]};
    const keys=calendarOverrideKeys([...row.slice(0,9),meta]);
    const change=overrides?.[keys.primary]||overrides?.[keys.legacy];
    const replaced=Array.isArray(change?.restaurants);
    return [...row.slice(0,9),{...meta,displayName:calendarText(group?.displayName,180),restaurants:replaced?change.restaurants:restaurants,shops,restaurantVersion:change?.version||'',restaurantOverride:replaced}];
  });
}
// Tour calendars: the sales entered in the group plans, plus the sheet copy where a tour has one.
async function calendarTours(env,month,ids,reply){
  try{
    const {state}=await groupReadObject(env),records=[];
    for(const id of ids){
      const sales=catalogTourSales(state,env.catalog,id).filter(row=>row[0].startsWith(month+'-'));
      const seen=new Set(sales.map(row=>row[0]+'|'+rotaNorm(row[1])));
      const sheet=calendarFilter(calendarSamples(env,id),month).filter(row=>!seen.has(row[0]+'|'+rotaNorm(row[1])));
      records.push(...sheet.map(row=>[...row.slice(0,9),{tour:id}]),...sales);
    }
    records.sort((a,b)=>a[0].localeCompare(b[0])||a[1].localeCompare(b[1],'tr'));
    return reply({month,records});
  }catch(error){console.error('Tour calendar unavailable',error?.name||'Error');return reply({error:'Tur takvimi şu anda okunamıyor.'},503);}
}
async function calendarRequest(request,env,url){
  const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
  if(!request.headers.get('x-rota-internal-user-id'))return reply({error:'Takvimi görmek için oturum aç.'},401);
  if(request.method!=='GET')return reply({error:'İşlem desteklenmiyor.'},405);
  const type=url.searchParams.get('type'),month=url.searchParams.get('month');
  if(!calendarDays(month).length||type!=='turlar'&&type!=='bolge'&&!rotaHas(env.catalog,'tours',type))return reply({error:'Geçerli takvim ve ay seç.'},400);
  if(type!=='bolge')return calendarTours(env,month,type==='turlar'?env.catalog.tours.map(t=>t.id):[type],reply);
  let records=calendarFilter(calendarSamples(env,type),month);
  try{
    const {state}=await groupReadObject(env);
    const manual=groupRegionEntries(state).filter(row=>typeof row.date==='string'&&row.date.startsWith(month+'-'));
    const groups=new Map(state.groups.map(g=>[Number(g.id),g]));
    const keys=new Set(manual.map(row=>row.date+'|'+rotaNorm(row.name)+'|'+row.region));
    records=records.filter(row=>!keys.has(row[0]+'|'+rotaNorm(row[1])+'|'+row[6]));
    records.push(...manual.map(row=>{
      const group=groups.get(Number(row.groupId));
      return [row.date,row.name,row.pax??null,row.total??null,row.restaurant||'',row.status||'',row.region,'',group?groupGuideValue(group):row.guide||'',{manual:true,id:Number(row.groupId),storedName:row.storedName||row.name}];
    }));
    records.sort((a,b)=>a[0].localeCompare(b[0])||a[1].localeCompare(b[1],'tr'));
    if(url.searchParams.get('details')==='1')records=calendarRegionDetails(records,state.groups,manual,state.regionRestaurantOverrides);
    else records=records.map(row=>row.slice(0,9));
  }catch(error){console.error('Region group records unavailable',error?.name||'Error');return reply({error:'Grup kayıtları okunamadı; bölge takvimi eksik olabilir. Tekrar dene.'},503);}
  return reply({month,records});
}
