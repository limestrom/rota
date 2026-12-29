async function financeRequest(request,env,url,user,identity){
  if(!['owner','operator'].includes(identity.role))return teamReply({error:teamNoAccess},403);
  if(!['GET','POST'].includes(request.method))return teamReply({error:'İşlem desteklenmiyor.'},405);
  if(request.method==='POST'&&request.headers.get('Origin')!==url.origin)return teamReply({error:'İstek doğrulanamadı.'},403);
  const problem=(error,status=422)=>teamReply({error},status);
  try{
    const shared=await loadSharedState(env),id=url.searchParams.get('group');
    if(request.method==='GET'&&!id)return teamReply({groups:teamGroups(shared)});
    if(!/^[1-9]\d{0,14}$/.test(id??''))return problem('Geçerli grup seç.',400);
    const group=shared.groups.find(g=>g.id===Number(id)&&!g.sheetInactive);
    if(!group)return problem('Grup bulunamadı.',404);
    const key='rota-finance-v1/'+id+'.json';
    const [file,imports]=await Promise.all([env.BUCKET.get(key),readGroupImport(env,Number(id))]);
    const state=file?JSON.parse(await file.text()):demoOnly(env,()=>demoFinance(group),finEmpty()),revision=file?.etag||'';
    const drafts=imports.records.amounts.map(r=>({...r,key:finDraftTag(r)}));
    const view=rev=>({group:finGroup(group),revision:rev,importRevision:imports.revision,
      drafts:drafts.filter(r=>!state.entries.some(e=>e.draft===r.key&&!e.voided)),state,totals:finStats(state)});
    if(request.method==='GET')return teamReply(view(revision));
    const raw=await request.text();
    if(raw.length>10000)return problem('Kayıt çok büyük.',413);
    let input;try{input=JSON.parse(raw);}catch{return problem('Geçersiz kayıt.',400);}
    if(input?.revision!==revision)return problem('Başka bir sekmede kayıt değişti. Yenile ve tekrar dene.',409);
    if(state.history.length>=4000)return problem('Bu grubun kayıt sınırına ulaşıldı.',413);
    const now=new Date().toISOString(),actor=docText(user.displayName,150)||identity.email;
    const meta={id:crypto.randomUUID(),addedAt:now,actor};
    const {action}=input;let event='';
    if(action==='entry'||action==='draft'){
      if(state.entries.length>=500)return problem('Bu grubun finans kalemi sınırına ulaşıldı.',413);
      let row=input.row,draft='';
      if(action==='draft'){
        if(input.importRevision!==imports.revision)return problem('Excel taslakları değişti. Yenile ve tekrar dene.',409);
        const d=drafts.find(x=>x.key===input.draft);
        if(!d||state.entries.some(e=>e.draft===d.key&&!e.voided))return problem('Taslak bulunamadı veya zaten sınıflandırıldı.',409);
        draft=d.key;
        row={...row,...d,date:d.date||row?.date,source:d.ref?'Excel · '+d.ref:'Excel tutar taslağı'};
      }
      const e=finRow(row,env.catalog);
      if(!e)return problem('Açıklama, tarih, tür ve tutarı kontrol et.');
      state.entries.push({...e,...meta,draft});event=finStages[e.stage]+' · '+finKinds[e.kind]+' · '+e.item+' · '+gxShowMoney(e);
    }else if(action==='settlement'){
      const e=state.entries.find(r=>r.id===input.entryId&&!r.voided);
      if(!e||e.stage!=='actual')return problem('Yalnız gerçekleşen kayda tahsilat/ödeme işlenebilir.');
      const money=finValidMoney({currency:e.currency,minor:input.minor}),date=docDate(input.date),source=gxText(input.source,160);
      if(!money||!date||!source||money.minor>e.minor-finSettled(e,state))return problem('Tarih, teyit kaynağı ve tutarı kontrol et. Tutar açık bakiyeyi aşamaz.');
      state.settlements.push({...meta,...money,entryId:e.id,date,source});event=(e.kind==='income'?'Tahsilat kaydı':'Ödeme kaydı')+' · '+e.item+' · '+gxShowMoney(money);
    }else if(action==='counts'){
      const pax=finCount(input.pax),balloon=finCount(input.balloon),source=gxText(input.source??'',160);
      if(pax===undefined||balloon===undefined||source===null||((pax!==null||balloon!==null)&&!source))return problem('Geçerli kişi adedi ve teyit kaynağı gir; bilinmiyorsa alanı boş bırak.');
      const previous=state.counts;
      state.counts={pax,balloon,source,addedAt:now,actor};
      event='Kapanış adedi · PAX '+(previous?.pax??'—')+' → '+(pax??'—')+' · Balon '+(previous?.balloon??'—')+' → '+(balloon??'—')+(source?' · '+source:'');
    }else if(action==='void'){
      const list=input.target==='entry'?state.entries:input.target==='settlement'?state.settlements:[];
      const row=list.find(x=>x.id===input.id&&!x.voided),note=gxText(input.note,160);
      if(!row||!note)return problem('Kayıt ve düzeltme gerekçesi gerekli.');
      if(input.target==='entry'&&finSettled(row,state)>0)return problem('Önce bu kalemin tahsilat/ödeme kayıtlarını geri al.');
      row.voided={note,at:now,actor};event='Kayıt geri alındı · '+(row.item||gxShowMoney(row))+' · '+note;
    }else return problem('İşlem desteklenmiyor.',400);
    state.history.push({...meta,event});
    const saved=await env.BUCKET.put(key,JSON.stringify(state),{start:demoStart(env,()=>demoFinance(group)),onlyIf:revision?{etagMatches:revision}:{etagDoesNotMatch:'*'}});
    if(!saved)return problem('Başka bir sekmede kayıt değişti. Yenile ve tekrar dene.',409);
    return teamReply(view(saved.etag));
  }catch{return problem('Grup finansına şu anda erişilemiyor.',503);}
}
