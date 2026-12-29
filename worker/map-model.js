// Where each group is on a day. Reads only; an unknown city is reported, never guessed.
const mapKey=value=>String(value??'').trim().toLocaleLowerCase('tr-TR').replace(/\s+/g,' ');
const mapCityNames=new Map(MAP_CITIES.flatMap(([name,...others])=>[name,...others].map(n=>[mapKey(n),name])));
const mapCity=value=>mapCityNames.get(mapKey(value))||null;
// Groups that count: dated, not archived, not cancelled. A main group with active sub groups is counted through them.
function mapLiveGroups(groups){
  const live=groups.filter(g=>groupIsActive(g)&&g.status!=='Cancelled'&&!g.sheetCancelled&&!groupCancelled(g.pax)),parents=new Set(live.map(g=>Number(g.parentId)).filter(Boolean));
  return live.filter(g=>!parents.has(Number(g.id)));
}
function mapStops(group){
  const hotels=group.operationalPlan?.hotels;
  return groupRouteView(group).filter(r=>(r.city||r.hotel)&&(r.hotelIndex===undefined||hotels[r.hotelIndex].status!=='İptal')&&rotaDate(r.from))
    .map(r=>({city:mapCity(r.city),label:String(r.city||'Şehir girilmemiş').slice(0,80),hotel:String(r.hotel||'').slice(0,180),from:r.from,to:rotaDate(r.to)||r.from})).sort((a,b)=>a.from.localeCompare(b.from)||a.to.localeCompare(b.to));
}
// null: not on tour. stop -1: on tour, no city known yet. gap: no hotel is entered for that night.
function mapWhere(group,stops,day){
  if(day<group.arrival||day>group.departure)return null;
  const inside=stops.findLastIndex(s=>s.from<=day&&day<s.to);
  if(inside>=0)return {stop:inside,gap:false};
  return {stop:stops.findLastIndex(s=>s.from<=day),gap:day<group.departure};
}
function mapView({groups,days,missing,last=new Map()}){
  const byId=new Map(groups.map(g=>[Number(g.id),g])),end=days.at(-1);
  return mapLiveGroups(groups).filter(g=>rotaDate(g.arrival)&&rotaDate(g.departure)&&g.arrival<=end&&g.departure>=days[0]).map(g=>{
    // A sub group often keeps its hotels, guide or vehicle only in the main record.
    const main=byId.get(Number(g.parentId)),own=mapStops(g),stops=own.length||!main?own:mapStops(main),id=Number(g.id);
    return {id,name:String(g.name||'Grup'),displayName:String(g.displayName||''),pax:groupInteger(g.pax,1,9999),arrival:g.arrival,departure:g.departure,
      guide:groupGuideValue(g).trim()||(main?groupGuideValue(main).trim():''),vehicle:String(g.vehicle||main?.vehicle||'').trim(),stops,where:days.map(day=>mapWhere(g,stops,day)),missing:missing.get(id)||[],last:last.get(id)||''};
  });
}
