const personalSectionDefaults={summary:true,attention:true,groups:true,tasks:true,mail:true,tomorrow:true};

function requestUser(request){
  const id=request.headers.get('x-rota-internal-user-id');
  const email=request.headers.get('x-rota-internal-user-email');
  let name=request.headers.get('x-rota-internal-user-full-name');
  if(request.headers.get('x-rota-internal-user-full-name-encoding')==='percent-encoded-utf-8'){
    try{name=decodeURIComponent(name||'')}catch{name=''}
  }
  return id?{id,email:email||'',displayName:name||email||'Kullanıcı'}:null;
}

function personalKey(user){return 'rota-users/'+user.id+'/today-v1.json'}

function cleanPreferences(value){
  const sections={};
  for(const key of Object.keys(personalSectionDefaults))sections[key]=value?.sections?.[key]!==false;
  return {sections};
}

function validDays(days){
  return days&&typeof days==='object'&&!Array.isArray(days)&&Object.keys(days).length<=800&&
    Object.keys(days).every(key=>/^20\d\d-\d\d-\d\d$/.test(key));
}

async function readPersonal(env,user){
  const object=await env.BUCKET.get(personalKey(user));
  if(!object)return {days:{},preferences:cleanPreferences(null),etag:null};
  const value=JSON.parse(await object.text());
  return {days:validDays(value.days)?value.days:{},preferences:cleanPreferences(value.preferences),lastSavedAt:value.lastSavedAt||null,etag:object.etag};
}

// Three-way merge by calendar day and preference key. CAS is retried with a fresh read.
function personalMerge(current,input,base){
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const merge=(now,prior,wanted)=>{
    const next={...now};
    for(const key of new Set([...Object.keys(prior),...Object.keys(wanted)])){
      if(equal(prior[key],wanted[key]))continue;
      if(!equal(now[key],prior[key])&&!equal(now[key],wanted[key]))return null;
      if(Object.hasOwn(wanted,key))next[key]=wanted[key];else delete next[key];
    }
    return next;
  };
  const days=validDays(base?.days)?merge(current.days,base.days,input.days):current.days;
  const sections=guardPlain(base?.preferences?.sections)?merge(current.preferences.sections,cleanPreferences(base.preferences).sections,cleanPreferences(input.preferences).sections):current.preferences.sections;
  return days&&sections?{days,preferences:{sections}}:null;
}
async function writePersonal(env,user,input,base){
  for(let attempt=0;attempt<5;attempt++){
    const old=await readPersonal(env,user),personal=personalMerge(old,input,base);
    if(!personal)return null;
    if(JSON.stringify(old.days)===JSON.stringify(personal.days)&&JSON.stringify(old.preferences)===JSON.stringify(personal.preferences))return old;
    personal.lastSavedAt=new Date().toISOString();
    const saved=await env.BUCKET.put(personalKey(user),JSON.stringify(personal),{onlyIf:old.etag?{etagMatches:old.etag}:{etagDoesNotMatch:'*'}});
    if(saved)return personal;
  }
  return null;
}
async function preferencesRequest(request,env,url,user){
  if(request.method==='GET')return Response.json((await readPersonal(env,user)).preferences,{headers:{'Cache-Control':'no-store'}});
  if(request.method!=='PUT')return new Response('Method not allowed',{status:405});
  if(request.headers.get('Origin')!==url.origin)return new Response('Forbidden',{status:403});
  const text=await request.text();
  if(text.length>4000)return new Response('Too large',{status:413});
  const input=JSON.parse(text),current=await readPersonal(env,user);
  const preferences=cleanPreferences(input);
  const saved=await writePersonal(env,user,{...current,preferences},{preferences:guardPlain(input.base?.sections)?input.base:current.preferences});
  return saved?Response.json(saved.preferences):stateConflict();
}

