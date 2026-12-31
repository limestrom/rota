// More invented tours, spread over the past year and the coming months, so lists and reports are not empty.
const demoRoutes=[
  ['Classic Türkiye',['İstanbul',3,'Kapadokya',3,'Pamukkale',1,'Kuşadası',2],['Sultanahmet Square','Topkapı Palace','Bosphorus cruise','Göreme Open-Air Museum','Uçhisar Castle','Ihlara Valley','Travertines','Ephesus','Şirince']],
  ['Istanbul and Bursa',['İstanbul',3,'Bursa',1],['Around Hagia Sophia','Topkapı Palace','Bosphorus cruise','Grand Mosque and Koza Han']],
  ['Cappadocia getaway',['Kapadokya',3],['Göreme Open-Air Museum','Derinkuyu underground city','Avanos pottery workshop']],
  ['Mediterranean coast',['Antalya',3,'Side',2,'Alanya',2],['Kaleiçi old town','Aspendos','Düden Waterfall','Side Ancient Theatre','Manavgat','Alanya Castle','Free day']],
  ['Lycian Way',['Fethiye',3,'Kaş',2,'Antalya',1],['Ölüdeniz','Saklıkent','Xanthos','Kekova boat trip','Patara','Termessos']],
  ['North Aegean',['Çanakkale',2,'İzmir',2,'Çeşme',1],['Troy','Gelibolu','Pergamon','Kemeraltı Bazaar','Alaçatı']],
  ['Ephesus and Pamukkale',['Kuşadası',3,'Pamukkale',1],['Ephesus','House of the Virgin Mary','Didyma and Miletus','Travertines']],
  ['Black Sea tour',['Trabzon',2,'Rize',2],['Sümela Monastery','Uzungöl','Ayder Plateau','Tea garden']],
  ['Food route',['Gaziantep',2,'Hatay',2],['Zeugma Museum','Coppersmiths\' Bazaar','Mosaic Museum','Long Bazaar']],
  ['Kars and the Eastern Express',['Ankara',1,'Erzurum',1,'Kars',2],['Anıtkabir mausoleum','Twin Minaret Madrasa','Ruins of Ani','Lake Çıldır']]
];
// Tours starting in each calendar month: spring and autumn are busy, winter is quiet.
const demoSeason=[1,1,2,4,5,3,2,2,5,4,2,2];
const demoVehicles=[36,37,38,46,27,19,30,46,54,27,46,19].map((cap,i)=>({plate:'SAMPLE COACH '+(i+1),driver:'Sample Driver '+(i+1),type:cap>40?'Otobüs':cap>20?'Midibüs':'Minibüs',cap,status:'Aktif'}));
const demoGuides=Array.from({length:10},(_,i)=>'Sample Guide '+(i+1));
function demoMoreSeed(taken){
  const today=demoDay(),busy=new Map(),key=text=>text.toLocaleUpperCase('tr-TR'),book=(name,from,to)=>busy.set(name,[...(busy.get(name)||[]),[from,to]]);
  const free=(name,from,to)=>!(busy.get(name)||[]).some(([a,b])=>a<=to&&from<=b);
  for(const g of taken){if(g.vehicle)book(key(g.vehicle),g.arrival,g.departure);if(g.guide)book(g.guide,g.arrival,g.departure);}
  const starts=[],month=new Date(today.slice(0,7)+'-01T00:00:00Z');
  for(let m=-11;m<=5;m++){
    const first=new Date(month);first.setUTCMonth(first.getUTCMonth()+m);const count=demoSeason[first.getUTCMonth()];
    for(let n=0;n<count;n++){const day=new Date(first);day.setUTCDate(2+Math.floor(n*27/count)+(m+11)%4);starts.push(Math.round((day-Date.parse(today+'T00:00:00Z'))/864e5));}
  }
  return starts.map((start,i)=>{
    const [displayName,cities,days]=demoRoutes[(i*3+Math.floor(i/10))%demoRoutes.length],nights=cities.reduce((n,x)=>n+(typeof x==='number'?x:0),0);
    const from=demoDay(start),to=demoDay(start+nights),pax=22+(i*7)%25,far=start>30,cancelled=i%19===11;
    const vehicle=far&&i%2?null:demoVehicles.find((v,n)=>v.cap>=pax&&v.cap<pax+30&&free(v.plate,from,to)),guide=far&&i%3===0?'':demoGuides.map((_,n)=>demoGuides[(n+i)%10]).find(name=>free(name,from,to))||'';
    if(!cancelled){if(vehicle)book(vehicle.plate,from,to);if(guide)book(guide,from,to);}
    const g=demoTour({id:11+i,displayName,pax,start,cities,days,guide,vehicle:vehicle?'Sample Coach '+vehicle.plate.split(' ').at(-1):'',driver:vehicle?.driver||'',agency:'Sample Travel '+(1+i*5%6),lunch:true});
    const past=to<today;
    // Hotels of the later tours are still being arranged.
    if(start>14&&!cancelled)for(const [n,h] of g.operationalPlan.hotels.entries())h.status=['Onaylı','Onay bekliyor','Taslak'][(i+n)%3];
    return {...g,status:cancelled?'Cancelled':past?'Done':far?'Waiting':'In Progress',checks:[true,!!guide,past||!far,!!vehicle],fleetAssignment:{driver:vehicle?.driver||'',supplier:''}};
  });
}
// Region visits of the tours, as calendar rows; ballooning and Chios appear as optional sales.
function demoTourVisits(type){
  const region={'İstanbul':'SEHIR','Kapadokya':'CAP','Pamukkale':'PAM','Kuşadası':'KUS','Bursa':'BUR'};
  return demoSeed().filter(g=>g.id>6&&g.status!=='Cancelled').flatMap(g=>g.operationalPlan.hotels.flatMap(h=>{
    const day=checkAdd(h.checkIn,h.checkOut>checkAdd(h.checkIn,1)?1:0);
    if(!region[h.city])return [];
    if(type==='bolge')return [[day,g.name,null,g.pax,h.city+' Sample Restaurant','',region[h.city],'',g.guide]];
    const sold=Math.ceil(g.pax*(.35+g.id%4/10));
    if(type==='balon'&&h.city==='Kapadokya')return [[day,g.name,sold,g.pax,'Sample Balloon Company',g.id%3?'Teyitli':'','demo-balon','',g.guide]];
    if(type==='chios'&&h.city==='Kuşadası'&&g.id%2)return [[day,g.name,Math.ceil(sold/2),g.pax,'',g.id%3?'Teyitli':'','demo-chios','',g.guide]];
    return [];
  }));
}
const demoTongues=[['İngilizce','İspanyolca'],['İspanyolca','Portekizce'],['İngilizce','Almanca'],['İspanyolca','İtalyanca'],['Fransızca','İngilizce'],['Portekizce','İngilizce'],['Almanca','Rusça'],['Japonca','İngilizce'],['İngilizce','Arapça'],['Çince','İngilizce']];
const demoGuideList=()=>demoGuides.map((name,i)=>({...contractNormalize({kind:'guide',name,phone:'+90 000 000 00 '+(10+i),licence:'DEMO-'+(1001+i),languages:['Türkçe',...demoTongues[i]]}),id:'demo-guide-'+i,archived:false}));
function demoContracts(){
  const from=demoDay(-60),far=demoDay(200),common={currency:'EUR',validFrom:from};
  return [
    ['Sample Valley Restaurant','Kapadokya','Sample Menu A','Öğle',24,demoDay(90)],['Sample Valley Restaurant','Kapadokya','Pottery kebab menu','Akşam',29,far],['Sample Bosphorus Restaurant','İstanbul','Fish menu','Akşam',38,far],
    ['Sample Bazaar Restaurant','İstanbul','Home cooking menu','Öğle',16,demoDay(18)],['Sample Travertine Kitchen','Pamukkale','Open buffet','Öğle',14,far],['Sample Olive Garden','Kuşadası','Aegean herbs menu','Öğle',21,far],['Sample Caravanserai Kitchen','Bursa','Iskender menu','Öğle',19,demoDay(-4)]
  ].map(([name,city,menuName,meal,price,validTo],i)=>({...contractNormalize({...common,email:'booking@'+demoSlug(name)+'.example',kind:'restaurant',name,city,menuName,meal,price,validTo}),id:i?'demo-menu-'+i:'demo-menu',archived:false})).concat([
    ['Sample Shore Hotel','İstanbul','Standard','BB',52,74,98,demoDay(90)],['Sample Rock Hotel','Kapadokya','Cave room','HB',68,96,124,far],['Sample Thermal Hotel','Pamukkale','Standard','HB',41,60,82,far],['Sample Harbour Hotel','Kuşadası','Sea view','HB',57,82,108,demoDay(22)],['Sample Uludağ Hotel','Bursa','Standard','BB',45,66,88,far]
  ].map(([name,city,roomType,board,singleRate,doubleRate,tripleRate,validTo],i)=>({...contractNormalize({...common,email:'booking@'+demoSlug(name)+'.example',kind:'hotel',name,city,roomType,board,singleRate,doubleRate,tripleRate,validTo}),id:i?'demo-hotel-'+i:'demo-hotel',archived:false}))).concat(demoCityContracts(common,far)).concat(demoGuideList());
}
// One hotel and one dinner menu for each city of the longer tours, so that their costs can be filled from contracts.
function demoCityContracts(common,validTo){
  return [...new Set(demoTours.flatMap(tour=>tour[3].filter(x=>typeof x==='string')))].flatMap((city,i)=>[
    {...contractNormalize({...common,email:'booking@'+demoSlug(city+' Sample Hotel')+'.example',kind:'hotel',name:city+' Sample Hotel',city,roomType:'Standard',board:'HB',singleRate:44+i*3,doubleRate:62+i*4,tripleRate:84+i*5,validTo}),id:'demo-city-hotel-'+i,archived:false},
    {...contractNormalize({...common,email:'booking@'+demoSlug(city+' Sample Restaurant')+'.example',kind:'restaurant',name:city+' Sample Restaurant',city,menuName:'Local menu',meal:'Akşam',price:15+i%5,validTo}),id:'demo-city-menu-'+i,archived:false}]);
}
// Prices of the longer example tours. The second one has none, so that the contract button has something to do.
function demoCosts(group){
  if(![7,9,10].includes(Number(group?.id))||!/^DEMO-1\d\d$/.test(group.name))return [];
  const contracts=demoContracts(),lines=costRows(group.operationalPlan,[]).flatMap(({kind,source},i)=>{
    const line={id:'demo-cost-'+i,kind,ref:costRef(source),currency:'EUR'},contract=costContracts(contracts,source)[0];
    if(kind==='flight')return [{...line,price:74,sale:90,payment:'account'}];
    if(kind==='museum')return [{...line,price:8+i%4*3,sale:12+i%4*3,free:1,payment:'museumcard'}];
    if(!contract)return [];
    const next=costFromContract(line,contract);
    if(kind==='restaurant')return [{...next,sale:contract.price+5,free:1,payment:'cash',guidePays:true}];
    return [{...next,saleRates:Object.fromEntries(Object.entries(next.rates).map(([key,rate])=>[key,rate+14])),free:1,freeRoom:'double',payment:'account'}];
  });
  const own=[['citytax','City tax','personNight',2],['tips','Hotel and driver tips','personDay',1.5],['water','Water on the coach','personDay',.5],['parking','Parking','day',12]];
  return [...lines,...own.map(([kind,item,basis,price])=>({id:'demo-cost-'+kind,kind,item,basis,price,currency:'EUR',payment:'cash',guidePays:true}))].map(costLine).filter(Boolean);
}
// Sales, fee and advance of the longer example tours. One sale of the first tour is still waiting for the office.
function demoSales(group){
  if(![7,9].includes(Number(group?.id))||!/^DEMO-1\d\d$/.test(group.name))return {sales:[],fees:[],advances:[]};
  const at=demoDay(-1)+'T18:30:00.000Z',day=group.arrival,person=String(group.guides||group.guide||'Sample Guide'),mark=(row,i)=>({...row,by:person,at,source:'guide',rev:'demo-'+i});
  const sales=[
    {id:'demo-sale-1',type:'tour',name:'Folk dance evening',date:day,currency:'EUR',payment:'cash',people:14,price:45,cost:26,held:true,checked:true},
    {id:'demo-sale-2',type:'shop',name:'Sample Carpet Weavers',date:day,currency:'USD',payment:'card',people:3,amount:4200,rate:30,checked:true},
    ...(Number(group.id)===7?[{id:'demo-sale-3',type:'tour',name:'Sunset boat trip',date:day,currency:'EUR',payment:'card',people:9,price:35}]:[])
  ];
  return {sales:sales.map(row=>saleClean('sales',row)).filter(Boolean).map(mark),
    fees:[mark({id:'demo-fee-1',person,service:'Tour guiding',language:'English',rate:110,currency:'EUR'},4)],advances:[mark({id:'demo-advance-1',person,date:day,amount:1500,currency:'EUR',payment:'cash'},5)]};
}
// The offer behind the longer example tours: planned costs close to today's, and the price.
function demoQuote(group){
  const lines=demoCosts(group),book=demoSales(group);if(!lines.length||!group.pax)return null;
  const base={currency:'EUR',pax:group.pax,free:1,rates:{USD:.92}},costs=profitFreeze({group,lines,book,quote:base});if(!costs)return null;
  const planned=Object.fromEntries(Object.entries(costs).map(([key,value],i)=>[key,Math.round(value*[.96,1.03,.98,1][i%4]/10)*10]));
  // The same price per night as in the example finance records.
  return profitQuote({...base,ref:'Q-'+group.name.slice(5),date:checkAdd(group.arrival,-60),price:costNights(group.arrival,group.departure)*118,optional:400,shop:900,costs:planned});
}
// Invented guests, two to a room, so that the rooming list and the guide file have something to show.
function demoDocuments(group){
  if(![7,9,10].includes(Number(group.id)))return {};
  const first=['Lucía','Carlos','Elena','Javier','Marta','Pablo','Sofía','Andrés','Clara','Diego'],last=['Sample','Example','Invented','Trial'];
  const hotel=group.operationalPlan?.hotels?.[0]?.hotel||'',twins=(group.rooms?.twin||0)*2;
  return {contact:{guidePhone:'+90 000 000 00 00',emergency:'Sample Office · +90 000 000 00 01'},cover:{tipTax:'Tips and city tax are paid by the guide.',shops:'Sample Carpet Weavers'},
    rooms:Array.from({length:group.pax||0},(_,i)=>({name:first[i%10]+' '+last[Math.floor(i/10)%4],hotel,number:String(101+Math.floor(i/2)),type:i<twins?'TWN':'DBL',note:i===4?'Vegetarian':''}))};
}
// Invented records of the other screens. Used only until the agency saves its first own record there.
const demoOnly=(env,make,empty)=>env.ROTA_REQUIRE_DATA==='1'?empty:make();
const demoStart=(env,make)=>env.ROTA_REQUIRE_DATA==='1'?undefined:JSON.stringify(make());
const demoPeople=['Sample Coordinator 1','Sample Coordinator 2','Sample Coordinator 3'];
function demoConfirmations(){
  const list=[['hotel','confirmed',0],['transfer','pending',0],['museum','sent',1],['guide','confirmed',0],['meal','pending',2],['balloon','confirmed',1],['hotel','pending',3],['museum','confirmed',1]];
  const groups=demoSeed().filter(g=>g.status!=='Cancelled'&&g.id!==7&&g.id!==10&&g.departure>=demoDay()&&g.arrival<=demoDay(12));
  const records=groups.slice(0,14).map((g,i)=>{
    const [service,status,add]=list[i%list.length],first=g.arrival>demoDay()?g.arrival:demoDay(),date=checkAdd(first,add)>g.departure?g.departure:checkAdd(first,add);
    return confirmationRecord({id:'demo-teyit-'+i,group:g,service,status,date,deadline:status==='confirmed'?'':checkAdd(date,-1)+'T17:00',confirmedAt:status==='confirmed'?demoDay(-1)+'T11:30':'',owner:demoPeople[i%3],source:status==='confirmed'?'Sample e-mail':'',note:i%3?'':'Ask again for the number of guests.'});
  });
  return {records:records.filter(Boolean),delivery:groups.slice(0,6).map((g,i)=>deliveryRecord({group:g,checks:{flights:true,hotels:i%3!==1,program:i%2===0,rooming:i<2,included:i===0}})).filter(Boolean)};
}
// Answers of hotels and restaurants for the coming tours: some confirmed, some waiting, one late, one refused, one changed, one taken out of the plan.
function demoBookings(){
  const day=demoDay(),items=[],at=n=>demoDay(n)+'T09:20:00.000Z';let n=0;
  for(const g of demoSeed().filter(g=>g.departure>=day&&g.status!=='Cancelled')){
    for(const s of bookingSources(g)){
      if((s.to||s.date)<day||s.kind==='hotel'&&!bookingPlanStates[s.planned])continue;
      const i=n++,far=s.date>demoDay(16);
      const state=s.kind==='hotel'?bookingPlanStates[s.planned]:i%23===9?'refused':far?i%5?'':'asked':i%7===3?'asked':i%11===6?'':'confirmed';if(!state)continue;
      const facts=bookingFacts(s),late=state==='asked'&&i%2===0,email='booking@'+demoSlug(s.name)+'.example';
      if(state==='confirmed'&&i%17===5)facts.pax=Math.max(1,facts.pax-3);
      const mail=(type,back)=>({type,to:email,subject:bookingLetter({type,lang:'en',row:{...s,...facts,ref:''},group:g}).subject,at:at(back),by:demoPeople[i%3],how:'demo'});
      items.push({id:'demo-booking-'+i,groupId:g.id,groupName:g.name,kind:s.kind,name:s.name,city:s.city,state,facts,ref:state==='confirmed'?'CNF-'+(4100+i*7):'',deadline:state==='asked'?demoDay(late?-1:2+i%4)+'T17:00':'',note:state==='refused'?'Full on this date. Ask for a table at 20:30 or find another place.':'',email,mails:[...(late?[mail('reminder',-1)]:[]),mail('request',-4)],rev:'demo-'+i});
    }
  }
  const g=demoSeed().find(g=>g.id===10);
  items.push({id:'demo-booking-out',groupId:10,groupName:g.name,kind:'restaurant',name:'Sample Olive Garden',city:'Kuşadası',state:'confirmed',facts:bookingFacts({date:checkAdd(g.arrival,3),time:'13:00',meal:'Öğle yemeği',menu:'Aegean herbs menu',pax:g.pax}),ref:'CNF-3990',deadline:'',note:'',email:'booking@sample-olive-garden.example',mails:[],rev:'demo-out'});
  return {items};
}
const demoSlug=name=>name.toLocaleLowerCase('tr-TR').replace(/[çğıöşü]/g,c=>'cgiosu'['çğıöşü'.indexOf(c)]).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
function demoHandover(){
  return [
    ['task','open','Complete the Cappadocia balloon list','Send the passport names for DEMO-109 to the company.',0,'18:00'],['task','waiting','Room distribution at the Pamukkale hotel','Waiting for the room list from the hotel; call again in the evening.',0,'20:00'],
    ['task','open','Dinner time of the Van group','Ask the restaurant for 20:00 instead of 19:30.',1,'12:00'],['task','done','Looking for a guide in Trabzon','Two guides were asked; they will reply tomorrow.',0,'16:00'],
    ['shift','open','Evening duty','',0,'23:00'],['leave','open','Annual leave','',1,'18:00']
  ].map(([type,status,title,next,add,time],i)=>handoverRecord({id:'demo-devir-'+i,type,status,title,next,owner:demoPeople[i%3],day:demoDay(add),start:type==='task'?'':demoDay(add)+'T09:00',due:demoDay(add)+'T'+time,transferId:''}));
}
function demoField(){
  const at=(add,time)=>demoDay(add)+'T'+time,now=new Date().toISOString();
  return [
    {type:'program',status:'open',title:'Göreme Open-Air Museum',group:'DEMO-109',venue:'Göreme Open-Air Museum',start:at(1,'09:30'),end:at(1,'11:30')},
    {type:'closure',status:'done',title:'Hall closed for maintenance',venue:'Topkapı Palace',source:'Sample notice',start:at(2,'09:00'),end:at(2,'17:00')},
    {type:'ticket',status:'open',title:'Flight tickets to Kars',group:'DEMO-107',owner:demoPeople[0],start:at(3,'17:00')},
    {type:'option',status:'waiting',title:'Antalya hotel option',group:'DEMO-109',owner:demoPeople[1],start:at(2,'12:00')},
    {type:'meal',status:'open',title:'Dinner slip',group:'DEMO-107',venue:'Mardin Sample Restaurant',menu:'Local menu, 4 vegetarian',guests:32,crew:2,water:16,start:at(0,'19:30')},
    {type:'request',status:'open',title:'Wheelchair',group:'DEMO-103',planned:'Front row on the coach and a hotel room near the ground floor',owner:demoPeople[2],next:'Check the room number with the hotel',start:at(0,'10:00')},
    {type:'incident',status:'done',title:'Lost suitcase',group:'DEMO-108',planned:'The suitcase was due with the group',observed:'One suitcase did not arrive; a report was filed',source:'Guide report',owner:demoPeople[0],next:'The suitcase was delivered to the hotel',start:at(-1,'11:00')}
  ].map((r,i)=>({...fieldRecord({id:'demo-saha-'+i,...r}),createdAt:now,updatedAt:now,updatedBy:'Demo Operations'}));
}
function demoNotices(){
  return [['Balloon flights','Because of the wind, flight times are settled every evening at 20:00. Write to the guides after that.',0],['New museum hours','In winter, open-air museums close at 17:00. Check the programmes accordingly.',-3],['End-of-month check','Review the hotel and vehicle records of finished tours before the month closes.',-8]]
    .map(([title,text,add],i)=>({id:'demo-duyuru-'+i,title,text,at:demoDay(add)+'T08:15:00.000Z'}));
}
// Budget of one tour in euro: income by head, costs by night, and what has been settled so far.
function demoFinance(group){
  const pax=groupInteger(group?.pax,1,9999),nights=pax?Math.round((Date.parse(group.departure)-Date.parse(group.arrival))/864e5):0;
  if(!pax||!nights||group.status==='Cancelled'||!/^DEMO-1\d\d$/.test(group.name)||Number(group.name.slice(5))!==group.id+100)return finEmpty();
  const past=group.departure<demoDay(),started=group.arrival<=demoDay(),at=demoDay(-2)+'T09:00:00.000Z',actor='Demo Operations',meta=id=>({id,addedAt:at,actor}),state=finEmpty();
  const rows=[['income','Tour price',pax*nights*118],['expense','Hotels',pax*nights*46],['expense','Coach and fuel',nights*340],['expense','Museums and meals',pax*nights*17],['staff','Guide fee',nights*110]];
  rows.forEach(([kind,item,amount],i)=>{for(const stage of started?['planned','actual']:['planned']){
    const row=finRow({kind,category:'general',stage,item,date:group.arrival,source:'Sample record',currency:'EUR',minor:100*(stage==='actual'&&kind==='expense'?Math.round(amount*(.95+i*.03)):amount)});
    if(!row)continue;
    const id='demo-'+group.id+'-'+i+stage[0];state.entries.push({...row,...meta(id),draft:''});
    if(stage==='actual'&&(past||i<2))state.settlements.push({...meta(id+'-o'),currency:row.currency,minor:past?row.minor:Math.round(row.minor/2),digits:row.digits,entryId:id,date:past?group.departure:demoDay(),source:'Sample receipt'});
  }});
  state.history=[{...meta('demo-'+group.id+'-h'),event:'Sample budget record'}];
  return state;
}
function demoFeedback(group){
  if(!/^DEMO-1\d\d$/.test(group.name)||group.id<11&&group.id!==7&&group.id!==1||!(group.arrival<=demoDay()))return [];
  const notes=[[5,'guide','Our guide was very attentive and answered every question patiently.'],[4,'program','The programme was full; a free afternoon would have been nice.'],[5,'general','The whole family was very happy.'],[3,'meal','The lunches were much alike.'],[4,'hotel','The room was clean and breakfast had plenty of choice.'],[2,'transport','The air conditioning on the coach was weak in the back rows.'],[5,'program','Watching the balloons was unforgettable.'],[4,'transport','The driver was careful and on time.']];
  return Array.from({length:4+group.id%4},(_,i)=>{const [rating,category,note]=notes[(i+group.id)%notes.length],closed=rating<=2&&group.id%2===0,at=demoDay(-1)+'T1'+i+':20:00.000Z';
    return {id:'demo-yorum-'+group.id+'-'+i,rating,category,note,at,followup:rating<=2?closed?'closed':'open':'none',resolution:closed?{note:'The company was called and the air conditioning was serviced.',at,by:'Demo Operations'}:null};});
}
