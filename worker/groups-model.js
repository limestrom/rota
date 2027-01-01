function groupIsActive(group){return !!group&&!group.archived&&!group.sheetInactive;}
const groupStatuses=['Waiting','In Progress','Done','Cancelled'];
const groupTextLimits={name:140,displayName:180,agency:180,branch:120,market:100,country:100,groupType:40,responsible:120,guides:500,status:30,quoteRef:100,notes:2000,operationType:80,roomCategory:100,language:60};

function groupText(value,max){
  const text=String(value??'').trim();
  return text&&text.length<=max?text:'';
}
function groupDate(value){
  const text=String(value??'');
  if(!/^20\d\d-(0[1-9]|1[0-2])-([012]\d|3[01])$/.test(text))return '';
  const date=new Date(text+'T00:00:00Z');
  return Number.isNaN(date.valueOf())||date.toISOString().slice(0,10)!==text?'':text;
}
function groupInteger(value,min,max){
  const number=Number(value);
  return Number.isSafeInteger(number)&&number>=min&&number<=max?number:null;
}
function groupRooms(value){
  const input=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
  const output={};
  for(const key of ['single','double','twin','triple','quadruple']){
    const number=groupInteger(input[key]??0,0,999);
    if(number===null)return null;
    output[key]=number;
  }
  return output;
}
const groupPaxKeys=['adults','children','guideCount','tourLeaders','captains'];
function groupBreakdown(value,pax){
  const input=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
  const out={};
  for(const key of groupPaxKeys){
    const number=groupInteger(input[key]??(key==='adults'?pax:0),0,9999);
    if(number===null)return null;
    out[key]=number;
  }
  // Keep the legacy aggregate PAX authoritative for older API/Sheet clients.
  const extras=out.children+out.guideCount+out.tourLeaders+out.captains;
  if(extras>pax)return null;
  out.adults=pax-extras;
  return out;
}
function groupCodeKey(value){return String(value??'').trim().toLocaleUpperCase('tr-TR').replace(/\s+/g,' ')}
// The same group code may repeat on other dates; it clashes only when the stay dates overlap.
// A record without both dates is treated as overlapping, so legacy data is never silently doubled.
function groupCodeAliases(name){const raw=String(name??'');return [...new Set([raw,...raw.split(/[\/|]/)].map(groupCodeKey).filter(Boolean))]}
function groupDatesOverlap(a,b){if(!a?.arrival||!a?.departure||!b?.arrival||!b?.departure)return true;return a.arrival<=b.departure&&b.arrival<=a.departure}
function groupCodeClash(record,groups,{ignoreId=null,aliases=false}={}){
  const keys=aliases?groupCodeAliases(record.name):[groupCodeKey(record.name)];
  return groups.some(item=>item&&(ignoreId==null||Number(item.id)!==Number(ignoreId))&&(aliases?groupCodeAliases(item.name):[groupCodeKey(item.name)]).some(key=>keys.includes(key))&&groupDatesOverlap(item,record));
}
function groupGuideValue(group){return String(group?.guides??group?.guide??'');}
function groupSetGuide(group,value){group.guides=value;group.guide=value;}
function groupRouteView(group){
  const hotels=group?.operationalPlan?.hotels;
  if(!Array.isArray(hotels))return Array.isArray(group?.route)?group.route:[];
  return hotels.map((h,i)=>({city:h.city??'',hotel:h.hotel??'',from:h.checkIn??'',to:h.checkOut??'',hotelNote:h.note??'',hotelIndex:i}));
}
function groupHotelFromRoute(row,old={}){
  return {...old,hotel:row.hotel??'',city:row.city??'',checkIn:row.from??'',checkOut:row.to??'',note:row.hotelNote??''};
}
function groupRouteKey(row){return JSON.stringify([row?.city??'',row?.hotel??'',row?.from??'',row?.to??'',row?.hotelNote??'']);}
function groupUpgradeSources(group){
  let migrated=false;
  if(Object.hasOwn(group,'guide')){
    if(Object.hasOwn(group,'guides')&&group.guides!=null&&group.guide!=null&&String(group.guides)!==String(group.guide)&&!group.guideConflict){
      group.guideConflict={guides:group.guides,guide:group.guide};
    }
    migrated=true;
  }
  groupSetGuide(group,groupGuideValue(group));
  const old=Array.isArray(group.route)?group.route:null,hotels=group.operationalPlan?.hotels;
  if(old){
    if(old.length&&(!Array.isArray(hotels)||!hotels.length)){
      group.operationalPlan={flights:[],days:[],optionalTours:[],...group.operationalPlan,hotels:old.map(row=>groupHotelFromRoute(row))};
      if(old.some(row=>Object.keys(row).some(k=>!['city','hotel','from','to','hotelNote','hotelIndex'].includes(k))))group.hotelConflict??={route:old,hotels:structuredClone(group.operationalPlan.hotels)};
    }else if(Array.isArray(hotels)){
      const key=r=>JSON.stringify([r?.city??'',r?.hotel??'',r?.from??'',r?.to??'']);
      const projected=groupRouteView(group);
      // Copy a legacy note only for an unambiguous exact stay, without overriding a plan note.
      for(const [i,h] of projected.entries()){
        const hits=old.filter(r=>key(r)===key(h));
        if(hits.length===1&&projected.filter(r=>key(r)===key(h)).length===1&&hotels[i].note==null&&hits[0].hotelNote)hotels[i].note=hits[0].hotelNote;
      }
      const before=old.map(groupRouteKey).sort(),after=groupRouteView(group).map(groupRouteKey).sort();
      if(JSON.stringify(before)!==JSON.stringify(after)||old.some(row=>Object.keys(row).some(k=>!['city','hotel','from','to','hotelNote','hotelIndex'].includes(k))))group.hotelConflict??={route:old,hotels:structuredClone(hotels)};
    }
    if(Array.isArray(group.operationalPlan?.hotels))migrated=true;
  }
  if(Array.isArray(group.operationalPlan?.hotels))group.route=groupRouteView(group);
  return migrated;
}
function groupStoredSources(group){
  const stored={...group};
  // guide and route are read-only compatibility projections, never independent stored values.
  stored.guides=groupGuideValue(group);delete stored.guide;
  if(Array.isArray(stored.operationalPlan?.hotels))delete stored.route;
  return stored;
}
function groupRegionEntries(state){
  const groups=new Map(state.groups.map(g=>[Number(g.id),g]));
  return (Array.isArray(state.regionEntries)?state.regionEntries:[]).map(row=>{
    const g=groups.get(Number(row.groupId));
    return g?{...row,storedName:row.name,name:g.name,displayName:g.displayName||''}:row;
  });
}
function groupShape(raw,{existing=null,actor='',now=new Date().toISOString(),catalog=rotaCatalog()}={}){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  const text={};
  for(const [key,max] of Object.entries(groupTextLimits))text[key]=groupText(raw[key]??existing?.[key],max);
  if(!text.name)return null;
  const arrival=groupDate(raw.arrival??existing?.arrival),departure=groupDate(raw.departure??existing?.departure);
  const pax=groupInteger(raw.pax??existing?.pax,1,9999),parentId=raw.parentId==null||raw.parentId===''?null:groupInteger(raw.parentId,1,Number.MAX_SAFE_INTEGER);
  const rooms=groupRooms(raw.rooms??existing?.rooms);
  const paxBreakdown=pax===null?null:groupBreakdown(raw.paxBreakdown??existing?.paxBreakdown,pax);
  if(!arrival||!departure||departure<arrival||pax===null||parentId===null&&raw.parentId!=null&&raw.parentId!==''||!rooms||!paxBreakdown)return null;
  const status=groupStatuses.includes(text.status)?text.status:'Waiting';
  const beforeGuide=groupGuideValue(existing);
  const legacyChanged=raw.guide!=null&&raw.guide!==beforeGuide;
  const canonicalChanged=raw.guides!=null&&raw.guides!==beforeGuide;
  if(raw.guide!=null&&(typeof raw.guide!=='string'||raw.guide.length>500)||raw.guides!=null&&(typeof raw.guides!=='string'||raw.guides.length>500))return null;
  if(legacyChanged&&canonicalChanged&&raw.guide!==raw.guides)return null;
  const actualPax=raw.actualPax===undefined?existing?.actualPax??null:raw.actualPax===null||raw.actualPax===''?null:groupInteger(raw.actualPax,0,9999)??undefined;
  if(actualPax===undefined)return null;
  const guides=canonicalChanged?text.guides:legacyChanged?groupText(raw.guide,500):beforeGuide;
  const groupType=rotaFindItem(catalog,'groupTypes',text.groupType)?.id||'Other';
  const language=text.language===existing?.language?text.language:rotaFindItem(catalog,'languages',text.language)?.id||'';
  return {
    ...(existing||{}),
    name:text.name,displayName:text.displayName,agency:text.agency,branch:text.branch||'Rota',market:text.market,
    country:text.country,language,groupType,responsible:text.responsible,guides,
    guide:guides,status,quoteRef:text.quoteRef,notes:text.notes,operationType:text.operationType||'Turkey',roomCategory:text.roomCategory||'Standard Room',paxBreakdown,
    arrival,departure,pax,actualPax,parentId,isMain:parentId?false:raw.isMain===true||raw.isMain==='true',rooms,
    archived:raw.archived===true||raw.archived==='true',hotelImportsMigrated:existing?.hotelImportsMigrated??!existing,manual:existing?.manual??true,
    checks:Array.isArray(existing?.checks)?existing.checks:[false,false,false,false],route:Array.isArray(existing?.route)?existing.route:[],
    itinerary:String(existing?.itinerary||''),operationalPlan:existing?.operationalPlan&&typeof existing.operationalPlan==='object'?existing.operationalPlan:{hotels:[],flights:[],days:[],optionalTours:[]},createdAt:existing?.createdAt||now,createdBy:existing?.createdBy||actor,
    updatedAt:now,updatedBy:actor
  };
}
// Names and sub group counts of a whole list, so a long list is not searched again for every group.
function groupRelations(all){
  const names=new Map(),children=new Map();
  for(const item of all){
    const id=Number(item.id),parent=Number(item.parentId);
    if(!names.has(id))names.set(id,item.name);
    children.set(parent,(children.get(parent)||0)+1);
  }
  return {names,children};
}
function groupDerived(raw,all,relations=groupRelations(all)){
  const childCount=relations.children.get(Number(raw.id))||0;
  const guides=groupGuideValue(raw);
  return {
    ...raw,displayName:groupText(raw.displayName||'',groupTextLimits.displayName),branch:groupText(raw.branch||'Rota',groupTextLimits.branch)||'Rota',
    market:groupText(raw.market||'',groupTextLimits.market),country:groupText(raw.country||'',groupTextLimits.country),
    groupType:groupText(raw.groupType,groupTextLimits.groupType)||'Other',responsible:groupText(raw.responsible||raw.owner||'',groupTextLimits.responsible),
    language:groupText(raw.language||'',groupTextLimits.language)||'',guides,guide:guides,route:groupRouteView(raw),status:groupStatuses.includes(raw.status)?raw.status:(raw.sheetCancelled?'Cancelled':'Waiting'),parentId:raw.parentId==null||raw.parentId===''?null:(Number.isSafeInteger(Number(raw.parentId))?Number(raw.parentId):null),
    isMain:raw.isMain===true||childCount>0,archived:raw.archived===true,rooms:groupRooms(raw.rooms)||groupRooms({}),
    operationType:groupText(raw.operationType,80)||'Turkey',roomCategory:groupText(raw.roomCategory,100)||'Standard Room',
    paxBreakdown:groupBreakdown(raw.paxBreakdown,groupInteger(raw.pax,0,9999)??0)||groupBreakdown({},groupInteger(raw.pax,0,9999)??0),
    childCount,parentName:relations.names.get(Number(raw.parentId))||''
  };
}
function groupValidateRelations(record,all,id=null){
  if(record.parentId===null)return '';
  if(record.parentId===id)return 'Bir grup kendisinin alt grubu olamaz.';
  const parent=all.find(item=>Number(item.id)===record.parentId&&!item.archived);
  if(!parent)return 'Seçilen ana grup bulunamadı veya arşivde.';
  if(parent.parentId)return 'Alt grup başka bir alt grubun altında açılamaz.';
  return '';
}

