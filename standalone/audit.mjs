// Edit log: compares the stored record with the new one and describes what changed.
const areas=[
  ['operations-v1.json','Gruplar'],['rota-transfers-v1.json','Transferler'],['rota-fleet-v1.json','Araç'],['rota-contracts-v1.json','Kontratlar'],
  ['rota-confirmations-v1.json','Teyitler'],['rota-bookings-v1.json','Rezervasyonlar'],['rota-field-v1.json','Program ve saha'],['rota-handover-v1.json','Vardiya ve devir'],['rota-team-v1.json','Ekip'],['rota-today-v1.json','Rehberin günü'],['rota-share-v1.json','Müşteri sayfası'],['rota-trash-v1.json','Gruplar'],
  ['rota-catalog-v1.json','Listeler ve ayarlar'],['rota-documents-v1/','Belgeler'],['rota-group-import-v1/','Excel aktarımı'],['rota-finance','Finans'],['rota-costs','Maliyetler'],['rota-sales','Rehber ve satışlar'],['rota-profit','Kâr ve zarar'],['rota-group-finance','Finans'],
  ['rota-feedback','Geri bildirim'],['rota-group-feedback','Geri bildirim'],['rota-notices','Duyurular'],['projects','İş takibi'],['rota-projects','İş takibi']
];
export const auditArea=key=>areas.find(([start])=>key.startsWith(start))?.[1]||'Diğer';
const parts={regionEntries:'Bölge Girişi',regionRestaurantOverrides:'Bölge Girişi',workItems:'İş takibi',papers:'Rehber cep dosyası',reports:'Saha bildirimleri',marks:'Tamamlanan işler',vehicles:'Araç',jobs:'Araç işleri',delivery:'Dosya teslimi',regions:'Bölgeler',tours:'Turlar'};
// Bookkeeping values change on every save and say nothing about the edit itself.
const skip=new Set(['facts','how','rev','link','restoredAt','updatedAt','updatedBy','lastSavedAt','createdAt','createdBy','revision','nextGroupId','version','history','guide','sheetBase','sheetOverrides','sheetConflicts','hotelImportsMigrated','addedAt','actor','actorId','route','linkId','aliases']);
const labels={
  name:'Ad',displayName:'Görünen ad',agency:'Acente',branch:'Şube',market:'Pazar',country:'Ülke',arrival:'Geliş',departure:'Dönüş',pax:'PAX',total:'Toplam PAX',guides:'Rehber',vehicle:'Araç',plate:'Plaka',driver:'Şoför',supplier:'Firma',
  status:'Durum',responsible:'Sorumlu',owner:'Sorumlu',notes:'Not',note:'Not',checks:'Hazırlık',archived:'Arşiv',hotels:'Oteller',flights:'Uçuşlar',days:'Günlük program',optionalTours:'Opsiyonel satışlar',operationalPlan:'Plan',
  hotel:'Otel',city:'Şehir',checkIn:'Giriş',checkOut:'Çıkış',date:'Tarih',time:'Saat',flight:'Uçuş no',from:'Nereden',to:'Nereye',greeter:'Karşılayan',title:'Başlık',type:'Tür',meal:'Öğün',location:'Konum',price:'Fiyat',currency:'Para birimi',
  purchasers:'Katılımcılar',restaurant:'Restoran',restaurants:'Restoranlar',region:'Bölge',role:'Rol',email:'E-posta',groups:'Gruplar',text:'Metin',released:'Rehbere açık',program:'Program görünür',closed:'Kapandı',kind:'Tür',amount:'Tutar',item:'Açıklama',
  person:'Rehber',language:'Dil',languages:'Diller',licence:'Kokart no',phone:'Telefon',rate:'Günlük ücret / komisyon %',people:'Kişi sayısı',buyers:'Misafirler',cost:'Maliyet / kişi',fixedCost:'Sabit maliyet',cut:'Banka kesintisi %',commission:'Komisyon',vouchers:'Voucher',projectId:'Kotasyon işi',costs:'Planlanan gider',shop:'Mağaza komisyonu',optional:'Opsiyonel tur kârı',singles:'Tek kişilik oda sayısı',held:'Parayı rehber aldı',checked:'Kontrol edildi',by:'Giren',at:'Zaman',rates:'Alış fiyatları',saleRates:'Satış fiyatları',sale:'Satış fiyatı',penalty:'Ceza',count:'Kişi sayısı',times:'Gece / gün',free:'Ücretsiz',freeRoom:'Ücretsiz oda tipi',basis:'Hesaplama',payment:'Ödeme şekli',guidePays:'Rehber öder',ref:'Plan kaydı',contractId:'Kontrat',single:'Single',twin:'Twin',double:'Double',triple:'Triple',quadruple:'Quadruple',rooms:'Odalar',actualPax:'Gerçek PAX',pnr:'PNR',otherTime:'Diğer uçuş saati',menu:'Menü',paxBreakdown:'PAX dağılımı',groupType:'Grup tipi',operationType:'Operasyon tipi',roomCategory:'Oda kategorisi',quoteRef:'Referans',itinerary:'Program metni',parentId:'Ana grup',isMain:'Ana grup mu',groupName:'Grup',
  state:'Durum',ref:'Konfirme no',deadline:'Son yanıt zamanı',mails:'E-postalar',subject:'Konu',
  start:'Başlangıç',end:'Bitiş',due:'Son tarih',next:'Sonraki adım',menuName:'Menü',validFrom:'Geçerlilik başı',validTo:'Geçerlilik sonu',label:'Etiket',welcome:'Karşılama yazısı',map:'Harita',off:'Kapalı',agencyName:'Acente adı',steps:'Adımlar',done:'Tamamlandı',form:'Belge',voided:'Geri alındı',message:'Açıklama',service:'Hizmet',code:'Kod',source:'Kaynak'
};
const listNames={regions:'Bölgeler',tours:'Opsiyonel turlar',dayTypes:'Program etkinlikleri',groupTypes:'Grup tipleri',groupChecks:'Hazırlık kontrolleri',confirmationServices:'Teyit alınan hizmetler',deliveryChecks:'Dosya teslim kontrolleri',fleetKinds:'Araç iş türleri',fieldTypes:'Program ve saha kayıt türleri',handoverTypes:'Vardiya kayıt türleri',airports:'Havalimanları',financeCategories:'Finans kalemleri',currencies:'Para birimleri',operationTypes:'Operasyon tipleri',roomCategories:'Oda kategorileri',agencies:'Acenteler ve müşteriler',guides:'Rehberler',branches:'Şubeler',markets:'Pazarlar'};
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const blank=v=>v===undefined||v===null||v===''||Array.isArray(v)&&!v.length||plain(v)&&!Object.keys(v).length;
const show=v=>{
  if(blank(v))return '';
  if(v===true)return 'Evet';if(v===false)return 'Hayır';
  if(Array.isArray(v))return v.map(show).filter(Boolean).join(', ').slice(0,200);
  if(plain(v))return Object.entries(v).filter(([k,x])=>!skip.has(k)&&k!=='id'&&!blank(x)).map(([,x])=>show(x)).join(' · ').slice(0,200);
  return String(v).slice(0,200);
};
const idOf=row=>row.id??row.linkId??(row.plate&&!row.kind?row.plate:undefined)??(row.email?row.email+'|'+(row.groupId??''):undefined)??(row.groupId!==undefined?row.groupId+'|'+(row.date??'')+'|'+(row.region??''):undefined);
const nameOf=(row,groups)=>{
  const group=row.group?.name||(typeof row.group==='string'?row.group:'')||row.groupName||(row.groupId!==undefined?groups.get(String(row.groupId)):'')||'';
  const own=row.name||row.person||row.title||row.plate||row.email||row.item?.groupName||row.label||(typeof row.item==='string'?row.item:'')||row.ref?.name||'';
  return [...new Set([own,group])].filter(x=>typeof x==='string'&&x).join(' · ').slice(0,160)||'Kayıt';
};
const keyed=rows=>{
  if(!rows.every(plain))return null;
  const ids=rows.map(idOf);
  return ids.every(id=>id!==undefined)&&new Set(ids.map(String)).size===ids.length?new Map(rows.map((r,i)=>[String(ids[i]),r])):null;
};
function fields(before,after,path,out){
  if(out.length>=40||same(before,after))return;
  if(plain(before??{})&&plain(after??{})&&(plain(before)||plain(after))){
    for(const key of new Set([...Object.keys(before||{}),...Object.keys(after||{})])){
      if(skip.has(key)||key==='id')continue;
      fields(before?.[key],after?.[key],[...path,labels[key]||key],out);
    }
    return;
  }
  const rows=[before??[],after??[]];
  // Tick lists: name the box that changed instead of printing the whole row of ticks.
  if(rows.every(Array.isArray)&&rows.flat().length&&rows.flat().every(v=>typeof v==='boolean')){
    for(let i=0;i<Math.max(rows[0].length,rows[1].length);i++)if(!!rows[0][i]!==!!rows[1][i]&&out.length<40)out.push({field:[...path,String(i+1)].join(' · '),from:show(!!rows[0][i]),to:show(!!rows[1][i])});
    return;
  }
  if(rows.every(Array.isArray)&&rows.flat().some(plain)){
    const [a,b]=rows;
    const maps=[keyed(a),keyed(b)];
    const list=maps[0]&&maps[1]?[...new Set([...maps[0].keys(),...maps[1].keys()])].map(k=>[maps[0].get(k),maps[1].get(k)]):Array.from({length:Math.max(a.length,b.length)},(_,i)=>[a[i],b[i]]);
    list.forEach(([x,y],i)=>{
      if(x===undefined||y===undefined){if(out.length<40&&!same(x,y))out.push({field:path.join(' · '),from:show(x),to:show(y)});}
      else fields(x,y,[...path,String(i+1)],out);
    });
    return;
  }
  if(blank(before)&&blank(after))return;
  out.push({field:path.join(' · ')||'Değer',from:show(before),to:show(after)});
}
export function describe(key,oldText,newText){
  let before=null,after;
  try{before=oldText?JSON.parse(oldText):null;after=JSON.parse(newText);}catch{return [];}
  const area=auditArea(key),rows=[];
  const names=new Map((Array.isArray(after?.groups)?after.groups:[]).filter(plain).map(g=>[String(g.id),g.name]));
  const add=(where,x,y)=>{
    const changes=[];fields(x,y,[],changes);
    const gone=x!==undefined&&y===undefined;
    if(!changes.length&&!gone&&x!==undefined)return;
    const archived=!!x&&!!y&&!!x.archived!==!!y.archived;
    rows.push({area:where,target:nameOf(y||x,names),action:x===undefined?(y.restoredAt?'Geri alındı':'Eklendi'):gone?'Silindi':archived?(y.archived?'Arşivlendi':'Arşivden çıkarıldı'):'Değiştirildi',changes});
  };
  const compare=(where,x,y)=>{
    if(same(x,y)||typeof (y??x)==='boolean')return;
    if([x??[],y??[]].every(Array.isArray)){
      const a=keyed(x??[]),b=keyed(y??[]);
      if(a&&b){for(const id of new Set([...a.keys(),...b.keys()]))if(!same(a.get(id),b.get(id)))add(where,a.get(id),b.get(id));return;}
    }
    const changes=[];fields(x,y,[],changes);
    if(changes.length)rows.push({area:where,target:where,action:blank(x)?'Eklendi':'Değiştirildi',changes});
  };
  // Deleting and restoring are already logged with the groups; only a final removal is new.
  if(key==='rota-trash-v1.json')return (before?.items||[]).filter(row=>after.purged?.includes(Number(row.group.id))).map(row=>({area,target:row.group.name,action:'Kalıcı silindi',changes:[]}));
  // The first catalogue write only stores the program's starting lists.
  if(key==='rota-catalog-v1.json'){
    if(before===null)return [];
    if(!same(before.agencyName,after.agencyName))rows.push({area,target:'Acente adı',action:'Değiştirildi',changes:[{field:'Acente adı',from:show(before.agencyName),to:show(after.agencyName)}]});
    const lists={regions:[before.regions,after.regions],tours:[before.tours,after.tours],...Object.fromEntries(Object.keys(after.lists||{}).map(k=>[k,[before.lists?.[k],after.lists[k]]]))};
    for(const [name,[x,y]] of Object.entries(lists)){
      if(x===undefined)continue;
      const from=rows.length;compare(area,x,y);
      for(const row of rows.slice(from))row.target=(listNames[name]||name)+' · '+row.target;
      if(rows.length===from&&!same((x||[]).map(i=>i.id),(y||[]).map(i=>i.id)))rows.push({area,target:listNames[name]||name,action:'Sırası değişti',changes:[]});
    }
    return rows;
  }
  // Records of one group; storage.mjs puts the group's name in front.
  if(key.startsWith('rota-costs')){compare(area,before?.lines,after.lines);return rows;}
  if(key.startsWith('rota-profit')){const changes=[];fields(before?.quote??undefined,after.quote,[],changes);return changes.length?[{area,target:'Kotasyon',action:before?.quote?'Değiştirildi':'Eklendi',changes}]:[];}
  // The list of groups with unread sales is bookkeeping.
  if(key.startsWith('rota-sales-open'))return [];
  if(key.startsWith('rota-sales')){for(const list of ['sales','fees','advances'])compare({sales:'Satışlar',fees:'Rehber ücretleri',advances:'Rehber avansları'}[list],before?.[list],after[list]);return rows;}
  if(plain(after)&&(before===null||plain(before))){
    for(const part of new Set([...Object.keys(before||{}),...Object.keys(after)])){
      if(skip.has(part))continue;
      compare(parts[part]||area,before?.[part],after[part]);
    }
  }else compare(area,Array.isArray(before)?before:plain(after)?before:[],after);
  if(rows.length>300)return [...rows.slice(0,299),{area,target:(rows.length-299)+' kayıt daha',action:'Toplu değişiklik',changes:[]}];
  return rows;
}
const insert=`INSERT INTO rota_audit(agency_id,at,actor_email,actor_name,area,target,action,changes)
  SELECT ?,?,?,?,json_extract(value,'$.area'),json_extract(value,'$.target'),json_extract(value,'$.action'),json_extract(value,'$.changes') FROM json_each(?)`;