// Writes to /api/state and /api/projects are checked here; only fields the screens edit are accepted.
const guardInvalid=()=>groupReply({error:'Kayıtta geçersiz bir alan var. Değişiklik kaydedilmedi.'},400);
const guardPlain=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const guardString=(value,max)=>typeof value==='string'&&value.length<=max;
function guardBounded(value,depth=0){
  if(value===null||typeof value==='boolean')return true;
  if(typeof value==='number')return Number.isFinite(value);
  if(typeof value==='string')return value.length<=20000;
  if(depth>=6||typeof value!=='object')return false;
  const items=Array.isArray(value)?value:Object.values(value);
  return items.length<=2000&&items.every(item=>guardBounded(item,depth+1));
}
function guardRoute(rows,stored){
  if(!Array.isArray(rows)||rows.length>100)return false;
  const unchanged=new Set((Array.isArray(stored)?stored:[]).map(row=>JSON.stringify(row)));
  return rows.every(row=>unchanged.has(JSON.stringify(row))||guardPlain(row)&&Object.keys(row).length<=30&&
    Object.values(row).every(v=>v===null||typeof v==='boolean'||Number.isFinite(v)||guardString(v,500))&&
    ['city','hotel','hotelNote'].every(key=>row[key]==null||typeof row[key]==='string')&&
    ['from','to'].every(key=>row[key]==null||row[key]===''||!!groupDate(row[key])));
}
const guardGroupFields={
  guide:v=>guardString(v,500),guides:v=>guardString(v,500),vehicle:v=>guardString(v,200),notes:v=>guardString(v,5000),itinerary:v=>guardString(v,20000),
  checks:v=>Array.isArray(v)&&v.length<=8&&v.every(flag=>typeof flag==='boolean'||flag===null),
  route:(v,current)=>guardRoute(v,current?.route)
};
function guardApplyRoute(current,rows){
  const old=groupRouteView(current),hotels=Array.isArray(current.operationalPlan?.hotels)?current.operationalPlan.hotels:old.map(r=>groupHotelFromRoute(r));
  const used=new Set(),matches=rows.map(row=>{
    if(Number.isSafeInteger(row.hotelIndex)&&row.hotelIndex>=0&&row.hotelIndex<old.length&&!used.has(row.hotelIndex)){
      used.add(row.hotelIndex);return row.hotelIndex;
    }
    return -1;
  });
  for(const [i,row] of rows.entries()){
    if(matches[i]>=0)continue;
    const hits=old.map((prior,j)=>!used.has(j)&&groupRouteKey(prior)===groupRouteKey(row)?j:-1).filter(j=>j>=0);
    if(hits.length===1){matches[i]=hits[0];used.add(hits[0]);}
  }
  const missing=matches.map((j,i)=>j<0?i:-1).filter(i=>i>=0),unused=old.map((_,j)=>used.has(j)?-1:j).filter(j=>j>=0);
  // An older client without indices can edit a single unambiguous row.
  if(missing.length===1&&unused.length===1&&rows.length===old.length&&missing[0]===unused[0])matches[missing[0]]=unused[0];
  else if(missing.length&&unused.length)return null;
  return {...current.operationalPlan,hotels:rows.map((row,i)=>groupHotelFromRoute(row,hotels[matches[i]])),flights:current.operationalPlan?.flights||[],days:current.operationalPlan?.days||[],optionalTours:current.operationalPlan?.optionalTours||[]};
}
function guardGroupEdit(current,record){
  const next={...current},before=groupGuideValue(current);
  for(const [key,valid] of Object.entries(guardGroupFields)){
    if(!Object.hasOwn(record,key)||JSON.stringify(record[key])===JSON.stringify(current[key]))continue;
    if(!valid(record[key],current))return null;
    next[key]=record[key];
  }
  const legacyChanged=Object.hasOwn(record,'guide')&&record.guide!==before;
  const canonicalChanged=Object.hasOwn(record,'guides')&&record.guides!==before;
  if(legacyChanged&&canonicalChanged&&record.guide!==record.guides)return null;
  groupSetGuide(next,canonicalChanged?record.guides:legacyChanged?record.guide:before);
  if(groupGuideValue(next)!==before)delete next.guideConflict;
  const requestedHotels=record.operationalPlan?.hotels;
  const hotelsChanged=Array.isArray(requestedHotels)&&JSON.stringify(requestedHotels)!==JSON.stringify(current.operationalPlan?.hotels);
  if(hotelsChanged){
    if(current.hotelImportsMigrated!==true)return null;
    const checked=groupNormalizePlan({hotels:requestedHotels});
    if(!checked)return null;
    const view=groupRouteView({operationalPlan:{hotels:requestedHotels}});
    if(Object.hasOwn(record,'route')&&JSON.stringify(record.route.map(groupRouteKey))!==JSON.stringify(view.map(groupRouteKey)))return null;
    next.operationalPlan={...current.operationalPlan,hotels:checked.hotels};next.route=groupRouteView(next);
  }else if(Object.hasOwn(record,'route')&&JSON.stringify(record.route)!==JSON.stringify(current.route)){
    if(current.hotelImportsMigrated!==true)return null;
    const plan=guardApplyRoute(current,record.route);
    if(!plan)return null;
    next.operationalPlan=plan;next.route=groupRouteView(next);
  }
  return next;
}
function guardNewGroup(record){
  const name=typeof record.name==='string'?record.name.trim():'';
  const arrival=groupDate(record.arrival),departure=groupDate(record.departure);
  if(!name||name.length>140||!arrival||!departure||departure<arrival||!Number.isSafeInteger(record.pax)||record.pax<1||record.pax>9999)return null;
  const next={id:record.id,name,arrival,departure,pax:record.pax,manual:true,hotelImportsMigrated:true};
  for(const [key,max] of [['agency',180],['programBundle',500]])if(record[key]!=null){if(!guardString(record[key],max))return null;next[key]=record[key];}
  if(record.sheetCancelled!=null){if(typeof record.sheetCancelled!=='boolean')return null;next.sheetCancelled=record.sheetCancelled;}
  for(const [key,valid] of Object.entries(guardGroupFields))if(record[key]!=null){if(!valid(record[key]))return null;next[key]=record[key];}
  if(record.guide!=null&&record.guides!=null&&record.guide!==record.guides)return null;
  groupSetGuide(next,groupGuideValue(next));
  if(Array.isArray(next.route)&&next.route.length){next.operationalPlan={hotels:next.route.map(r=>groupHotelFromRoute(r)),flights:[],days:[],optionalTours:[]};next.route=groupRouteView(next);}
  return next;
}
function guardWorkItems(items){
  return items.length<=500&&items.every(item=>guardPlain(item)&&guardBounded(item)&&guardString(item.id,100)&&guardString(item.title,300)&&
    Array.isArray(item.steps)&&item.steps.length<=200&&item.steps.every(step=>guardPlain(step)&&guardString(step.id,100)&&guardString(step.text,500)&&typeof step.done==='boolean'));
}
// Same rules the İş Takibi screen applies when it reads a record back (worker/work.html, validState).
const guardDay=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const guardOptionalDay=v=>v===''||guardDay(v);
const guardRows=(rows,keys,extra)=>Array.isArray(rows)&&rows.every(row=>guardPlain(row)&&keys.split(' ').every(key=>typeof row[key]==='string')&&(!extra||extra(row)))&&new Set(rows.map(row=>row.id)).size===rows.length;
function guardProjects(projects){
  return guardRows(projects,'id name type code start end pax regions guide phone group organization notes',p=>
    ['Özel tur','Kotasyon'].includes(p.type)&&typeof p.archived==='boolean'&&guardOptionalDay(p.start)&&guardOptionalDay(p.end)&&
    (!p.start||!p.end||p.start<=p.end&&Date.parse(p.end)-Date.parse(p.start)<=365*86400000)&&
    Array.isArray(p.rules)&&p.rules.every(rule=>typeof rule==='string')&&
    (p.dayNotes===undefined||guardPlain(p.dayNotes)&&Object.entries(p.dayNotes).every(([key,note])=>guardDay(key)&&typeof note==='string'))&&
    guardRows(p.tasks,'id title owner due priority status note',t=>guardOptionalDay(t.due)&&['Kritik','Normal','Düşük'].includes(t.priority)&&['Yapılacak','Beklemede','Tamam'].includes(t.status))&&
    guardRows(p.vendors,'id name date meal status menu price drinks payment note',v=>guardOptionalDay(v.date)&&typeof v.fresh==='boolean'&&['Yazılı teyitli','Yanıt bekleniyor','Teyit yok'].includes(v.status))&&
    guardRows(p.team,'id name role scope phone')&&
    guardRows(p.emails,'id date sender subject body',m=>guardDay(m.date)));
}