const groupSheetFields=['name','arrival','departure','agency','pax','guide','vehicle','notes'];
function groupSheetValue(field,value){return field==='pax'?(value==null?null:Number(value)):String(value??'');}
function groupSheetBasis(group,field){return groupSheetValue(field,group.sheetBase?.[field]??(field==='guide'?groupGuideValue(group):group[field]));}
function groupTrackSheetEdit(current,next){
  const beforeGuide=groupGuideValue(current);
  const guideChanged=Object.hasOwn(next,'guide')&&String(next.guide??'')!==String(current.guide??beforeGuide);
  const guidesChanged=Object.hasOwn(next,'guides')&&String(next.guides??'')!==beforeGuide;
  const guide=guidesChanged?String(next.guides??''):guideChanged?String(next.guide??''):beforeGuide;
  groupSetGuide(next,guide);
  if(guide!==beforeGuide)delete next.guideConflict;
  if(current.manual===true)return;
  const base={...current.sheetBase},overrides={...current.sheetOverrides},conflicts={...current.sheetConflicts};
  for(const field of groupSheetFields){
    const before=groupSheetValue(field,field==='guide'?beforeGuide:current[field]),after=groupSheetValue(field,next[field]);
    if(before===after)continue;
    if(!Object.hasOwn(base,field))base[field]=before;
    if(after===base[field])delete overrides[field];
    else overrides[field]={basis:base[field]};
    delete conflicts[field];
  }
  if(Object.keys(base).length)next.sheetBase=base;
  if(Object.keys(overrides).length||current.sheetOverrides||Object.keys(base).length)next.sheetOverrides=overrides;
  if(Object.keys(conflicts).length||current.sheetConflicts)next.sheetConflicts=conflicts;
}
