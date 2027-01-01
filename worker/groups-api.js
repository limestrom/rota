function groupReply(value,status=200,headers={}){return Response.json(value,{status,headers:{'Cache-Control':'no-store',...headers}})}
function groupOrigin(request,url){return request.headers.get('Origin')===url.origin}
async function groupReadObject(env,attempt=0,budget=env.groupMigrationBudget||{remaining:200,read:true}){
  const object=await env.BUCKET.get('operations-v1.json');
  if(!object&&env.ROTA_REQUIRE_DATA==='1')throw Error('Ortak grup kaydı bulunamadı.');
  const state=object?JSON.parse(await object.text()):{groups:demoSeed(),workItems:initialWorkItems()};
  if(!Array.isArray(state.groups))throw Error('Invalid shared plan data');
  // Migrate legacy records before any reader can use positional flight IDs.
  // An existing store is upgraded using its revision; fresh demo seeds are initialized
  // on their first shared write (a read-only demo store also remains readable).
  let migrated=false;
  for(const group of state.groups){
    if(groupUpgradeSources(group))migrated=true;
    const flights=group.operationalPlan?.flights;
    if(!Array.isArray(flights))continue;
    // Reserve every existing valid identity before allocating missing ones.
    const counts=new Map(),issues=[];
    for(const [index,flight] of flights.entries()){
      if(!flight||typeof flight!=='object'||Array.isArray(flight)){
        issues.push({row:index+1,reason:'invalid'});continue;
      }
      if(typeof flight.id==='number'&&Number.isSafeInteger(flight.id)&&groupFlightId(String(flight.id))){
        flight.id=String(flight.id);migrated=true;
      }
      if(flight.id==null||flight.id==='')continue;
      if(!groupFlightId(flight.id)){issues.push({row:index+1,reason:'invalid'});continue;}
      counts.set(flight.id,(counts.get(flight.id)||0)+1);
    }
    for(const [index,flight] of flights.entries()){
      if(!flight||typeof flight!=='object'||Array.isArray(flight))continue;
      if(flight.id==null||flight.id===''){
        let id=String(index+1);
        if(counts.has(id))do{id=crypto.randomUUID()}while(counts.has(id));
        flight.id=id;counts.set(id,1);migrated=true;
      }else if(counts.get(flight.id)>1)issues.push({row:index+1,reason:'duplicate'});
    }
    // Keep the original ambiguous IDs and quarantine linked transfers for this group.
    // Do not auto-clear the flag on an unrelated edit or guess which duplicate owns an assignment.
    if(issues.length&&!group.flightIdentityReview){
      group.flightIdentityReview={issues};migrated=true;
      console.error('Group flight identities require review');
    }
  }
  // Previous Excel hotel imports are historical after a one-time merge into the plan.
  // Read in bounded batches and isolate an unavailable archive to its own group.
  const pending=state.groups.filter(g=>g.hotelImportsMigrated!==true).sort((a,b)=>Number(!!a.hotelImportReview)-Number(!!b.hotelImportReview)).slice(0,object&&!budget.read?0:budget.remaining);
  budget.remaining-=pending.length;
  for(let i=0;i<pending.length;i+=20){
    const results=await Promise.all(pending.slice(i,i+20).map(g=>groupMigrateHotelImports(env,g)));
    if(results.some(Boolean))migrated=true;
  }
  if(!Number.isSafeInteger(state.nextGroupId)||state.nextGroupId<1){
    const [team,transfers]=await Promise.all([readTeam(env),env.BUCKET.get('rota-transfers-v1.json')]);
    const raw=transfers?JSON.parse(await transfers.text()):[];
    const book=Array.isArray(raw)?{items:raw,history:[]}:raw;
    if(!Array.isArray(book.items)||!Array.isArray(book.history))throw Error('Invalid transfer store');
    const historicalIds=book.history.flatMap(row=>{
      const linked=String(row.id||'').match(/^flight-(\d+)-/);
      return [row.groupId,linked?.[1],...(row.changes||[]).filter(change=>change[0]==='groupId').flatMap(change=>change.slice(1))];
    });
    migrated=true;
    state.nextGroupId=groupIdFloor(state,[
      ...team.state.members.flatMap(member=>member.groups),
      ...team.state.papers.map(row=>row.groupId),...team.state.reports.map(row=>row.groupId),
      ...book.items.flatMap(row=>[row.groupId,String(row.id||'').match(/^flight-(\d+)-/)?.[1]]),...historicalIds
    ]);
  }
  if(migrated&&object){
    const saved=await groupWriteObject(env,object,state,true);
    if(saved)return {object:{etag:saved},state,revision:saved};
    if(attempt<2)return groupReadObject(env,attempt+1,budget);
    throw Error('Shared identity migration conflict');
  }
  return {object,state,revision:object?.etag||'new'};
}
async function groupWriteObject(env,object,state,migration=false){
  if(!migration)state.lastSavedAt=new Date().toISOString();
  const stored=value=>JSON.stringify({...value,groups:value.groups.map(groupStoredSources)});
  const start=object||env.ROTA_REQUIRE_DATA==='1'?undefined:stored((await groupReadObject(env)).state);
  const result=await env.BUCKET.put('operations-v1.json',stored(state),{start,onlyIf:object?{etagMatches:object.etag}:{etagDoesNotMatch:'*'}});
  return result?.etag||null;
}
function groupIdFloor(state,extra=[]){
  const ids=[...state.groups.flatMap(g=>[g.id,g.parentId]),...(state.regionEntries||[]).map(row=>row.groupId),...extra];
  const max=ids.reduce((n,id)=>Number.isSafeInteger(Number(id))&&Number(id)>n?Number(id):n,0);
  const floor=Math.max(max+1,Number.isSafeInteger(state.nextGroupId)?state.nextGroupId:1);
  if(!Number.isSafeInteger(floor)||floor<1)throw Error('Group identity limit reached');
  return floor;
}
function groupNextId(state){
  const id=groupIdFloor(state);
  if(id>=Number.MAX_SAFE_INTEGER)throw Error('Group identity limit reached');
  state.nextGroupId=id+1;
  return id;
}
function groupFlightId(id){return typeof id==='string'&&(/^[1-9]\d{0,14}$/.test(id)||/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));}
function groupActor(user){return String(user.displayName||user.email||'Kullanıcı').slice(0,120)}
function groupBodySize(text,limit=15000){return text.length<=limit}
function groupPublic(groups){const relations=groupRelations(groups);return groups.filter(item=>item&&Number.isSafeInteger(Number(item.id))).map(item=>groupDerived(item,groups,relations))}
// Names of the office accounts, to choose who looks after a group. Guides and people without an account are left out.
async function groupPeople(env){
  if(!env.ROTA_PEOPLE)return [];
  try{
    const [people,{state}]=await Promise.all([env.ROTA_PEOPLE(),readTeam(env)]),owner=teamEmail(env.ROTA_TEAM_OWNER_EMAIL),office=new Set([owner,...state.members.filter(m=>m.role==='operator'||m.role==='owner').map(m=>m.email)]);
    return [...new Set(people.filter(p=>office.has(p.email)).map(p=>groupText(p.name,120)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'tr'));
  }catch{return [];}
}
function groupOptions(groups,catalog){
  const unique=key=>[...new Set(groups.map(item=>String(item[key]||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'tr'));
  return {branches:unique('branch'),markets:unique('market'),countries:unique('country'),responsibles:unique('responsible'),types:rotaChoices(catalog,'groupTypes').map(([id])=>id),statuses:groupStatuses};
}
function groupPlanText(value,max){return typeof value==='string'&&value.trim().length<=max?value.trim():null}
function groupPlanDate(value,optional=false){if(optional&&!value)return '';return groupDate(value)}
function groupNormalizePlan(raw,catalog=null){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  const specs={hotels:{limit:80,fields:{hotel:180,city:100,supplier:180,board:40,confirmation:100,status:30,note:500},dates:['checkIn','checkOut'],numbers:['pax'],rooms:true},
    flights:{limit:160,fields:{kind:20,flight:30,time:5,from:180,to:180,greeter:500,note:300},optional:{pnr:20,otherTime:5},dates:['date'],numbers:['pax']},
    days:{limit:500,fields:{linkId:80,time:5,type:30,meal:30,title:180,location:180,note:500},optional:{menu:180},counts:['pax'],dates:['date']},
    optionalTours:{limit:160,fields:{linkId:80,name:180,time:5,location:180,currency:8,note:300},dates:['date'],numbers:['price'],arrays:{purchasers:300}}};
  const out={};
  for(const [collection,spec] of Object.entries(specs)){
    const rows=raw[collection]??[];
    if(!Array.isArray(rows)||rows.length>spec.limit)return null;
    out[collection]=[];
    const flightIds=new Set();
    for(const row of rows){
      if(!row||typeof row!=='object'||Array.isArray(row))return null;
      const next={};
      if(collection==='flights'){
        const id=row.id==null||row.id===''?crypto.randomUUID():row.id;
        if(!groupFlightId(id)||flightIds.has(id))return null;
        flightIds.add(id);next.id=id;
      }
      for(const [key,max] of Object.entries(spec.fields||{})){const value=groupPlanText(row[key]??'',max);if(value===null)return null;next[key]=value;}
      // Later fields are written only when filled, so that older records stay byte for byte the same.
      for(const [key,max] of Object.entries(spec.optional||{})){const value=groupPlanText(row[key]??'',max);if(value===null)return null;if(value)next[key]=value;}
      for(const key of spec.counts||[]){const value=groupInteger(row[key]||0,0,9999);if(value===null)return null;if(value)next[key]=value;}
      if(spec.rooms&&row.rooms!=null){const rooms=groupRooms(row.rooms);if(!rooms)return null;if(Object.values(rooms).some(Boolean))next.rooms=rooms;}
      if(next.otherTime&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(next.otherTime))return null;
      for(const key of spec.dates||[]){const value=groupPlanDate(row[key],true);if(value===null)return null;next[key]=value;}
      for(const key of spec.numbers||[]){const value=row[key]===''||row[key]==null?0:Number(row[key]);if(!Number.isFinite(value)||value<0||value>9999)return null;next[key]=value;}
      if(collection==='hotels'&&next.checkIn&&next.checkOut&&next.checkOut<next.checkIn)return null;
      if(collection==='hotels'&&next.status&&!['Taslak','Onay bekliyor','Onaylı','İptal'].includes(next.status))return null;
      if(collection==='flights'&&next.kind&&!['Geliş','Dönüş','İç hat'].includes(next.kind))return null;
      if(collection==='optionalTours'){
        if(!Array.isArray(row.purchasers)||row.purchasers.length>300)return null;
        const names=row.purchasers.map(value=>groupPlanText(value,140));
        if(names.some(value=>value===null))return null;
        next.purchasers=names.filter(Boolean);
        if(next.currency&&!/^[A-Z]{3}$/.test(next.currency))return null;
      }
      if(collection==='days'&&next.type&&catalog&&!rotaHas(catalog,'dayTypes',next.type))return null;
      if(collection==='days'&&next.meal&&!['Kahvaltı','Öğle yemeği','Akşam yemeği'].includes(next.meal))return null;
      out[collection].push(next);
    }
  }
  return out;
}
const groupEditorFields=['name','displayName','agency','branch','quoteRef','market','country','groupType','status','arrival','departure','responsible','guides','language','parentId','isMain','notes','operationType','roomCategory','pax','actualPax','paxBreakdown','rooms','archived'];
const groupPlanSections=['hotels','flights','days','optionalTours'];
async function groupEditorWrite(env,id,input,isPlan,actor,now){
  const keys=isPlan?groupPlanSections:groupEditorFields,base=input.base;
  const hasBase=base&&typeof base==='object'&&!Array.isArray(base)&&keys.every(key=>Object.hasOwn(base,key));
  const plan=isPlan?groupNormalizePlan(input.plan,env.catalog):null;
  if(isPlan&&(!plan||JSON.stringify(input.plan).length>750000))return groupReply({error:'Operasyon planındaki tarihleri, alanları ve kayıt sayısını kontrol et.'},400);
  for(let attempt=0;attempt<3;attempt++){
    const {object,state,revision}=await groupReadObject(env);
    const index=state.groups.findIndex(item=>Number(item.id)===id);
    if(index<0)return hasBase?groupReply({error:'Grup artık bulunamıyor. Bu ekrandaki taslak korundu.',conflict:true},409):groupReply({error:'Grup bulunamadı.'},404);
    const current=state.groups[index],derived=groupDerived(current,state.groups);
    if(hasBase){
      const values=isPlan?derived.operationalPlan||{}:derived;
      const fields=keys.filter(key=>JSON.stringify(base[key])!==JSON.stringify(values[key]??(isPlan?[]:null)));
      if(fields.length)return groupReply({error:'Bu kayıttaki bazı alanlar değişti. Bu ekrandaki taslak korundu.',conflict:true,fields,revision},409);
    }else if(String(input.revision||'')!==revision){
      return groupReply({error:'Grup listesi güncellendi. Bu ekrandaki taslak korunuyor.',conflict:true,revision},409);
    }
    if(isPlan){
      if(current.hotelImportsMigrated!==true){
        const before=groupNormalizePlan({hotels:current.operationalPlan?.hotels||[]});
        if(!before||JSON.stringify(plan.hotels)!==JSON.stringify(before.hotels))return groupReply({error:"Eski otel arşivinin taşınması bekleniyor; oteller henüz değiştirilemez."},422);
        plan.hotels=current.operationalPlan?.hotels||[];
      }
      if(current.flightIdentityReview&&JSON.stringify(plan.flights)!==JSON.stringify(current.operationalPlan?.flights||[]))return groupReply({error:'Uçuş kimlikleri kontrol gerekli. Mevcut transfer atamalarını korumak için uçuş değişiklikleri yapılamadı.'},422);
      const existingIds=new Set((current.operationalPlan?.flights||[]).map(f=>f.id));
      if(plan.flights.some(f=>/^\d+$/.test(f.id)&&!existingIds.has(f.id)))return groupReply({error:'Uçuş kimliği artık geçerli değil. Planı yenile.'},400);
      state.groups[index]={...current,operationalPlan:plan,updatedAt:now,updatedBy:actor};
    }else{
      const record=groupShape(input.group,{existing:current,actor,now,catalog:env.catalog});
      if(!record)return groupReply({error:'Zorunlu alanları, tarihleri, PAX ve oda sayılarını kontrol et.'},400);
      const identityChanged=groupCodeKey(current.name)!==groupCodeKey(record.name)||current.arrival!==record.arrival||current.departure!==record.departure;
      if(identityChanged&&groupCodeClash(record,state.groups,{ignoreId:id}))return groupReply({error:'Bu grup kodu aynı tarihlerde başka bir kayıtta kullanılıyor.'},409);
      const relationError=groupValidateRelations(record,state.groups,id);
      if(relationError)return groupReply({error:relationError},400);
      record.id=id;groupTrackSheetEdit(current,record);state.groups[index]=record;
    }
    const changes=linkedFlightChanges(current,state.groups[index]),review=linkedFlightDecision(input,changes);
    if(review)return review;
    if(input.linkReview&&input.linkDecision==='update'&&JSON.stringify(input.linkChanges)===JSON.stringify(changes))linkedFlightApply(state.groups[index],changes);
    const saved=await groupWriteObject(env,object,state);
    if(saved)return groupReply(isPlan?{ok:true,plan:state.groups[index].operationalPlan,revision:saved}:{ok:true,group:groupDerived(state.groups[index],state.groups),revision:saved});
    if(!hasBase)break;
  }
  return groupReply({error:'Kayıt sırasında arka arkaya güncelleme oldu. Taslağın duruyor; tekrar kaydetmeyi dene.',conflict:true},409);
}
// A new group from an existing one: same customer, passengers and rooms, other code and dates. Guide, vehicle, notes and bookings start empty.
function groupCopyOf(groups,input,catalog){
  const source=groups.find(item=>Number(item.id)===Number(input.copyFrom)),arrival=groupDate(input.group?.arrival);
  if(!source)return {error:'Kopyalanacak grup bulunamadı.',status:404};
  if(!arrival||!groupDate(source.arrival)||!groupDate(source.departure))return {error:'Yeni geliş tarihini kontrol et.',status:400};
  const days=groupCopyGap(source.arrival,arrival),parts=input.copyPlan===false?[]:['hotels','flights','restaurants','days','optionalTours'];
  const plan=groupNormalizePlan(groupCopyPlan(source.operationalPlan,days,parts),catalog);
  if(!plan)return {error:'Bu grubun planında geçersiz bir alan var. Planı kopyalamadan çoğaltabilirsin.',status:422};
  const keep=Object.fromEntries(['displayName','agency','branch','market','country','groupType','responsible','language','operationType','roomCategory','pax','paxBreakdown','rooms'].map(key=>[key,source[key]]));
  return {plan,group:{...keep,name:input.group.name,arrival,departure:groupCopyDay(source.departure,days),status:'Waiting',archived:false}};
}
const regionImportFields=['restaurant','pax','total','status'];
function regionImportAliases(name){
  return [...new Set([name,...String(name??'').split(/[\/|]/)].map(tiKey).filter(Boolean))];
}
function regionImportKey(id,date,region){return JSON.stringify([String(id),date,region]);}
function regionImportSampleKeys(env){
  const keys=new Set();
  for(const row of calendarSamples(env,'bolge'))for(const alias of regionImportAliases(row[1]))keys.add(regionImportKey(alias,row[0],row[6]));
  return keys;
}
function regionImportPlan(state,rows,mode,sheetKeys,catalog){
  const allowed=new Set(catalog.regions.map(region=>region.id));
  const manual=groupRegionEntries(state);
  const byKey=new Map(manual.map(row=>[regionImportKey(row.groupId,row.date,row.region),row]));
  const visible=new Map();
  for(const row of manual){
    const k=regionImportKey(tiKey(row.name),row.date,row.region);
    if(!visible.has(k))visible.set(k,new Set());
    visible.get(k).add(Number(row.groupId));
  }
  const groupIndex=new Map();
  for(const group of state.groups){
    if(!Number.isSafeInteger(Number(group?.id))||Number(group.id)<1||group.archived)continue;
    for(const alias of regionImportAliases(group.name)){
      if(!groupIndex.has(alias))groupIndex.set(alias,[]);
      groupIndex.get(alias).push(group);
    }
  }
  const plan=rows.map((row,index)=>{
    const result={index,state:'error',message:'',groupId:null,changes:[]};
    const fail=m=>({...result,message:m});
    const date=groupDate(row?.date),region=row?.region,code=groupPlanText(row?.name,165);
    if(!code||!date||!allowed.has(region))return fail('Grup kodu, hizmet tarihi veya bölge geçersiz.');
    const hits=groupIndex.get(tiKey(code))||[];
    const id=row.groupId;
    const selected=Number.isSafeInteger(id)?hits.find(g=>Number(g.id)===id):null;
    // A resolved ID is mandatory even for a unique hit. Legacy payloads cannot save.
    if(!selected)return fail(hits.length>1?'Birden fazla grup var. Doğru grubu seç.':'Etkin Rota grubu bulunamadı veya seçilmedi.');
    const groupId=Number(selected.id), key=regionImportKey(groupId,date,region);
    const vis=regionImportKey(tiKey(selected.name),date,region);
    result.groupId=groupId;result.key=key;result.visibleKey=vis;
    if([...visible.get(vis)||[]].some(i=>i!==groupId))return fail('Aynı kod ve tarihte başka gruba bağlı bir takvim kaydı var. Bu satır aktarılmadı.');
    const old=byKey.get(key);
    if(!old&&regionImportAliases(selected.name).some(alias=>sheetKeys.has(regionImportKey(alias,date,region))))return fail('Sheets’te eşleşen bir bölge kaydı var. Bu kaydı Bölge Girişi ekranında düzenle.');
    const next={};
    for(const field of regionImportFields){
      const v=row[field];
      if(v===null||v===undefined||(typeof v==='string'&&v.trim()==='')){
        next[field]=old?.[field]??(['pax','total'].includes(field)?null:'');continue;
      }
      if(field==='pax'||field==='total'){
        if(!(typeof v==='number'||typeof v==='string'&&/^\d+$/.test(v.trim()))||!Number.isSafeInteger(Number(v))||Number(v)<0||Number(v)>9999)return fail('PAX 0–9.999 arasında tam sayı olmalı.');
        next[field]=Number(v);
      }else{
        const value=groupPlanText(v,field==='restaurant'?100:72);
        if(value===null)return fail(field==='restaurant'?'Restoran adı en fazla 100 karakter olabilir.':'Durum / not en fazla 72 karakter olabilir.');
        next[field]=value;
      }
    }
    const changes=regionImportFields.flatMap(field=>{
      const before=old?.[field]??null,after=next[field]??null;
      return String(before??'')===String(after??'')?[]:[{field,before,after}];
    });
    const state=old?(changes.length?'update':'same'):'new';
    const value={...old,id:old?.id||'region-'+groupId+'-'+date+'-'+region,groupId,name:old?.storedName??old?.name??selected.name,date,region,...next,source:'excel'};
    delete value.storedName;delete value.displayName;
    return {...result,state,changes,value,eligible:state==='new'||state==='update'&&mode==='update'};
  });
  const counts=new Map(),visibleCounts=new Map();
  for(const row of plan)if(row.key){counts.set(row.key,(counts.get(row.key)||0)+1);visibleCounts.set(row.visibleKey,(visibleCounts.get(row.visibleKey)||0)+1);}
  return plan.map(row=>row.key&&(counts.get(row.key)>1||visibleCounts.get(row.visibleKey)>1)?{...row,state:'error',eligible:false,message:'Dosyada aynı kod, tarih ve bölge birden fazla satırda. Tek satıra indir.'}:row);
}
async function groupReviewRequest(request,env,url,user,identity,id){
  if(!['owner','operator'].includes(identity.role))return groupReply({error:teamNoAccess},403);
  const {object,state,revision}=await groupReadObject(env);
  const group=state.groups.find(g=>Number(g.id)===id);
  if(!group)return groupReply({error:'Grup bulunamadı.'},404);
  const flights=group.operationalPlan?.flights||[];
  const book=group.flightIdentityReview?await readTransferBook(env):null;
  const retired=new Set(group.flightRetiredTransferIds||[]);
  const hidden=book?book.book.items.filter(row=>String(row.id).startsWith('flight-'+id+'-')&&!retired.has(row.id)):[];
  // Previously approved assignments may exist only as an explicit snapshot until the transfer list is saved.
  if(book)for(const [flightId,row] of Object.entries(group.flightTransferRemaps||{})){
    const linkedId='flight-'+id+'-'+flightId;
    if(!retired.has(linkedId)&&!hidden.some(item=>item.id===linkedId))hidden.push({...row,id:linkedId});
  }
  const targets=flights.flatMap((f,index)=>f&&typeof f==='object'&&!Array.isArray(f)&&['Geliş','Dönüş'].includes(f.kind)&&transferDay(f.date)!==null&&/^([01]\d|2[0-3]):[0-5]\d$/.test(f.time||'')&&f.flight&&f.from&&f.to?[{index,label:['Satır '+(index+1),f.kind,f.date,f.time,f.flight,f.from,f.to].join(' · ')}]:[]);
  if(request.method==='GET')return groupReply({revision,transferRevision:book?.revision,hidden,targets});
  if(request.method!=='POST')return groupReply({error:'İşlem desteklenmiyor.'},405);
  if(!groupOrigin(request,url))return groupReply({error:'Güvenlik doğrulaması başarısız.'},403);
  const raw=await request.text();if(raw.length>250000)return groupReply({error:'Kontrol verisi çok büyük.'},413);
  let input;try{input=JSON.parse(raw)}catch{return groupReply({error:'Geçersiz kontrol verisi.'},400);}
  if(!input||typeof input!=='object'||Array.isArray(input))return groupReply({error:'Geçersiz kontrol verisi.'},400);
  if(input.revision!==revision)return groupReply({error:'Kayıt değişti; kontrolü yenile.',conflict:true},409);
  const kind=input.kind;
  if(!['hotelConflict','hotelImportConflicts','flightIdentityReview','guideConflict','sheetDateReview'].includes(kind)||!group[kind])return groupReply({error:'Kontrol bekleyen kayıt bulunamadı.'},422);
  const entry={kind,previous:structuredClone(group[kind]),at:new Date().toISOString(),actor:groupActor(user),actorId:user.id||user.email};
  let newGroup=null;
  if(kind==='sheetDateReview'){
    const review=group.sheetDateReview,start=groupDate(review.start),end=groupDate(review.end),name=String(review.name||'').trim();
    if(!start||!end||start>end||!name||!['date-changed','separate-group'].includes(input.decision))return groupReply({error:'Tarih kararını ve kaynak tarihlerini kontrol edin.'},422);
    const sameSource=g=>groupCodeKey(groupSheetBasis(g,'name'))===groupCodeKey(name)&&groupSheetBasis(g,'arrival')===start&&groupSheetBasis(g,'departure')===end;
    if(state.groups.some(g=>g!==group&&sameSource(g)))return groupReply({error:'Kaynak tarihleriyle başka bir grup zaten kayıtlı. Listeyi yenileyin.',conflict:true},409);
    entry.decision=input.decision;entry.oldDates={arrival:group.arrival,departure:group.departure};
    entry.sourceDates={arrival:start,departure:end};
    if(input.decision==='date-changed'){
      // Explicit approval changes only dates; other user-entered values and plan remain intact.
      group.arrival=start;group.departure=end;
      group.sheetBase={...group.sheetBase,name,arrival:start,departure:end};
      group.sheetOverrides={...group.sheetOverrides};group.sheetConflicts={...group.sheetConflicts};
      // Date approval is not an approval to overwrite untracked legacy manual fields.
      for(const field of groupSheetFields.filter(f=>!['name','arrival','departure'].includes(f))){
        const current=groupSheetValue(field,field==='guide'?groupGuideValue(group):group[field]);
        if(current!==''&&current!==null&&!Object.hasOwn(group.sheetBase,field)&&!group.sheetOverrides[field]){
          group.sheetOverrides[field]={basis:null};
        }
      }
      for(const field of ['arrival','departure']){delete group.sheetOverrides[field];delete group.sheetConflicts[field];}
    }else{
      // Older review records contain only the code and dates; do not guess missing source fields.
      const row={...review.source,name,start,end};
      newGroup=monthlySourceRecord(row,groupNextId(state));
      newGroup.reviewHistory=[{...entry,relatedGroupId:group.id}];
      entry.relatedGroupId=newGroup.id;state.groups.push(newGroup);
    }
    // The exact approved source identity now resolves unambiguously on subsequent reads.
    for(const other of state.groups)if(other!==group&&other.sheetDateReview&&groupCodeKey(other.sheetDateReview.name)===groupCodeKey(name)&&other.sheetDateReview.start===start&&other.sheetDateReview.end===end){
      other.reviewHistory=[...(other.reviewHistory||[]),{...entry,relatedGroupId:newGroup?.id||group.id,previous:structuredClone(other.sheetDateReview)}];delete other.sheetDateReview;
    }
  }
  if(kind==='flightIdentityReview'){
    if(input.transferRevision!==book.revision)return groupReply({error:'Transfer kayıtları değişti; kontrolü yenile.',conflict:true},409);
    const choices=input.choices;
    if(!choices||typeof choices!=='object'||Array.isArray(choices)||Object.keys(choices).length!==hidden.length||hidden.some(row=>!Object.hasOwn(choices,row.id)))return groupReply({error:'Her transfer için uçuş veya bağlama seçeneğini seç.'},422);
    const selected=Object.values(choices).filter(v=>v!==null);
    if(selected.some(v=>!Number.isInteger(v)||!targets.some(t=>t.index===v))||new Set(selected).size!==selected.length)return groupReply({error:'Her uçuşa en fazla bir transfer bağlanabilir.'},422);
    entry.flights=structuredClone(flights);
    const taken=new Set([...flights.map(f=>f?.id),...hidden.map(row=>row.id.slice(('flight-'+id+'-').length)),...retired].map(String));
    const nextFlights=flights.map(f=>{let id;do{id=crypto.randomUUID()}while(taken.has(id));taken.add(id);return f&&typeof f==='object'&&!Array.isArray(f)?{...f,id}:{id,kind:'',flight:'',date:'',time:'',from:'',to:'',greeter:'',note:'',pax:0};});
    entry.assignments=hidden.map(row=>({original:structuredClone(row),flightId:choices[row.id]===null?null:nextFlights[choices[row.id]].id,approvedFlight:choices[row.id]===null?null:structuredClone(nextFlights[choices[row.id]]),history:book.book.history.filter(h=>h.id===row.id)}));
    const remaps={};
    // Old remaps must not reappear after this explicit resolution.
    for(const assignment of entry.assignments)if(assignment.flightId)remaps[assignment.flightId]=assignment.original;
    group.flightTransferRemaps=remaps;
    group.flightRetiredTransferIds=[...retired,...hidden.map(row=>row.id)];
    group.operationalPlan={...group.operationalPlan,flights:nextFlights};
  }
  if(kind==='hotelConflict'||kind==='hotelImportConflicts')entry.active=structuredClone(group.operationalPlan?.hotels||[]);
  if(kind==='guideConflict')entry.active=groupGuideValue(group);
  group.reviewHistory=[...(group.reviewHistory||[]),entry];
  delete group[kind];
  group.updatedAt=entry.at;group.updatedBy=entry.actor;
  const saved=await groupWriteObject(env,object,state);
  return saved?groupReply({ok:true,revision:saved,group:groupDerived(group,state.groups),...(newGroup?{newGroup:groupDerived(newGroup,state.groups)}:{})}):groupReply({error:'Kayıt değişti; kontrolü yenile.',conflict:true},409);
}
async function groupsRequest(request,env,url,user,identity){
  try{
    const path=url.pathname,review=path.match(/^\/api\/groups\/(\d+)\/review$/),match=path.match(/^\/api\/groups\/(\d+)$/),planMatch=path.match(/^\/api\/groups\/(\d+)\/operations$/),prep=path.match(/^\/api\/groups\/(\d+)\/preparation$/),bulk=path==='/api/groups/bulk',importGroups=path==='/api/groups/import',regions=path==='/api/groups/regions';
    if(path==='/api/groups/trash')return await trashRequest(request,env,url,user,identity);
    if(review)return await groupReviewRequest(request,env,url,user,identity,Number(review[1]));
    if(request.method==='GET'&&path==='/api/groups'){
      const {state,revision}=await groupReadObject(env),groups=groupPublic(state.groups);
      return groupReply({groups,revision,options:groupOptions(groups,env.catalog),people:await groupPeople(env),role:identity.role});
    }
    if(request.method==='GET'&&regions){const {state,revision}=await groupReadObject(env);return groupReply({entries:groupRegionEntries(state),groups:state.groups.filter(g=>g&&!g.archived&&Number.isSafeInteger(Number(g.id))).map(({id,name,displayName,arrival,departure})=>({id,name,displayName,arrival,departure})),revision});}
    if(!groupOrigin(request,url))return groupReply({error:'Güvenlik doğrulaması başarısız.'},403);
    if(!['owner','operator'].includes(identity.role))return groupReply({error:teamNoAccess},403);
    const text=await request.text();
    if(!groupBodySize(text,planMatch?1502000:match?30000:importGroups||regions?750000:15000))return groupReply({error:'Gönderilen grup bilgisi çok büyük.'},413);
    const input=JSON.parse(text||'{}'),expected=String(input.revision||'');
    if(request.method==='PUT'&&(match||planMatch))return await groupEditorWrite(env,Number((match||planMatch)[1]),input,!!planMatch,groupActor(user),new Date().toISOString());
    const {object,state,revision}=await groupReadObject(env);
    if(expected!==revision)return groupReply({error:'Grup listesi başka bir kullanıcı tarafından güncellendi. Bu ekrandaki taslak kaydedilmedi.',revision,conflict:true},409);
    const actor=groupActor(user),now=new Date().toISOString();
    if(request.method==='POST'&&regions){
      if(!Array.isArray(input.rows)||!input.rows.length||input.rows.length>1000)return groupReply({error:'1–1.000 arası bölge giriş satırı aktarılabilir.'},400);
      const {action,mode}=input;
      if(!['preview','apply'].includes(action)||!['add','update'].includes(mode))return groupReply({error:'Bölge aktarım ekranını yenile ve dosyayı yeniden önizle.'},422);
      const sheetKeys=regionImportSampleKeys(env);
      const plan=regionImportPlan(state,input.rows,mode,sheetKeys,env.catalog);
      if(action==='preview')return groupReply({revision,rows:plan.map(({index,state,message,groupId,changes,eligible})=>({index,state,message,groupId,changes,eligible:!!eligible}))});
      if(plan.some(row=>!row.eligible))return groupReply({error:'Bir veya daha fazla satır artık aktarılamıyor. Hiçbir kayıt değişmedi; yeniden önizle.'},422);
      const incoming=plan.map(row=>({...row.value,updatedAt:now,updatedBy:actor}));
      const byKey=new Map((state.regionEntries||[]).map(row=>[row.groupId+'|'+row.date+'|'+row.region,row]));
      for(const row of incoming)byKey.set(row.groupId+'|'+row.date+'|'+row.region,row);
      state.regionEntries=[...byKey.values()];
      const cityByRegion=Object.fromEntries(env.catalog.regions.map(region=>[region.id,rotaNorm(region.city||region.name)]));
      const affected=new Set(incoming.map(row=>Number(row.groupId)));
      for(const group of state.groups){if(!affected.has(Number(group.id)))continue;const imported=state.regionEntries.filter(row=>Number(row.groupId)===Number(group.id)).map(row=>({id:row.id,type:'region',date:row.date,city:cityByRegion[row.region]||row.region,region:row.region,label:rotaName(env.catalog,'regions',row.region),restaurant:row.restaurant,pax:row.pax,total:row.total,status:row.status,source:'excel'}));const prior=Array.isArray(group.regionInfo?.entries)?group.regionInfo.entries.filter(row=>row.source!=='excel'):[];if(imported.length||prior.length)group.regionInfo={...(group.regionInfo||{}),entries:[...prior,...imported]};}
      const savedRevision=await groupWriteObject(env,object,state);if(!savedRevision)return groupReply({error:'Bölge kayıtları eşzamanlı değişti. Yenileyip tekrar dene.',conflict:true},409);
      return groupReply({ok:true,entries:groupRegionEntries(state),revision:savedRevision,added:plan.filter(row=>row.state==='new').length,updated:plan.filter(row=>row.state==='update').length});
    }
    if(request.method==='POST'&&importGroups){
      if(!Array.isArray(input.rows)||!input.rows.length||input.rows.length>500)return groupReply({error:'1–500 arası grup satırı aktarılabilir.'},400);
      const candidates=[],errors=[];
      for(const [index,raw] of input.rows.entries()){
        const record=groupShape(raw,{actor,now,catalog:env.catalog});
        if(!record){errors.push(index+1);continue;}
        if(groupCodeClash(record,[...state.groups,...candidates],{aliases:true})){errors.push(index+1);continue;}
        record.id=groupNextId(state);candidates.push(record);
      }
      if(errors.length)return groupReply({error:'Grup bilgileri geçersiz veya aynı tarihlerdeki mevcut kodlarla mükerrer. Satırları önizlemede düzeltip tekrar aktar.',rows:errors.slice(0,100)},422);
      state.groups.push(...candidates);
      const savedRevision=await groupWriteObject(env,object,state);
      if(!savedRevision)return groupReply({error:'Grup listesi eşzamanlı güncellendi. Önizlemeyi yenile.',conflict:true},409);
      return groupReply({ok:true,added:candidates.length,groups:groupPublic(candidates),revision:savedRevision});
    }
    if(request.method==='PUT'&&prep){
      const id=Number(prep[1]),index=state.groups.findIndex(item=>Number(item.id)===id);
      if(index<0)return groupReply({error:'Grup bulunamadı.'},404);
      const vehicle=groupPlanText(input.vehicle,80);
      if(vehicle===null||!Array.isArray(input.checks)||input.checks.length<4||input.checks.length>8||input.checks.some(flag=>typeof flag!=='boolean'))return groupReply({error:'Hazırlık alanlarını kontrol et.'},400);
      const current=state.groups[index],record={...current,vehicle,checks:[...input.checks],updatedAt:now,updatedBy:actor};
      groupTrackSheetEdit(current,record);state.groups[index]=record;
      const saved=await groupWriteObject(env,object,state);
      if(!saved)return groupReply({error:'Grup listesi değişti; hazırlık kaydedilmedi.',conflict:true},409);
      return groupReply({ok:true,group:groupDerived(record,state.groups),revision:saved});
    }
    if(request.method==='POST'&&path==='/api/groups'){
      const copied=input.copyFrom==null?null:groupCopyOf(state.groups,input,env.catalog);
      if(copied?.error)return groupReply({error:copied.error},copied.status);
      const record=groupShape(copied?.group??input.group,{actor,now,catalog:env.catalog});
      if(!record)return groupReply({error:'Zorunlu alanları, tarihleri, PAX ve oda sayılarını kontrol et.'},400);
      if(groupCodeClash(record,state.groups))return groupReply({error:'Bu grup kodu aynı tarihlerde zaten kayıtlı.'},409);
      const relationError=groupValidateRelations(record,state.groups);
      if(relationError)return groupReply({error:relationError},400);
      if(copied)record.operationalPlan=copied.plan;
      record.id=groupNextId(state);state.groups.push(record);
      if(record.isMain)record.isMain=true;
      const savedRevision=await groupWriteObject(env,object,state);
      if(!savedRevision)return groupReply({error:'Grup listesi eşzamanlı güncellendi. Taslağın kaydedilmedi.',conflict:true},409);
      return groupReply({ok:true,group:groupDerived(record,state.groups),revision:savedRevision},201);
    }
    if(request.method==='POST'&&bulk){
      const action=String(input.action||''),ids=[...new Set((Array.isArray(input.ids)?input.ids:[]).map(Number).filter(Number.isSafeInteger))];
      if(!ids.length||ids.length>500||!['archive','unarchive','delete'].includes(action))return groupReply({error:'Geçerli grup ve işlem seç.'},400);
      const selected=state.groups.filter(item=>ids.includes(Number(item.id)));
      if(selected.length!==ids.length)return groupReply({error:'Seçilen gruplardan biri artık bulunamıyor.'},404);
      let deletedIds=null;
      if(action==='delete'){
        if(identity.role!=='owner')return groupReply({error:'Grup silme yalnız yöneticiye açıktır.'},403);
        const cascade=new Set(ids);let changed=true;
        while(changed){changed=false;for(const item of state.groups)if(cascade.has(Number(item.parentId))&&!cascade.has(Number(item.id))){cascade.add(Number(item.id));changed=true;}}
        const deleting=state.groups.filter(item=>cascade.has(Number(item.id)));
        if(deleting.some(item=>item.manual!==true))return groupReply({error:'Sheets veya eski operasyon kaynağından gelen gruplar silinemez; arşivleyebilirsin.'},409);
        deletedIds=cascade;
        const kept=await trashKeep(env,deleting,new Set(state.groups.filter(g=>!cascade.has(Number(g.id))).map(g=>Number(g.id))),actor,now);
        if(kept!=='ok')return groupReply({error:kept==='full'?'Silinenler listesi dolu. Hiçbir grup silinmedi; önce listeden kalıcı silme yap veya grubu arşivle.':'Silinenler listesi aynı anda değişti. Hiçbir grup silinmedi; yeniden dene.'},409);
        state.groups=state.groups.filter(item=>!cascade.has(Number(item.id)));
      }else{
        const archived=action==='archive';
        for(const item of state.groups)if(ids.includes(Number(item.id))){item.archived=archived;item.updatedAt=now;item.updatedBy=actor;}
      }
      const savedRevision=await groupWriteObject(env,object,state);
      if(!savedRevision)return groupReply({error:'Grup listesi eşzamanlı güncellendi. Taslağın kaydedilmedi.',conflict:true},409);
      if(deletedIds){
        try{
          if(!await teamRemoveGroupAssignments(env,deletedIds))throw Error('Team assignment revision conflict');
        }catch(error){
          console.error('Group deletion: team assignment cleanup failed',error?.name||'Error');
          return groupReply({ok:true,revision:savedRevision,affected:deletedIds.size,warning:'Gruplar silindi ancak rehber atamaları temizlenemedi. Ekip listesini kontrol et.'});
        }
      }
      return groupReply({ok:true,revision:savedRevision,affected:deletedIds?.size??ids.length});
    }
    return groupReply({error:'Bu işlem desteklenmiyor.'},405);
  }catch(error){console.error('Group records unavailable',error?.name||'Error');return groupReply({error:'Grup kayıtları şu anda işlenemiyor.'},503)}
}