async function loadSharedState(env){
  return (await groupReadObject(env)).state;
}

function prepareSharedState(){return false;}

const stateConflict=()=>groupReply({error:'Kayıtlar başka bir sekmede değişti. Bu ekrandaki değişiklikler kaydedilmedi.',conflict:true},409);
const dashboardSavedAt=(state,personal)=>[state.lastSavedAt,personal.lastSavedAt].filter(t=>typeof t==='string'&&Number.isFinite(Date.parse(t))).sort().at(-1)||null;
const sharedWithPersonal=(state,personal,revision)=>({...state,days:personal.days,preferences:personal.preferences,revision,lastSavedAt:dashboardSavedAt(state,personal)});
async function stateRequest(request,env,url,user){
  try{
    if(request.method==='GET'){
      const personal=await readPersonal(env,user);
      for(let attempt=0;attempt<3;attempt++){
        const {object,state,revision}=await groupReadObject(env);
        const committed=prepareSharedState(state)?await groupWriteObject(env,object,state):revision;
        if(committed)return groupReply(sharedWithPersonal(state,personal,committed));
      }
      return stateConflict();
    }
    if(request.method==='PUT'){
      if(request.headers.get('Origin')!==url.origin)return new Response('Forbidden',{status:403});
      const text=await request.text();
      if(text.length>6000000)return new Response('Too large',{status:413});
      const input=JSON.parse(text);
      if(!Array.isArray(input.groups)||(input.groups.length<1&&env.ROTA_REQUIRE_DATA!=='1')||input.groups.length>10000||!validDays(input.days))return new Response('Invalid',{status:400});
      for(let attempt=0;attempt<3;attempt++){
        const {object,state,revision}=await groupReadObject(env);
        const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
        const hasBase=Array.isArray(input.base?.groups);
        if(!hasBase&&input.revision!==revision)return stateConflict();
        const byId=new Map(state.groups.map(group=>[group.id,group]));
        const indexed=rows=>new Map(rows.filter(group=>group&&Number.isSafeInteger(group.id)&&group.id>0).map(group=>[group.id,group]));
        const incoming=indexed(input.groups),base=hasBase?indexed(input.base.groups):byId;
        if(incoming.size!==input.groups.length||hasBase&&base.size!==input.base.groups.length||[...base.keys()].some(id=>!incoming.has(id)))return stateConflict();
        const groups=[...state.groups],idMap={},linkChanges=[];
        for(const record of incoming.values()){
          const original=base.get(record.id),current=byId.get(record.id);
          if(original){
            if(original.hotelImportsMigrated!==true&&(!equal(record.route,original.route)||!equal(record.operationalPlan?.hotels,original.operationalPlan?.hotels)))return groupReply({error:"Eski otel arşivinin taşınması bekleniyor; oteller henüz değiştirilemez."},422);
            const intent=guardGroupEdit(original,record);
            if(!intent)return guardInvalid();
            const keys=['guides','vehicle','notes','itinerary','checks'];
            const modified=keys.filter(key=>!equal(intent[key],original[key]));
            const hotelChanged=!equal(intent.operationalPlan?.hotels,original.operationalPlan?.hotels)||!equal(intent.route,original.route);
            if(!modified.length&&!hotelChanged)continue;
            if(!current)return stateConflict();
            const next={...current};
            for(const key of modified){
              if(!equal(current[key],original[key])&&!equal(current[key],intent[key]))return stateConflict();
              if(key==='guides'){groupSetGuide(next,intent.guides);delete next.guideConflict;}else next[key]=intent[key];
            }
            if(hotelChanged){
              if(current.hotelImportsMigrated!==true)return groupReply({error:'Eski otel arşivinin taşınması bekleniyor; oteller henüz değiştirilemez.'},422);
              if(!equal(current.operationalPlan?.hotels,original.operationalPlan?.hotels)&&!equal(current.operationalPlan?.hotels,intent.operationalPlan?.hotels))return stateConflict();
              next.operationalPlan={...current.operationalPlan,hotels:intent.operationalPlan?.hotels||[]};next.route=groupRouteView(next);
            }
            linkChanges.push(...linkedFlightChanges(current,next));groupTrackSheetEdit(current,next);groups[groups.findIndex(g=>g.id===current.id)]=next;
          }else{
            const next=guardNewGroup(record);
            if(!next)return guardInvalid();
            if(groupCodeClash(next,groups))return groupReply({error:'Bu grup kodu aynı tarihlerde zaten kayıtlı.'},409);
            const id=groupNextId(state);idMap[record.id]=id;next.id=id;groups.push(next);
          }
        }
        const review=linkedFlightDecision(input,linkChanges);if(review)return review;
        if(input.linkReview&&input.linkDecision==='update'&&JSON.stringify(input.linkChanges)===JSON.stringify(linkChanges))for(const g of groups)linkedFlightApply(g,linkChanges.filter(c=>c.groupId===g.id));
        const storedItems=state.workItems??(env.ROTA_REQUIRE_DATA==='1'?[]:initialWorkItems());
        let workItems=storedItems;
        if(Array.isArray(input.workItems)){
          if(!equal(input.workItems,storedItems)&&!guardWorkItems(input.workItems))return guardInvalid();
          if(hasBase&&Object.hasOwn(input.base,'workItems')){
            if(!equal(input.workItems,input.base.workItems)){
              if(!equal(storedItems,input.base.workItems)&&!equal(storedItems,input.workItems))return stateConflict();
              workItems=input.workItems;
            }
          }else if(input.revision===revision||equal(input.workItems,storedItems))workItems=input.workItems;
          else return stateConflict();
        }
        if(!Object.values(input.days).every(day=>guardBounded(day)))return guardInvalid();
        const shared={...state,groups,workItems};
        const changed=JSON.stringify(state)!==JSON.stringify(shared);
        if(changed)assertStoreSize(sharedStoreText(shared));
        const personal=await writePersonal(env,user,input,input.base);
        if(!personal)return stateConflict();
        const committed=changed?await groupWriteObject(env,object,shared):revision;
        if(!committed){if(hasBase)continue;return stateConflict();}
        return groupReply({ok:true,revision:committed,nextGroupId:shared.nextGroupId,idMap,groups:shared.groups,workItems:shared.workItems,days:personal.days,preferences:personal.preferences,lastSavedAt:dashboardSavedAt(shared,personal)});
      }
      return stateConflict();
    }
    return new Response('Method not allowed',{status:405});
  }catch(error){if(error?.message===STORE_ERROR)return groupReply({error:STORE_ERROR},413);console.error('Shared state unavailable',error?.name||'Error');return new Response('Storage unavailable',{status:503})}
}

