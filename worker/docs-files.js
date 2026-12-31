// Vouchers, the guide file, the advance form and the tour programme. Each is a list of blocks; the page and the Word file are both made from it.
// Costs appear only on the advance form, and only for what the guide pays. Selling prices and profit are never written on any of them.
const dfText={
  en:{hotel:'Hotel',restaurant:'Restaurant',tour:'Tour',museum:'Museum',shop:'Shop',transfer:'Transfer',other:'Other',optional:'Optional tour',arrival:'Arrival',departure:'Departure',domestic:'Domestic flight',breakfast:'Breakfast',lunch:'Lunch',dinner:'Dinner',single:'Single',double:'Double',twin:'Twin',triple:'Triple',quadruple:'Quadruple',
    voucher:'Service voucher',voucherNo:'Voucher no.',supplier:'Service provider',service:'Service',group:'Group',agency:'Agency',date:'Date',time:'Time',in:'Check-in',out:'Check-out',nights:'Nights',pax:'Guests',rooms:'Rooms',board:'Board',menu:'Menu',place:'Place',confirmation:'Confirmation no.',guide:'Guide',guidePhone:'Guide phone',emergency:'Emergency contact',payment:'Payment',payGuide:'Paid by the guide on site',payAgency:'Charge to the account of the agency',note:'Note',please:'Please provide the services above to the holder of this voucher.',signOffice:'Agency stamp and signature',signSupplier:'Provider stamp and signature',none:'No service with a name has been entered in the group plan.',
    guideFile:'Guide file',dates:'Dates',vehicle:'Vehicle',flights:'Flights',flight:'Flight',route:'Route',arrives:'Landing / take-off',pnr:'PNR',greeter:'Met by',hotels:'Hotels',city:'City',status:'Status',confirmed:'Confirmed',waiting:'Not confirmed',programme:'Daily programme',day:'Day',what:'Programme',details:'Details',options:'Optional tours sold',guests:'Guests',guidePays:'Services paid by the guide',quantity:'Quantity',shops:'Shops',extras:'Extra tours and contacts',tips:'Tips and city tax',meals:'Restaurant notes',rooming:'Rooming list',room:'Room',type:'Type',name:'Name',
    advance:'Guide advance form',given:'Advances given',amount:'Amount',total:'Total',method:'Payment method',noAdvance:'No advance has been recorded for this guide.',expected:'Expected expenses',expectedNote:'Services marked as paid by the guide. Amounts are estimates.',spent:'Expenses',receipt:'Receipt no.',description:'Description',balance:'Returned / to be paid',received:'I have received the advance above and will hand in the receipts after the tour.',signGuide:'Guide · date and signature',cash:'Cash',card:'Credit card',mailorder:'Mail order',account:'On account',priceMissing:'Not entered',
    tourProgramme:'Tour programme',mealsShort:'Meals',overnight:'Overnight',otherEntries:'Other entries',page:'Page'},
  es:{hotel:'Hotel',restaurant:'Restaurante',tour:'Excursión',museum:'Museo',shop:'Tienda',transfer:'Traslado',other:'Otro',optional:'Excursión opcional',arrival:'Llegada',departure:'Salida',domestic:'Vuelo interno',breakfast:'Desayuno',lunch:'Almuerzo',dinner:'Cena',single:'Individual',double:'Doble',twin:'Twin',triple:'Triple',quadruple:'Cuádruple',
    voucher:'Bono de servicio',voucherNo:'N.º de bono',supplier:'Proveedor',service:'Servicio',group:'Grupo',agency:'Agencia',date:'Fecha',time:'Hora',in:'Entrada',out:'Salida',nights:'Noches',pax:'Pasajeros',rooms:'Habitaciones',board:'Régimen',menu:'Menú',place:'Lugar',confirmation:'N.º de confirmación',guide:'Guía',guidePhone:'Teléfono del guía',emergency:'Contacto de emergencia',payment:'Pago',payGuide:'Paga el guía en el lugar',payAgency:'Cargar a la cuenta de la agencia',note:'Nota',please:'Rogamos prestar los servicios indicados al portador de este bono.',signOffice:'Sello y firma de la agencia',signSupplier:'Sello y firma del proveedor',none:'No hay servicios con nombre en el plan del grupo.',
    guideFile:'Dossier del guía',dates:'Fechas',vehicle:'Vehículo',flights:'Vuelos',flight:'Vuelo',route:'Ruta',arrives:'Aterrizaje / despegue',pnr:'PNR',greeter:'Recibe',hotels:'Hoteles',city:'Ciudad',status:'Estado',confirmed:'Confirmado',waiting:'Sin confirmar',programme:'Programa diario',day:'Día',what:'Programa',details:'Detalles',options:'Excursiones opcionales vendidas',guests:'Pasajeros',guidePays:'Servicios que paga el guía',quantity:'Cantidad',shops:'Tiendas',extras:'Extras y contactos',tips:'Propinas y tasa turística',meals:'Notas de restaurantes',rooming:'Lista de habitaciones',room:'Habitación',type:'Tipo',name:'Nombre',
    advance:'Anticipo del guía',given:'Anticipos entregados',amount:'Importe',total:'Total',method:'Forma de pago',noAdvance:'No hay anticipos registrados para este guía.',expected:'Gastos previstos',expectedNote:'Servicios marcados como pagados por el guía. Los importes son estimados.',spent:'Gastos',receipt:'N.º de recibo',description:'Descripción',balance:'Devuelto / por pagar',received:'He recibido el anticipo indicado y entregaré los recibos al terminar el viaje.',signGuide:'Guía · fecha y firma',cash:'Efectivo',card:'Tarjeta de crédito',mailorder:'Mail order',account:'A cuenta',priceMissing:'Sin precio',
    tourProgramme:'Programa del viaje',mealsShort:'Comidas',overnight:'Alojamiento',otherEntries:'Otras entradas',page:'Página'},
  tr:{hotel:'Otel',restaurant:'Restoran',tour:'Tur',museum:'Müze',shop:'Mağaza',transfer:'Transfer',other:'Diğer',optional:'Opsiyonel tur',arrival:'Geliş',departure:'Dönüş',domestic:'İç hat',breakfast:'Kahvaltı',lunch:'Öğle yemeği',dinner:'Akşam yemeği',single:'Single',double:'Double',twin:'Twin',triple:'Triple',quadruple:'Quadruple',
    voucher:'Hizmet voucherı',voucherNo:'Voucher no',supplier:'Hizmet veren',service:'Hizmet',group:'Grup',agency:'Acente',date:'Tarih',time:'Saat',in:'Giriş',out:'Çıkış',nights:'Gece',pax:'Kişi sayısı',rooms:'Odalar',board:'Pansiyon',menu:'Menü',place:'Yer',confirmation:'Konfirme no',guide:'Rehber',guidePhone:'Rehber telefonu',emergency:'Acil durum irtibatı',payment:'Ödeme',payGuide:'Rehber yerinde öder',payAgency:'Acentenin cari hesabına yazılacak',note:'Not',please:'Yukarıdaki hizmetlerin bu voucherı getirene verilmesini rica ederiz.',signOffice:'Acente kaşe ve imza',signSupplier:'Hizmet veren kaşe ve imza',none:'Grup planında adı yazılmış bir hizmet yok.',
    guideFile:'Rehber dosyası',dates:'Tarihler',vehicle:'Araç',flights:'Uçuşlar',flight:'Uçuş',route:'Güzergâh',arrives:'İniş / kalkış',pnr:'PNR',greeter:'Karşılayan',hotels:'Oteller',city:'Şehir',status:'Durum',confirmed:'Onaylı',waiting:'Onaylanmadı',programme:'Günlük program',day:'Gün',what:'Program',details:'Ayrıntı',options:'Satılan opsiyonel turlar',guests:'Misafirler',guidePays:'Rehberin ödeyeceği hizmetler',quantity:'Adet',shops:'Mağazalar',extras:'Ek turlar ve iletişim',tips:'Tip ve city tax',meals:'Restoran notları',rooming:'Rooming listesi',room:'Oda',type:'Tip',name:'Ad',
    advance:'Rehber avans formu',given:'Verilen avanslar',amount:'Tutar',total:'Toplam',method:'Ödeme şekli',noAdvance:'Bu rehber için avans kaydı yok.',expected:'Beklenen harcamalar',expectedNote:'"Rehber öder" işaretli hizmetler. Tutarlar tahminidir.',spent:'Harcamalar',receipt:'Fiş no',description:'Açıklama',balance:'İade / ödenecek',received:'Yukarıdaki avansı teslim aldım; belgeleri tur sonunda teslim edeceğim.',signGuide:'Rehber · tarih ve imza',cash:'Nakit',card:'Kredi kartı',mailorder:'Mail order',account:'Cari hesap',priceMissing:'Girilmedi',
    tourProgramme:'Tur programı',mealsShort:'Yemekler',overnight:'Konaklama',otherEntries:'Diğer kayıtlar',page:'Sayfa'}
};
const dfTypes={'Tur':'tour','Opsiyonel tur':'optional','Restoran':'restaurant','Müze':'museum','Mağaza':'shop','Transfer':'transfer','Diğer':'other','Geliş':'arrival','Dönüş':'departure','İç hat':'domestic','Kahvaltı':'breakfast','Öğle yemeği':'lunch','Akşam yemeği':'dinner'};
const dfRoomTypes=['single','double','twin','triple','quadruple'];
const dfWord=(lang,value)=>dfText[lang][dfTypes[value]]||value||'';
const dfDate=(value,lang,more={})=>value?new Date(value+'T12:00:00Z').toLocaleDateString({es:'es-ES',en:'en-GB',tr:'tr-TR'}[lang],{timeZone:'UTC',day:'numeric',month:'short',year:'numeric',...more}):'';
const dfNumber=(value,lang)=>value.toLocaleString({es:'es-ES',en:'en-GB',tr:'tr-TR'}[lang],{minimumFractionDigits:2,maximumFractionDigits:2});
const dfNights=(from,to)=>from&&to&&to>from?Math.round((Date.parse(to)-Date.parse(from))/864e5):0;
const dfJoin=(...parts)=>parts.filter(Boolean).join(' · ');
const dfRooms=(rooms,lang)=>dfRoomTypes.filter(key=>rooms?.[key]>0).map(key=>rooms[key]+' '+dfText[lang][key]).join(', ');
const dfPeople=trip=>trip.actualPax??trip.pax;
function dfDays(from,to){const out=[];for(let day=from;day&&to&&day<=to&&out.length<120;day=new Date(Date.parse(day)+864e5).toISOString().slice(0,10))out.push(day);return out;}
const dfRest=list=>list.toSorted((a,b)=>((a.date||'9999')+(a.time||'99')).localeCompare((b.date||'9999')+(b.time||'99')));

