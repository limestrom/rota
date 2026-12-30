// Personal preferences: allowlisted values only; no operational or account data.
(()=>{
 const options=(...values)=>values,own=list=>rotaChoices(rotaCatalog(),list);
 const groups=[
  {id:'language',title:'Dil · Language',fields:[
   ['interfaceLanguage','Site dili','Menüler, ekranlar ve mesajlar.',globalThis.rotaDefaultLanguage||'tr',options(['tr','Türkçe'],['en','English'],['es','Español'],['pt','Português'],['ja','日本語'],['zh-Hans','简体中文'],['fr','Français'],['de','Deutsch'])],
  ]},
  {id:'appearance',title:'Görünüm ve Erişilebilirlik',fields:[
   ['theme','Tema','Açık, koyu veya cihazın görünümü.','dark',options(['dark','Koyu'],['light','Açık'],['system','Cihazı izle'])],
   ['density','Ekran yoğunluğu','Kart ve kayıt satırlarının boşluğu.','normal',options(['normal','Standart'],['compact','Kompakt'],['roomy','Geniş'])],
   ['scale','Metin boyutu','Okuma boyutunu değiştirir.','100',options(['100','Standart'],['112','Biraz büyük'],['125','Büyük'])],
   ['motion','Animasyonlar','Sayfa, menü ve tema geçişleri.','system',options(['system','Cihazı izle'],['off','Kapalı'])],
   ['contrast','Daha belirgin kenarlar','Kart ve giriş alanlarının çizgilerini güçlendirir.',false],
  ]},
  {id:'groups',title:'Gruplar',fields:[
   ['groupMonth','Açılış ayı','Gruplar sayfasının ilk gösterdiği ay.','current',options(['current','Bu ay'],['next','Gelecek ay'],['all','Tüm aylar'])],
   ['groupQuick','İlk liste filtresi','Gruplar açıldığında uygulanacak hızlı filtre.','all',options(['all','Tümü'],['active','Sahadaki gruplar'],['missing','Eksik bilgili gruplar'])],
   ['groupType','Yeni grup türü','Yeni grup formunda hazır gelir.','Series Group',own('groupTypes')],
   ['groupStatus','Yeni grup durumu','Yalnızca yeni grup formunu etkiler.','Waiting',options(['Waiting','Bekliyor'],['In Progress','Devam ediyor'])],
   ['groupPax','Yeni grup kişi sayısı','Yeni grubun yetişkin sayısı. Kaydetmeden önce değiştirilebilir.',20,[1,9999],true],
   ['requireAgency','Acente zorunlu','Yeni grup formunda acente boş bırakılamaz.',false],
   ['requireGuide','Rehber zorunlu','Yeni grup formunda rehber boş bırakılamaz.',false],
   ['groupDetails','Ek alanlar açık başlasın','Grup düzenleyicide ikincil bilgiler ve PAX dökümü.','auto',options(['auto','Sadece yeni gruplarda'],['open','Her zaman açık'],['closed','Her zaman kapalı'])],
  ]},
  {id:'operations',title:'Operasyon Varsayılanları',fields:[
   ['transferTab','Transferler açılış sekmesi','Normal listeyi, gece listesini veya vardiya devrini öne al.','transfers',options(['transfers','Transferler'],['night','Gece transferleri'],['handover','Vardiya devri'],['field','Program ve saha'],['hotels','Otel transferleri'])],
   ['arrivalWait','Geliş bekleme süresi','Yeni transfer taslağında, inişten sonra dakika.',45,[0,720],true],
   ['departureLead','Dönüşte erken alış','Yeni transfer taslağında, uçuştan önce dakika.',180,[0,720],true],
   ['transferDuration','Yolculuk süresi','Yeni transfer taslağında dakika.',60,[5,720],true],
   ['fleetView','Araç açılış görünümü','Araç Operasyon sayfasında önce bunu göster.','today',options(['today','Bugün'],['schedule','Çizelge'],['groups','Gruplar'])],
  ]},
  {id:'contracts',title:'Kontratlar',fields:[
   ['contractsTab','Kontrat türü','Kontratlar sayfasında önce bunu göster.','restaurant',options(['restaurant','Restoranlar'],['hotel','Oteller'],['guide','Rehberler'])],
   ['contractCurrency','Yeni kontrat para birimi','Mevcut fiyatları veya para birimlerini değiştirmez.','EUR',own('currencies')],
   ['expiryDays','Kontrat bitiş uyarısı','Bitecek kontratların özetinde kullanılan gün aralığı.',30,[1,365],true],
  ]},
  {id:'calendar',title:'Bölge ve Takvim',fields:[
   ['region','Açılış bölgesi','Doğrudan Bölge Girişi açıldığında seçilir.','all',options(['all','Tümü'],...own('regions'))],
   ['regionTour','Açılış tur filtresi','Bağlantıda özel filtre yoksa kullanılır.','all',options(['all','Tümü'],...own('tours').map(([id,name])=>[id,'Sadece '+name]))],
   ['calendarMode','Takvimi nasıl açalım?','Masaüstü takviminde büyüme ve sabitleme davranışı.','hover',options(['hover','Üzerine gelince büyüt'],['click','Sadece tıklayınca büyüt'],['pinned','Büyük ve sabit başlasın'])],
   ['businessColors','İşletmelere sabit renk','Restoran ve mağaza etiketleri işletme adına göre renklendirilir.',true],
   ['calendarToday','Bugünün girişlerini öne al','Bu ay açılırken takvimde bugünü seç.',false],
  ]},
  {id:'docs',title:'Belgeler',fields:[
   ['docType','İlk açılacak belge','Belge sayfasında varsayılan görünüm.','welcome',options(['welcome','Welcome Letter'],['cover','Rehber Kapağı'],['rooming','Rooming List'])],
   ['docLang','Welcome Letter dili','Belge önizlemesinde varsayılan dil.','es',options(['tr','Türkçe'],['en','İngilizce'],['es','İspanyolca'])],
  ]},
  {id:'notifications',title:'Bildirimler',fields:[
   ['warnConflict','Transfer çakışmaları','Anasayfa uyarı sayısına transfer çakışmalarını dahil et.',true],
   ['warnPreparation','Eksik grup hazırlıkları','Anasayfa uyarı sayısına eksik hazırlıkları dahil et.',true],
   ['warnExpiry','Yaklaşan kontrat bitişleri','Kontratlar sayfasında bitiş sayacını göster.',true],
  ]},
  {id:'workflow',title:'Veri Araçları Tercihleri',fields:[
   ['dataMonth','Veri araçlarında varsayılan ay','Kayıt arama ve Excel aktarımında kullanılır.','current',options(['current','Bu ay'],['next','Gelecek ay'],['previous','Önceki ay'])],
   ['editModule','Kayıt arama başlangıç modülü','Kayıtları Düzenle açıldığında hazır seçilir.','groups',options(['groups','Gruplar'],['region','Bölge Girişi'],['transfers','Transferler'],['fleet','Araç Operasyon'],['contracts','Kontratlar'])],
   ['exportModule','Excel başlangıç modülü','Dışa Aktar açıldığında hazır seçilir.','groups',options(['groups','Gruplar'],['region','Bölge Girişi'],...own('tours'),['transfers','Transferler'],['fleet','Araç Operasyon'],['contracts','Kontratlar'])],
   ['pageSize','Bir seferde gösterilecek kayıt','Ayarlar’daki kayıt araması için.','24',options(['12','12 kayıt'],['24','24 kayıt'],['48','48 kayıt'])],
   ['groupExcel','Grup Excel kapsamı','Sadece özet veya operasyon sayfalarıyla birlikte.','full',options(['full','Özet ve operasyon sayfaları'],['summary','Yalnızca grup özeti'])],
   ['toolWindow','Veri araçlarının açılış biçimi','Dosya araçları, grup ve kontrat düzenleyicileri.','dialog',options(['dialog','Ayarlar içinde'],['tab','Ayrı sekme'])],
  ]}
 ];
 const fields=groups.flatMap(g=>g.fields),defaults=Object.fromEntries(fields.map(([k,,,v])=>[k,v]));
 const key='rota-device-prefs-v1',legacy='rota-reference-theme';
 function clean(raw){
  return Object.fromEntries(fields.map(([k,,,fallback,limits,numeric])=>{
   const v=raw?.[k];
   if(numeric)return [k,Number.isInteger(v)&&v>=limits[0]&&v<=limits[1]?v:fallback];
   if(!limits)return [k,typeof v==='boolean'?v:fallback];
   return [k,limits.some(([id])=>id===v)||!limits.length?v??fallback:limits.some(([id])=>id===fallback)?fallback:limits[0][0]];
  }));
 }
 function read(){try{const raw=localStorage.getItem(key);return raw?clean(JSON.parse(raw)):clean({theme:localStorage.getItem(legacy)})}catch{return {...defaults}}}
 let values=read();
 function apply(){
  const root=document.documentElement;
  root.dataset.rotaDensity=values.density;root.dataset.rotaScale=values.scale;
  root.dataset.rotaMotion=values.motion;root.dataset.rotaContrast=values.contrast?'high':'standard';
 }
 function set(patch){
  const next=clean({...values,...patch});
  localStorage.setItem(key,JSON.stringify(next));
  values=next;apply();window.dispatchEvent(new Event('rota:preferences'));
 }
 function month(value,choice){
  if(choice==='all')return '';
  if(choice==='current'||!choice)return value;
  const [year,m]=value.split('-').map(Number);
  return new Date(Date.UTC(year,m-1+(choice==='next'?1:-1),1)).toISOString().slice(0,7);
 }
 // Suggestions once kept only in this browser. New ones live in the agency's shared lists.
 const pickKey='rota-picklists-v1';
 function localPicks(kind){
   try{const a=JSON.parse(localStorage.getItem(pickKey)||'{}')[kind];return Array.isArray(a)?a.filter(x=>typeof x==='string'&&x.trim()&&x.length<=80):[]}catch{return []}
 }
 const picks=kind=>[...new Set([...own(kind).map(([,name])=>name),...localPicks(kind)])];
 function clearLocalPicks(kind){
   try{const all=JSON.parse(localStorage.getItem(pickKey)||'{}');delete all[kind];localStorage.setItem(pickKey,JSON.stringify(all))}catch{}
 }
 globalThis.rotaPrefs={picks,localPicks,clearLocalPicks,groups,defaults,get:k=>values[k],snapshot:()=>({...values}),set,month};
 apply();
 window.addEventListener('storage',e=>{if(e.key===key||e.key===null){values=read();apply();window.dispatchEvent(new Event('rota:preferences'));}});
})();
