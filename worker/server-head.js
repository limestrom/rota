// Isolated demo fixtures. Never read from or connect to operational sources.
const demoDay=(offset=0)=>{
  const date=new Date();
  date.setUTCDate(date.getUTCDate()+offset);
  return date.toISOString().slice(0,10);
};
const demoCities=['İstanbul','Kapadokya','Pamukkale','Kuşadası','Bursa','İstanbul'];
const demoRegions=['SEHIR','CAP','PAM','KUS','BUR','BOGAZ'];
// Longer example tours that move from city to city. Two are complete, two still miss something.
const demoTours=[
  ['Doğu ve Güneydoğu',32,-3,['Gaziantep',2,'Şanlıurfa',1,'Mardin',2,'Van',3],['Zeugma Müzesi','Halfeti teknesi','Göbeklitepe','Mardin çarşısı','Dara antik kenti','Akdamar Adası','Van Kalesi','Van kahvaltısı'],null],
  ['Karadeniz yaylaları',16,-1,['Trabzon',3,'Rize',2,'Samsun',1],['Sümela Manastırı','Uzungöl','Trabzon çarşısı','Ayder Yaylası','Çay bahçesi','Bandırma Vapuru'],'guide'],
  ['Kapadokya ve Akdeniz',21,0,['Kapadokya',3,'Konya',1,'Antalya',3],['Uçhisar Kalesi','Göreme Açık Hava Müzesi','Derinkuyu yeraltı şehri','Mevlana Müzesi','Kaleiçi','Aspendos','Serbest gün'],'vehicle'],
  ['Ege kıyıları',24,1,['İzmir',2,'Kuşadası',2,'Pamukkale',1,'Bodrum',2],['Kemeraltı','Bergama','Efes','Şirince','Travertenler','Bodrum Kalesi','Tekne gezisi'],null]
];
const demoTourSeed=()=>demoTours.map(([displayName,pax,start,cities,days,missing],i)=>demoTour({id:7+i,displayName,pax,start,cities,days,
  agency:'Örnek Seyahat '+(i%2+1),guide:missing==='guide'?'':'Örnek Rehber '+(4+i),vehicle:missing==='vehicle'?'':'Örnek Araç '+(4+i),driver:'Örnek Sürücü '+(4+i)}));
