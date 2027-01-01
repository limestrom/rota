// What is still missing for the groups of the coming days. Reads only; decides nothing.
const checkKinds={guide:'Rehber',vehicle:'Araç',hotel:'Otel',pax:'PAX',flight:'Uçuş',transfer:'Transfer',confirmation:'Teyit',prep:'Hazırlık',review:'Kontrol',field:'Saha'};
const checkAdd=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
const checkShort=day=>day.slice(8)+'.'+day.slice(5,7);
function checkNights(group,from){
  const last=group.departure,plan=(group.operationalPlan?.hotels||group.route?.map(r=>({...r,checkIn:r.from,checkOut:r.to}))||[]).filter(h=>h.status!=='İptal'&&h.hotel),open=[];
  if(!plan.length)return {none:true,open};
  for(let day=from>group.arrival?from:group.arrival;day<last&&open.length<400;day=checkAdd(day,1))
    if(!plan.some(h=>h.checkIn&&h.checkOut&&h.checkIn<=day&&day<h.checkOut))open.push(day);
  return {none:false,open};
}
function checkList({groups,transfers=null,confirmations=null,bookings=null,reports=null,catalog,day,until,now}){
  const items=[],soon=checkAdd(day,2);
  const live=groups.filter(g=>groupIsActive(g)&&!g.sheetCancelled&&g.status!=='Cancelled'&&!groupCancelled(g.pax)&&rotaDate(g.arrival)&&rotaDate(g.departure));
  const near=live.filter(g=>g.departure>=day&&g.arrival<=until),ids=new Map(near.map(g=>[Number(g.id),g]));
  const put=(g,kind,text,href,date)=>items.push({groupId:Number(g.id),kind,text,href,date,urgent:date<=soon});
  for(const g of near){
    const start=g.arrival>day?g.arrival:day,page='/gruplar/'+Number(g.id);
    // A main group and its sub groups often keep the guide or the vehicle in only one of the records.
    const family=[g,...live.filter(x=>Number(x.id)===Number(g.parentId)||Number(x.parentId)===Number(g.id))],some=test=>family.some(test);
    if(!some(x=>groupGuideValue(x).trim()))put(g,'guide','Rehber atanmamış',page,start);
    if(!some(x=>String(x.vehicle||'').trim()))put(g,'vehicle','Araç atanmamış',page+'?plan=prep',start);
    if(!groupInteger(g.pax,1,9999))put(g,'pax','PAX girilmemiş',page,start);
    if(g.arrival<g.departure){
      const nights=family.map(x=>checkNights({...x,arrival:g.arrival,departure:g.departure},day)),open=nights.every(n=>n.none)?null:nights[0].none?nights.find(n=>!n.none).open:nights[0].open;
      if(open===null){if(start<g.departure)put(g,'hotel','Otel girilmemiş',page+'?plan=hotels',start);}
      else if(open.length)put(g,'hotel',open.length+' gece için otel yok: '+open.slice(0,3).map(checkShort).join(', ')+(open.length>3?' …':''),page+'?plan=hotels',open[0]);
      for(const h of g.operationalPlan?.hotels||[])if(h.hotel&&h.status==='Onay bekliyor'&&(!h.checkOut||h.checkOut>=day))put(g,'hotel',h.hotel+' onay bekliyor',page+'?plan=hotels',h.checkIn>day?h.checkIn:start);
    }
    for(const f of g.operationalPlan?.flights||[]){
      const lacks=[!f.date&&'tarih',!f.time&&'saat',!f.flight&&'uçuş no',!f.from&&'kalkış',!f.to&&'varış'].filter(Boolean);
      if(lacks.length&&(!f.date||f.date>=day))put(g,'flight',(f.kind||'Uçuş')+' uçuşunda eksik: '+lacks.join(', '),page+'?plan=flights',f.date||start);
    }
    const checks=Array.isArray(g.checks)?g.checks:[];
    if(!rotaReady(catalog,checks))put(g,'prep','İşaretlenmemiş: '+rotaChoices(catalog,'groupChecks').filter(([i])=>!checks[i]).map(([,label])=>label).join(', '),page+'?plan=prep',start);
    if(g.sheetDateReview||g.flightIdentityReview||g.guideConflict||g.hotelConflict||g.hotelImportReview||g.hotelImportConflicts?.length||Object.keys(g.sheetConflicts||{}).length)put(g,'review','Kayıtta çelişen bilgi var',page,start);
  }
  const clashes=transferConflictIndex(transfers||[]);
  for(const t of transfers||[]){
    const span=transferWindow(t),g=ids.get(Number(t.groupId));
    if(!g||!span||span.day<day||span.day>until||['done','cancelled'].includes(t.status))continue;
    const clash=clashes(t,span),lacks=transferMissing(t),label=(t.kind==='arrival'?'Karşılama ':'Uğurlama ')+span.time+' · '+t.flight+': ';
    if(lacks.length)put(g,'transfer',label+lacks.join(', '),'/transferler?gun='+span.day,span.day);
    if(clash.length)put(g,'transfer',label+'aynı saatte '+clash.map(c=>c.groupName+' ('+[c.vehicle&&'araç',c.driver&&'şoför'].filter(Boolean).join(', ')+')').join(', '),'/transferler?gun='+span.day,span.day);
  }
  const byKey=new Map(near.map(g=>[confirmationGroup(g)?.groupKey,g]));
  for(const c of confirmations||[]){
    const g=byKey.get(c.group?.groupKey);
    if(!g||c.status==='confirmed'||c.date<day||c.date>until&&!(c.deadline&&c.deadline.slice(0,10)<=until))continue;
    const late=!!c.deadline&&c.deadline<=now;
    put(g,'confirmation',(rotaName(catalog,'confirmationServices',c.service)||'Hizmet')+' teyidi '+(late?'gecikti':'bekleniyor')+' · hizmet '+checkShort(c.date),'/transferler?sekme=saha&teyit='+Number(g.id),late?day:c.date);
  }
  // Only what needs a hand: an answer that is late, a refusal, a change or a cancellation the supplier does not know about.
  const wrong={late:'yanıt gecikti',refused:'yer yok, yenisi aranacak',changed:'değişti, işletmeye bildirilmedi',gone:'programdan çıktı, işletmeye bildirilmedi'};
  for(const g of bookings?near:[])for(const row of bookingView(g,bookings,now))if(wrong[row.todo])put(g,'confirmation',row.name+' · '+wrong[row.todo],'/rezervasyonlar?grup='+Number(g.id),row.date>day?row.date:day);
  for(const r of reports||[])if(!r.closed&&['delay','issue','request'].includes(r.kind)&&ids.has(Number(r.groupId)))put(ids.get(Number(r.groupId)),'field',teamStateLabels[r.kind]+': '+String(r.message).slice(0,160),'/saha-gelen',day);
  const order=Object.keys(checkKinds),rows=[];
  for(const g of near){
    const own=items.filter(i=>i.groupId===Number(g.id)).sort((a,b)=>a.date.localeCompare(b.date)||order.indexOf(a.kind)-order.indexOf(b.kind));
    rows.push({id:Number(g.id),name:g.name,displayName:g.displayName||'',arrival:g.arrival,departure:g.departure,items:own.map(({groupId,...i})=>i)});
  }
  rows.sort((a,b)=>Number(b.items.some(i=>i.urgent))-Number(a.items.some(i=>i.urgent))||a.arrival.localeCompare(b.arrival)||a.name.localeCompare(b.name,'tr'));
  return {groups:rows.filter(r=>r.items.length),clear:rows.filter(r=>!r.items.length).length,total:items.length,urgent:items.filter(i=>i.urgent).length};
}
