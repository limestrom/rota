// What a customer may see. A new object is built from named fields; nothing is copied and then trimmed.
const shareDefaults={welcome:'',hotels:true,flights:true,map:true};
const shareLine=(value,limit=180)=>typeof value==='string'?value.replace(/\s+/g,' ').trim().slice(0,limit):'';
const shareTime=value=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value||'')?value:'';
const shareOpen=group=>groupIsActive(group)&&group.status!=='Cancelled'&&!group.sheetCancelled&&!groupCancelled(group.pax)&&!!rotaDate(group.arrival)&&!!rotaDate(group.departure);
const shareUntil=group=>checkAdd(group.departure,7);
function shareProgram(group,main,settings,agency){
  // A sub group often keeps its plan only in the main record.
  const part=name=>{const own=group.operationalPlan?.[name];return own?.length?own:main?.operationalPlan?.[name]||[];};
  const hotels=part('hotels').filter(h=>h.status!=='İptal'&&rotaDate(h.checkIn)&&(h.city||h.hotel)).sort((a,b)=>a.checkIn.localeCompare(b.checkIn));
  const hidden=settings.hotels?[]:hotels.map(h=>mapKey(h.hotel)).filter(Boolean),place=value=>{const text=shareLine(value);return hidden.some(h=>mapKey(text).includes(h))?'':text;};
  const days=new Map(),day=date=>days.get(date)||days.set(date,{date,city:'',items:[],stay:null}).get(date);
  day(group.arrival);day(group.departure);
  for(const h of hotels){
    const row=day(h.checkIn);row.city=mapCity(h.city)||shareLine(h.city,80);
    if(settings.hotels&&h.hotel)row.stay={hotel:shareLine(h.hotel),nights:rotaDate(h.checkOut)>h.checkIn?Math.round((Date.parse(h.checkOut)-Date.parse(h.checkIn))/864e5):0};
  }
  if(settings.flights)for(const f of part('flights'))if(rotaDate(f.date))day(f.date).items.push({time:shareTime(f.time),flight:shareLine(f.flight,24),kind:f.kind==='Geliş'?'in':f.kind==='Dönüş'?'out':'',from:place(f.from),to:place(f.to)});
  // Optional tours are sales, so they stay inside. Notes are never read.
  for(const d of part('days'))if(rotaDate(d.date)&&d.type!=='Opsiyonel tur'&&(d.title||d.type)){
    const title=place(d.title)||shareLine(d.type);if(title)day(d.date).items.push({time:shareTime(d.time),title,place:place(d.location)});
  }
  const list=[...days.values()].sort((a,b)=>a.date.localeCompare(b.date));let city='';
  for(const row of list){city=row.city=row.city||city;row.items.sort((a,b)=>(a.time||'99').localeCompare(b.time||'99'));}
  return {agency:shareLine(agency,120),title:shareLine(group.displayName),arrival:group.arrival,departure:group.departure,until:shareUntil(group),welcome:settings.welcome,map:settings.map,
    cities:hotels.map(h=>mapCity(h.city)||shareLine(h.city,80)).filter((c,i,all)=>c&&c!==all[i-1]),days:list};
}