// Built-in files are stored as text; each is decoded once.
const rotaDecoded=new Map();
function rotaBytes(text){
  if(!rotaDecoded.has(text))rotaDecoded.set(text,Uint8Array.from(atob(text),c=>c.charCodeAt(0)));
  return rotaDecoded.get(text);
}
async function rotaFetch(request,env){
  env={...env,groupMigrationBudget:{remaining:200,read:request.method==='GET'}};
  const url=new URL(request.url),user=requestUser(request);
  if(!user){
    if(url.pathname.startsWith('/api/'))return teamReply({error:'Devam etmek için oturum aç.'},401);
    return teamHTML('<!doctype html><html lang="tr"><meta charset="utf-8"><title>Rota giriş</title><p>Bu demo bağlantısı için erişim gerekiyor.</p></html>',401);
  }
  let identity;
  try{identity=await teamContext(env,user);}catch{return teamReply({error:'Ekip yetkileri şu anda doğrulanamıyor.'},503);}
  identity={...identity,realData:env.ROTA_REQUIRE_DATA==='1',accounts:env.ROTA_ACCOUNTS==='1',agencyName:env.ROTA_AGENCY_NAME||''};
  if(identity.role==='unconfigured')return teamReply({error:'Ekip yetkileri yapılandırılmadı.'},503);
  if(!['owner','operator','guide'].includes(identity.role))return teamReply({error:teamNoAccess},403);
  if(env.ROTA_REQUIRE_DATA==='1'&&!url.pathname.startsWith('/assets/')&&url.pathname!=='/api/account'){
    // A page only needs to know that the record is there; an address that answers with data reads it anyway.
    const found=url.pathname.startsWith('/api/')?await env.BUCKET.get('operations-v1.json'):await env.BUCKET.has('operations-v1.json');
    if(!found)return groupReply({error:'Ortak grup kaydı bulunamadı. Gerçek veri modunda örnek kayıt oluşturulmaz; önce doğrulanmış yedeği yükleyin.'},503);
  }
  if(!url.pathname.startsWith('/assets/')){
    // Read per request: one running copy of the program serves several agencies.
    const {stored}=await catalogRead(env);
    env.catalog=rotaCatalogFull(stored);identity.agencyName=env.catalog.agencyName||identity.agencyName;
    if(identity.role!=='guide')identity.catalogStored=stored;
  }
  if(['/api/team','/api/team-inbox','/api/guide'].includes(url.pathname))return handleTeam(request,env,url,user,identity);
  if(url.pathname==='/api/guide-sales')return guideSalesRequest(request,env,url,user,identity);
  if(url.pathname==='/api/account')return request.method!=='GET'?teamReply({error:'İşlem desteklenmiyor.'},405):teamReply({signedIn:true,displayName:user.displayName,email:user.email,role:identity.role,accounts:identity.accounts});
  const asset=rotaAsset(request);if(asset)return asset;
  if(url.pathname==='/hesabim'&&identity.accounts)return request.method==='GET'?rotaUnifiedView(ACCOUNT_HTML,url,identity):teamReply({error:'İşlem desteklenmiyor.'},405);
  if(identity.role==='guide'){
    if(['/rehber','/rehber/gruplar','/rehber/satislar','/rehber/bildirimler'].includes(url.pathname)&&request.method==='GET')return rotaUnifiedView(TODAY_HTML,url,identity);
    if(url.pathname==='/'&&request.method==='GET')return Response.redirect(new URL('/rehber',url),302);
    if(Object.hasOwn(INSTALL_ICONS,url.pathname))return rotaInstallRequest(request,url);
    return teamReply({error:teamNoAccess},403);
  }
  if(url.pathname==='/ekip'&&identity.role==='owner'||url.pathname==='/saha-gelen')return rotaUnifiedView(TEAM_HTML,url,identity);
  if(url.pathname==='/ekip'||/^\/rehber(?:\/|$)/.test(url.pathname))return teamReply({error:teamNoAccess},403);
  if(url.pathname==='/telefon-kurulum'&&request.method==='GET')return rotaUnifiedView(INSTALL_HTML,url,identity);
  if(['/telefon-kurulum','/rota.webmanifest','/rota-icon-180.png','/rota-icon-192.png','/rota-icon-512.png'].includes(url.pathname))return rotaInstallRequest(request,url);
  if(url.pathname==='/api/edit-history')return editHistoryRequest(request,env,url);
  if(url.pathname==='/api/operation-history')return operationHistoryRequest(request,env,identity);
  if(url.pathname==='/islem-gecmisi')return request.method==='GET'?rotaUnifiedView(OPERATION_HISTORY_HTML,url,identity):teamReply({error:'Bu ekran salt okunur.'},405);
  if(url.pathname==='/kisisel'&&request.method==='GET')return rotaUnifiedView(PERSONAL_TOOLS_HTML,url,identity);
  if(url.pathname==='/eksikler'&&request.method==='GET')return rotaUnifiedView(CHECK_HTML,url,identity);
  if(url.pathname==='/harita'&&request.method==='GET')return rotaUnifiedView(MAP_HTML,url,identity);
  if(url.pathname==='/musteri-sayfasi'&&request.method==='GET')return rotaUnifiedView(SHARE_HTML,url,identity);
  if(url.pathname==='/api/share')return shareRequest(request,env,url,identity);
  if(url.pathname==='/program'&&request.method==='GET')return sharePage();
  if(url.pathname==='/raporlar'&&request.method==='GET')return rotaUnifiedView(REPORTS_HTML,url,identity);
  if(url.pathname==='/api/reports')return reportRequest(request,env,url);
  if(url.pathname==='/api/map')return mapRequest(request,env,url);
  if(url.pathname==='/api/check')return checkRequest(request,env,url);
  if(url.pathname==='/api/groups'||url.pathname==='/api/groups/trash'||url.pathname==='/api/groups/bulk'||url.pathname==='/api/groups/import'||url.pathname==='/api/groups/regions'||/^\/api\/groups\/\d+(?:\/(?:preparation|operations|review))?$/.test(url.pathname))return groupsRequest(request,env,url,user,identity);
  if(request.method==='GET'&&['/gruplar','/gruplar/'].includes(url.pathname)&&url.searchParams.has('view')){
    url.pathname='/gruplar';url.searchParams.delete('view');url.searchParams.delete('klasik');return Response.redirect(url,302);
  }
  if((url.pathname==='/gruplar'||url.pathname==='/gruplar/'||url.pathname==='/gruplar/yeni'||/^\/gruplar\/\d+$/.test(url.pathname))&&request.method==='GET')return rotaUnifiedView(GROUPS_HTML,url,identity);
  if(url.pathname==='/api/rota-personal-tools')return rotaPersonalTools(request,env,url,user,identity);
  if(url.pathname==='/operasyon-asistani'&&request.method==='GET')return rotaUnifiedView(ASSISTANT_HTML,url,identity);
  if(url.pathname==='/api/rota-assistant')return rotaAssistantRequest(request,env,url,user,identity);
  if(url.pathname==='/geri-bildirim'&&request.method==='GET')return rotaUnifiedView(FEEDBACK_HTML,url,identity);
  if(['/api/group-feedback','/api/rota-notices'].includes(url.pathname))return feedbackRequest(request,env,url,user,identity);
  if(url.pathname==='/grup-finans'&&request.method==='GET')return rotaUnifiedView(FINANCE_HTML,url,identity);
  if(url.pathname==='/api/group-finance')return financeRequest(request,env,url,user,identity);
  if(url.pathname==='/api/group-sales')return salesRequest(request,env,url,user,identity);
  if(url.pathname==='/api/group-profit')return profitRequest(request,env,url,user,identity);
  if(url.pathname==='/api/group-costs')return costsRequest(request,env,url,user,identity);
  if(url.pathname==='/grup-excel'&&request.method==='GET')return rotaUnifiedView(GROUP_IMPORT_HTML,url,identity);
  if(url.pathname==='/grup-program-excel'&&request.method==='GET')return rotaUnifiedView(GROUP_EXCEL_HTML,url,identity);
  if(url.pathname==='/kontratlar'&&request.method==='GET')return rotaUnifiedView(CONTRACTS_HTML,url,identity);
  if(url.pathname==='/bolge-excel'&&request.method==='GET')return rotaUnifiedView(REGION_EXCEL_HTML,url,identity);
  if(url.pathname==='/api/catalog')return catalogRequest(request,env,url,identity);
  if(url.pathname==='/rezervasyonlar'&&request.method==='GET')return rotaUnifiedView(BOOKINGS_HTML,url,identity);
  if(url.pathname==='/api/bookings')return bookingsRequest(request,env,url,user,identity);
  if(url.pathname==='/api/contracts')return contractsRequest(request,env,url,user,identity);
  if(url.pathname==='/api/group-import')return groupImportRequest(request,env,url,user,identity);
  if(url.pathname==='/belgeler'&&request.method==='GET')return rotaUnifiedView(DOCS_HTML,url,identity);
  if(url.pathname==='/api/documents')return documentsRequest(request,env,url,user,identity);
  if(request.method==='GET'&&['/opsiyonel-turlar','/opsiyonel-turlar/'].includes(url.pathname)){
    url.pathname='/bolge-girisi';const open=env.catalog.tours.filter(t=>!t.off),wanted=url.searchParams.get('tur')||'chios',tour=open.find(t=>t.id===wanted)||open[0];
    if(tour)url.searchParams.set('tur',tour.id);else url.searchParams.delete('tur');
    return Response.redirect(url,302);
  }
  if(url.pathname==='/api/operations-calendar/restaurant')return calendarRestaurantRequest(request,env,url,user,identity);
  if(url.pathname==='/api/operations-calendar')return calendarRequest(request,env,url);
  if(url.pathname==='/api/confirmations')return confirmationsRequest(request,env,url);
  if(url.pathname==='/api/monthly-program')return monthlyProgramRequest(request,env);
  if(url.pathname==='/api/field')return fieldRequest(request,env,url,user);
  if(url.pathname==='/api/handover')return handoverRequest(request,env,url);
  if(url.pathname==='/api/fleet')return fleetRequest(request,env,url,user,identity);
  if(url.pathname==='/api/transfers')return transferState(request,env,url);
  if(url.pathname==='/api/projects')return projectState(request,env,url);
  if(url.pathname==='/api/preferences')return preferencesRequest(request,env,url,user);
  if(url.pathname==='/api/state')return stateRequest(request,env,url,user);
  if(url.pathname.startsWith('/api/'))return groupReply({error:'Adres bulunamadı.'},404);
  if(['/', '/operasyon','/bolge-girisi','/transferler','/arac','/ayarlar','/is-takibi'].includes(url.pathname.replace(/\/$/,'')||'/'))return rotaUnifiedView(HTML,url,identity);
  return new Response('<!doctype html><html lang="tr"><meta charset="utf-8"><title>404 · Rota</title><p>Sayfa bulunamadı.</p><a href="/">Ana sayfa</a></html>',{status:404,headers:{'Content-Type':'text/html; charset=utf-8'}});
}