function demoTour({id,displayName,pax,start,cities,days,agency,guide,vehicle,driver,lunch}){
  const arrival=demoDay(start),hotels=[],at=n=>hotels.findLast(h=>h.checkIn<=demoDay(start+n));
  let night=start;
  for(let n=0;n<cities.length;n+=2){hotels.push({city:cities[n],hotel:cities[n]+' Örnek Otel',checkIn:demoDay(night),checkOut:demoDay(night+cities[n+1]),status:'Onaylı'});night+=cities[n+1];}
  const departure=demoDay(night),flights=[
    {id:'1',kind:'Geliş',date:arrival,time:'09:10',flight:'DM'+(99+id),from:'IST Havalimanı',to:cities[0],greeter:guide},
    {id:'2',kind:'Dönüş',date:departure,time:'18:40',flight:'DM'+(199+id),from:cities.at(-2),to:'IST Havalimanı',greeter:guide}
  ];
  // Generated tours eat lunch at the region's restaurant; the detailed ones list their dinners.
  const meal=n=>lunch?{time:'13:00',meal:'Öğle yemeği',title:at(n).city+' Örnek Restoran',location:at(n).city}:{time:'19:30',meal:'Akşam yemeği',title:'Akşam yemeği',location:at(n).hotel};
  return {id,name:'DEMO-'+(100+id),displayName,agency,branch:'Rota Demo',market:'Demo',country:'TR',arrival,departure,pax,guide,vehicle,manual:true,groupType:'Series Group',status:'In Progress',
    checks:[true,true,true,true,true,true],itinerary:displayName+' kurgusal tur programı',notes:'Bu kayıt yalnızca demo içindir.',
    ...(vehicle?{flightTransferRemaps:Object.fromEntries(flights.map(f=>[f.id,{offset:f.kind==='Geliş'?45:180,duration:60,status:'confirmed',vehicle,driver,contact:guide}]))}:{}),
    operationalPlan:{flights,hotels,days:days.flatMap((title,n)=>[{linkId:'demo-'+id+'-'+n+'a',date:demoDay(start+n),time:n||lunch?'09:30':'12:30',type:'Tur',title,location:at(n).city},
      {linkId:'demo-'+id+'-'+n+'b',date:demoDay(start+n),type:'Restoran',...meal(n)}]),optionalTours:[]}};
}
// Made once a day; every caller gets its own copy, because some of them change it.
let demoMade={day:'',text:''};
const demoSeed=()=>{
  const day=demoDay();
  if(demoMade.day!==day){const near=[...demoCitySeed(),...demoTourSeed()];demoMade={day,text:JSON.stringify([...near,...demoMoreSeed(near)])};}
  return JSON.parse(demoMade.text);
};
const demoCitySeed=()=>demoCities.map((city,i)=>{
  const arrival=demoDay(i-2),departure=demoDay(i+2),name='DEMO-'+(101+i);
  const hotel=city+' Örnek Otel',guide='Örnek Rehber '+(i%3+1),vehicle='Örnek Araç '+(i%3+1);
  return {id:i+1,name,displayName:city+' Örnek Turu',agency:'Örnek Seyahat '+(i%2+1),branch:'Rota Demo',market:'Demo',country:'TR',
    arrival,departure,pax:18+i*3,guide,vehicle,manual:true,groupType:'Series Group',status:'In Progress',
    checks:[true,true,i%2===0,false,true,false],itinerary:city+' kurgusal tur programı',notes:'Bu kayıt yalnızca demo içindir.',route:[{city,hotel,from:arrival,to:departure,hotelNote:'Örnek rezervasyon'}],
    operationalPlan:{flights:[
      {kind:'Geliş',date:arrival,time:i%2?'10:15':'08:20',flight:'DM'+(100+i),from:'IST Havalimanı',to:hotel,greeter:guide},
      {kind:'Dönüş',date:departure,time:'17:30',flight:'DM'+(200+i),from:hotel,to:'IST Havalimanı',greeter:guide}
    ],hotels:[{city,hotel,checkIn:arrival,checkOut:departure}],days:[],optionalTours:[]}};
});
function initialWorkItems(){
  return [{id:'demo-prep',title:'DEMO-101 · Örnek grup hazırlığı',type:'Örnek tur',source:'Kurgusal demo',steps:[
    {id:'brief',text:'Rehber dosyasını hazırla',done:true},{id:'hotel',text:'Örnek otel teyidini işle',done:false}
  ]}];
}
function demoProgramRows(){
  return demoSeed().map((g,i)=>({name:g.name,start:g.arrival,end:g.departure,agency:g.agency,pax:g.pax,guide:g.guide,owner:'Demo Operasyon',notes:g.notes,vehicle:g.vehicle,codes:[g.name],line:i+1,tab:g.arrival.slice(0,7),month:g.arrival.slice(0,7),sourceN:String(i+1),bundle:''}));
}
function demoCalendarRows(type){
  return [...demoCitySeed().flatMap((g,i)=>{
    const date=demoDay(i-1);
    if(type==='bolge')return [[date,g.name,null,g.pax,demoCities[i]+' Örnek Restoran','',demoRegions[i],'',g.guide]];
    if(type==='balon'&&i===1)return [[date,g.name,12,g.pax,'Örnek Balon İşletmesi','Teyitli','demo-balon','',g.guide]];
    if(type==='chios'&&i===3)return [[date,g.name,9,g.pax,'','Teyitli','demo-chios','',g.guide]];
    return [];
  }),...demoTourVisits(type)];
}

async function projectState(request,env,url){
  const key='projects-v1.json';
  const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
  try{
    if(request.method==='GET'){
      const object=await env.BUCKET.get(key);
      const state=object?JSON.parse(await object.text()):env.ROTA_REQUIRE_DATA==='1'?{version:1,projects:[]}:null;
      if(env.ROTA_REQUIRE_DATA==='1'&&(!state||state.version!==1||!Array.isArray(state.projects)))return reply({error:'Proje kaydı okunamadı.'},503);
      return reply({state,revision:object?.etag||''});
    }
    if(request.method!=='PUT')return reply({error:'Method not allowed'},405);
    if(request.headers.get('Origin')!==url.origin)return reply({error:'Forbidden'},403);
    const raw=await request.text();
    if(raw.length>6000000)return reply({error:'Backup too large'},413);
    let payload;
    try{payload=JSON.parse(raw);}catch{return reply({error:'Invalid JSON'},400);}
    const {state,revision}=payload??{};
    if(typeof revision!=='string'||state?.version!==1||!guardProjects(state.projects))return reply({error:'Invalid project state'},400);
    const object=await env.BUCKET.put(key,JSON.stringify(state),{onlyIf:revision?{etagMatches:revision}:{etagDoesNotMatch:'*'}});
    if(!object)return reply({error:'Project state changed'},409);
    return reply({state,revision:object.etag});
  }catch{return reply({error:'Storage unavailable'},503);}
}
