// Settings → Bölge, Tur ve Listeler. Edits a copy; nothing changes for anyone until "Kaydet".
const catalogPanel=(()=>{
  const el=(tag,props={},...kids)=>{const node=Object.assign(document.createElement(tag),props);node.append(...kids);return node;};
  const kind=$('rsListKind'),rows=$('rsListRows'),form=$('rsListForm'),agency=$('rsAgencyName'),message=$('rsListStatus'),errorText=$('rsListError');
  const base={regions:{title:'Bölgeler',help:'Bölge Girişi ekranındaki bölgeler ve şehir turları. Şehir, aynı şehirdeki bölgeleri birleştirmek için kullanılır.',area:'Bölge ve turlar'},
    tours:{title:'Opsiyonel turlar',help:'Balon veya ada turu gibi ayrıca satılan turlar. Grup planına girilen satış, adı eşleşen turun takviminde kendiliğinden görünür.',area:'Bölge ve turlar'}};
  const info={...base,...rotaListInfo};
  let saved=null,draft=null,revision='',canEdit=false,busy=false,openToken=0;
  const list=()=>rotaItems(draft,kind.value);
  const dirty=()=>!!draft&&JSON.stringify(draft)!==JSON.stringify(saved);
  for(const area of [...new Set(Object.values(info).map(x=>x.area))]){
    const group=el('optgroup',{label:area});
    for(const [id,x] of Object.entries(info))if(x.area===area)group.append(new Option(x.title,id));
    kind.append(group);
  }
  function state(){
    const changed=dirty();
    $('rsListSave').disabled=$('rsListUndo').disabled=!changed||busy;
    message.textContent=busy?'Kaydediliyor…':changed?'Kaydedilmemiş değişiklik var.':'';
  }
  function move(items,index,step){[items[index],items[index+step]]=[items[index+step],items[index]];draw(index+step,step<0?'up':'down');}
  function draw(focusRow=-1,focusKey=''){
    if(!draft)return;
    const key=kind.value,x=info[key],items=list(),known=new Set(rotaItems(saved,key).map(i=>i.id));
    $('rsListHelp').textContent=x.help;
    rows.replaceChildren(...items.map((item,i)=>{
      const locked=x.locked?.includes(item.id),fields=el('div',{className:'rs-list-fields'});
      const name=el('input',{value:item.name,maxLength:x.max||80,disabled:!canEdit||!!x.plain,required:true});
      name.setAttribute('aria-label',item.name+' · Ad');name.oninput=()=>{item.name=name.value;if(x.free&&!known.has(item.id))item.id=name.value;state();};
      fields.append(name);
      if(x.code&&!x.plain)fields.prepend(el('b',{textContent:item.id}));
      if(key==='regions'){const city=el('input',{value:item.city||'',maxLength:60,placeholder:'Şehir',disabled:!canEdit});city.setAttribute('aria-label',item.name+' · Şehir');city.oninput=()=>{item.city=city.value;state();};fields.append(city);}
      if(key==='tours'){const region=el('select',{disabled:!canEdit},new Option('Bölge yok',''),...rotaChoices(draft,'regions',item.region).map(([id,n])=>new Option(n,id)));region.value=item.region||'';region.setAttribute('aria-label',item.name+' · Bölge');region.onchange=()=>{item.region=region.value;state();};fields.append(region);}
      const row=el('li',{className:item.off?'rs-list-off':''},fields),tools=el('div',{className:'rs-list-tools'});
      if(item.off)fields.append(el('small',{textContent:'Kullanılmıyor'}));
      if(!canEdit){row.append(tools);return row;}
      const button=(text,label,run,off=false,mark='')=>{const b=el('button',{type:'button',className:'secondary-button',textContent:text,disabled:off,onclick:run});b.setAttribute('aria-label',item.name+' · '+label);if(mark)b.dataset.mark=mark;tools.append(b);return b;};
      if(key!=='groupChecks'){button('↑','Yukarı taşı',()=>move(items,i,-1),i===0,'up');button('↓','Aşağı taşı',()=>move(items,i,1),i===items.length-1,'down');}
      if(!known.has(item.id)&&key!=='groupChecks'||x.free)button('Sil','Sil',()=>{items.splice(i,1);draw();});
      else if(!locked)button(item.off?'Aç':'Kapat',item.off?'Yeniden kullan':'Kullanımdan kaldır',()=>{if(item.off)delete item.off;else item.off=true;draw(i,'toggle');},false,'toggle');
      else tools.append(el('small',{textContent:'Gerekli'}));
      row.append(tools);return row;
    }));
    if(!items.length)rows.append(el('li',{textContent:'Bu listede henüz bir şey yok.'}));
    form.hidden=!canEdit;$('rsListBar').hidden=!canEdit;
    $('rsListCodeField').hidden=!x.code;form.elements.code.required=!!x.code;form.elements.code.disabled=!x.code;
    $('rsListNameField').hidden=!!x.plain;form.elements.name.required=!x.plain;form.elements.name.disabled=!!x.plain;form.elements.name.maxLength=x.max||80;
    $('rsListCityField').hidden=key!=='regions';$('rsListRegionField').hidden=key!=='tours';
    form.elements.region.replaceChildren(new Option('Bölge yok',''),...rotaChoices(draft,'regions').map(([id,n])=>new Option(n,id)));
    const local=['agencies','guides'].includes(key)?(globalThis.rotaPrefs?.localPicks(key)||[]).filter(n=>!rotaFindItem(draft,key,n)):[];
    $('rsListLocal').hidden=!canEdit||!local.length;$('rsListLocal').textContent='Yalnız bu tarayıcıda duran '+local.length+' öneriyi ekle';
    if(focusRow>=0)(rows.children[focusRow]?.querySelector('[data-mark="'+focusKey+'"]:not(:disabled)')||rows.children[focusRow]?.querySelector('button:not(:disabled)'))?.focus();
    state();
  }
  function add(item){
    const items=list();
    if(items.some(x=>rotaCatalogKey(x.name)===rotaCatalogKey(item.name)||x.id===item.id)){errorText.textContent='“'+item.name+'” bu listede zaten var.';return false;}
    if(items.length>=(info[kind.value].limit||200)){errorText.textContent='Bu liste en fazla '+(info[kind.value].limit||200)+' seçenek alır.';return false;}
    items.push(item);return true;
  }
  form.onsubmit=event=>{
    event.preventDefault();errorText.textContent='';
    const key=kind.value,x=info[key],code=form.elements.code.value.trim().toUpperCase(),name=x.plain?code:form.elements.name.value.trim();
    if(!name)return;
    if(x.code&&!/^[A-Z]{3}$/.test(code)){errorText.textContent='Kod üç harf olmalı.';return;}
    const item={id:x.code?code:rotaNewId(draft,key,name),name};
    if(key==='regions')item.city=form.elements.city.value.trim();
    if(key==='tours')item.region=form.elements.region.value;
    if(!add(item))return;
    form.reset();draw();rows.lastElementChild?.scrollIntoView({block:'nearest'});(x.code?form.elements.code:form.elements.name).focus();
  };
  $('rsListLocal').onclick=()=>{const key=kind.value;for(const name of globalThis.rotaPrefs.localPicks(key))if(!rotaFindItem(draft,key,name))list().push({id:name.trim(),name:name.trim()});draw();};
  kind.onchange=()=>{errorText.textContent='';form.reset();draw();};
  agency.oninput=()=>{draft.agencyName=agency.value;state();};
  $('rsListUndo').onclick=()=>{draft=structuredClone(saved);agency.value=draft.agencyName;errorText.textContent='';draw();};
  $('rsListSave').onclick=async()=>{
    if(busy||!dirty())return;
    const checked=rotaCatalogCheck(draft,saved);
    if(checked.error){errorText.textContent=checked.error;return;}
    busy=true;errorText.textContent='';state();
    try{
      const response=await fetch('/api/catalog',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({catalog:draft,revision})}),result=await response.json();
      if(!response.ok)throw Error(result.error||'Listeler kaydedilemedi.');
      for(const key of ['agencies','guides'])if((globalThis.rotaPrefs?.localPicks(key)||[]).every(n=>rotaFindItem(result.catalog,key,n)))globalThis.rotaPrefs?.clearLocalPicks(key);
      saved=structuredClone(draft);
      // Every screen reads these lists while it opens, so start again with the new ones.
      const next=new URL(location.href);next.searchParams.set('bolum','listeler');next.searchParams.set('liste',kind.value);next.searchParams.set('kayit','tamam');location.replace(next.href);
    }catch(error){busy=false;state();errorText.textContent=error.message==='Failed to fetch'?'Bağlantı kurulamadı. Yazdıkların ekranda duruyor.':error.message;}
  };
  async function load(){
    if(dirty())return;
    const token=++openToken;
    try{
      const response=await fetch('/api/catalog',{cache:'no-store'}),result=await response.json();
      if(token!==openToken)return;
      if(!response.ok)throw Error(result.error||'Listeler açılamadı.');
      saved=result.catalog;draft=structuredClone(saved);revision=result.revision;canEdit=result.canEdit;
      agency.value=saved.agencyName;if(!saved.agencyName&&result.agencyShown)agency.placeholder=result.agencyShown;agency.disabled=!canEdit;$('rsListReadOnly').hidden=canEdit;draw();
    }catch(error){errorText.textContent=error.message;}
  }
  rsRoot.addEventListener('click',event=>{
    const link=event.target.closest('[data-rs-open-list]');
    if(link){open(link.dataset.rsOpenList);return;}
    if(event.target.closest('[data-rs-view="lists"]'))void load();
  });
  function open(which){if(Object.hasOwn(info,which))kind.value=which;rsRoot.querySelector('.rs-rail [data-rs-view="lists"]').click();}
  const query=new URLSearchParams(location.search);
  if(query.get('bolum')==='listeler'&&activeSection==='settings'){
    open(query.get('liste')||'regions');
    const done=query.get('kayit')==='tamam',next=new URL(location.href);for(const key of ['bolum','liste','kayit'])next.searchParams.delete(key);
    history.replaceState(null,'',next);
    if(done)showToast('Listeler kaydedildi. Bütün ekranlar yeni seçenekleri kullanıyor.');
  }
  window.addEventListener('beforeunload',event=>{if(dirty())event.preventDefault();});
  return {dirty,discard(){draft=structuredClone(saved);agency.value=draft?.agencyName||'';draw();}};
})();