const pack=rows=>JSON.stringify(rows.map(r=>({...r,changes:JSON.stringify(r.changes)})));
export function auditStatement(db,agency,actor,rows,guard=null){
  const values=[agency,new Date().toISOString(),actor.email,actor.name,pack(rows)];
  return guard?db.prepare(insert+' WHERE EXISTS(SELECT 1 FROM rota_objects WHERE k=? AND etag=?)').bind(...values,guard.key,guard.tag):db.prepare(insert).bind(...values);
}
// Reads newest first. Nothing in the program edits or deletes these rows.
export const auditReader=(db,agency)=>async({before=0,q='',actor='',area='',from='',to=''}={})=>{
  const where=['agency_id=?'],args=[agency];
  if(before){where.push('id<?');args.push(before);}
  if(actor){where.push('actor_email=?');args.push(actor);}
  if(area){where.push('area=?');args.push(area);}
  if(from){where.push('at>=?');args.push(from);}
  if(to){where.push('at<?');args.push(to);}
  if(q){where.push("(target LIKE ? ESCAPE '\\' OR changes LIKE ? ESCAPE '\\')");const like='%'+q.replace(/[\\%_]/g,'\\$&')+'%';args.push(like,like);}
  const [page,people,kinds]=await db.batch([
    db.prepare('SELECT id,at,actor_email,actor_name,area,target,action,changes FROM rota_audit WHERE '+where.join(' AND ')+' ORDER BY id DESC LIMIT 51').bind(...args),
    db.prepare('SELECT actor_email AS email,MAX(actor_name) AS name FROM rota_audit WHERE agency_id=? GROUP BY actor_email ORDER BY name').bind(agency),
    db.prepare('SELECT DISTINCT area FROM rota_audit WHERE agency_id=? ORDER BY area').bind(agency)
  ]);
  const rows=page.results;
  return {rows:rows.slice(0,50).map(r=>({id:r.id,at:r.at,email:r.actor_email,name:r.actor_name,area:r.area,target:r.target,action:r.action,changes:JSON.parse(r.changes)})),more:rows.length>50,people:people.results,areas:kinds.results.map(r=>r.area)};
};
