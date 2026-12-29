// Counts groups and passengers for a period. Unknown values are named, never counted as zero.
const reportNone='Girilmemiş',reportNoGuide='Atanmamış';
const reportMonth=(month,n)=>{const at=new Date(month+'-01T00:00:00Z');at.setUTCMonth(at.getUTCMonth()+n);return at.toISOString().slice(0,7);};
const reportGuides=value=>[...new Set(value.split(/[,;\/&+\n]|\sve\s/).map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean))];
function reportPeriod(params,today){
  const kind=params.get('donem')||'yil',month=today.slice(0,7),end=m=>checkAdd(reportMonth(m,1)+'-01',-1);
  if(kind==='yil')return {kind,from:today.slice(0,4)+'-01-01',to:today.slice(0,4)+'-12-31'};
  if(kind==='12ay')return {kind,from:reportMonth(month,-11)+'-01',to:end(month)};
  if(kind==='ay')return {kind,from:month+'-01',to:end(month)};
  const from=rotaDate(params.get('bas')),to=rotaDate(params.get('son'));
  return kind==='aralik'&&from&&to&&from<=to&&to<reportMonth(from.slice(0,7),24)+from.slice(7)?{kind,from,to}:null;
}
function reportView(groups,{from,to,all=false}){
  const cancelled=g=>g.status==='Cancelled'||!!g.sheetCancelled||groupCancelled(g.pax);
  const chosen=groups.filter(g=>g&&(all||groupIsActive(g)&&!cancelled(g))),parents=new Set(chosen.map(g=>Number(g.parentId)).filter(Boolean)),byId=new Map(groups.map(g=>[Number(g.id),g]));
  const list=[],undated=[],months=new Map(),cities=new Map(),agencies=new Map(),guides=new Map(),change=new Map(),paxChange=new Map();
  for(let m=from.slice(0,7);m<=to.slice(0,7);m=reportMonth(m,1))months.set(m,{month:m,pax:0,unknown:0,ids:[]});
  const row=(map,name)=>map.get(name)||map.set(name,{name,value:0,ids:[]}).get(name),step=(map,day,n)=>map.set(day,(map.get(day)||0)+n);
  for(const g of chosen){
    if(parents.has(Number(g.id)))continue;
    const id=Number(g.id),main=byId.get(Number(g.parentId)),pax=groupInteger(g.pax,1,9999),arrival=rotaDate(g.arrival),departure=rotaDate(g.departure);
    const info={id,name:String(g.name||'Grup'),displayName:String(g.displayName||''),agency:String(g.agency||'').trim(),pax,arrival:arrival||'',departure:departure||'',guide:groupGuideValue(g).trim()||(main?groupGuideValue(main).trim():''),cities:[],nights:0,counted:false};
    if(!arrival||!departure||departure<arrival){undated.push(info);continue;}
    if(departure<from||arrival>to)continue;
    list.push(info);
    const first=arrival<from?from:arrival,after=checkAdd(departure>to?to:departure,1);
    step(change,first,1);step(change,after,-1);if(pax){step(paxChange,first,pax);step(paxChange,after,-pax);}
    if(arrival<from)continue;
    info.counted=true;
    const month=months.get(arrival.slice(0,7));month.ids.push(id);if(pax)month.pax+=pax;else month.unknown++;
    const agency=row(agencies,info.agency||reportNone);agency.value+=pax||0;agency.ids.push(id);
    // The same night of a group counts once, also when two hotels are entered for it.
    const own=mapStops(g),stops=own.length||!main?own:mapStops(main),nights=new Set();
    for(const s of stops)for(let day=s.from<arrival?arrival:s.from;day<s.to&&day<departure;day=checkAdd(day,1)){
      if(nights.has(day))continue;nights.add(day);
      const name=s.city||(s.label==='Şehir girilmemiş'?reportNone:s.label);if(!info.cities.includes(name))info.cities.push(name);
      if(pax){const city=row(cities,name);city.value+=pax;if(city.ids.at(-1)!==id&&!city.ids.includes(id))city.ids.push(id);}
    }
    info.nights=pax?nights.size*pax:0;
    for(const name of info.guide?reportGuides(info.guide):[reportNoGuide]){
      const guide=guides.get(name)||guides.set(name,{name,ids:[],spans:[]}).get(name);guide.ids.push(id);guide.spans.push([arrival,departure]);
    }
  }
  const days=[];let on=0,people=0;
  for(let day=from;day<=to;day=checkAdd(day,1)){on+=change.get(day)||0;people+=paxChange.get(day)||0;days.push([day,on,people]);}
  const counted=list.filter(g=>g.counted),known=counted.filter(g=>g.pax),pax=known.reduce((n,g)=>n+g.pax,0),busy=days.reduce((best,d)=>d[1]>(best?.[1]||0)?d:best,null);
  const ranked=map=>[...map.values()].sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name,'tr'));
  return {from,to,groups:list,undated,months:[...months.values()],cities:ranked(cities),agencies:ranked(agencies),days,
    guides:[...guides.values()].map(({name,ids,spans})=>({name,ids,days:reportSpan(spans)})).sort((a,b)=>(a.name===reportNoGuide)-(b.name===reportNoGuide)||b.ids.length-a.ids.length||a.name.localeCompare(b.name,'tr')),
    total:{pax,groups:counted.length,average:known.length?Math.round(pax/known.length):null,nights:counted.reduce((n,g)=>n+g.nights,0),busy:busy&&{day:busy[0],groups:busy[1],pax:busy[2]}},unknown:counted.filter(g=>!g.pax).map(g=>g.id)};
}
// Days covered by the tours; a day in two tours counts once.
function reportSpan(spans){
  let total=0,end='';
  for(const [from,to] of [...spans].sort((a,b)=>a[0].localeCompare(b[0]))){const start=end&&from<=end?checkAdd(end,1):from;if(start<=to)total+=Math.round((Date.parse(to)-Date.parse(start))/864e5)+1;if(to>end)end=to;}
  return total;
}
// A cell that starts like a formula gets an apostrophe, so a spreadsheet shows it as text.
const reportCell=value=>{const text=String(value??''),safe=/^[=+\-@\t\r\n]/.test(text)?"'"+text:text;return /[";\r\n]/.test(safe)?'"'+safe.replace(/"/g,'""')+'"':safe;};
function reportCsv(view){
  const day=v=>v.split('-').reverse().join('.'),head=['Grup kodu','Grup adı','Acente','Geliş','Dönüş','Yolcu','Rehber','Şehirler','Yolcu gecesi'];
  const rows=view.groups.filter(g=>g.counted).sort((a,b)=>a.arrival.localeCompare(b.arrival)||a.id-b.id).map(g=>[g.name,g.displayName,g.agency,day(g.arrival),day(g.departure),g.pax??reportNone,g.guide,g.cities.join(', '),g.pax?g.nights:'']);
  return '\ufeff'+[head,...rows].map(r=>r.map(reportCell).join(';')).join('\r\n')+'\r\n';
}