// Every object write, including the older APIs, goes through the same UTF-8 limit.
const STORE_WARN=1500000,STORE_STOP=1900000;
const STORE_ERROR='Kayıt 1,9 MB sınırını aşıyor. Eski kayıt korunuyor; veri deposunu küçültmeden kayıt yapılamaz.';
function storeBytes(text){return new TextEncoder().encode(text).byteLength;}
function assertStoreSize(text){if(storeBytes(text)>STORE_STOP)throw new RangeError(STORE_ERROR);}
function sharedStoreText(state){return JSON.stringify({...state,lastSavedAt:new Date().toISOString(),groups:state.groups.map(groupStoredSources)});}
export default {async fetch(request,env){
  const required=env.ROTA_REQUIRE_DATA==='1'||(typeof process!=='undefined'&&process.env?.ROTA_REQUIRE_DATA==='1');
  let warning=false,blocked=false;
  const underlying=env.BUCKET;
  const observe=text=>{if(storeBytes(text)>STORE_WARN)warning=true;return text;};
  // Each record is read once per request. Any write, also a refused one, drops what was read, so a retry sees the newest record.
  const reads=new Map();
  const read=key=>{
    if(!reads.has(key)){const job=underlying.get(key);reads.set(key,job);job.catch(()=>{if(reads.get(key)===job)reads.delete(key);});}
    return reads.get(key);
  };
  const guarded={
    async get(key){const obj=await read(key);return obj?{...obj,etag:obj.etag,text:async()=>observe(await obj.text())}:null;},
    has:async key=>underlying.has?underlying.has(key):!!await read(key),
    async put(key,value,options){reads.clear();try{return await write(key,value,options);}finally{reads.clear();}}
  };
  const write=async(key,value,options)=>{
    observe(value);if(storeBytes(value)>STORE_STOP){blocked=true;throw new RangeError(STORE_ERROR);}return underlying.put(key,value,options);
  };
  let result;
  try{result=await rotaFetch(request,{...env,BUCKET:guarded,ROTA_REQUIRE_DATA:required?'1':env.ROTA_REQUIRE_DATA});}
  catch(error){console.error('Rota request unavailable',error?.name||'Error');result=groupReply({error:'Kayıtlara şu anda erişilemiyor.'},503);}
  if(blocked)result=groupReply({error:STORE_ERROR},413);
  if(warning&&teamEmail(request.headers.get('x-rota-internal-user-email'))===teamEmail(env.ROTA_TEAM_OWNER_EMAIL)){
    const headers=new Headers(result.headers);headers.set('X-Rota-Storage-Warning','1');return new Response(result.body,{status:result.status,headers});
  }
  return result;
}};
// An address that carries the current content key never changes, so the browser may keep the file. Any other address is asked for again.
function assetResponse(url,body,type){
  const kept=url.searchParams.get('v')===ROTA_ASSET_KEYS[url.pathname];
  return new Response(body,{headers:{'Content-Type':type,'Cache-Control':kept?'private, max-age=31536000, immutable':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
// The program's own files: no record is in them, so they need neither the database nor the team list.
export function rotaAsset(request){
  const url=new URL(request.url),path=url.pathname;
  if(request.method!=='GET'||!path.startsWith('/assets/'))return null;
  if(path==='/assets/tokens.css')return assetResponse(url,TOKEN_CSS,'text/css; charset=utf-8');
  const font=path.match(/^\/assets\/(figtree-latin(?:-ext)?)\.woff2$/);
  if(font)return new Response(rotaBytes(ROTA_FONTS[font[1]]),{headers:{'Content-Type':'font/woff2','Cache-Control':'private, max-age=31536000, immutable','X-Content-Type-Options':'nosniff'}});
  if(Object.hasOwn(ROTA_LANDSCAPES,path))return assetResponse(url,rotaBytes(ROTA_LANDSCAPES[path]),'image/webp');
  if(path==='/assets/unified.css')return assetResponse(url,UNIFIED_CSS,'text/css; charset=utf-8');
  if(Object.hasOwn(ROTA_WORD_FILES,path))return assetResponse(url,ROTA_WORD_FILES[path],'text/javascript; charset=utf-8');
  if(path==='/assets/unified.js')return assetResponse(url,UNIFIED_JS,'text/javascript; charset=utf-8');
  return null;
}
export const assetAddresses=html=>html.replace(/\/assets\/[a-z-]+\.(?:css|js|webp)(?!\?)/g,path=>ROTA_ASSET_KEYS[path]?path+'?v='+ROTA_ASSET_KEYS[path]:path);
