// Bookings the office waits an answer for. The plan of the group says what is booked; this record says how far the answer is.
// Shared by the server and the bookings page.
const bookingStates={draft:'İstenmedi',asked:'Yanıt bekleniyor',confirmed:'Onaylandı',refused:'Yer yok',cancelled:'İptal bildirildi'};
const bookingKinds={hotel:'Otel',restaurant:'Restoran'};
const bookingMails={request:'Rezervasyon talebi',change:'Değişiklik',reminder:'Hatırlatma',cancel:'İptal'};
const bookingRooms={single:'SGL',twin:'TWN',double:'DBL',triple:'TRP',quadruple:'QUAD'};
const bookingWord=value=>String(value??'').trim().replace(/\s+/g,' ');
const bookingSame=value=>bookingWord(value).toLocaleLowerCase('tr-TR');
const bookingDay=date=>date?date.split('-').reverse().join('.'):'';
const bookingNights=(from,to)=>from&&to&&to>from?Math.round((Date.parse(to)-Date.parse(from))/864e5):0;
// What the supplier was told. When one of these changes, the old answer no longer counts.
const bookingFacts=row=>({date:row.date||'',to:row.to||'',time:row.time||'',meal:row.meal||'',menu:row.menu||'',pax:Number(row.pax)||0,rooms:Object.entries(bookingRooms).filter(([key])=>Number(row.rooms?.[key])>0).map(([key,label])=>Number(row.rooms[key])+' '+label).join(', '),board:row.board||''});
const bookingChanges=(before,after)=>before?Object.keys(after).filter(key=>(before[key]||'')!==(after[key]||'')):[];
function bookingSources(group){
  const plan=group.operationalPlan||{},rows=name=>(Array.isArray(plan[name])?plan[name]:[]).filter(row=>row&&typeof row==='object'),seen=new Map();
  return [
    ...rows('hotels').map((h,index)=>({h,index})).filter(({h})=>h.hotel&&h.status!=='İptal').map(({h,index})=>({kind:'hotel',index,name:bookingWord(h.hotel),city:h.city||'',date:h.checkIn||'',to:h.checkOut||'',board:h.board||'',pax:Number(h.pax)||Number(group.pax)||0,rooms:h.rooms&&Object.values(h.rooms).some(Number)?h.rooms:group.rooms||{},planned:h.status||'',confirmation:h.confirmation||''})),
    ...rows('days').filter(d=>d.type==='Restoran'&&d.title).map(d=>({kind:'restaurant',name:bookingWord(d.title),city:d.location||'',date:d.date||'',time:d.time||'',meal:d.meal||'Öğle yemeği',menu:d.menu||'',pax:Number(d.pax)||Number(group.pax)||0}))
  ].sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||(a.time||'').localeCompare(b.time||'')).map(row=>{
    const base=[row.kind,row.date,row.meal||'',bookingSame(row.name)].join('|'),n=seen.get(base)||0;seen.set(base,n+1);
    return {...row,key:base+(n?'|'+n:'')};
  });
}
const bookingPlanStates={'Onaylı':'confirmed','Onay bekliyor':'asked'},bookingPlanWords={confirmed:'Onaylı',asked:'Onay bekliyor'};
// Puts each record next to its plan row: first the same day, then the same supplier on another day.
// A record whose plan row is gone stays on the list until the supplier is told.
function bookingRows(group,items,{day,now,closed=false}){
  const sources=closed?[]:bookingSources(group),left=new Set(items),found=new Map();
  for(const near of [(s,i)=>s.date===i.facts?.date&&(s.meal||'')===(i.facts?.meal||''),()=>true])for(const s of sources){
    if(found.has(s))continue;
    const item=[...left].find(i=>i.kind===s.kind&&bookingSame(i.name)===bookingSame(s.name)&&near(s,i));if(item){found.set(s,item);left.delete(item);}
  }
  const show=(s,item,gone)=>{
    let state=item?.state||'draft';
    // The hotel's own status in the plan wins: the group form can change it too.
    if(s.kind==='hotel'&&!gone&&(bookingPlanWords[state]||'')!==(bookingPlanStates[s.planned]?s.planned:''))state=bookingPlanStates[s.planned]||'draft';
    const facts=bookingFacts(s),changed=!gone&&['asked','confirmed'].includes(state)?bookingChanges(item?.facts,facts):[],late=state==='asked'&&!!item?.deadline&&item.deadline<=now;
    const soon=!!s.date&&s.date<=bookingPlus(day,7)&&['draft','refused'].includes(state);
    const past=!!(s.to||s.date)&&(s.to||s.date)<day;
    const todo=past?'':gone?'gone':changed.length?'changed':state==='refused'?'refused':late?'late':state==='draft'?'draft':state==='asked'?'asked':'';
    return {key:item?.id||s.key,id:item?.id||'',rev:item?.rev||'',kind:s.kind,name:s.name,city:s.city||'',...(s.index===undefined?{}:{index:s.index}),...facts,state,todo,changed,soon,past,ref:(s.kind==='hotel'&&!gone?s.confirmation:item?.ref)||'',deadline:item?.deadline||'',note:item?.note||'',email:item?.email||'',mails:item?.mails||[],told:item?.facts||null};
  };
  return [...sources.map(s=>show(s,found.get(s),false)),...[...left].filter(i=>['asked','confirmed'].includes(i.state)&&(i.facts?.to||i.facts?.date||'')>=day).map(i=>show({kind:i.kind,name:i.name,city:i.city,...i.facts},i,true))].map(row=>row.todo==='gone'?{...row,rooms:row.told?.rooms||''}:row);
}
const bookingPlus=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
// The letter to the supplier: names no guest and no price. The person reads and may change it before it goes.
const bookingLetters={
  tr:{subject:{request:'Rezervasyon talebi',change:'Rezervasyon değişikliği',reminder:'Hatırlatma: rezervasyon onayı',cancel:'Rezervasyon iptali'},hello:'Merhaba,',
    lead:{request:'Aşağıdaki rezervasyonu rica ederiz.',change:'Daha önce ilettiğimiz rezervasyon aşağıdaki gibi değişti.',reminder:'Aşağıdaki rezervasyon talebimiz için yanıtınızı bekliyoruz.',cancel:'Aşağıdaki rezervasyonu iptal etmenizi rica ederiz.'},
    group:'Grup',in:'Giriş',out:'Çıkış',nights:'gece',date:'Tarih',time:'Saat',meal:'Öğün',menu:'Menü',pax:'Kişi sayısı',rooms:'Odalar',board:'Pansiyon',before:'önceki',by:'Yazılı onayınızı ve konfirme numaranızı en geç {} tarihine kadar iletmenizi rica ederiz.',ask:'Yazılı onayınızı ve konfirme numaranızı iletmenizi rica ederiz.',told:'İptali yazılı olarak onaylamanızı rica ederiz.',bye:'İyi çalışmalar'},
  en:{subject:{request:'Booking request',change:'Booking change',reminder:'Reminder: booking confirmation',cancel:'Booking cancellation'},hello:'Hello,',
    lead:{request:'We would like to make the following booking.',change:'The booking we sent you has changed as follows.',reminder:'We are waiting for your answer to the following booking request.',cancel:'Please cancel the following booking.'},
    group:'Group',in:'Check-in',out:'Check-out',nights:'nights',date:'Date',time:'Time',meal:'Meal',menu:'Menu',pax:'Guests',rooms:'Rooms',board:'Board',before:'before',by:'Please send your written confirmation and confirmation number by {}.',ask:'Please send your written confirmation and confirmation number.',told:'Please confirm the cancellation in writing.',bye:'Kind regards'}
};
const bookingMealWords={'Kahvaltı':'Breakfast','Öğle yemeği':'Lunch','Akşam yemeği':'Dinner'};
function bookingLetter({type,lang,row,group,office='',sender='',deadline=''}){
  const t=bookingLetters[lang]||bookingLetters.tr,old=type==='change'?row.told||{}:{},line=(label,key,show=x=>x)=>{const value=row[key];if(!value)return '';const was=old[key]&&old[key]!==value?' ('+t.before+': '+show(old[key])+')':'';return label+': '+show(value)+was;};
  const hotel=row.kind==='hotel',nights=bookingNights(row.date,row.to),meal=x=>lang==='en'?bookingMealWords[x]||x:x;
  const facts=[t.group+': '+group.name,line(hotel?t.in:t.date,'date',bookingDay),line(t.out,'to',bookingDay)+(row.to&&nights?' · '+nights+' '+(lang==='en'&&nights===1?'night':t.nights):''),line(t.time,'time'),line(t.meal,'meal',meal),line(t.menu,'menu'),line(t.pax,'pax'),hotel?line(t.rooms,'rooms'):'',line(t.board,'board')].filter(Boolean);
  const when=deadline?bookingDay(deadline.slice(0,10))+' '+deadline.slice(11):'',end=type==='cancel'?t.told:when?t.by.replace('{}',when):t.ask;
  return {subject:[t.subject[type],group.name,row.name,bookingDay(row.date)].filter(Boolean).join(' · '),text:[t.hello,'',t.lead[type],'',row.name,...facts,...(row.ref&&type!=='request'?[(lang==='en'?'Confirmation no.':'Konfirme no')+': '+row.ref]:[]),'',end,'',t.bye,sender,office].filter((x,i,all)=>x||i<all.length-2).join('\n').trim()};
}
