// More invented tours, spread over the past year and the coming months, so lists and reports are not empty.
const demoRoutes=[
  ['Klasik Türkiye',['İstanbul',3,'Kapadokya',3,'Pamukkale',1,'Kuşadası',2],['Sultanahmet Meydanı','Topkapı Sarayı','Boğaz turu','Göreme Açık Hava Müzesi','Uçhisar Kalesi','Ihlara Vadisi','Travertenler','Efes','Şirince']],
  ['İstanbul ve Bursa',['İstanbul',3,'Bursa',1],['Ayasofya çevresi','Topkapı Sarayı','Boğaz turu','Ulu Cami ve Koza Han']],
  ['Kapadokya kaçamağı',['Kapadokya',3],['Göreme Açık Hava Müzesi','Derinkuyu yeraltı şehri','Avanos çömlek atölyesi']],
  ['Akdeniz sahilleri',['Antalya',3,'Side',2,'Alanya',2],['Kaleiçi','Aspendos','Düden Şelalesi','Side Antik Tiyatrosu','Manavgat','Alanya Kalesi','Serbest gün']],
  ['Likya yolu',['Fethiye',3,'Kaş',2,'Antalya',1],['Ölüdeniz','Saklıkent','Ksanthos','Kekova tekne turu','Patara','Termessos']],
  ['Kuzey Ege',['Çanakkale',2,'İzmir',2,'Çeşme',1],['Troya','Gelibolu','Bergama','Kemeraltı','Alaçatı']],
  ['Efes ve Pamukkale',['Kuşadası',3,'Pamukkale',1],['Efes','Meryem Ana Evi','Didim ve Milet','Travertenler']],
  ['Karadeniz turu',['Trabzon',2,'Rize',2],['Sümela Manastırı','Uzungöl','Ayder Yaylası','Çay bahçesi']],
  ['Gastronomi rotası',['Gaziantep',2,'Hatay',2],['Zeugma Müzesi','Bakırcılar Çarşısı','Mozaik Müzesi','Uzun Çarşı']],
  ['Kars ve Doğu Ekspresi',['Ankara',1,'Erzurum',1,'Kars',2],['Anıtkabir','Çifte Minareli Medrese','Ani Harabeleri','Çıldır Gölü']]
];
// Tours starting in each calendar month: spring and autumn are busy, winter is quiet.
const demoSeason=[1,1,2,4,5,3,2,2,5,4,2,2];
const demoVehicles=[36,37,38,46,27,19,30,46,54,27,46,19].map((cap,i)=>({plate:'ÖRNEK ARAÇ '+(i+1),driver:'Örnek Sürücü '+(i+1),type:cap>40?'Otobüs':cap>20?'Midibüs':'Minibüs',cap,status:'Aktif'}));
const demoGuides=Array.from({length:10},(_,i)=>'Örnek Rehber '+(i+1));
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
    const g=demoTour({id:11+i,displayName,pax,start,cities,days,guide,vehicle:vehicle?'Örnek Araç '+vehicle.plate.split(' ').at(-1):'',driver:vehicle?.driver||'',agency:'Örnek Seyahat '+(1+i*5%6),lunch:true});
    const past=to<today;
    return {...g,status:cancelled?'Cancelled':past?'Done':far?'Waiting':'In Progress',checks:[true,!!guide,past||!far,!!vehicle],fleetAssignment:{driver:vehicle?.driver||'',supplier:''}};
  });
}
// Region visits of the tours, as calendar rows; ballooning and Chios appear as optional sales.
function demoTourVisits(type){
  const region={'İstanbul':'SEHIR','Kapadokya':'CAP','Pamukkale':'PAM','Kuşadası':'KUS','Bursa':'BUR'};
  return demoSeed().filter(g=>g.id>6&&g.status!=='Cancelled').flatMap(g=>g.operationalPlan.hotels.flatMap(h=>{
    const day=checkAdd(h.checkIn,h.checkOut>checkAdd(h.checkIn,1)?1:0);
    if(!region[h.city])return [];
    if(type==='bolge')return [[day,g.name,null,g.pax,h.city+' Örnek Restoran','',region[h.city],'',g.guide]];
    const sold=Math.ceil(g.pax*(.35+g.id%4/10));
    if(type==='balon'&&h.city==='Kapadokya')return [[day,g.name,sold,g.pax,'Örnek Balon İşletmesi',g.id%3?'Teyitli':'','demo-balon','',g.guide]];
    if(type==='chios'&&h.city==='Kuşadası'&&g.id%2)return [[day,g.name,Math.ceil(sold/2),g.pax,'',g.id%3?'Teyitli':'','demo-chios','',g.guide]];
    return [];
  }));
}
function demoContracts(){
  const from=demoDay(-60),far=demoDay(200),common={currency:'EUR',validFrom:from};
  return [
    ['Örnek Vadi Restoranı','Kapadokya','Örnek Menü A','Öğle',24,demoDay(90)],['Örnek Vadi Restoranı','Kapadokya','Testi kebabı menüsü','Akşam',29,far],['Örnek Boğaz Lokantası','İstanbul','Balık menüsü','Akşam',38,far],
    ['Örnek Çarşı Lokantası','İstanbul','Esnaf menüsü','Öğle',16,demoDay(18)],['Örnek Traverten Sofrası','Pamukkale','Açık büfe','Öğle',14,far],['Örnek Zeytin Bahçesi','Kuşadası','Ege otları menüsü','Öğle',21,far],['Örnek Hanlar Sofrası','Bursa','İskender menüsü','Öğle',19,demoDay(-4)]
  ].map(([name,city,menuName,meal,price,validTo],i)=>({...contractNormalize({...common,kind:'restaurant',name,city,menuName,meal,price,validTo}),id:i?'demo-menu-'+i:'demo-menu',archived:false})).concat([
    ['Örnek Kıyı Oteli','İstanbul','Standart','BB',52,74,98,demoDay(90)],['Örnek Kaya Oteli','Kapadokya','Mağara oda','HB',68,96,124,far],['Örnek Termal Otel','Pamukkale','Standart','HB',41,60,82,far],['Örnek Liman Oteli','Kuşadası','Deniz manzaralı','HB',57,82,108,demoDay(22)],['Örnek Uludağ Oteli','Bursa','Standart','BB',45,66,88,far]
  ].map(([name,city,roomType,board,singleRate,doubleRate,tripleRate,validTo],i)=>({...contractNormalize({...common,kind:'hotel',name,city,roomType,board,singleRate,doubleRate,tripleRate,validTo}),id:i?'demo-hotel-'+i:'demo-hotel',archived:false})));
}
// Invented records of the other screens. Used only until the agency saves its first own record there.
const demoOnly=(env,make,empty)=>env.ROTA_REQUIRE_DATA==='1'?empty:make();
const demoStart=(env,make)=>env.ROTA_REQUIRE_DATA==='1'?undefined:JSON.stringify(make());
const demoPeople=['Örnek Sorumlu 1','Örnek Sorumlu 2','Örnek Sorumlu 3'];
function demoConfirmations(){
  const list=[['hotel','confirmed',0],['transfer','pending',0],['museum','sent',1],['guide','confirmed',0],['meal','pending',2],['balloon','confirmed',1],['hotel','pending',3],['museum','confirmed',1]];
  const groups=demoSeed().filter(g=>g.status!=='Cancelled'&&g.id!==7&&g.id!==10&&g.departure>=demoDay()&&g.arrival<=demoDay(12));
  const records=groups.slice(0,14).map((g,i)=>{
    const [service,status,add]=list[i%list.length],first=g.arrival>demoDay()?g.arrival:demoDay(),date=checkAdd(first,add)>g.departure?g.departure:checkAdd(first,add);
    return confirmationRecord({id:'demo-teyit-'+i,group:g,service,status,date,deadline:status==='confirmed'?'':checkAdd(date,-1)+'T17:00',confirmedAt:status==='confirmed'?demoDay(-1)+'T11:30':'',owner:demoPeople[i%3],source:status==='confirmed'?'Örnek e-posta':'',note:i%3?'':'Kişi sayısı tekrar sorulacak.'});
  });
  return {records:records.filter(Boolean),delivery:groups.slice(0,6).map((g,i)=>deliveryRecord({group:g,checks:{flights:true,hotels:i%3!==1,program:i%2===0,rooming:i<2,included:i===0}})).filter(Boolean)};
}
function demoHandover(){
  return [
    ['task','open','Kapadokya balon listesini tamamla','DEMO-109 için pasaport adlarını firmaya ilet.',0,'18:00'],['task','waiting','Pamukkale oteli oda dağılımı','Otelden oda listesi bekleniyor; akşam tekrar ara.',0,'20:00'],
    ['task','open','Van grubu akşam yemeği saati','Restoranla 19:30 yerine 20:00 konuşulacak.',1,'12:00'],['task','done','Trabzon rehber araştırması','İki rehbere soruldu, yarın dönecekler.',0,'16:00'],
    ['shift','open','Akşam nöbeti','',0,'23:00'],['leave','open','Yıllık izin','',1,'18:00']
  ].map(([type,status,title,next,add,time],i)=>handoverRecord({id:'demo-devir-'+i,type,status,title,next,owner:demoPeople[i%3],day:demoDay(add),start:type==='task'?'':demoDay(add)+'T09:00',due:demoDay(add)+'T'+time,transferId:''}));
}
function demoField(){
  const at=(add,time)=>demoDay(add)+'T'+time,now=new Date().toISOString();
  return [
    {type:'program',status:'open',title:'Göreme Açık Hava Müzesi',group:'DEMO-109',venue:'Göreme Açık Hava Müzesi',start:at(1,'09:30'),end:at(1,'11:30')},
    {type:'closure',status:'done',title:'Bakım nedeniyle kapalı salon',venue:'Topkapı Sarayı',source:'Örnek duyuru',start:at(2,'09:00'),end:at(2,'17:00')},
    {type:'ticket',status:'open',title:'Kars uçak biletleri',group:'DEMO-107',owner:demoPeople[0],start:at(3,'17:00')},
    {type:'option',status:'waiting',title:'Antalya otel opsiyonu',group:'DEMO-109',owner:demoPeople[1],start:at(2,'12:00')},
    {type:'meal',status:'open',title:'Akşam yemeği fişi',group:'DEMO-107',venue:'Mardin Örnek Restoran',menu:'Yöresel menü, 4 vejetaryen',guests:32,crew:2,water:16,start:at(0,'19:30')},
    {type:'request',status:'open',title:'Tekerlekli sandalye',group:'DEMO-103',planned:'Otobüste ön sıra ve otelde giriş kata yakın oda',owner:demoPeople[2],next:'Otelle oda numarasını doğrula',start:at(0,'10:00')},
    {type:'incident',status:'done',title:'Kayıp bavul',group:'DEMO-108',planned:'Bavul grupla gelecekti',observed:'Bir bavul çıkmadı, tutanak tutuldu',source:'Rehber bildirimi',owner:demoPeople[0],next:'Bavul otele teslim edildi',start:at(-1,'11:00')}
  ].map((r,i)=>({...fieldRecord({id:'demo-saha-'+i,...r}),createdAt:now,updatedAt:now,updatedBy:'Demo Operasyon'}));
}
function demoNotices(){
  return [['Balon uçuşları','Rüzgâr nedeniyle uçuş saatleri her akşam 20:00’de netleşiyor. Rehberlere o saatten sonra yaz.',0],['Yeni müze saatleri','Kış döneminde açık hava müzeleri 17:00’de kapanıyor. Programları buna göre kontrol et.',-3],['Ay sonu kontrolü','Biten turların otel ve araç kayıtlarını ay kapanmadan gözden geçirin.',-8]]
    .map(([title,text,add],i)=>({id:'demo-duyuru-'+i,title,text,at:demoDay(add)+'T08:15:00.000Z'}));
}
// Budget of one tour in euro: income by head, costs by night, and what has been settled so far.
function demoFinance(group){
  const pax=groupInteger(group?.pax,1,9999),nights=pax?Math.round((Date.parse(group.departure)-Date.parse(group.arrival))/864e5):0;
  if(!pax||!nights||group.status==='Cancelled'||!/^DEMO-1\d\d$/.test(group.name)||Number(group.name.slice(5))!==group.id+100)return finEmpty();
  const past=group.departure<demoDay(),started=group.arrival<=demoDay(),at=demoDay(-2)+'T09:00:00.000Z',actor='Demo Operasyon',meta=id=>({id,addedAt:at,actor}),state=finEmpty();
  const rows=[['income','Tur bedeli',pax*nights*118],['expense','Oteller',pax*nights*46],['expense','Otobüs ve yakıt',nights*340],['expense','Müzeler ve yemekler',pax*nights*17],['staff','Rehber ücreti',nights*110]];
  rows.forEach(([kind,item,amount],i)=>{for(const stage of started?['planned','actual']:['planned']){
    const row=finRow({kind,category:'general',stage,item,date:group.arrival,source:'Örnek kayıt',currency:'EUR',minor:100*(stage==='actual'&&kind==='expense'?Math.round(amount*(.95+i*.03)):amount)});
    if(!row)continue;
    const id='demo-'+group.id+'-'+i+stage[0];state.entries.push({...row,...meta(id),draft:''});
    if(stage==='actual'&&(past||i<2))state.settlements.push({...meta(id+'-o'),currency:row.currency,minor:past?row.minor:Math.round(row.minor/2),digits:row.digits,entryId:id,date:past?group.departure:demoDay(),source:'Örnek dekont'});
  }});
  state.history=[{...meta('demo-'+group.id+'-h'),event:'Örnek bütçe kaydı'}];
  return state;
}
function demoFeedback(group){
  if(!/^DEMO-1\d\d$/.test(group.name)||group.id<11&&group.id!==7&&group.id!==1||!(group.arrival<=demoDay()))return [];
  const notes=[[5,'guide','Rehberimiz çok ilgiliydi, her soruyu sabırla yanıtladı.'],[4,'program','Program dolu doluydu, bir serbest öğleden sonra iyi olurdu.'],[5,'general','Ailece çok memnun kaldık.'],[3,'meal','Öğle yemekleri birbirine benziyordu.'],[4,'hotel','Oda temizdi, kahvaltı çeşitliydi.'],[2,'transport','Otobüsün kliması arka sıralarda yetersizdi.'],[5,'program','Balonları izlemek unutulmazdı.'],[4,'transport','Şoför dikkatli ve dakikti.']];
  return Array.from({length:4+group.id%4},(_,i)=>{const [rating,category,note]=notes[(i+group.id)%notes.length],closed=rating<=2&&group.id%2===0,at=demoDay(-1)+'T1'+i+':20:00.000Z';
    return {id:'demo-yorum-'+group.id+'-'+i,rating,category,note,at,followup:rating<=2?closed?'closed':'open':'none',resolution:closed?{note:'Firma arandı, klima bakımı yapıldı.',at,by:'Demo Operasyon'}:null};});
}
