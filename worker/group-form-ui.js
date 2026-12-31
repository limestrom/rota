  function fillSelect(select,values){select.innerHTML=values.map(value=>'<option value="'+esc(value)+'">'+esc(labelMap[value]||value)+'</option>').join('')}
  function datalist(id,values){$(id).innerHTML=[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'tr')).map(value=>'<option value="'+esc(value)+'"></option>').join('')}
  const paxKeys=['adults','children','guideCount','tourLeaders','captains'],roomKeys=['single','twin','double','triple','quadruple'];
  const marketCountries={
    LATAM:['Argentina','Bolivia','Brazil','Chile','Colombia','Costa Rica','Ecuador','Mexico','Panama','Paraguay','Peru','Uruguay','Venezuela'],
    Europe:['Austria','Belgium','France','Germany','Greece','Italy','Netherlands','Portugal','Spain','United Kingdom'],
    'Far East':['China','Japan','Malaysia','Singapore','South Korea','Taiwan','Thailand','Vietnam'],
    'Middle East':['Bahrain','Egypt','Iraq','Israel','Jordan','Kuwait','Lebanon','Oman','Qatar','Saudi Arabia','United Arab Emirates'],
    Turkey:['Türkiye'],Africa:['Egypt','Morocco','South Africa','Tunisia'], 'North America':['Canada','United States']
  };
  const marketsForForm=()=>[...Object.keys(marketCountries),...(state.options.markets||[])];
  function updateCountries(){
    const e=$('groupForm').elements,market=e.market.value.trim(),known=state.groups.filter(g=>g.market?.toLocaleLowerCase('tr')===market.toLocaleLowerCase('tr')).map(g=>g.country);
    const standardKey=Object.keys(marketCountries).find(key=>key.toLowerCase()===market.toLowerCase());
    datalist('countries',[...known,...(marketCountries[standardKey]||[]),...(state.options.countries||[])]);
    e.country.disabled=!editing&&!market;e.country.placeholder=market||editing?'Ülke seç veya yaz':'Önce pazar seç';
  }
  function counts(e,keys){return Object.fromEntries(keys.map(key=>[key,Number(e[key].value||0)]))}
  function totalOf(values){return Object.values(values).reduce((sum,value)=>sum+value,0)}
  let geSaving=false,geGroupBase=null,gePlanBase=null;
  const geGroupLabels={name:'Grup kodu',displayName:'Grup adı',agency:'Acente',branch:'Şube',quoteRef:'Referans',market:'Pazar',country:'Ülke',groupType:'Grup tipi',status:'Durum',arrival:'Geliş tarihi',departure:'Ayrılış tarihi',responsible:'Sorumlu',guides:'Rehberler',language:'Grup dili',parentId:'Bağlı ana grup',isMain:'Ana grup',notes:'Notlar',operationType:'Operasyon tipi',roomCategory:'Oda kategorisi',pax:'Genel toplam',actualPax:'Gerçek PAX',paxBreakdown:'Yolcu ve ekip',rooms:'Oda dağılımı',archived:'Arşiv durumu'};
  const gePlanLabels={hotels:'Oteller',flights:'Uçuşlar',days:'Günlük program',optionalTours:'Opsiyonel satışlar'};
  function geGroupSnapshot(group){return Object.fromEntries(Object.keys(geGroupLabels).map(key=>[key,group[key]??null]))}
  function gePlanSnapshot(plan){return structuredClone(Object.fromEntries(Object.keys(gePlanLabels).map(key=>[key,plan?.[key]??[]])))}
  function geErrorText(error){
    const keys=Array.isArray(error.result?.fields)?error.result.fields:[];
    return keys.length?error.message+' Değişen alanlar: '+keys.map(key=>geGroupLabels[key]||gePlanLabels[key]).filter(Boolean).join(', ')+'.':error.message;
  }
  function geActions(){
    const group=$('saveGroup'),plan=$('savePlan');
    group.hidden=!!editing&&!dirty;
    plan.hidden=!editing||!planDirty;
    group.disabled=plan.disabled=geSaving;
    $('formArchive').disabled=$('formDelete').disabled=geSaving;
  }
  function geSetSaving(value){
    geSaving=value;
    $('groupForm').inert=value;
    $('operationsArea').inert=value;
    geActions();
  }
  // An existing group opens locked; the Edit button unlocks it. A new group is always open for editing.
  let geView=!/\/yeni\/?$/.test(location.pathname)&&gwParams.get('duzenle')!=='1';
  const geDirty=()=>dirty||planDirty||costDirty||salesDirty||profitDirty||gwPlanDirty;
  function geSetView(view){
    geView=view;
    $('formPage').classList.toggle('ge-view',view);
    document.querySelectorAll('[data-ge-lock]').forEach(box=>box.disabled=view);
    if(view)$('geGuides').open=false;geRenderGuides();
    for(const [name,hint] of [['responsible','Sorumlu seç'],['language','Dil seç']]){const empty=$('groupForm').elements[name].options[0];if(empty)empty.text=view?'—':hint;}
    $('editGroup').hidden=!editing||!view;$('editDone').hidden=!editing||view;
    $('formTitle').textContent=!editing?'Yeni grup':view?'Grup dosyası':'Grubu düzenle';
    if(editing&&!geDirty()){$('formMessage').className='message';$('formMessage').textContent=view?'Salt okunur · değiştirmek için Düzenle':'Grup kayıtlı'}
  }
  async function geEndEdit(){
    if(geSaving)return;
    if(geDirty()){
      if(!await askConfirm('Kaydedilmemiş değişiklikler','Düzenlemeyi bitirirsen kaydetmediğin değişiklikler kaybolacak.','Değişiklikleri bırak'))return;
      const tab=document.querySelector('[data-ops-tab].active')?.dataset.opsTab||'hotels';
      try{state=await api('/api/groups')}catch(error){$('formMessage').className='message error';$('formMessage').textContent=error.message;return}
      geConflicts.clear();geView=true;renderForm();$('openLatestGroup').hidden=true;switchPlanTab(tab,false);
    }
    geSetView(true);$('editGroup').focus({preventScroll:true});
  }
  // The person in charge is one of the office accounts; a name written earlier stays selectable on its own group.
  function geFillPeople(value){
    const select=$('groupForm').elements.responsible,people=state.people?.length?state.people:state.options.responsibles||[];
    select.replaceChildren(new Option('Sorumlu seç',''),...[...new Set([...people,value].filter(Boolean))].map(name=>new Option(name,name)));select.value=value||'';
  }
  let geGuideList=[];
  const geSplitGuides=text=>String(text||'').split(/[;,/\n]+/).map(name=>name.trim()).filter(Boolean);
  // Guides come from Kontratlar > Rehberler. Those who speak the language of the group are listed first.
  function geRenderGuides(){
    const e=$('groupForm').elements,chosen=geSplitGuides(e.guides.value),keys=new Set(chosen.map(rotaCatalogKey)),language=e.language.value,known=new Map();
    for(const g of geGuideList)if(g.status!=='Pasif'||keys.has(rotaCatalogKey(g.name)))known.set(rotaCatalogKey(g.name),{name:g.name,languages:g.languages||[]});
    for(const name of [...globalThis.rotaPrefs?.picks('guides')||[],...chosen])if(!known.has(rotaCatalogKey(name)))known.set(rotaCatalogKey(name),{name,languages:[]});
    const speaks=g=>!!language&&g.languages.includes(language),rows=[...known].sort(([a,x],[b,y])=>keys.has(b)-keys.has(a)||speaks(y)-speaks(x)||x.name.localeCompare(y.name,'tr',{numeric:true}));
    $('geGuideNames').textContent=chosen.join(', ')||(geView?'—':'Rehber seç');
    $('geGuideMenu').innerHTML=(rows.map(([key,g])=>'<label><input type="checkbox" value="'+esc(g.name)+'"'+(keys.has(key)?' checked':'')+'><span>'+esc(g.name)+'<small>'+esc(g.languages.join(' · '))+'</small></span></label>').join('')||'<p class="ge-pick-note">Rehber listesi boş.</p>')+'<a class="ge-pick-note" href="/kontratlar?tur=rehber">Rehber listesini aç</a>';
  }
  function gePickGuide(event){
    const box=event.target.closest('input[type=checkbox]');if(!box)return;
    const e=$('groupForm').elements,key=rotaCatalogKey(box.value),others=geSplitGuides(e.guides.value).filter(name=>rotaCatalogKey(name)!==key),next=[...others,...(box.checked?[box.value]:[])].join(', ');
    if(next.length>500){box.checked=false;return}
    e.guides.value=next;$('geGuideNames').textContent=next||'Rehber seç';
  }
  function geRenderPrep(){
    const g=editing;gwPlanDirty=false;if(!g){$('prepBody').replaceChildren();return}
    const ready=gwReadiness(g),link=(href,text)=>'<a class="btn" href="'+href+'">'+text+'</a>';
    $('prepBody').innerHTML='<div class="gw-main">'+gwTag(gwPhase(g,gwToday()),'tone-blue')+gwTag(ready,ready==='Hazır'?'tone-green':'tone-amber')+'</div><form id="gwPrep"><div class="gw-prep-checks">'+rotaChoices(rotaCatalog(),'groupChecks').map(([i,label])=>'<label><input type="checkbox" name="check'+i+'"'+(g.checks?.[i]?' checked':'')+'>'+esc(label)+'</label>').join('')+'</div><label class="field">Araç / plaka<input name="vehicle" maxlength="80" value="'+esc(g.vehicle||'')+'"></label><div class="gw-prep-footer"><span id="gwPrepStatus" role="status"></span><button class="btn" type="submit">Hazırlığı kaydet</button></div></form>'
      +(g.sheetNotes?'<p class="gw-text"><strong>Program notu</strong> '+esc(g.sheetNotes)+'</p>':'')+(g.itinerary?'<p class="gw-text">'+esc(g.itinerary)+'</p>':'')
      +'<div class="gw-dossier-actions">'+link('/transferler?gun='+esc(gwDate(g.arrival)),'Transferleri aç')+link('/transferler?sekme=saha&teyit='+g.id,'Hizmet teyitleri ve teslim')+link('/musteri-sayfasi?grup='+g.id,'Müşteri sayfası')+link('/grup-finans?grup='+g.id,'Grup finansı')+'</div>';
  }
  async function geSavePrep(event){
    if(event.target.id!=='gwPrep')return;event.preventDefault();if(geSaving||!editing)return;
    const form=event.target,status=$('gwPrepStatus');geSetSaving(true);status.textContent='Kaydediliyor…';
    try{
      const result=await api('/api/groups/'+editing.id+'/preparation',{method:'PUT',body:JSON.stringify({revision:state.revision,vehicle:form.elements.vehicle.value,checks:[0,1,2,3].map(i=>form.elements['check'+i]?.checked??editing.checks?.[i]===true)})});
      state.revision=result.revision;Object.assign(editing,{vehicle:result.group.vehicle,checks:result.group.checks});geRenderPrep();$('gwPrepStatus').textContent='Hazırlık kaydedildi.';
    }catch(error){status.textContent=error.message}finally{geSetSaving(false)}
  }
  $('geGuides').addEventListener('input',gePickGuide);
  $('geGuides').addEventListener('toggle',()=>{if($('geGuides').open)geRenderGuides()});
  $('geGuides').querySelector('summary').onclick=event=>{if(geView||geSaving)event.preventDefault()};
  document.addEventListener('click',event=>{const pick=$('geGuides');if(pick?.open&&!pick.contains(event.target))pick.open=false});
  const geConflicts=new Set();
  function geUpdateConflictLink(scope,active){
    if(active)geConflicts.add(scope);else geConflicts.delete(scope);
    const link=$('openLatestGroup');
    link.hidden=!editing||!geConflicts.size;
    if(link.hidden)return;
    const both=geConflicts.size===2,planOnly=!both&&geConflicts.has('plan');
    link.href='/gruplar/'+editing.id;
    link.textContent=(both?'Grup ve plan':planOnly?'Plan':'Grup')+' çakışması · Güncel kaydı ayrı sekmede aç';
  }
  function geConflict(error,scope='group'){
    if(!editing||error.status!==409||!error.result?.conflict)return;
    geUpdateConflictLink(scope,true);
  }
  function refreshEditor(){
    const e=$('groupForm').elements,datesValid=!e.arrival.value||!e.departure.value||e.departure.value>=e.arrival.value;
    e.departure.min=e.arrival.value||'';
    e.departure.setCustomValidity(datesValid?'':'Ayrılış tarihi geliş tarihinden önce olamaz.');
    e.name.setCustomValidity(e.name.value.trim()?'':'Grup kodunu girin.');
    const pax=totalOf(counts(e,paxKeys)),rooms=totalOf(counts(e,roomKeys));
    $('paxTotal').textContent=pax;$('roomTotal').textContent=rooms;$('notesState').textContent=e.notes.value.trim().replace(/\s+/g,' ')||'Not ekle';
    const crew=Number(e.guideCount.value||0)+Number(e.tourLeaders.value||0)+Number(e.captains.value||0);
    $('geActual').hidden=e.actualPax.value==='';$('geActualPax').textContent=e.actualPax.value;
    $('geCrewTotal').textContent=crew;$('geGuestTotal').textContent=pax-crew;
    const trip=datesValid&&e.arrival.value&&e.departure.value?hotelNights(e.arrival.value,e.departure.value):null;
    $('geTripSummary').textContent=trip===null?'':trip+' gece · '+(trip+1)+' gün';
    $('geSecondarySummary').textContent=[e.branch.value,[e.market.value,e.country.value].filter(Boolean).join(' / '),e.parentId.value?e.parentId.selectedOptions[0]?.textContent:e.isMain.checked?'Ana grup':''].filter(Boolean).join(' · ');
    geActions();
    e.adults.setCustomValidity(pax<1||pax>9999?'Toplam PAX 1 ile 9999 arasında olmalı.':'');
    $('statusDot').style.background=({Waiting:'#d49b22','In Progress':'#1B5FB8',Done:'#146C43',Cancelled:'#A8351A'})[e.status.value]||'#d49b22';
  }
  function renderForm(){
    $('listPage').hidden=true;$('formPage').hidden=false;
    const form=$('groupForm'),path=location.pathname,match=path.match(/\/gruplar\/(\d+)$/);
    editing=match?state.groups.find(group=>group.id===Number(match[1])):null;
    if(match&&!editing){$('formTitle').textContent='Grup bulunamadı';form.hidden=true;return}
    geGroupBase=editing?geGroupSnapshot(editing):null;gePlanBase=editing?gePlanSnapshot(editing.operationalPlan):null;
    rotaFillSelect(form.elements.groupType,'groupTypes',editing?.groupType);
    const own=list=>rotaChoices(rotaCatalog(),list).map(([,name])=>name);
    for(const [id,list] of [['operationTypes','operationTypes'],['roomCategories','roomCategories'],['tourNames','tours'],['regionNames','regions'],['currencyCodes','currencies']])datalist(id,own(list));
    fillSelect(form.elements.status,state.options.statuses||['Waiting','In Progress','Done','Cancelled']);
    datalist('branches',[...(globalThis.rotaRealData?[]:['Rota Demo']),'Rota',...(state.options.branches||[]),...own('branches')]);
    datalist('markets',[...marketsForForm(),...own('markets')]);datalist('agencies',[...state.groups.map(g=>g.agency),...(globalThis.rotaPrefs?.picks('agencies')||[])]);
    rotaFillSelect(form.elements.language,'languages',editing?.language);form.elements.language.prepend(new Option('Dil seç',''));geFillPeople(editing?.responsible||'');
    const e=form.elements;
    e.parentId.innerHTML='<option value="">Ana gruba bağlı değil</option>'+state.groups.filter(group=>!group.parentId&&(!group.archived||group.id===editing?.parentId)&&(!editing||group.id!==editing.id)).map(group=>'<option value="'+group.id+'">'+esc(group.name)+'</option>').join('');
    const value=editing||{name:'',displayName:'',agency:'',branch:globalThis.rotaRealData?'':'Rota Demo',quoteRef:'',market:'',country:'',groupType:globalThis.rotaPrefs?.get('groupType')||'Series Group',status:globalThis.rotaPrefs?.get('groupStatus')||'Waiting',arrival:'',departure:'',pax:globalThis.rotaPrefs?.get('groupPax')??20,guides:'',language:'',parentId:'',isMain:false,operationType:'Turkey',roomCategory:'Standard Room',rooms:{},notes:''};
    for(const key of ['name','displayName','agency','branch','quoteRef','market','country','groupType','status','arrival','departure','guides','language','parentId','notes','operationType','roomCategory'])e[key].value=value[key]??(key==='operationType'?'Turkey':key==='roomCategory'?'Standard Room':'');
    for(const key of roomKeys)e[key].value=value.rooms?.[key]??0;
    for(const key of paxKeys)e[key].value=value.paxBreakdown?.[key]??(key==='adults'?value.pax:0);
    e.actualPax.value=value.actualPax??'';
    e.isMain.checked=value.isMain===true;e.market.required=e.country.required=!editing;
    e.agency.required=!editing&&globalThis.rotaPrefs?.get('requireAgency')===true;e.guides.required=!editing&&globalThis.rotaPrefs?.get('requireGuide')===true;
    $('formTrail').textContent=editing?editing.name:'Yeni grup';$('formLead').textContent=editing?.displayName||'';$('formLead').hidden=!editing?.displayName;
    const detailsPref=globalThis.rotaPrefs?.get('groupDetails');$('geSecondary').open=$('gePaxDetails').open=detailsPref==='open'||(detailsPref!=='closed'&&!editing);$('geRecordActions').hidden=$('printProgram').hidden=$('planMessage').hidden=!editing;$('formArchive').hidden=!editing;$('formArchive').textContent=editing?.archived?'Arşivden çıkar':'Arşivle';$('printProgram').href='/belgeler?belge=program'+(editing?'&grup='+editing.id:'');$('formBookings').href='/rezervasyonlar'+(editing?'?grup='+editing.id:'');$('formDocs').href='/belgeler'+(editing?'?grup='+editing.id:'');$('formDelete').hidden=!editing||state.role!=='owner';
    $('formMessage').textContent=editing?'Grup kayıtlı':'Yeni grup · kaydedilmedi';$('planMessage').textContent='Plan kayıtlı';
    const sheetLabels={name:'Grup kodu',arrival:'Geliş tarihi',departure:'Dönüş tarihi',agency:'Acente',pax:'PAX',guide:'Rehber',vehicle:'Araç',notes:'Notlar'};
    const differences=Object.entries(editing?.sheetConflicts||{}).map(([key,value])=>(sheetLabels[key]||key)+': '+(value||'—'));
    $('sheetConflictNote').textContent=differences.length?'Elle girilen değerler korundu. Sheets’teki değerler: '+differences.join(' · '):'';
    $('sheetConflictNote').hidden=!differences.length;
    geSourceWarnings(editing);
    dirty=false;planDirty=false;operationPlan=editing?.operationalPlan?JSON.parse(JSON.stringify(editing.operationalPlan)):{hotels:[],flights:[],days:[],optionalTours:[]};$('operationsArea').hidden=!editing;renderOperationalPlan();switchPlanTab(['days','flights','restaurants','costs','sales','profit','prep','optionalTours'].includes(gwParams.get('plan'))?gwParams.get('plan'):'hotels',false);geRenderPrep();updateCountries();refreshEditor();geSetView(geView&&!!editing);costLoad();saleLoad();profitLoad();
  }
