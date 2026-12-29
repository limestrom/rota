const rotaMonths=['OCAK','ŞUBAT','MART','NİSAN','MAYIS','HAZİRAN','TEMMUZ','AĞUSTOS','EYLÜL','EKİM','KASIM','ARALIK'];
const rotaNorm=value=>String(value??'').trim().toLocaleUpperCase('tr-TR').replace(/İ/g,'I').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function rotaDate(input){
  const s=String(input??'').trim();
  const numeric=s.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/);
  const named=rotaNorm(s).match(/^(\d{1,2})\s+([A-Z]+)\s+(\d{4})(?:\s+\S+)?$/);
  const month=named?rotaMonths.findIndex(m=>rotaNorm(m)===named[2])+1:0;
  const english=s.match(/^(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})(?:\s+[A-Za-z]+)?$/i);
  const englishMonths=['january','february','march','april','may','june','july','august','september','october','november','december'];
  const englishMonth=english?englishMonths.indexOf(english[2].toLowerCase())+1:0;
  if(englishMonth){
    const date=english[3]+'-'+String(englishMonth).padStart(2,'0')+'-'+english[1].padStart(2,'0');
    return Number.isFinite(Date.parse(date+'T00:00:00Z'))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date?date:'';
  }
  const d=numeric?numeric[3]+'-'+numeric[2].padStart(2,'0')+'-'+numeric[1].padStart(2,'0'):month?named[3]+'-'+String(month).padStart(2,'0')+'-'+named[1].padStart(2,'0'):s;
  return /^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d?d:'';
}
function rotaCodes(value){
  return [...new Set((String(value??'').toUpperCase().match(/[A-Z0-9]{5,}/g)||[]).filter(v=>
    /[0-9]/.test(v)&&(/[A-Z]/.test(v)||v.length>=7||(v.length===6&&!/^\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(v)))||
    /^[A-Z]{6}$/.test(v)&&!['GRUP','ARALIK','REZERV','TURKEY'].includes(v)))];
}
function monthlyTableRows(visible,all){
  const buckets=new Map(),lookup=new Map();
  for(const row of all)if(row.bundle){
    if(!lookup.has(row.bundle))lookup.set(row.bundle,[]);
    lookup.get(row.bundle).push(row);
  }
  for(const row of visible){
    const key=row.bundle?'bundle:'+row.bundle:'record:'+row.id;
    if(!buckets.has(key))buckets.set(key,{first:row,matching:[],members:row.bundle?lookup.get(row.bundle):[row]});
    buckets.get(key).matching.push(row);
  }
  return [...buckets.values()].map(bundle=>({...bundle,total:bundle.members.reduce((v,r)=>v+(r.pax??0),0),
    start:bundle.members.map(r=>r.start).sort()[0],end:bundle.members.map(r=>r.end).sort().at(-1)}));
}
function monthlyGroupMatches(target,candidates){
  const identity=rotaNorm(target.name).replace(/[^A-Z0-9]/g,'');
  const raw=candidates.map(group=>{
    const candidate=rotaNorm(group.name).replace(/[^A-Z0-9]/g,'');
    const codes=group.codes||rotaCodes(group.name);
    return {group,rank:identity&&identity===candidate?100:(target.codes||rotaCodes(target.name)).filter(c=>codes.includes(c)).length};
  }).filter(x=>x.rank);
  if(!raw.length)return [];
  const max=Math.max(...raw.map(x=>x.rank));
  return raw.filter(x=>x.rank===max).map(x=>x.group);
}
function monthlyOperation(group,operationGroups){
  const possible=operationGroups.filter(g=>!g.sheetInactive&&g.arrival===group.start&&g.departure===group.end);
  const matches=monthlyGroupMatches(group,possible);
  if(matches.length<=1)return {item:matches[0]||null,ambiguous:false};
  const sameAgency=matches.filter(g=>group.agency&&rotaNorm(g.agency)===rotaNorm(group.agency));
  return sameAgency.length===1?{item:sameAgency[0],ambiguous:false}:{item:null,ambiguous:true};
}
function monthlyPrep(operation){
  if(operation.ambiguous)return 'Teyit gerekli';
  const checks=operation.item?.checks;
  if(!Array.isArray(checks)||!checks.length)return 'Bilgi yok';
  return rotaReady(rotaCatalog(),checks)?'Hazır':'Eksik hazırlık';
}
function monthlyDetails(group,operationGroups,regionRows){
  const operation=monthlyOperation(group,operationGroups);
  const route=Array.isArray(operation.item?.operationalPlan?.hotels)?operation.item.operationalPlan.hotels.map(h=>({...h,from:h.checkIn,to:h.checkOut})):Array.isArray(operation.item?.route)?operation.item.route:[];
  const hotels=route.filter(s=>typeof s.hotel==='string'&&s.hotel.trim()).map(s=>({hotel:s.hotel,city:s.city||'',from:rotaDate(s.from),to:rotaDate(s.to)}))
    .sort((a,b)=>a.from.localeCompare(b.from));
  const regions=regionRows.filter(r=>r.date>=group.start&&r.date<=group.end&&rotaNorm(r.name)===rotaNorm(group.name))
    .sort((a,b)=>a.date.localeCompare(b.date)||a.region.localeCompare(b.region));
  return {hotels,regions,restaurants:regions.filter(x=>x.restaurant),operation,notes:[...new Set([group.notes,operation.item?.sheetNotes,operation.item?.notes].filter(Boolean))],itinerary:operation.item?.itinerary||''};
}
function monthlyMatchesFilters(row,filters,operation,regions){
  const {month,owner,guide,prep,region,from,to,query,agency}=filters;
  return (!month||row.month===month)&&(!owner||monthlyOwnerKey(row.owner)===owner)&&(!guide||rotaNorm(row.guide)===guide)&&
    (!prep||monthlyPrep(operation)===prep)&&(!region||regions.some(r=>r.region===region))&&
    (!from||row.end>=from)&&(!to||row.start<=to)&&(!agency||row.agency===agency)&&
    (!query||rotaNorm([row.name,row.agency,row.guide,row.owner].join(' ')).includes(query)||
      row.codes?.some(code=>code===query.replace(/[^A-Z0-9]/g,'')));
}
function monthlyOwnerKey(owner){
  return rotaNorm(owner).replace(/\s+/g,' ')||'unassigned';
}
function monthlyOwnerColor(owner){
  const colors=[
    ['#e1e9fb','#274a91'],['#e2f1e5','#28623c'],['#f4e3f3','#793b75'],
    ['#ffead8','#874516'],['#dceff2','#235e68'],['#eee5fa','#613994'],
    ['#f9e1e2','#8d353e'],['#f1ebd5','#69551c']
  ];
  const key=monthlyOwnerKey(owner);
  if(key==='unassigned')return ['#eeeae3','#5e584e'];
  let hash=0;
  for(const character of key)hash=(hash*31+character.charCodeAt(0))>>>0;
  return colors[hash%colors.length];
}
function monthlyOwnerOptions(rows){
  const unique=new Map();
  for(const {owner} of rows){
    const key=monthlyOwnerKey(owner);
    if(key!=='unassigned'&&!unique.has(key))unique.set(key,owner);
  }
  return [...unique].sort((a,b)=>a[1].localeCompare(b[1],'tr'));
}
function monthlyCounts(rows,month,metric){
  const output=new Map();
  for(const r of rows){
    const key=month?r.start:r.month;
    output.set(key,(output.get(key)||0)+(metric==='pax'?(r.pax??0):1));
  }
  return [...output.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
}

function groupJourneyStops(group,regionRows){
  const valid=date=>/^\d{4}-\d{2}-\d{2}$/.test(date||'');
  const start=group.arrival,end=group.departure;
  if(!valid(start)||!valid(end))return [];
  const order=['ISTANBUL GELIS','KAPADOKYA','PAMUKKALE','KUSADASI','ISTANBUL DONUS'];
  const stops=[];
  function add(city,date){
    if(!valid(date)||date<start||date>end)return;
    if(!stops.some(stop=>stop.city===city&&stop.from===date))stops.push({city,from:date,to:''});
  }
  const identity=rotaNorm(group.name).replace(/[^A-Z0-9]/g,'');
  const codes=rotaCodes(group.name);
  for(const row of regionRows){
    const [date,name,,pax, , ,region]=row;
    if(groupCancelled(pax))continue;
    if(!valid(date)||date<start||date>end)continue;
    const normalized=rotaNorm(name).replace(/[^A-Z0-9]/g,'');
    const matches=identity===normalized||rotaCodes(name).some(code=>codes.includes(code));
    if(!matches)continue;
    if(region==='CAP')add('KAPADOKYA',date);
    if(region==='PAM')add('PAMUKKALE',date);
    if(region==='KUS')add('KUŞADASI',date);
    if(region==='SEHIR'||region==='BOGAZ'){
      if(date===start)add('İSTANBUL GELİŞ',date);
      if(date===end)add('İSTANBUL DÖNÜŞ',date);
    }
  }
  for(const stay of Array.isArray(group.operationalPlan?.hotels)?group.operationalPlan.hotels.map(h=>({...h,from:h.checkIn,to:h.checkOut})):group.route||[]){
    const city=rotaNorm(stay.city);
    if(city==='KAPADOKYA')add('KAPADOKYA',stay.from);
    if(city==='PAMUKKALE')add('PAMUKKALE',stay.from);
    if(city==='KUSADASI')add('KUŞADASI',stay.from);
    if(city==='ISTANBUL'){
      if(stay.from===start)add('İSTANBUL GELİŞ',start);
      if(stay.to===end)add('İSTANBUL DÖNÜŞ',end);
    }
  }
  for(const entry of group.regionInfo?.entries||[]){
    if(entry.type!=='region')continue;
    const city=rotaNorm(entry.city);
    if(city==='KAPADOKYA')add('KAPADOKYA',entry.date);
    if(city==='PAMUKKALE')add('PAMUKKALE',entry.date);
    if(city==='KUSADASI')add('KUŞADASI',entry.date);
    if(city==='ISTANBUL'&&entry.date===start)add('İSTANBUL GELİŞ',start);
    if(city==='ISTANBUL'&&entry.date===end)add('İSTANBUL DÖNÜŞ',end);
  }
  const rank=city=>order.indexOf(rotaNorm(city));
  return stops.sort((a,b)=>rank(a.city)-rank(b.city)||a.from.localeCompare(b.from));
}

function groupCancelled(pax){
  return pax===0||typeof pax==='string'&&pax.trim()==='0';
}
