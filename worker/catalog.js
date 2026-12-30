// The agency's own content: regions, tours and choice lists. Shared by the server and every screen.
// Items are never deleted, only switched off, so older records keep their names.
const rotaCatalogBase={
  regions:[
    {id:'SEHIR',name:'Şehir Turu',city:'İstanbul'},{id:'BOGAZ',name:'Boğaz Turu',city:'İstanbul',aliases:['İstanbul · Boğaz']},
    {id:'CAP',name:'Kapadokya',city:'Kapadokya'},{id:'PAM',name:'Pamukkale',city:'Pamukkale'},{id:'KUS',name:'Kuşadası',city:'Kuşadası'},{id:'BUR',name:'Bursa',city:'Bursa'}
  ],
  tours:[{id:'balon',name:'Balon',region:'CAP',aliases:['Kapadokya Balon']},{id:'chios',name:'Chios',region:'KUS',aliases:['Chios Turu']}],
  lists:{
    dayTypes:['Tur','Opsiyonel tur','Restoran','Müze','Mağaza','Transfer','Diğer'],
    fleetKinds:['Transfer','Liman','Ofis','Bakım','İzin','Muayene'],
    groupTypes:[['Series Group','Seri grup'],['FIT Tour','FIT'],['Regular Tour / SIC','SIC'],['Other','Diğer']],
    groupChecks:[['0','Tur dosyası'],['1','Rehbere iletim'],['2','Müze girişleri'],['3','Araç / plaka']],
    confirmationServices:[['guide','Rehber'],['hotel','Otel'],['transfer','Transfer'],['museum','Müze'],['meal','Restoran'],['balloon','Balon'],['other','Diğer hizmet']],
    deliveryChecks:[['flights','Uçuşlar'],['rooming','Rooming list'],['hotels','Otel teyitleri'],['program','Tur programı'],['included','Dahil hizmetler']],
    fieldTypes:[['program','Program saati'],['closure','Mekân kapanışı'],['ticket','Bilet son tarihi'],['option','Opsiyon son tarihi'],['meal','Restoran servis fişi'],['request','Özel hizmet / talep'],['incident','Saha olayı'],['noshow','No-show']],
    handoverTypes:[['task','Açık iş'],['shift','Vardiya'],['leave','İzin']],
    airports:[['IST','İstanbul Havalimanı',['İstanbul Airport']],['SAW','Sabiha Gökçen'],['ADB','Adnan Menderes'],['NAV','Nevşehir Kapadokya',['Nevşehir Havalimanı']],['ASR','Erkilet',['Kayseri Airport','Kayseri Havalimanı']],['AYT','Antalya Havalimanı',['Antalya Airport']],['DLM','Dalaman'],['BJV','Milas Bodrum',['Milas-Bodrum']],['DNZ','Çardak'],['ESB','Esenboğa'],['ISL','Atatürk Havalimanı',['Atatürk Airport']]],
    financeCategories:[['general','Genel'],['citytax','City tax'],['tips','Tips'],['balloon','Balon']],
    languages:['Türkçe','İngilizce','İspanyolca','Portekizce','Fransızca','İtalyanca','Almanca','Rusça','Arapça','Japonca','Çince','Korece'],
    currencies:['EUR','USD','TRY','GBP'],
    operationTypes:['Turkey','Incoming','Outgoing','Domestic','MICE'],
    roomCategories:['Standard Room','Superior Room','Deluxe Room','Suite'],
    agencies:[],guides:[],branches:[],markets:[]
  }
};
// title, explanation, group, options: code = the short code is typed by the user; locked = ids whose special behaviour the program needs.
const rotaListInfo={
  dayTypes:{title:'Program etkinlikleri',help:'Grubun günlük programına eklenen hizmet türleri.',area:'Grup',max:30,locked:['Opsiyonel tur','Restoran','Mağaza']},
  groupTypes:{title:'Grup tipleri',help:'Yeni grup formundaki tip seçenekleri.',area:'Grup',max:40,locked:['Other']},
  groupChecks:{title:'Hazırlık kontrolleri',help:'Bir grubun “Hazır” sayılması için işaretlenmesi gerekenler. En fazla 8.',area:'Grup',limit:8},
  confirmationServices:{title:'Teyit alınan hizmetler',help:'Grup teyitlerinde seçilen hizmetler.',area:'Grup'},
  deliveryChecks:{title:'Dosya teslim kontrolleri',help:'Grup dosyası teslim edilirken işaretlenenler.',area:'Grup'},
  fleetKinds:{title:'Araç iş türleri',help:'Araç ekranındaki iş türleri.',area:'Operasyon',max:30,locked:['Transfer','Bakım','İzin','Muayene']},
  fieldTypes:{title:'Program ve saha kayıt türleri',help:'Transferler → Program ve saha sekmesindeki türler.',area:'Operasyon'},
  handoverTypes:{title:'Vardiya kayıt türleri',help:'Transferler → Vardiya ve devir sekmesindeki türler.',area:'Operasyon',locked:['task']},
  airports:{title:'Havalimanları',help:'Transferlerde filtre olarak çıkar. Kodu veya adı uçuş kaydında geçince tanınır.',area:'Operasyon',code:3},
  financeCategories:{title:'Finans kalemleri',help:'Grup finansındaki gelir ve gider kalemleri.',area:'Genel',locked:['general']},
  languages:{title:'Diller',help:'Rehberlerin konuştuğu diller ve grubun dili.',area:'Genel',max:40},
  currencies:{title:'Para birimleri',help:'Kontrat ve satışlarda seçilen birimler.',area:'Genel',code:3,plain:true},
  operationTypes:{title:'Operasyon tipleri',help:'Grup formundaki öneriler.',area:'Öneriler',free:true},
  roomCategories:{title:'Oda kategorileri',help:'Grup formundaki öneriler.',area:'Öneriler',free:true},
  agencies:{title:'Acenteler ve müşteriler',help:'Grup formunda çıkan öneriler.',area:'Öneriler',free:true},
  guides:{title:'Rehberler',help:'Grup formundaki rehber seçimine eklenen isimler. Telefon, kokart ve diller için Kontratlar → Rehberler.',area:'Öneriler',free:true},
  branches:{title:'Şubeler',help:'Grup formunda çıkan öneriler.',area:'Öneriler',free:true},
  markets:{title:'Pazarlar',help:'Grup formunda çıkan öneriler.',area:'Öneriler',free:true}
};
const rotaCatalogKey=value=>String(value??'').trim().toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/\s+/g,' ');
function rotaCatalogFull(stored){
  const lists={};
  for(const [key,items] of Object.entries(rotaCatalogBase.lists)){
    const base=items.map(x=>Array.isArray(x)?{id:x[0],name:x[1],...(x[2]?{aliases:x[2]}:{})}:{id:x,name:x}),own=stored?.lists?.[key];
    lists[key]=Array.isArray(own)?[...own,...base.filter(b=>rotaListInfo[key].locked?.includes(b.id)&&!own.some(x=>x.id===b.id))]:base;
  }
  return {agencyName:stored?.agencyName||'',regions:stored?.regions||rotaCatalogBase.regions,tours:stored?.tours||rotaCatalogBase.tours,lists};
}
// In the browser this is the agency's own catalogue. The server passes env.catalog explicitly instead.
let rotaCatalogMemo=null,rotaCatalogFrom;
function rotaCatalog(){
  if(!rotaCatalogMemo||rotaCatalogFrom!==globalThis.rotaCatalogStored){rotaCatalogFrom=globalThis.rotaCatalogStored;rotaCatalogMemo=rotaCatalogFull(rotaCatalogFrom);}
  return rotaCatalogMemo;
}
const rotaItems=(catalog,list)=>list==='regions'||list==='tours'?catalog[list]:catalog.lists[list];
// Every known item, also the ones switched off: used to show and accept existing records.
const rotaNames=(catalog,list)=>Object.fromEntries(rotaItems(catalog,list).map(x=>[x.id,x.name]));
// Only what a new record may choose.
const rotaChoices=(catalog,list,keep='')=>rotaItems(catalog,list).filter(x=>!x.off||keep&&x.id===keep).map(x=>[x.id,x.name]);
const rotaHas=(catalog,list,id)=>typeof id==='string'&&rotaItems(catalog,list).some(x=>x.id===id);
const rotaName=(catalog,list,id)=>rotaItems(catalog,list).find(x=>x.id===id)?.name||String(id??'');
const rotaReady=(catalog,checks)=>catalog.lists.groupChecks.filter(x=>!x.off).every(x=>checks?.[Number(x.id)]===true);
// A stable id for a new item. It never changes afterwards, even when the item is renamed.
const rotaReservedIds=['groups','region','transfers','fleet','contracts','bolge','program','turlar','all','Tümü','Grup'];
function rotaNewId(catalog,list,name){
  const items=rotaItems(catalog,list);
  if(list==='groupChecks')return String(items.length);
  if(rotaListInfo[list]?.free)return name;
  const plain=['regions','tours'].includes(list),clean=(plain?rotaCatalogKey(name).replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,''):name.replace(/[^\p{L}\p{N} .,_&()\/+-]/gu,'')).slice(0,(rotaListInfo[list]?.max||60)-4).trim()||'secenek';
  const start=list==='regions'?clean.toUpperCase():clean;
  for(let i=1;;i++){const id=i>1?start+'-'+i:start;if(!items.some(x=>x.id===id)&&!rotaReservedIds.includes(id))return id;}
}
function rotaFindItem(catalog,list,text){
  const key=rotaCatalogKey(text);
  return key?rotaItems(catalog,list).find(x=>[x.id,x.name,...(x.aliases||[])].some(n=>rotaCatalogKey(n)===key)):undefined;
}
// Which tour a sale belongs to. The longest matching name wins, so "Balon Pamukkale" is not taken for "Balon".
function rotaSaleTour(catalog,saleName){
  const sale=' '+rotaCatalogKey(saleName).replace(/[^\p{L}\p{N}]+/gu,' ')+' ';
  let best=null,length=0;
  for(const tour of catalog.tours)for(const name of [tour.name,...(tour.aliases||[])]){
    const key=rotaCatalogKey(name).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
    if(key&&key.length>length&&sale.includes(' '+key+' ')){best=tour;length=key.length;}
  }
  return best;
}
// Checks an edited catalogue against the saved one. Returns {catalog} or {error}.
function rotaCatalogCheck(raw,old){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return {error:'Geçersiz kayıt.'};
  const text=(v,max)=>typeof v==='string'&&!/[<>"`\\\u0000-\u001f]/.test(v)&&v.trim().length<=max?v.trim().replace(/\s+/g,' '):null;
  const before=rotaCatalogFull(old);
  const check=(items,known,title,{max=80,limit=200,free=false,locked=[],code=0,plain=false,extra}={})=>{
    if(!Array.isArray(items)||items.length>limit)throw Error(title+': en fazla '+limit+' seçenek olabilir.');
    const ids=new Set(),names=new Set(),out=[];
    for(const item of items){
      const name=text(item?.name,max),id=text(item?.id,80);
      if(!name)throw Error(title+': her seçeneğe en fazla '+max+' karakterlik bir ad yaz. < > " ` \\ kullanılamaz.');
      const prior=known.find(x=>x.id===id);
      if(!id||ids.has(id))throw Error(title+': seçenekler karıştı. Sayfayı yenile.');
      if(!prior&&!free&&(!/^[\p{L}\p{N} .,_&()\/+-]{1,80}$/u.test(id)||id.length>max||rotaReservedIds.includes(id)))throw Error(title+': “'+name+'” adı kullanılamıyor, başka bir ad dene.');
      if(!prior&&code&&!new RegExp('^[A-Z]{'+code+'}$').test(id))throw Error(title+': kod '+code+' büyük harf olmalı (örneğin '+(plain?'EUR':'IST')+').');
      if(['__proto__','constructor','prototype'].includes(id))throw Error(title+': bu ad kullanılamaz.');
      if(names.has(rotaCatalogKey(name)))throw Error(title+': “'+name+'” iki kez yazılmış.');
      const off=item.off===true;
      if(off&&locked.includes(id))throw Error(title+': “'+prior.name+'” programın çalışması için gerekli; adını değiştirebilirsin ama kapatamazsın.');
      ids.add(id);names.add(rotaCatalogKey(name));
      const aliases=[...new Set([...(prior?.aliases||[]),...(prior&&prior.name!==name?[prior.name]:[])])].filter(x=>x!==name).slice(-20);
      out.push({id,name,...(off?{off:true}:{}),...(aliases.length&&!free?{aliases}:{}),...(extra?extra(item):{})});
    }
    if(!free&&known.some(x=>!ids.has(x.id)))throw Error(title+': kullanılmış seçenekler silinmez, yalnız kapatılır. Sayfayı yenile.');
    return out;
  };
  try{
    const agencyName=text(raw.agencyName??'',60);
    if(agencyName===null)throw Error('Acente adı en fazla 60 karakter olabilir.');
    const city=item=>{const value=text(item.city??'',60);if(value===null)throw Error('Bölgeler: şehir adını kontrol et.');return {city:value};};
    const regions=check(raw.regions,before.regions,'Bölgeler',{limit:60,extra:city});
    const tours=check(raw.tours,before.tours,'Turlar',{limit:60,extra:item=>{if(item.region&&!regions.some(r=>r.id===item.region))throw Error('Turlar: bölge seçimini kontrol et.');return {region:item.region||''};}});
    const lists={};
    for(const [key,info] of Object.entries(rotaListInfo))lists[key]=check(raw.lists?.[key]??before.lists[key],before.lists[key],info.title,info);
    if(lists.groupChecks.some((x,i)=>x.id!==String(i)))throw Error('Hazırlık kontrolleri: sıra değiştirilemez. Sayfayı yenile.');
    return {catalog:{agencyName,regions,tours,lists}};
  }catch(error){return {error:error.message};}
}
function rotaFillSelect(select,list,keep=''){
  const value=select.value;
  select.replaceChildren(...rotaChoices(rotaCatalog(),list,keep).map(([id,name])=>new Option(name,id)));
  if([...select.options].some(o=>o.value===value))select.value=value;
}