// Everything that can have a voucher. The key stays the same while the name, date and meal do.
function dfServices(trip){
  const key=(...parts)=>parts.map(x=>String(x||'').trim().toLocaleLowerCase('tr-TR')).join('|').slice(0,420);
  const rows=[
    ...trip.hotels.filter(h=>h.hotel&&h.status!=='İptal').map(h=>({kind:'hotel',name:h.hotel,date:h.checkIn,to:h.checkOut,place:h.city,pax:h.pax,rooms:h.rooms||trip.rooms,board:h.board,ref:h.confirmation,key:key('hotel',h.hotel,h.checkIn)})),
    ...trip.days.filter(d=>d.title&&!['Mağaza','Diğer'].includes(d.type)).map(d=>({kind:dfTypes[d.type]||'other',type:d.type,name:d.title,date:d.date,time:d.time,place:d.location,meal:d.type==='Restoran'?d.meal||'Öğle yemeği':'',menu:d.menu,pax:d.pax,ref:d.ref,key:key(d.type,d.title,d.date,d.type==='Restoran'?d.meal:d.time)}))
  ];
  const paid=kind=>row=>trip.pays.find(p=>p.kind===kind&&p.key===key(row.name,row.date,row.meal));
  // A quantity equal to the planned PAX follows the real PAX once that is known.
  return dfRest(rows).map((row,i)=>({...row,no:i+1,people:row.pax&&row.pax!==trip.pax?row.pax:dfPeople(trip),pay:paid(row.kind)(row)?.pay||''}));
}
function dfVoucher(data,lang,only=''){
  const t=dfText[lang],{trip,form}=data,all=dfServices(trip),rows=only?all.filter(row=>row.key===only):all;
  if(!rows.length)return [['h1',t.voucher],['p',t.none]];
  return rows.flatMap((row,i)=>{
    const own=form.vouchers[row.key]||{},kind=row.kind==='restaurant'?dfJoin(t.restaurant,dfWord(lang,row.meal)):t[row.kind]!==undefined&&row.kind!=='other'?t[row.kind]:dfWord(lang,row.type);
    return [...(i?[['page']]:[]),['h1',t.voucher],['pairs',[[t.voucherNo,trip.name+'-'+String(row.no).padStart(2,'0')],[t.supplier,row.name],[t.service,kind],[t.place,row.place],
      ...(row.kind==='hotel'?[[t.in,dfDate(row.date,lang)],[t.out,dfDate(row.to,lang)],[t.nights,dfNights(row.date,row.to)||''],[t.rooms,dfRooms(row.rooms,lang)],[t.board,row.board]]:[[t.date,dfDate(row.date,lang)],[t.time,row.time],[t.menu,row.menu]]),
      [t.pax,row.people],[t.confirmation,own.ref||row.ref],[t.group,dfJoin(trip.name,trip.displayName)],[t.agency,trip.office],[t.guide,trip.guide],[t.guidePhone,form.contact.guidePhone],[t.payment,row.pay==='guide'?t.payGuide:row.pay==='account'?t.payAgency:''],[t.note,own.note]]],
      ['p',t.please],['sign',[t.signOffice,t.signSupplier]]];
  });
}
function dfFlights(trip,lang,full){
  const t=dfText[lang],rows=dfRest(trip.flights).filter(f=>f.flight);
  return rows.length?[['h2',t.flights],['table',[t.date,t.type,t.flight,t.route,t.time,...(full?[t.arrives,t.pnr,t.greeter]:[])],rows.map(f=>[dfDate(f.date,lang),dfWord(lang,f.kind),f.flight,[f.from,f.to].filter(Boolean).join(' – '),f.time,...(full?[f.otherTime,f.pnr,f.greeter]:[])])]]:[];
}
function dfHotels(trip,lang,full){
  const t=dfText[lang],rows=trip.hotels.filter(h=>h.hotel&&h.status!=='İptal').toSorted((a,b)=>(a.checkIn||'9999').localeCompare(b.checkIn||'9999'));
  return rows.length?[['h2',t.hotels],['table',[t.city,t.hotel,t.in,t.out,t.nights,...(full?[t.rooms,t.status]:[])],rows.map(h=>[h.city,h.hotel,dfDate(h.checkIn,lang),dfDate(h.checkOut,lang),dfNights(h.checkIn,h.checkOut)||'',...(full?[dfRooms(h.rooms||trip.rooms,lang),h.status==='Onaylı'?t.confirmed:t.waiting]:[])])]]:[];
}
function dfGuideFile(data,lang){
  const t=dfText[lang],{trip,form}=data,days=dfDays(trip.arrival,trip.departure),plan=dfRest(trip.days).filter(d=>d.title),guests=form.rooms.filter(r=>r.name),part=(title,text)=>text?[['h2',title],['p',text]]:[];
  const guidePays=trip.pays.filter(p=>p.pay==='guide');
  return [['h1',t.guideFile+' · '+trip.name],
    ['pairs',[[t.group,dfJoin(trip.name,trip.displayName)],[t.agency,trip.agency],[t.dates,dfDate(trip.arrival,lang)+' – '+dfDate(trip.departure,lang)],[t.pax,dfPeople(trip)],[t.rooms,dfRooms(trip.rooms,lang)],[t.guide,trip.guide],[t.guidePhone,form.contact.guidePhone],[t.emergency,form.contact.emergency],[t.vehicle,trip.vehicle]]],
    ...dfFlights(trip,lang,true),...dfHotels(trip,lang,true),
    ...(plan.length?[['h2',t.programme],['table',[t.day,t.date,t.time,t.what,t.details,t.pax],plan.map(d=>[days.indexOf(d.date)+1||'',dfDate(d.date,lang,{weekday:'short',year:undefined}),d.time,dfJoin(d.type==='Restoran'?dfWord(lang,d.meal||'Öğle yemeği'):dfWord(lang,d.type),d.title),dfJoin(d.location,d.menu,d.note),d.pax||''])]]:[]),
    ...(trip.optional.length?[['h2',t.options],['table',[t.date,t.tour,t.pax,t.guests],trip.optional.map(o=>[dfDate(o.date,lang),o.name,o.guests.length,o.guests.join(', ')])]]:[]),
    ...(guidePays.length?[['h2',t.guidePays],['table',[t.date,t.service,t.quantity],guidePays.map(p=>[dfDate(p.date,lang),p.name,p.units])]]:[]),
    ...part(t.tips,form.cover.tipTax),...part(t.meals,form.cover.restaurants),...part(t.shops,form.cover.shops),...part(t.extras,form.cover.extras),
    ...(guests.length?[['page'],['h2',t.rooming],['table',[t.hotel,t.room,t.type,t.name,t.note],guests.map(r=>[r.hotel,r.number,r.type==='OTHER'?t.other:r.type,r.name,r.note])]]:[])];
}
const dfGuides=trip=>[...new Set([...trip.guide.split(/[,;\n]/).map(x=>x.trim()).filter(Boolean),...trip.advances.map(a=>a.person)])];
function dfAdvance(data,lang,person){
  const t=dfText[lang],{trip}=data,mine=trip.advances.filter(a=>a.person===person),expected=trip.pays.filter(p=>p.pay==='guide');
  const totals=rows=>{const sums=new Map();for(const row of rows)if(row.cents)sums.set(row.currency,(sums.get(row.currency)||0)+row.cents);return [...sums].map(([code,cents])=>dfNumber(cents/100,lang)+' '+code).join(' + ');};
  return [['h1',t.advance],['pairs',[[t.guide,person],[t.group,dfJoin(trip.name,trip.displayName)],[t.dates,dfDate(trip.arrival,lang)+' – '+dfDate(trip.departure,lang)],[t.pax,dfPeople(trip)],[t.agency,trip.office]]],
    ['h2',t.given],...(mine.length?[['table',[t.date,t.method,t.note,t.amount],[...dfRest(mine).map(a=>[dfDate(a.date,lang),t[a.payment]||'',a.note,dfNumber(a.cents/100,lang)+' '+a.currency]),[t.total,'','',totals(mine)]]]]:[['p',t.noAdvance]]),
    ...(expected.length?[['h2',t.expected],['p',t.expectedNote],['table',[t.date,t.service,t.quantity,t.amount],[...expected.map(p=>[dfDate(p.date,lang),p.name,p.units,p.missing?t.priceMissing:dfNumber(p.cents/100,lang)+' '+p.currency]),[t.total,'','',totals(expected)]]]]:[]),
    ['h2',t.spent],['table',[t.date,t.description,t.receipt,t.amount],[...Array.from({length:10},()=>['\u00a0','','','']),[t.total,'','',''],[t.balance,'','','']]],
    ['p',t.received],['sign',[t.signGuide,t.signOffice]]];
}
// For the customer: no notes, booking codes, room counts or prices.
function dfProgramme(data,lang){
  const t=dfText[lang],{trip}=data,days=dfDays(trip.arrival,trip.departure),plan=dfRest(trip.days).filter(d=>d.title),hotels=trip.hotels.filter(h=>h.hotel&&h.status!=='İptal');
  const meals=list=>list.filter(d=>d.type==='Restoran').map(d=>dfWord(lang,d.meal||'Öğle yemeği')+': '+d.title).join('\n'),visits=(list,date)=>[
    ...dfRest(trip.flights).filter(f=>f.flight&&f.date===date).map(f=>dfJoin(f.time,dfWord(lang,f.kind),f.flight,[f.from,f.to].filter(Boolean).join(' – '))),
    ...list.filter(d=>!['Restoran','Mağaza','Opsiyonel tur'].includes(d.type)).map(d=>dfJoin(d.time,d.title,d.location))].join('\n');
  const other=plan.filter(d=>!days.includes(d.date));
  return [['h1',t.tourProgramme],['pairs',[[t.group,trip.displayName||trip.name],[t.dates,dfDate(trip.arrival,lang)+' – '+dfDate(trip.departure,lang)],[t.guide,trip.guide]]],...dfFlights(trip,lang,false),
    ['h2',t.programme],['table',[t.day,t.what,t.mealsShort,t.overnight],days.map((date,i)=>{const list=plan.filter(d=>d.date===date),night=hotels.find(h=>h.checkIn<=date&&date<h.checkOut);return [i+1+'\n'+dfDate(date,lang,{weekday:'short',year:undefined}),visits(list,date),meals(list),night?dfJoin(night.hotel,night.city):''];})],
    ...(other.length?[['h2',t.otherEntries],['table',[t.date,t.what],other.map(d=>[dfDate(d.date,lang),dfJoin(d.time,d.title,d.location)])]]:[]),...dfHotels(trip,lang,false)];
}
// Names for pasting into another program. The last word counts as the surname.
function dfNames(rooms,format){
  return rooms.map(r=>r.name.trim().replace(/\s+/g,' ')).filter(Boolean).map(name=>{
    const at=name.lastIndexOf(' '),first=at<0?name:name.slice(0,at),last=at<0?'':name.slice(at+1);
    return format==='columns'?first+'\t'+last:format==='surname'&&last?last+', '+first:name;
  }).join('\n');
}
const dfPasted=text=>String(text).split(/\r?\n/).map(line=>line.replace(/\s+/g,' ').trim().slice(0,170)).filter(Boolean);

