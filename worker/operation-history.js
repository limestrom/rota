const operationHistorySources={
  transfer:{label:'Transfer geçmişi',href:'/#gece-transferleri',key:'rota-transfers-v1.json', rows(value){
    if(Array.isArray(value))return []; // Legacy transfer list has no history.
    if(!Array.isArray(value?.history))throw Error();
    return value.history.map(r=>historyRow(r?.at,r?.item?.groupName,'Transfer değişikliği',r?.actor,'Kaydedilen değişiklik'));
  }},
  field:{label:'Program ve saha',href:'/#program-saha',key:'rota-field-v1.json',rows(value,catalog){
    if(!Array.isArray(value))throw Error();
    return value.map(r=>historyRow(r?.updatedAt,r?.group,rotaName(catalog,'fieldTypes',r?.type),r?.updatedBy,'Son kayıt güncellemesi'));
  }},
  confirmation:{label:'Aylık program → Grup teyitleri',href:'/#aylik-program',key:'rota-confirmations-v1.json',rows(value,catalog){
    if(!Array.isArray(value?.records))throw Error();
    return value.records.filter(r=>r?.status==='confirmed'&&typeof r?.source==='string'&&r.source.trim()).map(r=>{
      const local=localOperationTime(r.confirmedAt);
      return local?historyRow(local+':00+03:00',r.group?.name,rotaName(catalog,'confirmationServices',r.service),null,'Girilen teyit zamanı'):null;
    });
  }}
};
function historyRow(when,group,event,actor,meaning){
  if(typeof when!=='string'||!/^20\d{2}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?(?:Z|\+03:00)$/.test(when)||!localOperationTime(when.slice(0,16))||!Number.isFinite(Date.parse(when))||typeof event!=='string')return null;
  const safe=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
  return {at:new Date(when).toISOString(),group:safe(group,160),event,actor:typeof actor==='string'&&!actor.includes('@')?safe(actor,150):'',meaning};
}
async function operationHistoryRequest(request,env,identity){
  if(!['owner','operator'].includes(identity.role))return teamReply({error:teamNoAccess},403);
  if(request.method!=='GET')return teamReply({error:'Bu ekran salt okunur.'},405);
  const sources=await Promise.all(Object.entries(operationHistorySources).map(async([id,{key,label,href,rows}])=>{
    try{
      const object=await env.BUCKET.get(key);
      const events=(object?rows(JSON.parse(await object.text()),env.catalog):[]).filter(Boolean).map(r=>({...r,source:id}));
      return {id,label,href,events,available:true};
    }catch{return {id,label,href,events:[],available:false};}
  }));
  const events=sources.flatMap(s=>s.events).sort((a,b)=>b.at.localeCompare(a.at));
  return teamReply({events,sources:sources.map(({events,...s})=>s)},sources.some(s=>s.available)?200:503);
}

// Every edit with its author. Read only: there is no way to change or delete a log row from the program.
// The log keeps stored codes; people read the agency's current names for them.
const editCodes={
  Durum:{Waiting:'Bekliyor','In Progress':'Operasyonda',Done:'Tamamlandı',Cancelled:'İptal',planned:'Planlandı',confirmed:'Teyitli',cancelled:'İptal',open:'Açık',waiting:'Bekliyor',done:'Tamamlandı',draft:'Taslak',ready:'İletime hazır',sent:'Manuel iletildi',asked:'Yanıt bekleniyor',refused:'Yer yok'},
  Rol:{owner:'Yönetici',operator:'Operasyon',guide:'Rehber'}
};
const editLists={'Bölge':['regions'],'Grup tipi':['groupTypes'],'Tür':['dayTypes','fieldTypes','handoverTypes','fleetKinds','groupTypes']};
function editReadable(change,catalog){
  const parts=change.field.split(' · '),last=parts.at(-1),codes=Object.hasOwn(editCodes,last)?editCodes[last]:{};
  const check=parts.at(-2)==='Hazırlık'&&/^\d+$/.test(last)?rotaItems(catalog,'groupChecks')[Number(last)-1]?.name:'';
  const name=value=>{
    if(Object.hasOwn(codes,value))return codes[value];
    for(const list of Object.hasOwn(editLists,last)?editLists[last]:[]){const item=rotaItems(catalog,list).find(x=>x.id===value);if(item)return item.name;}
    return value;
  };
  return {field:check?[...parts.slice(0,-1),check].join(' · '):change.field,from:name(change.from),to:name(change.to)};
}
async function editHistoryRequest(request,env,url){
  if(request.method!=='GET')return teamReply({error:'Bu ekran salt okunur.'},405);
  if(!env.ROTA_AUDIT)return teamReply({available:false,rows:[],people:[],areas:[],more:false});
  const get=(key,limit)=>teamText(url.searchParams.get(key)||'',limit),day=key=>rotaDate(get(key,10));
  const from=day('from'),to=day('to'),before=Number(get('before',16));
  const start=date=>new Date(date+'T00:00:00+03:00').toISOString();
  try{
    const log=await env.ROTA_AUDIT({before:Number.isSafeInteger(before)&&before>0?before:0,q:get('q',100),actor:teamEmail(get('actor',254)),area:get('area',60),
      from:from?start(from):'',to:to?new Date(Date.parse(start(to))+86400000).toISOString():''});
    return teamReply({available:true,...log,rows:log.rows.map(row=>({...row,changes:row.changes.map(c=>editReadable(c,env.catalog))}))});
  }catch{return teamReply({error:'İşlem kayıtları şu anda okunamıyor.'},503);}
}
