    function renderGroups(){
      const monthGroups=groups(),owner=$('groupOwner').value,query=rotaNorm($('search').value);
      const ops=operations().filter(op=>!owner||op.members.some(g=>monthlyOwnerKey(g.owner)===owner));
      const visible=ops.filter(op=>{
        const matchesStatus=activeFilter==='all'||activeFilter==='active'&&operationActive(op)||
          activeFilter==='upcoming'&&operationUpcoming(op)||activeFilter==='pending'&&!operationReady(op)||activeFilter==='ready'&&operationReady(op);
        const haystack=rotaNorm([op.number,...op.guides,...op.members.flatMap(g=>[g.name,g.agency,g.owner])].join(' '));
        return matchesStatus&&(!query||haystack.includes(query));
      });
      $('groupHeading').textContent=monthGroups.length+' grup · geliş tarihine göre';
      renderFilters(ops);
      $('groupList').innerHTML=visible.length?visible.map(renderOperation).join(''):'<div class="empty" style="margin-top:14px">Bu filtreye uyan operasyon bulunamadı.</div>';
    }
    function operationTone(op,today=currentIstanbulDay()){
      const dated=op.members.filter(group=>group.arrival&&group.departure);
      if(dated.some(group=>group.arrival<=today&&today<=group.departure))return 'tour-active';
      if(dated.length===op.members.length&&dated.length&&dated.every(group=>group.departure<today))return 'tour-finished';
      return 'tour-upcoming';
    }
    function renderOperation(op){
      const expanded=expandedOperation===op.key;
      const codes=op.members.map((g,index)=>{
        const number=Number(g.sourceN)>0?String(g.sourceN).padStart(2,'0'):String(index+1).padStart(2,'0');
        return '<span class="operation-member"><span><b class="member-number">Grup '+esc(number)+'</b> · '+esc(g.name)+'</span><small>'+Number(g.pax||0)+' kişi</small></span>';
      }).join('');
      const totalLabel=op.members.length>1?'Toplam '+op.pax+' kişi':op.pax+' kişi';
      const owners=Array.from(new Set(op.members.map(g=>g.owner||''))).map(owner=>ownerBadge(owner)).join(' ');
      const agencies=[...new Set(op.members.map(g=>g.agency).filter(Boolean))].join(' · ');
      const statuses=statusDefs.map(([label,index])=>{
        const c=countsFor(op,index);
        return '<span class="status '+c.cls+'"><span>'+esc(label)+'</span><b>'+c.done+'/'+c.total+'</b></span>';
      }).join('');
      return '<article class="operation '+(expanded?'expanded':'')+'"><button type="button" class="operation-trigger '+operationTone(op)+'" aria-expanded="'+expanded+'" onclick="openOperation(\''+esc(op.key)+'\')"><span class="number-box">'+esc(String(op.number).padStart(2,'0'))+'</span><span class="operation-name"><strong>'+esc(op.guides.join(' · ')||'Rehber bekleniyor')+'</strong><span class="operation-codes">'+codes+'</span><span class="operation-meta">'+op.members.length+' grup · '+esc(agencies||'Acenta bekleniyor')+'</span></span><span class="date-block"><strong>'+shortDate(op.start)+' → '+shortDate(op.end)+'</strong><span>'+totalLabel+' · '+relativeText(op)+'</span></span><span class="status-grid">'+statuses+'</span><span class="chevron">'+icon('arrow')+'</span><span class="owner-line">'+owners+'</span></button><div class="inline-panel"><div class="inline-panel-inner">'+(expanded?renderInlineDetail(op):'')+'</div></div></article>';
    }
    function openOperation(key){let op=operations().find(x=>x.key===key);if(!op)return;if(expandedOperation===key){expandedOperation=null;selectedGroupId=null}else{expandedOperation=key;selectedGroupId=op.members[0].id;detailTab='prep'}renderGroups();if(expandedOperation)loadJourneyRegions(selectedGroup());if(expandedOperation)setTimeout(()=>document.querySelector('.operation.expanded')?.scrollIntoView({behavior:'smooth',block:'nearest'}),30)}
    function selectMember(id){selectedGroupId=id;detailTab='prep';renderGroups();loadJourneyRegions(selectedGroup())}
    function setDetailTab(tab){detailTab=tab;renderGroups()}
    function selectedGroup(){return groups().find(g=>g.id===selectedGroupId)}
    function nextStop(g){let date=selectedDate(),routes=(g.route||[]).filter(r=>r.to>=date||r.from>=date).sort((a,b)=>(a.from||'').localeCompare(b.from||''));let r=routes[0];return r?(r.hotel||'Otel bekleniyor')+' · '+(r.city||'Şehir bekleniyor')+' · '+shortDate(r.from):'Kayıt yok'}
    const journeyMonths=new Map();
    function journeyStops(group){
      const rows=[...journeyMonths.values()].flatMap(item=>item.records||[]);
      return groupJourneyStops(group,rows);
    }
    async function loadJourneyRegions(group){
      const start=group.arrival?.slice(0,7),end=group.departure?.slice(0,7);
      if(!start||!end)return;
      const months=[];
      let [year,month]=start.split('-').map(Number);
      for(let i=0;i<12;i++){
        const value=new Date(Date.UTC(year,month-1+i,1)).toISOString().slice(0,7);
        if(value>end)break;
        months.push(value);
      }
      await Promise.all(months.map(async value=>{
        if(journeyMonths.get(value)?.records)return;
        if(journeyMonths.get(value)?.pending)return journeyMonths.get(value).pending;
        const pending=(async()=>{
          try{
            const response=await fetch('/api/operations-calendar?type=bolge&month='+value,{cache:'no-store'});
            if(!response.ok)throw Error();
            const result=await response.json();
            if(!Array.isArray(result.records))throw Error();
            journeyMonths.set(value,{records:result.records,live:result.live});
          }catch{journeyMonths.delete(value);}
        })();
        journeyMonths.set(value,{pending});
        await pending;
      }));
      if(selectedGroupId!==group.id)return;
      document.querySelectorAll('[data-journey-group="'+group.id+'"]').forEach(element=>{
        element.outerHTML=renderJourney(group);
      });
    }
    function renderJourney(group){
      const dayParts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
      const today=['year','month','day'].map(type=>dayParts.find(part=>part.type===type).value).join('-');
      const stops=journeyStops(group);
      const active=today>=group.arrival&&today<=group.departure;
      const current=active?stops.findLastIndex((stop,index)=>stop.from<=today&&today<=(stop.to||stops[index+1]?.from||group.departure)):-1;
      const status=current>=0?'Bugün · '+stops[current].city+' (programa göre)':
        today<group.arrival?'Tur henüz başlamadı':today>group.departure?'Tur tamamlandı':'Bugünkü şehir için tarih bilgisi eksik';
      const line=stops.map((stop,index)=>{
        const tone=index===current?' current':stop.from<today?' past':'';
        const dates=shortDate(stop.from)+(stop.to&&stop.to!==stop.from?' – '+shortDate(stop.to):'');
        return '<li class="journey-stop'+tone+'"'+(index===current?' aria-current="step"':'')+'><strong>'+esc(stop.city)+'</strong><small>'+esc(dates)+'</small></li>';
      }).join('');
      return '<section class="journey" data-journey-group="'+Number(group.id)+'" aria-label="Şehir rotası"><h4>Şehir rotası</h4>'+
        (line?'<p>'+esc(status)+'</p><div class="journey-scroll" tabindex="0" aria-label="Şehir durakları"><ol class="journey-line">'+line+'</ol></div>':
          '<p>Şehir ve tarih eklemek için Rota ve otel sekmesini kullan.</p>')+'</section>';
    }
    function renderInlineDetail(op){let g=selectedGroup()||op.members[0];let members=op.members.length>1?'<div class="member-pills">'+op.members.map(m=>'<button type="button" class="member-pill '+(m.id===g.id?'active':'')+'" onclick="event.stopPropagation();selectMember('+m.id+')">'+esc(m.name)+'</button>').join('')+'</div>':'';return'<div class="detail-shell">'+members+'<div class="detail-top"><h3>'+esc(g.name)+'</h3><div><a class="text-button" href="/belgeler?grup='+Number(g.id)+'">Belgeler</a> <button type="button" class="text-button" onclick="openFullDetail('+g.id+')">Tam ekran</button><button type="button" class="icon-button" aria-label="Ayrıntıyı kapat" onclick="closeInline()">'+icon('close')+'</button></div></div>'+renderJourney(g)+'<div class="tabs" role="tablist">'+[['prep','Hazırlık'],['hotels','Rota ve otel'],['itinerary','Tur programı'],['notes','Notlar'],['confirmations','Teyitler']].map(x=>'<button type="button" role="tab" class="tab '+(detailTab===x[0]?'active':'')+'" onclick="setDetailTab(\''+x[0]+'\')">'+x[1]+'</button>').join('')+'</div>'+renderDetailBody(g)+'</div>'}
    function closeInline(){expandedOperation=null;selectedGroupId=null;renderGroups()}
    function renderDetailBody(g){if(detailTab==='confirmations')return '<button type="button" class="secondary-button" onclick="openGroupConfirmation('+g.id+')">Teyit ve teslim kayıtları</button>';if(detailTab==='prep')return'<div class="detail-grid">'+(g.guideConflict?'<div class="field field-wide">Rehber kontrol gerekli: Grup kaydı '+esc(g.guideConflict.guides||'—')+' · Eski kayıt '+esc(g.guideConflict.guide||'—')+'</div>':'')+(g.flightIdentityReview?'<div class="field field-wide">Uçuş kimlikleri kontrol gerekli; bağlantılı transferler gösterilmiyor.</div>':'')+'<label class="field">Rehber<input value="'+esc(g.guide)+'" onchange="editGroup('+g.id+',\'guide\',this.value)"></label><label class="field">Araç / plaka<input value="'+esc(g.vehicle||'')+'" placeholder="Araç veya plaka" onchange="editGroup('+g.id+',\'vehicle\',this.value)"></label><div class="field"><span>Sonraki durak</span><div class="next-stop">'+esc(nextStop(g))+'</div></div><label class="field">Kısa not<input value="'+esc(g.notes||'')+'" onchange="editGroup('+g.id+',\'notes\',this.value)"></label>'+(g.sheetNotes&&g.sheetNotes!==g.notes?'<div class="field field-wide"><span>Sheet notu</span><div class="next-stop">'+esc(g.sheetNotes)+'</div></div>':'')+'<div class="field field-wide"><span>Dosya hazırlık kontrolü</span><div class="check-list">'+statusDefs.map(([label,index,detail])=>'<label class="check-item"><input type="checkbox" '+(g.checks?.[index]?'checked':'')+' onchange="toggleGroupCheck('+g.id+','+index+',this.checked)"><span>'+esc(detail)+'</span></label>').join('')+'</div></div></div>';if(detailTab==='hotels'&&g.hotelImportsMigrated!==true)return '<div class="route-card">Eski otel arşivi henüz taşınmadı. Oteller korunuyor; sayfayı yenileyip tekrar deneyin. <a href="/gruplar/'+Number(g.id)+'">Grup kaydı</a></div>';if(detailTab==='hotels')return'<div class="route-list">'+(g.hotelConflict?'<div class="route-card">Konaklama kontrol gerekli. Eski rota: '+esc(g.hotelConflict.route.map(r=>[r.hotel,r.city,r.from,r.to,r.hotelNote].filter(Boolean).join(' · ')).join(' / '))+' · Güncel plan: '+esc((g.route||[]).map(r=>[r.hotel,r.city,r.from,r.to,r.hotelNote].filter(Boolean).join(' · ')).join(' / '))+'</div>':'')+((g.route||[]).map((r,i)=>'<div class="route-card"><div class="route-card-grid"><label class="field">Otel<input value="'+esc(r.hotel||'')+'" onchange="editRoute('+g.id+','+i+',\'hotel\',this.value)"></label><label class="field">Şehir<input value="'+esc(r.city||'')+'" onchange="editRoute('+g.id+','+i+',\'city\',this.value)"></label><label class="field">Giriş<input type="date" value="'+esc(r.from||'')+'" onchange="editRoute('+g.id+','+i+',\'from\',this.value)"></label><button type="button" class="icon-button" aria-label="Otel kaydını sil" onclick="removeRoute('+g.id+','+i+')">'+icon('close')+'</button><label class="field">Çıkış<input type="date" value="'+esc(r.to||'')+'" onchange="editRoute('+g.id+','+i+',\'to\',this.value)"></label><label class="field field-wide">Konaklama notu<input value="'+esc(r.hotelNote||'')+'" onchange="editRoute('+g.id+','+i+',\'hotelNote\',this.value)"></label></div></div>').join('')||'<div class="empty">Henüz otel veya rota kaydı yok.</div>')+'<button type="button" class="secondary-button" onclick="addRoute('+g.id+')">Yeni otel veya durak ekle</button></div>';if(detailTab==='itinerary')return'<label class="field"><span>Tur programı</span><textarea onchange="editGroup('+g.id+',\'itinerary\',this.value)">'+esc(g.itinerary||'')+'</textarea></label>';return'<label class="field"><span>Operasyon notları</span><textarea onchange="editGroup('+g.id+',\'notes\',this.value)">'+esc(g.notes||'')+'</textarea></label>'}
    function editGroup(id,key,value){let g=data.groups.find(x=>x.id===id);if(!g)return;g[key]=value;if(key==='guide'||key==='guides'){g.guide=g.guides=value;delete g.guideConflict;}save();renderAll(false)}
    function toggleGroupCheck(id,index,value){let g=data.groups.find(x=>x.id===id);if(!g)return;g.checks||=[false,false,false,false];g.checks[index]=value;save();renderAll(false)}
    function dashboardSyncHotels(g){
      const previous=g.operationalPlan?.hotels||[];
      const hotels=(g.route||[]).map(r=>({...previous[r.hotelIndex],hotel:r.hotel||'',city:r.city||'',checkIn:r.from||'',checkOut:r.to||'',note:r.hotelNote||''}));
      g.operationalPlan={...g.operationalPlan,hotels};
      g.route=hotels.map((h,i)=>({city:h.city,hotel:h.hotel,from:h.checkIn,to:h.checkOut,hotelNote:h.note,hotelIndex:i}));
    }
    function addRoute(id){let g=data.groups.find(x=>x.id===id);if(!g||g.hotelImportsMigrated!==true)return showToast('Eski otel arşivi taşınıyor; oteller henüz düzenlenemez.',true);g.route||=[];g.route.push({city:'İstanbul',hotel:'',from:'',to:'',hotelNote:''});dashboardSyncHotels(g);save();renderGroups()}
    function editRoute(id,index,key,value){let g=data.groups.find(x=>x.id===id);if(!g?.route?.[index])return;if(g.hotelImportsMigrated!==true)return showToast('Eski otel arşivi taşınıyor; oteller henüz düzenlenemez.',true);let next={...g.route[index],[key]:value};if(next.from&&next.to&&next.from>next.to){showToast('Çıkış tarihi girişten önce olamaz.');renderGroups();return}g.route[index]=next;dashboardSyncHotels(g);save();renderGroups()}
    function removeRoute(id,index){let g=data.groups.find(x=>x.id===id);if(!g)return;if(g.hotelImportsMigrated!==true)return showToast('Eski otel arşivi taşınıyor; oteller henüz düzenlenemez.',true);g.route?.splice(index,1);dashboardSyncHotels(g);save();renderGroups()}
    function openFullDetail(id){selectedGroupId=id;let g=selectedGroup();$('dialogContent').innerHTML='<div class="detail-top"><div><div class="eyebrow">GRUP AYRINTISI</div><h2 style="margin:5px 0 0">'+esc(g.name)+'</h2></div><button type="button" class="icon-button" aria-label="Pencereyi kapat" onclick="closeFullDetail()">'+icon('close')+'</button></div>'+renderJourney(g)+'<div class="tabs">'+[['prep','Hazırlık'],['hotels','Rota ve otel'],['itinerary','Tur programı'],['notes','Notlar'],['confirmations','Teyitler']].map(x=>'<button type="button" class="tab '+(detailTab===x[0]?'active':'')+'" onclick="fullTab(\''+x[0]+'\')">'+x[1]+'</button>').join('')+'</div><div id="fullBody">'+renderDetailBody(g)+'</div>';if(!$('fullDetail').open)$('fullDetail').showModal()}
    function fullTab(tab){detailTab=tab;openFullDetail(selectedGroupId)}