// Share of each column in the width of a table: more for longer texts, never too little for a date or an hour.
function dfShares(head,rows){
  const need=head.map((x,i)=>Math.min(40,Math.max(8,...[x,...rows.map(r=>r[i])].flatMap(v=>String(v??'').split('\n').map(line=>line.length+2))))),all=need.reduce((a,b)=>a+b,0);
  return need.map(n=>n/all);
}
// The parts of a .docx file.
function dfDocx(blocks,{title,lang}){
  const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships',C='application/vnd.openxmlformats-officedocument.wordprocessingml.',width=9866;
  const run=(text,bold)=>'<w:r>'+(bold?'<w:rPr><w:b/></w:rPr>':'')+String(text??'').split('\n').map((line,i)=>(i?'<w:br/>':'')+'<w:t xml:space="preserve">'+tiXml(line)+'</w:t>').join('')+'</w:r>';
  const para=(text,style='',bold=false)=>'<w:p>'+(style?'<w:pPr><w:pStyle w:val="'+style+'"/></w:pPr>':'')+run(text,bold)+'</w:p>';
  const cell=(text,w,bold)=>'<w:tc><w:tcPr><w:tcW w:w="'+w+'" w:type="dxa"/>'+(bold==='head'?'<w:shd w:val="clear" w:color="auto" w:fill="EFE9EC"/>':'')+'</w:tcPr>'+para(text,'Cell',!!bold)+'</w:tc>';
  const table=(rows,widths,{head=null,border=true,boldFirst=false}={})=>'<w:tbl><w:tblPr><w:tblW w:w="'+width+'" w:type="dxa"/>'+(border?'<w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(side=>'<w:'+side+' w:val="single" w:sz="4" w:space="0" w:color="BFB5BA"/>').join('')+'</w:tblBorders>':'')+'<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>'+widths.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>'
    +(head?'<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>'+head.map((x,i)=>cell(x,widths[i],'head')).join('')+'</w:tr>':'')+rows.map(row=>'<w:tr><w:trPr><w:cantSplit/></w:trPr>'+row.map((x,i)=>cell(x,widths[i],boldFirst&&!i)).join('')+'</w:tr>').join('')+'</w:tbl>'+para('','Cell');
  const share=(head,rows)=>{const out=dfShares(head,rows).map(n=>Math.floor(n*width));out[out.length-1]+=width-out.reduce((a,b)=>a+b,0);return out;};
  const body=blocks.map(([kind,a,b])=>kind==='h1'?para(a,'Heading1'):kind==='h2'?para(a,'Heading2'):kind==='p'?para(a):kind==='page'?'<w:p><w:r><w:br w:type="page"/></w:r></w:p>':kind==='pairs'?table(a.filter(([,v])=>v!==''&&v!=null),[2800,width-2800],{boldFirst:true}):kind==='sign'?table([a.map(x=>x+'\n\n\n\n')],a.map(()=>width/a.length),{border:false}):b.length?table(b,share(a,b),{head:a}):'').join('');
  const style=(id,name,run,space,more='')=>'<w:style w:type="paragraph" w:styleId="'+id+'"><w:name w:val="'+name+'"/><w:basedOn w:val="Normal"/><w:pPr>'+more+'<w:spacing '+space+'/></w:pPr><w:rPr>'+run+'</w:rPr></w:style>';
  return [
    ['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="'+C+'document.main+xml"/><Override PartName="/word/styles.xml" ContentType="'+C+'styles+xml"/><Override PartName="/word/footer1.xml" ContentType="'+C+'footer+xml"/></Types>'],
    ['_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/_rels/document.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/styles" Target="styles.xml"/><Relationship Id="rId2" Type="'+R+'/footer" Target="footer1.xml"/></Relationships>'],
    ['word/styles.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="'+W+'"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="21"/><w:lang w:val="'+{en:'en-GB',es:'es-ES',tr:'tr-TR'}[lang]+'"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="120"/></w:pPr></w:style>'
      +style('Heading1','heading 1','<w:b/><w:color w:val="6D4061"/><w:sz w:val="36"/>','w:before="0" w:after="160"','<w:keepNext/>')+style('Heading2','heading 2','<w:b/><w:color w:val="6D4061"/><w:sz w:val="25"/>','w:before="200" w:after="80"','<w:keepNext/>')+style('Cell','Table Text','<w:sz w:val="19"/>','w:before="30" w:after="30"')+'</w:styles>'],
    ['word/footer1.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="'+W+'"><w:p><w:pPr><w:pStyle w:val="Cell"/></w:pPr>'+run(title+' · '+dfText[lang].page+' ')+'<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>'],
    ['word/document.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="'+W+'" xmlns:r="'+R+'"><w:body>'+body+'<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1020" w:right="1020" w:bottom="1020" w:left="1020" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>']
  ];
}
const dfDocxBlob=(blocks,options)=>new Blob([tiZipWrite(dfDocx(blocks,options))],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
